import { PHYSICS } from '../core/config.js';
import { overlaps } from '../physics/aabb.js';

export const CAR = {
    /** Two square boxes (front and rear) approximate the rotated body. */
    half: 0.7, axle: 0.55, height: 1.2,
    maxSpeed: 11, reverseSpeed: 4, accel: 7, brake: 16, drag: 3,
    turnRate: 2.2, stepHeight: 0.55, bounce: 0.3,
};

export const createCar = (x = 0, y = 0, z = 0, heading = 0) => ({ x, y, z, heading, speed: 0, vy: 0, pitch: 0, roll: 0 });

export function carBoxes({ x, y, z, heading }) {
    const fx = -Math.sin(heading) * CAR.axle;
    const fz = -Math.cos(heading) * CAR.axle;
    return [1, -1].map((side) => ({
        minX: x + fx * side - CAR.half, maxX: x + fx * side + CAR.half,
        minY: y, maxY: y + CAR.height,
        minZ: z + fz * side - CAR.half, maxZ: z + fz * side + CAR.half,
    }));
}

/** True when the car would not fit here. */
export function carBlocked(car, bounds, solids) {
    return carBoxes(car).some((box) => box.minX < bounds.minX || box.maxX > bounds.maxX
        || box.minZ < bounds.minZ || box.maxZ > bounds.maxZ
        || solids(box).some((s) => overlaps(box, s)));
}

const approach = (value, target, step) => value < target ? Math.min(target, value + step) : Math.max(target, value - step);

/** Advances the car; returns the speed of an impact, or 0. */
export function stepCar(car, drive, dt, bounds, solids) {
    const before = car.speed;
    const throttle = Math.max(-1, Math.min(1, drive.throttle));
    const steer = Math.max(-1, Math.min(1, drive.steer));
    const grounded = car.vy === 0;
    if (grounded) {
        const target = throttle > 0 ? CAR.maxSpeed * throttle : CAR.reverseSpeed * throttle;
        const rate = throttle === 0 ? CAR.drag : target * car.speed < 0 ? CAR.brake : CAR.accel;
        car.speed = approach(car.speed, target, rate * dt);
    }
    let impact = 0;
    const crash = () => {
        impact = Math.abs(car.speed);
        car.speed *= -CAR.bounce;
    };

    // A car turns only while rolling, less sharply when fast.
    const grip = Math.min(1, Math.abs(car.speed) / 3) * (1 - 0.35 * Math.abs(car.speed) / CAR.maxSpeed);
    const turn = -steer * CAR.turnRate * grip * Math.sign(car.speed);
    if (turn && grounded) {
        const heading = car.heading;
        car.heading += turn * dt;
        if (carBlocked(car, bounds, solids))
            car.heading = heading;
    }

    const dx = -Math.sin(car.heading) * car.speed * dt;
    const dz = -Math.cos(car.heading) * car.speed * dt;
    if (dx || dz) {
        const next = { ...car, x: car.x + dx, z: car.z + dz };
        const raised = { ...next, y: car.y + CAR.stepHeight };
        if (!carBlocked(next, bounds, solids)) {
            car.x = next.x;
            car.z = next.z;
        }
        else if (grounded && !carBlocked(raised, bounds, solids)) {
            // Slabs, ramps and stairs: climb, then settle by gravity.
            car.x = raised.x;
            car.y = raised.y;
            car.z = raised.z;
        }
        else
            crash();
    }

    car.vy = Math.max(car.vy - PHYSICS.gravity * dt, -PHYSICS.maxFallSpeed);
    const fallen = { ...car, y: Math.max(0, car.y + car.vy * dt) };
    if (carBlocked(fallen, bounds, solids)) {
        // Rest on the highest surface below.
        const tops = carBoxes(fallen).flatMap((box) => solids(box).filter((s) => overlaps(box, s)).map((s) => s.maxY));
        const top = Math.max(...tops);
        if (top <= car.y + 1e-6)
            car.y = top;
        car.vy = 0;
    }
    else {
        car.y = fallen.y;
        if (car.y === 0)
            car.vy = 0;
    }

    const blend = 1 - Math.exp(-8 * dt);
    const accel = impact ? 0 : (car.speed - before) / dt;
    car.roll += (-turn * car.speed * 0.006 - car.roll) * blend;
    car.pitch += (Math.max(-0.07, Math.min(0.07, accel * 0.006)) + car.vy * 0.02 - car.pitch) * blend;
    return impact;
}
