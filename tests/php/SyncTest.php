<?php
// Sync rules and a full round trip on SQLite in memory.
declare(strict_types=1);

use App\Core\{HttpException, Migrator};
use App\Repositories\UserRepository;
use App\Services\SyncService;

$account = function (string $plan = 'user'): array {
    Migrator::run();
    $users = new UserRepository();
    return (array) $users->find($users->createFromTam('tam-' . bin2hex(random_bytes(4)), 'Test', $plan));
};
$note = fn (string $id, string $title): array => ['id' => $id, 'name' => $title, 'updatedAt' => 1, 'openedAt' => 1, 'version' => 2];
$put = fn (array $data, int $at, string $store = 'worlds'): array => ['store' => $store, 'id' => $data['id'], 'data' => $data, 'at' => $at];
$chunk = fn (string $world, string $key, int $n = 1): array => ['worldId' => $world, 'key' => $key, 'blocks' => array_fill(0, $n, ['cube_wood', 0, 0, 0, 0])];

return [
    'ids are limited to a safe alphabet' => function (): void {
        assert_true(SyncService::isValidId('a1b2c3d4'));
        assert_true(SyncService::isValidId('w1-abc:-1.0.2'));
        assert_same(false, SyncService::isValidId('x" onmouseover="y'));
    },
    'an invalid batch is refused' => function () use ($note): void {
        assert_throws(fn () => SyncService::validate([['store' => 'nope', 'id' => 'x', 'data' => null, 'at' => 1]]), HttpException::class);
        assert_throws(fn () => SyncService::validate([['store' => 'worlds', 'id' => 'x', 'data' => $note('y', 'id mismatch'), 'at' => 1]]), HttpException::class);
        assert_throws(fn () => SyncService::validate([['store' => 'worlds', 'id' => 'x', 'data' => null, 'at' => '1']]), HttpException::class);
        assert_same(1, count(SyncService::validate([['store' => 'worlds', 'id' => 'x', 'data' => null, 'at' => 1]])));
    },
    'round trip: push, then another device pulls after its cursor' => function () use ($account, $note, $put): void {
        $user = $account();
        $sync = new SyncService();
        $first = $sync->sync($user, ['since' => 0, 'changes' => [$put($note('n1', 'A'), 100), $put($note('n2', 'B'), 100)]]);
        assert_same(2, count($first['changes']));
        $again = $sync->sync($user, ['since' => $first['cursor'], 'changes' => []]);
        assert_same([], $again['changes']);
        $other = $sync->sync($user, ['since' => 0, 'changes' => []]);
        assert_same('A', $other['changes'][0]['data']['name']);
    },
    'the latest edit wins; an older one gets the server copy back' => function () use ($account, $note, $put): void {
        $user = $account();
        $sync = new SyncService();
        $sync->sync($user, ['since' => 0, 'changes' => [$put($note('n1', 'new'), 500)]]);
        $res = $sync->sync($user, ['since' => 0, 'changes' => [$put($note('n1', 'old'), 400)]]);
        assert_same('new', $res['conflicts'][0]['data']['name']);
        assert_same('new', $sync->sync($user, ['since' => 0, 'changes' => []])['changes'][0]['data']['name']);
    },
    'a delete leaves a tombstone that other devices pull' => function () use ($account, $note, $put): void {
        $user = $account();
        $sync = new SyncService();
        $sync->sync($user, ['since' => 0, 'changes' => [$put($note('n1', 'x'), 100)]]);
        $sync->sync($user, ['since' => 0, 'changes' => [['store' => 'worlds', 'id' => 'n1', 'data' => null, 'at' => 200]]]);
        $pulled = $sync->sync($user, ['since' => 0, 'changes' => []])['changes'];
        assert_same(null, $pulled[0]['data']);
    },
    'accounts never see each other\'s records' => function () use ($account, $note, $put): void {
        $sync = new SyncService();
        $sync->sync($account(), ['since' => 0, 'changes' => [$put($note('n1', 'private'), 100)]]);
        assert_same([], $sync->sync($account(), ['since' => 0, 'changes' => []])['changes']);
    },
    'creating past the plan limit is refused per record' => function () use ($account, $note, $put): void {
        $user = $account();
        $user['plan'] = 'unknown-plan';   // falls back to the "user" plan: 5000 records
        $sync = new SyncService();
        $changes = [];
        for ($i = 0; $i < 5001; $i++) {
            $changes[] = $put($note('n' . $i, 'x'), 100);
        }
        $res = $sync->sync($user, ['since' => 0, 'changes' => array_slice($changes, 0, 500)]);
        assert_same([], $res['rejected']);
        for ($offset = 500; $offset < 5000; $offset += 500) {
            $sync->sync($user, ['since' => 0, 'changes' => array_slice($changes, $offset, 500)]);
        }
        assert_same(['worlds/n5000'], $sync->sync($user, ['since' => 0, 'changes' => array_slice($changes, 5000)])['rejected']);
    },
    'a chunk is addressed by its world and position' => function () use ($account, $chunk, $put): void {
        $user = $account();
        $sync = new SyncService();
        $ok = ['store' => 'chunks', 'id' => 'w1-ab:-1.0.2', 'data' => $chunk('w1-ab', '-1,0,2'), 'at' => 10];
        $res = $sync->sync($user, ['since' => 0, 'changes' => [$ok]]);
        assert_same('-1,0,2', $res['changes'][0]['data']['key']);
        $wrong = ['store' => 'chunks', 'id' => 'w1-ab:1.0.2', 'data' => $chunk('w1-ab', '-1,0,2'), 'at' => 10];
        assert_throws(fn () => SyncService::validate([$wrong]), HttpException::class);
    },
    'each store has its own size limit' => function () use ($chunk): void {
        $big = ['store' => 'worlds', 'id' => 'w', 'data' => ['id' => 'w', 'name' => str_repeat('x', 20000)], 'at' => 1];
        assert_throws(fn () => SyncService::validate([$big]), HttpException::class);
        $chunks = ['store' => 'chunks', 'id' => 'w:0.0.0', 'data' => $chunk('w', '0,0,0', 3000), 'at' => 1];
        assert_same(1, count(SyncService::validate([$chunks])));
        $image = ['store' => 'images', 'id' => 'img:a', 'data' => ['id' => 'img:a', 'data' => 'data:image/png;base64,' . str_repeat('A', 2 * 1024 * 1024)], 'at' => 1];
        assert_same(1, count(SyncService::validate([$image])));
    },
];
