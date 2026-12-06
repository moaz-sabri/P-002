import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DOOR_OPEN, rotateFace } from '../src/js/engine/blocks/shapes.js';
import { Editor } from '../src/js/engine/building/editor.js';
import { axes, findMurals } from '../src/js/engine/building/mural.js';
import { faceFor } from '../src/js/engine/building/placement.js';
import { PHYSICS } from '../src/js/engine/core/config.js';
import { createBody, stepBody } from '../src/js/engine/physics/body.js';
import { imageId, parseWorld, serialize } from '../src/js/domain/world-format.js';
import { World } from '../src/js/engine/world/world.js';

const floor = (x, y, z) => ({ block: null, place: { x, y, z } });
const on = (x, y, z) => ({ block: { x, y, z }, place: { x, y: y + 1, z } });

function setup(id, player = { x: 20, y: 0, z: 20 }) {
    const world = new World(128, 64);
    let selected = id;
    const editor = new Editor(world, () => selected, () => player, () => 0);
    return { world, editor, select: (next) => (selected = next) };
}

describe('glass door', () => {
    it('behaves like the wooden door and is two cells high', () => {
        const { world, editor } = setup('door_pane');
        editor.primary(floor(0, 0, 0));
        assert.equal(world.get(0, 1, 0)?.id, 'door_pane');
        editor.interact(on(0, 1, 0));
        assert.deepEqual([world.get(0, 0, 0).state & DOOR_OPEN, world.get(0, 1, 0).state & DOOR_OPEN], [1, 1]);
        editor.secondary(on(0, 0, 0));
        assert.deepEqual(world.all(), []);
    });
});

describe('door', () => {
    const walk = (world) => {
        const body = createBody(0.5, 0, 3);
        for (let i = 0; i < 90; i++)
            stepBody(body, { x: 0, z: -1, run: false, jump: false }, PHYSICS.step, world.bounds, world.solidsIn);
        return body.z;
    };

    it('is two cells, blocks when closed, lets through when open, and is removed whole', () => {
        const { world, editor } = setup('door_wood');
        editor.primary(floor(0, 0, 0));
        assert.equal(world.get(0, 1, 0)?.id, 'door_wood');
        assert.ok(walk(world) > 1);
        editor.interact(on(0, 1, 0));
        assert.deepEqual([world.get(0, 0, 0).state & DOOR_OPEN, world.get(0, 1, 0).state & DOOR_OPEN], [1, 1]);
        assert.ok(walk(world) < 0);
        editor.secondary(on(0, 0, 0));
        assert.deepEqual(world.all(), []);
        editor.undo();
        assert.equal((world.all()).length, 2);
    });
});

describe('painting', () => {
    it('places with the brush colour and repaints with undo', () => {
        const { world, editor } = setup('cube_paint');
        editor.brush.color = 4;
        editor.primary(floor(0, 0, 0));
        editor.brush.color = 9;
        editor.paint(on(0, 0, 0));
        assert.equal(world.get(0, 0, 0).color, 9);
        editor.undo();
        assert.equal(world.get(0, 0, 0).color, 4);
    });
});

