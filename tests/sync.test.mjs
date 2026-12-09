// Optional account sync on real IndexedDB (fake-indexeddb): change tracking, the v2→v3 upgrade, record checks,
// and two devices merging through an in-memory stand-in for POST /api/sync.
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldRepository } from '../src/js/repositories/world-repository.js';
import { createSync } from '../src/js/foundation/sync.js';
import { SYNCED, chunkRid, cleanRecord, parseChunkRid, syncId } from '../src/js/domain/sync-records.js';
import { imageId } from '../src/js/domain/world-format.js';

let n = 0;
const block = (x, z = 0) => ({ id: 'cube_wood', x, y: 0, z, rotation: 0 });

function server() {
    const rows = new Map();
    let seq = 0;
    const requests = [];
    const api = async (path, { since, changes }) => {
        requests.push(changes.length);
        const conflicts = [];
        for (const c of changes) {
            const k = `${c.store}/${c.id}`;
            const old = rows.get(k);
            if (old && old.at > c.at) {
                conflicts.push(old);
                continue;
            }
            if (!c.data && !old?.data)
                continue;
            rows.set(k, { store: c.store, id: c.id, data: c.data, at: c.at, seq: ++seq });
        }
        const page = [...rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
        return { changes: page, conflicts, rejected: [], cursor: page.at(-1)?.seq ?? since, more: false };
    };
    return { rows, api, requests };
}

async function device(api) {
    const repo = await WorldRepository.open(`sync${n++}`);
    const store = repo.storage();
    return { repo, store, sync: createSync({ store, api, stores: SYNCED, clean: cleanRecord, idOf: syncId }) };
}

const blocksOf = async (repo, id) => (await repo.blocks(id)).map((b) => `${b.x},${b.z}`).sort();

test('saving notes the world and every changed chunk in the outbox, in the same transaction', async () => {
    const { repo, store } = await device(server().api);
    const meta = await repo.create('A', [block(0), block(20)]);
    const ids = (await store.all('outbox')).map((o) => o.id).sort();
    assert.deepEqual(ids, [`chunks/${chunkRid(meta.id, '0,0,0')}`, `chunks/${chunkRid(meta.id, '1,0,0')}`, `worlds/${meta.id}`].sort());
});

test('a picture is noted once; saving it again changes nothing', async () => {
    const { repo, store } = await device(server().api);
    const data = `data:image/png;base64,${'A'.repeat(64)}`;
    const id = imageId(data);
    let changes = 0;
    repo.onSyncedChange(() => changes++);
    await repo.saveImage(id, data);
    await repo.saveImage(id, data);
    assert.equal(changes, 1);
    assert.deepEqual((await store.all('outbox')).map((o) => o.id), [`images/${id}`]);
});

test('deleting a world notes tombstones for the world and each chunk', async () => {
    const srv = server();
    const a = await device(srv.api);
    const meta = await a.repo.create('A', [block(0), block(20)]);
    await a.sync.adopt('7');
    await a.sync.sync();
    assert.equal([...srv.rows.values()].filter((r) => r.data).length, 3);
    await a.repo.delete(meta.id);
    await a.sync.sync();
    assert.equal([...srv.rows.values()].filter((r) => r.data).length, 0);
});

test('a world built on one device reaches the other, and edits and deletes follow', async () => {
    const srv = server();
    const a = await device(srv.api);
    const b = await device(srv.api);
    const meta = await a.repo.create('Home', [block(0), block(20)]);
    await a.sync.adopt('7');
    await a.sync.sync();
    await b.sync.adopt('7');
    await b.sync.sync();
    assert.equal((await b.repo.get(meta.id)).name, 'Home');
    assert.deepEqual(await blocksOf(b.repo, meta.id), ['0,0', '20,0']);

    // b edits one chunk and renames; a gets both.
    await b.repo.save(await b.repo.get(meta.id), new Map([['0,0,0', [block(0), block(1)]]]));
    await b.repo.rename(meta.id, 'Castle');
    await b.sync.sync();
    await a.sync.sync();
    assert.equal((await a.repo.get(meta.id)).name, 'Castle');
    assert.deepEqual(await blocksOf(a.repo, meta.id), ['0,0', '1,0', '20,0']);

    await a.repo.delete(meta.id);
    await a.sync.sync();
    await b.sync.sync();
    assert.equal(await b.repo.get(meta.id), undefined);
    assert.deepEqual(await blocksOf(b.repo, meta.id), []);
});

test('worlds made on two devices before signing in are both kept', async () => {
    const srv = server();
    const a = await device(srv.api);
    const b = await device(srv.api);
    await a.repo.create('One', [block(0)]);
    await b.repo.create('Two', [block(5)]);
    for (const d of [a, b]) {
        await d.sync.adopt('7');
        await d.sync.sync();
    }
    await a.sync.sync();
    assert.deepEqual((await a.repo.list()).map((w) => w.name).sort(), ['One', 'Two']);
    assert.deepEqual((await b.repo.list()).map((w) => w.name).sort(), ['One', 'Two']);
});

test('signing in never overwrites what the account already has with older local copies', async () => {
    const srv = server();
    const a = await device(srv.api);
    const meta = await a.repo.create('Home', [block(0)]);
    await a.sync.adopt('7');
    await a.sync.sync();
    await a.repo.rename(meta.id, 'New name');
    await a.sync.sync();
    // A device that held an old copy of the same world from before this version (so nothing is noted for it).
    const old = await device(srv.api);
    await old.store.commit([{ store: 'worlds', put: { ...meta, name: 'Old name', updatedAt: 5 } }]);
    await old.sync.adopt('7');
    await old.sync.sync();
    assert.equal((await old.repo.get(meta.id)).name, 'New name');
});

test('another account\'s worlds leave the device; signing out keeps the data', async () => {
    const srv = server();
    const a = await device(srv.api);
    await a.repo.create('Mine', [block(0)]);
    await a.sync.adopt('7');
    await a.sync.sync();
    await a.sync.release();
    assert.equal((await a.repo.list()).length, 1);
    assert.equal(await a.sync.adopt('8'), 'replaced');
    assert.equal((await a.repo.list()).length, 0);
});

test('a large first sync is split into several requests by size', async () => {
    const srv = server();
    const a = await device(srv.api);
    for (let i = 0; i < 3; i++) {
        const data = `data:image/png;base64,${String.fromCharCode(65 + i).repeat(1_800_000)}`;
        await a.repo.saveImage(imageId(data), data);
    }
    await a.sync.adopt('7');
    await a.sync.sync();
    assert.ok(srv.requests.length >= 2, `requests: ${srv.requests}`);
    assert.equal([...srv.rows.values()].filter((r) => r.store === 'images').length, 3);
    assert.equal((await a.store.all('outbox')).length, 0);
});

test('records from the server are checked; what this version cannot read is skipped', async () => {
    const world = { id: 'w1-abc', name: 'W', updatedAt: 1, openedAt: 1, version: 2, player: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 } };
    assert.deepEqual(cleanRecord('worlds', world), world);
    assert.throws(() => cleanRecord('worlds', { ...world, id: 'bad id!' }));
    assert.throws(() => cleanRecord('worlds', { ...world, version: 99 }));
    assert.throws(() => cleanRecord('worlds', { ...world, player: { x: NaN, y: 0, z: 0, yaw: 0, pitch: 0 } }));
    const chunk = { worldId: 'w1-abc', key: '-1,0,2', blocks: [['cube_wood', 0, 0, 0, 0]] };
    assert.deepEqual(cleanRecord('chunks', chunk), chunk);
    assert.throws(() => cleanRecord('chunks', { ...chunk, key: '../x' }));
    assert.throws(() => cleanRecord('chunks', { ...chunk, blocks: [['no_such_block', 0, 0, 0, 0]] }));
    assert.throws(() => cleanRecord('chunks', { ...chunk, blocks: [] }));
    const data = `data:image/png;base64,${'A'.repeat(32)}`;
    assert.deepEqual(cleanRecord('images', { id: imageId(data), data }), { id: imageId(data), data });
    assert.throws(() => cleanRecord('images', { id: 'img:other', data }));
    assert.throws(() => cleanRecord('images', { id: imageId('data:image/svg+xml;base64,AAAA'), data: 'data:image/svg+xml;base64,AAAA' }));
});

