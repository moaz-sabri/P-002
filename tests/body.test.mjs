import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { closeTo } from './support.mjs';
import { PHYSICS, PLAYER } from '../src/js/engine/core/config.js';
import { overlaps } from '../src/js/engine/physics/aabb.js';
import { createBody, stepBody } from '../src/js/engine/physics/body.js';
import { platformBounds } from '../src/js/engine/world/platform.js';

const bounds = platformBounds(128);
const idle = { x: 0, z: 0, run: false, jump: false };
const world = (...boxes) => (region) => boxes.filter((b) => overlaps(b, region));
const box = (minX, minY, maxX, maxY) => ({ minX, minY, minZ: -5, maxX, maxY, maxZ: 5 });

function run(b, intent, seconds, solids = world()) {
    for (let t = 0; t < seconds; t += PHYSICS.step)
        stepBody(b, { ...idle, ...intent }, PHYSICS.step, bounds, solids);
}

describe('player physics', () => {
    it('moves on all horizontal directions', () => {
        for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const b = createBody();
            run(b, { x, z }, 1);
            assert.equal(Math.sign(Math.round(b.x)), x);
            assert.equal(Math.sign(Math.round(b.z)), z);
        }
    });

    it('jumps to about jumpHeight, lands, and cannot jump in the air', () => {
        const b = createBody();
        let peak = 0;
        for (let i = 0; i < 120; i++) {
            stepBody(b, { ...idle, jump: true && i < 30 }, PHYSICS.step, bounds, world());
            peak = Math.max(peak, b.y);
        }
        assert.ok(peak > 1);
        assert.ok(peak < PHYSICS.jumpHeight + 0.1);
        assert.equal(b.y, 0);
        assert.equal(b.onGround, true);
    });

    it('never goes below the floor', () => {
        const b = createBody(0, 60, 0);
        b.onGround = false;
        run(b, {}, 5);
        assert.equal(b.y, 0);
    });

    it('stays inside the platform', () => {
        const b = createBody();
        run(b, { x: 1, z: 1, run: true }, 30);
        closeTo(b.x, 64 - PLAYER.halfWidth, 2);
        closeTo(b.z, 64 - PLAYER.halfWidth, 2);
    });

    it('is stopped by a wall', () => {
        const b = createBody();
        run(b, { x: 1 }, 3, world(box(2, 0, 3, 2)));
        closeTo(b.x, 2 - PLAYER.halfWidth, 2);
    });

    it('climbs a tall wall to the top after jumping into it', () => {
        const wall = world(box(2, 0, 6, 8));
        const b = createBody();
        run(b, { x: 1 }, 1, wall);
        assert.equal(b.y, 0); // pushing alone does not climb
        stepBody(b, { ...idle, x: 1, jump: true }, PHYSICS.step, bounds, wall);
        run(b, { x: 1 }, 3, wall);
        closeTo(b.y, 8, 2);
        assert.ok(b.x > 2);
        assert.equal(b.onGround, true);
    });

    it('falls when the player stops pushing the wall', () => {
        const wall = world(box(2, 0, 6, 8));
        const b = createBody();
        run(b, { x: 1 }, 1, wall);
        stepBody(b, { ...idle, x: 1, jump: true }, PHYSICS.step, bounds, wall);
        run(b, { x: 1 }, 0.8, wall);
        assert.ok(b.y > 2);
        run(b, {}, 2, wall);
        assert.equal(b.y, 0);
    });

    it('climbs a half-height step', () => {
        const b = createBody();
        run(b, { x: 1 }, 1, world(box(2, 0, 20, 0.5)));
        assert.ok(b.x > 2);
        closeTo(b.y, 0.5, 2);
    });

    it('lands on a block and is stopped by a ceiling', () => {
        const top = createBody(0, 3, 0);
        top.onGround = false;
        run(top, {}, 2, world(box(-1, 0, 1, 1)));
        closeTo(top.y, 1, 2);

        const under = createBody();
        const ceiling = world(box(-1, 2, 1, 3));
        stepBody(under, { ...idle, jump: true }, PHYSICS.step, bounds, ceiling);
        for (let i = 0; i < 20; i++) {
            stepBody(under, idle, PHYSICS.step, bounds, ceiling);
            assert.ok(under.y + PLAYER.height <= 2 + 1e-9);
        }
    });
});