describe('surfaces and pictures', () => {
    it('sticks to the aimed face and does not block movement', () => {
        assert.equal(faceFor(floor(0, 0, 0)), 0);
        assert.equal(faceFor({ block: { x: 0, y: 3, z: 0 }, place: { x: 0, y: 2, z: 0 } }), 1);
        assert.equal(faceFor({ block: { x: 0, y: 0, z: 0 }, place: { x: 0, y: 0, z: 1 } }), 2);
        assert.equal(faceFor({ block: { x: 1, y: 0, z: 0 }, place: { x: 0, y: 0, z: 0 } }), 5);
        const { world, editor } = setup('panel_picture', { x: 0.5, y: 0, z: 0.5 });
        editor.primary(floor(0, 0, 0));
        assert.equal(world.pictures.size, 1);
        assert.deepEqual(world.solidsIn({ minX: 0, minY: 0, minZ: 0, maxX: 0.9, maxY: 1, maxZ: 0.9 }), []);
    });

    it('faces the viewer on every surface and turns walls with the group', () => {
        for (let face = 0; face < 6; face++) {
            const { out, right, up } = axes(face, 1);
            const normal = [right.y * up.z - right.z * up.y, right.z * up.x - right.x * up.z, right.x * up.y - right.y * up.x];
            assert.deepEqual(normal.map((n) => n + 0), [-out.x + 0, -out.y + 0, -out.z + 0]);
        }
        assert.deepEqual([2, 3, 4, 5].map((f) => rotateFace(f)), [3, 4, 5, 2]);
        assert.equal(rotateFace(1), 1);
    });

    const wall = (x, y, image = 'art:sunset') => [`${x},${y},0`, { id: 'panel_picture', x, y, z: 0, rotation: (x % 4 + 4) % 4, face: 2, image }];

    it('stretches one picture over the whole connected area', () => {
        const [mural, ...rest] = findMurals(new Map([wall(0, 0), wall(1, 0), wall(2, 0), wall(2, 1)]));
        assert.deepEqual(rest, []);
        assert.deepEqual([mural.width, mural.height], [3, 2]);
        assert.deepEqual(mural.tiles.map((t) => [t.u, t.v]).sort(), [[0, 0], [1, 0], [2, 0], [2, 1]]);
    });

    it('keeps separate areas and different pictures apart', () => {
        assert.equal((findMurals(new Map([wall(0, 0), wall(2, 0), wall(3, 0, 'art:hills')]))).length, 3);
    });
});

describe('format v2', () => {
    const data = 'data:image/jpeg;base64,AAAA';
    const id = imageId(data);
    const blocks = [
        { id: 'panel_picture', x: 0, y: 0, z: 0, rotation: 0, face: 2, image: id },
        { id: 'cube_paint', x: 1, y: 0, z: 0, rotation: 0, color: 15 },
        { id: 'door_wood', x: 2, y: 0, z: 0, rotation: 1, state: 3 },
    ];

    it('round-trips properties and only used pictures', () => {
        const parsed = parseWorld(serialize('a', blocks, { [id]: data, 'img:unused': data }));
        assert.deepEqual(parsed.blocks, blocks);
        assert.deepEqual(parsed.images, { [id]: data });
    });

    it('still reads version 1 files', () => {
        const old = JSON.stringify({ app: 'joudcraft', formatVersion: 1, name: 'old', blocks: [['cube_wood', 0, 0, 0, 0]] });
        assert.equal((parseWorld(old).blocks).length, 1);
    });

    const file = (rows, images = {}) => JSON.stringify({ app: 'joudcraft', formatVersion: 2, name: 'a', blocks: rows, images });
    for (const [text] of [
        file([['cube_paint', 0, 0, 0, 0]]),
        file([['cube_paint', 0, 0, 0, 0, { color: 16 }]]),
        file([['cube_wood', 0, 0, 0, 0, { color: 1 }]]),
        file([['panel_picture', 0, 0, 0, 0, { face: 0, image: 'img:missing' }]]),
        file([], { 'img:x': 'https://example.com/a.png' }),
        file([], { [imageId('data:image/svg+xml;base64,AAAA')]: 'data:image/svg+xml;base64,AAAA' }),
        file([], { 'img:wrong': data }),
    ]) it(`rejects invalid input %#`, () => {
        assert.throws(() => parseWorld(text));
    });
});

describe('aiming at a surface', () => {
    it('never leaves a block floating in front of it', () => {
        const { world, editor, select } = setup('panel_picture');
        editor.primary(floor(0, 0, 0));
        select('cube_wood');
        editor.primary(on(0, 0, 0));
        assert.equal((world.all()).length, 1);
        assert.equal(editor.canBuild(editor.preview(on(0, 0, 0))), false);
    });
});

describe('model blocks', () => {
    it('are one solid cell each and survive a save and load', () => {
        const { world, editor } = setup('model_sonic');
        editor.primary(floor(0, 0, 0));
        assert.equal(world.get(0, 0, 0)?.id, 'model_sonic');
        assert.ok(world.solidsIn);
        const text = serialize('t', world.all());
        assert.equal(parseWorld(text).blocks[0].id, 'model_sonic');
    });

    it('have names and a category from the catalog', async () => {
        const { BLOCKS } = await import('../src/js/engine/blocks/registry.js');
        const models = BLOCKS.filter((b) => b.shape === 'model');
        assert.deepEqual(models.map((b) => [b.id, b.category]), [['model_sonic', 'characters'], ['model_spiderman-rooftop', 'props']]);
    });
});