test('chunk ids round-trip and only use the safe alphabet', () => {
    for (const key of ['0,0,0', '-1,0,2', '12,-3,40']) {
        const rid = chunkRid('w1-abc', key);
        assert.match(rid, /^[A-Za-z0-9_.:-]{1,100}$/);
        assert.deepEqual(parseChunkRid(rid), ['w1-abc', key]);
    }
});

test('upgrading a version 2 database keeps every world and picture', async () => {
    const name = `old${n++}`;
    const old = await openDB(name, 2, {
        upgrade(db) {
            db.createObjectStore('worlds', { keyPath: 'id' });
            db.createObjectStore('chunks', { keyPath: ['worldId', 'key'] });
            db.createObjectStore('images', { keyPath: 'id' });
        },
    });
    await old.put('worlds', { id: 'w1-abc', name: 'Old', updatedAt: 1, openedAt: 1, version: 2 });
    await old.put('chunks', { worldId: 'w1-abc', key: '0,0,0', blocks: [['cube_wood', 0, 0, 0, 0]] });
    old.close();
    const repo = await WorldRepository.open(name);
    assert.equal((await repo.get('w1-abc')).name, 'Old');
    assert.deepEqual(await blocksOf(repo, 'w1-abc'), ['0,0']);
    assert.equal((await repo.storage().all('outbox')).length, 0);
    // Old data reaches the account at the first sign-in: it is claimed, not lost.
    const srv = server();
    const sync = createSync({ store: repo.storage(), api: srv.api, stores: SYNCED, clean: cleanRecord, idOf: syncId });
    await sync.adopt('7');
    await sync.sync();
    assert.equal([...srv.rows.values()].filter((r) => r.data).length, 2);
});
