import 'fake-indexeddb/auto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AutoSave } from '../src/js/services/autosave.js';
import { ImportError, parseWorld, serialize } from '../src/js/domain/world-format.js';
import { WorldRepository } from '../src/js/repositories/world-repository.js';
import { WorldSession } from '../src/js/services/session.js';
import { World } from '../src/js/engine/world/world.js';

const block = { id: 'stair_wood', x: -3, y: 2, z: 40, rotation: 3 };
let n = 0;

async function setup(name = `db${n++}`) {
    const world = new World(128, 64);
    let state = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
    const session = new WorldSession(await WorldRepository.open(name), world, { get: () => state, set: (s) => { if (s)
            state = s; } }, () => { });
    return { world, session, name, move: (x) => (state = { ...state, x }), where: () => state };
}

describe('file format', () => {
    it('round-trips', () => {
        assert.deepEqual(parseWorld(serialize('بيتي', [block])), { name: 'بيتي', blocks: [block], images: {} });
    });

    const file = (patch) => JSON.stringify({ app: 'joudcraft', formatVersion: 2, name: 'a', blocks: [], images: {}, ...patch });
    for (const [text, reason] of [
        ['{oops', 'notJson'],
        ['null', 'notWorld'],
        [file({ app: 'other' }), 'notWorld'],
        [file({ formatVersion: 99 }), 'newerVersion'],
        [file({ formatVersion: 0 }), 'notWorld'],
        [file({ blocks: [['nope', 0, 0, 0, 0]] }), 'badBlock'],
        [file({ blocks: [['cube_wood', 64, 0, 0, 0]] }), 'badBlock'],
        [file({ blocks: [['cube_wood', 0.5, 0, 0, 0]] }), 'badBlock'],
        [file({ blocks: [['cube_wood', 0, 0, 0, 4]] }), 'badBlock'],
        [file({ blocks: [['cube_wood', 0, 0, 0, 0], ['cube_stone', 0, 0, 0, 0]] }), 'badBlock'],
    ]) it(`rejects ${text}`, () => {
        assert.throws(() => parseWorld(text), new ImportError(reason));
    });
});

describe('saving', () => {
    it('restores blocks and player after reopening, including removals', async () => {
        const a = await setup();
        await a.session.create('one');
        a.world.set(block, block);
        a.world.set({ x: 1, y: 0, z: 1 }, block);
        await a.session.autosave.flush();
        a.world.remove({ x: 1, y: 0, z: 1 });
        a.move(7);
        a.session.savePlayer();
        await a.session.autosave.flush();

        const b = await setup(a.name);
        await b.session.openLast();
        assert.deepEqual(b.world.all(), [block]);
        assert.equal(b.where().x, 7);
    });

    it('keeps worlds apart through switching, renaming, importing and deleting', async () => {
        const { world, session } = await setup();
        await session.create('one');
        const first = session.current.id;
        world.set(block, block);
        await session.create('two');
        assert.deepEqual(world.all(), []);
        const exported = await session.export(first);
        await session.import(exported.json);
        assert.deepEqual(world.all(), [block]);
        assert.equal((await session.list()).length, 3);

        await session.rename(first, 'renamed');
        await session.delete(session.current.id);
        assert.equal(session.current, null);
        assert.deepEqual(world.all(), []);
        assert.deepEqual((await session.list()).map((w) => w.name).sort(), ['renamed', 'two']);
        await session.open(first);
        assert.deepEqual(world.all(), [block]);
    });

    it('keeps failed changes and writes them on retry', async () => {
        let fail = true;
        const written = [];
        const save = new AutoSave(async (chunks) => {
            if (fail)
                throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
            written.push([...chunks]);
        });
        const quiet = console.error;
        console.error = () => { };
        save.mark('0,0,0');
        assert.equal(await save.flush(), false);
        console.error = quiet;
        assert.equal(save.state, 'full');
        fail = false;
        assert.equal(await save.flush(), true);
        assert.deepEqual(written, [['0,0,0']]);
    });
});
