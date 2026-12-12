import 'fake-indexeddb/auto';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { openDB } from 'idb';
import { copyOldWorlds } from '../src/js/repositories/old-worlds.js';
import { WorldRepository } from '../src/js/repositories/world-repository.js';
import { loadSettings } from '../src/js/engine/core/settings.js';

let n = 0;
const memory = (values = {}) => ({ values, getItem: (k) => values[k] ?? null, setItem: (k, v) => { values[k] = v; } });
const world = (id, name = id) => ({ id, name, updatedAt: 5, openedAt: 6, version: 2, player: { x: 1, y: 2, z: 3, yaw: 0, pitch: 0 } });
const row = ['cube_wood', -3, 2, 4, 0];

/** The database exactly as version 1.5 made it; version 1 had no pictures. */
async function oldDatabase(name, version = 2) {
    const db = await openDB(name, version, {
        upgrade(d) {
            d.createObjectStore('worlds', { keyPath: 'id' });
            d.createObjectStore('chunks', { keyPath: ['worldId', 'key'] });
            if (version > 1)
                d.createObjectStore('images', { keyPath: 'id' });
        },
    });
    await db.put('worlds', world('a'));
    await db.put('chunks', { worldId: 'a', key: '-1,0,0', blocks: [row] });
    if (version > 1)
        await db.put('images', { id: 'img:1', data: 'data:x' });
    db.close();
}
async function setup(version) {
    const name = `old${n++}`;
    if (version)
        await oldDatabase(name, version);
    return { name, flags: memory(), repo: await WorldRepository.open(`new${n}`) };
}

it('copies worlds, blocks and pictures once, queues them for sync and keeps the old database', async () => {
    const { repo, ...from } = await setup(2);
    assert.equal(await copyOldWorlds(repo, from), 1);
    assert.deepEqual(await repo.list(), [world('a')]);
    assert.deepEqual(await repo.blocks('a'), [{ id: 'cube_wood', x: -3, y: 2, z: 4, rotation: 0 }]);
    assert.deepEqual(await repo.images(), { 'img:1': 'data:x' });
    assert.equal((await repo.storage().all('outbox')).length, 3);
    // Deleted here: it does not come back.
    await repo.delete('a');
    assert.equal(await copyOldWorlds(repo, from), 0);
    assert.deepEqual(await repo.list(), []);
    const old = await openDB(from.name);
    assert.equal(old.version, 2);
    assert.equal((await old.getAll('worlds')).length, 1);
    old.close();
});

it('reads the first version, which had no pictures', async () => {
    const { repo, ...from } = await setup(1);
    assert.equal(await copyOldWorlds(repo, from), 1);
});

it('never replaces a world that is already here', async () => {
    const { repo, ...from } = await setup(2);
    await repo.save(world('a', 'newer'));
    assert.equal(await copyOldWorlds(repo, from), 0);
    assert.equal((await repo.get('a')).name, 'newer');
    assert.deepEqual(await repo.blocks('a'), []);
});

it('does nothing for a new player and creates no old database', async () => {
    const { repo, ...from } = await setup();
    assert.equal(await copyOldWorlds(repo, from), 0);
    assert.ok(!(await indexedDB.databases()).some((d) => d.name === from.name));
});

it('tries again after a failure', async () => {
    const { repo, ...from } = await setup(2);
    await assert.rejects(copyOldWorlds({ adopt: async () => { throw new Error('full'); } }, from), /full/);
    assert.equal(await copyOldWorlds(repo, from), 1);
});

it('reads the old settings until new ones are saved', () => {
    const values = { 'joudcraft.settings': '{"lang":"en","lookSpeed":2}' };
    Object.defineProperty(globalThis, 'localStorage', { value: memory(values), configurable: true });
    assert.deepEqual([loadSettings().lang, loadSettings().touchSpeed], ['en', 2]);
    values['p002.settings'] = '{"lang":"ar"}';
    assert.equal(loadSettings().lang, 'ar');
    delete globalThis.localStorage;
});
