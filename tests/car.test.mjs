import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { closeTo } from './support.mjs';
import { PHYSICS } from '../src/js/engine/core/config.js';
import { overlaps } from '../src/js/engine/physics/aabb.js';
import { CAR, createCar, stepCar } from '../src/js/engine/vehicle/car.js';
import { platformBounds } from '../src/js/engine/world/platform.js';

const bounds = platformBounds(128);
const world = (...boxes) => (region) => boxes.filter((b) => overlaps(b, region));
/** A slab across the road, ahead of a car at the origin (forward is -z). */
const barrier = (height, depth = 1) => ({ minX: -5, maxX: 5, minY: 0, maxY: height, minZ: -8 - depth, maxZ: -8 });

function run(car, drive, seconds, solids = world()) {
    let hit = 0;
    for (let t = 0; t < seconds; t += PHYSICS.step)
        hit = Math.max(hit, stepCar(car, { throttle: 0, steer: 0, ...drive }, PHYSICS.step, bounds, solids));
    return hit;
}

describe('car physics', () => {
    it('accelerates up to the top speed and rolls to a stop', () => {
        const car = createCar(0, 0, 40);
        run(car, { throttle: 1 }, 3);
        closeTo(car.speed, CAR.maxSpeed, 2);
        assert.ok(car.z < 25);
        run(car, {}, 6);
        assert.equal(car.speed, 0);
    });

    it('turns right only while moving', () => {
        const car = createCar();
        run(car, { steer: 1 }, 1);
        assert.equal(car.heading, 0);
        run(car, { throttle: 1, steer: 1 }, 1);
        assert.ok(car.heading < 0);
        assert.ok(car.x > 0);
    });

    it('stops and bounces at a wall', () => {
        const car = createCar();
        assert.ok(run(car, { throttle: 1 }, 3, world(barrier(3))) > 3);
        assert.ok(car.z - CAR.axle - CAR.half >= -8);
    });

    it('climbs a slab and falls back to the floor', () => {
        const car = createCar();
        let peak = 0;
        for (let i = 0; i < 240; i++) {
            stepCar(car, { throttle: 1, steer: 0 }, PHYSICS.step, bounds, world(barrier(0.5)));
            peak = Math.max(peak, car.y);
        }
        closeTo(peak, 0.5, 1);
        assert.ok(car.z < -11);
        assert.equal(car.y, 0);
    });

    it('stays inside the platform', () => {
        const car = createCar();
        run(car, { throttle: 1 }, 20);
        assert.ok(car.z - CAR.axle - CAR.half >= bounds.minZ);
    });
});
