import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { closeTo } from './support.mjs';
import { BLOCKS } from '../src/js/engine/blocks/registry.js';
import { rotateBox, SHAPE_BOXES } from '../src/js/engine/blocks/shapes.js';
import { canPlace, rotationFor } from '../src/js/engine/building/placement.js';
import { PHYSICS } from '../src/js/engine/core/config.js';
import { createBody, stepBody } from '../src/js/engine/physics/body.js';
import { raycast } from '../src/js/engine/physics/raycast.js';
import { World } from '../src/js/engine/world/world.js';

const cube = { id: 'cube_wood', rotation: 0 };
const newWorld = () => new World(128, 64);
const far = { x: 20, y: 0, z: 20 };

describe('blocks', () => {
    it('has unique ids', () => {
        assert.equal(new Set(BLOCKS.map((b) => b.id)).size, BLOCKS.length);
    });

    it('rotates the stair upper step with the +Y turn', () => {
        const upper = SHAPE_BOXES.stair[1];
        assert.deepEqual(rotateBox(upper, 1), [0, 0.5, 0, 0.5, 1, 1]); // faces -X
        assert.deepEqual(rotateBox(upper, 2), [0, 0.5, 0.5, 1, 1, 1]); // faces +Z
        assert.deepEqual(rotateBox(upper, 3), [0.5, 0.5, 0, 1, 1, 1]); // faces +X
    });

    it('derives rotation from the view direction and the offset', () => {
        assert.equal(rotationFor(0, 0), 0);
        assert.equal(rotationFor(-Math.PI / 2, 0), 3);
        assert.equal(rotationFor(2 * Math.PI, 5), 1);
    });
});

describe('placement', () => {
    it('rejects outside the platform, occupied cells and the player', () => {
        const w = newWorld();
        assert.equal(canPlace(w, { x: 63, y: 0, z: 0 }, cube, far), true);
        assert.equal(canPlace(w, { x: 64, y: 0, z: 0 }, cube, far), false);
        assert.equal(canPlace(w, { x: 0, y: 64, z: 0 }, cube, far), false);
        assert.equal(canPlace(w, { x: 0, y: 1, z: 0 }, cube, { x: 0.5, y: 0, z: 0.5 }), false);
        w.set({ x: 1, y: 0, z: 1 }, cube);
        assert.equal(canPlace(w, { x: 1, y: 0, z: 1 }, cube, far), false);
    });

    it('removes blocks and reports changed chunks once', () => {
        const w = newWorld();
        w.set({ x: -1, y: 0, z: 0 }, cube);
        assert.deepEqual(w.takeDirty(), ['-1,0,0']);
        w.remove({ x: -1, y: 0, z: 0 });
        w.remove({ x: -1, y: 0, z: 0 });
        assert.deepEqual(w.takeDirty(), ['-1,0,0']);
        assert.equal(w.get(-1, 0, 0), undefined);
    });
});

describe('raycast', () => {
    const eye = { x: 0.5, y: 1.6, z: 0.5 };

    it('hits the floor', () => {
        assert.deepEqual(raycast(newWorld(), eye, { x: 0, y: -1, z: 0 }, 8), { block: null, place: { x: 0, y: 0, z: 0 } });
        const d = Math.SQRT1_2;
        assert.deepEqual(raycast(newWorld(), eye, { x: 0, y: -d, z: -d }, 8)?.place, { x: 0, y: 0, z: -2 });
    });

    it('returns the face neighbour of a block and respects reach', () => {
        const w = newWorld();
        w.set({ x: 0, y: 1, z: -4 }, cube);
        const forward = { x: 0, y: 0, z: -1 };
        assert.deepEqual(raycast(w, eye, forward, 8), { block: { x: 0, y: 1, z: -4 }, place: { x: 0, y: 1, z: -3 } });
        assert.equal(raycast(w, eye, forward, 2), null);
    });
});

describe('walking on shapes', () => {
    for (const id of ['stair_stone', 'ramp_wood']) {
        for (const rotation of [0, 1, 2, 3]) {
            it(`climbs ${id} rotation ${rotation}`, () => {
                const w = newWorld();
                w.set({ x: 0, y: 0, z: 0 }, { id, rotation });
                // Rotation 0 rises towards -Z; each step turns that by +90°.
                const dir = [{ x: 0, z: -1 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 1, z: 0 }][rotation];
                const body = createBody(0.5 - dir.x * 2, 0, 0.5 - dir.z * 2);
                let highest = 0;
                for (let i = 0; i < 90; i++) {
                    stepBody(body, { ...dir, run: false, jump: false }, PHYSICS.step, w.bounds, w.solidsIn);
                    highest = Math.max(highest, body.y);
                }
                closeTo(highest, 1, 2);
            });
        }
    }

    it('is blocked by a full cube', () => {
        const w = newWorld();
        w.set({ x: 0, y: 0, z: 0 }, cube);
        const body = createBody(0.5, 0, 3);
        for (let i = 0; i < 90; i++)
            stepBody(body, { x: 0, z: -1, run: false, jump: false }, PHYSICS.step, w.bounds, w.solidsIn);
        closeTo(body.z, 1.3, 2);
    });
});
