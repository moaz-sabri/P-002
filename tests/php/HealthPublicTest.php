<?php
// Managed by Foundation (kit/full-stack/tests/php) — do not edit in the project.
declare(strict_types=1);

use App\Core\{App, Health, Release, Request, Router};

return [
    'health is public: no route, session or middleware is involved' => function (): void {
        $routes = static function (Router $r): void {
            throw new RuntimeException('the routes must not be loaded');
        };
        foreach (['GET', 'HEAD'] as $method) {
            $res = App::handle($routes, new Request($method, '/api/health'));
            assert_same(200, $res->status);
            assert_same('no-store', $res->headers['Cache-Control'] ?? '');
        }
        $data = json_decode($res->body, true)['data'];
        assert_same(['status', 'project', 'database', 'time', ...array_keys(Release::info())], array_keys($data));
        assert_same(['ok', 'ok'], [$data['status'], $data['database']]);
    },
    'health answers 503 without the reason when the database is down' => function (): void {
        $res = Health::response(static fn () => throw new RuntimeException('Access denied for user secret@10.0.0.1'));
        assert_same(503, $res->status);
        $body = json_decode($res->body, true);
        assert_same([false, 'fail', 'fail'], [$body['ok'], $body['data']['status'], $body['data']['database']]);
        assert_same(Release::info()['release'], $body['data']['release']);
        assert_same(false, str_contains($res->body, 'secret') || str_contains($res->body, '10.0.0.1'));
    },
];
