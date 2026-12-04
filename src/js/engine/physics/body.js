import { PHYSICS, PLAYER } from '../core/config.js';
import { overlaps } from './aabb.js';

export function createBody(x = 0, y = 0, z = 0) {
    return { x, y, z, vx: 0, vy: 0, vz: 0, onGround: true, coyote: 0, jumped: false };
}

function boxOf(b) {
    const w = PLAYER.halfWidth;
    return {
        minX: b.x - w, maxX: b.x + w,
        minY: b.y, maxY: b.y + PLAYER.height,
        minZ: b.z - w, maxZ: b.z + w,
    };
}

function hits(b, solids) {
    const box = boxOf(b);
    return solids(box).filter((s) => overlaps(box, s));
}

/** Moves along one axis and stops flush against whatever is hit. Returns true if blocked. */
function moveAxis(b, axis, delta, solids) {
    if (delta === 0)
        return false;
    b[axis] += delta;
    const found = hits(b, solids);
    if (found.length === 0)
        return false;
    const key = axis.toUpperCase();
    const before = axis === 'y' ? (delta > 0 ? PLAYER.height : 0) : PLAYER.halfWidth * Math.sign(delta);
    b[axis] = delta > 0
        ? Math.min(...found.map((s) => s[`min${key}`])) - before
        : Math.max(...found.map((s) => s[`max${key}`])) - before;
    return true;
}

/** Horizontal move that steps up low ledges. Returns true if a wall stopped it. */
function moveHorizontal(b, axis, delta, solids) {
    const start = { ...b };
    if (!moveAxis(b, axis, delta, solids))
        return false;
    if (start.onGround) {
        const raised = { ...start, y: start.y + PHYSICS.stepHeight };
        if (hits(raised, solids).length === 0) {
            moveAxis(raised, axis, delta, solids);
            moveAxis(raised, 'y', -PHYSICS.stepHeight, solids);
            if (Math.abs(raised[axis] - start[axis]) > Math.abs(b[axis] - start[axis]) + 1e-6) {
                b.x = raised.x;
                b.y = raised.y;
                b.z = raised.z;
                return false;
            }
        }
    }
    b[axis === 'x' ? 'vx' : 'vz'] = 0;
    return true;
}

export function stepBody(b, intent, dt, bounds, solids) {
    const speed = intent.run ? PHYSICS.runSpeed : PHYSICS.walkSpeed;
    const accel = b.onGround ? PHYSICS.groundAccel : PHYSICS.airAccel;
    const blend = 1 - Math.exp(-accel * dt);
    b.vx += (intent.x * speed - b.vx) * blend;
    b.vz += (intent.z * speed - b.vz) * blend;

    b.coyote = b.onGround ? PHYSICS.coyoteTime : Math.max(0, b.coyote - dt);
    if (intent.jump && b.coyote > 0) {
        b.vy = Math.sqrt(2 * PHYSICS.gravity * PHYSICS.jumpHeight);
        b.coyote = 0;
        b.onGround = false;
        b.jumped = true;
    }
    b.vy = Math.max(b.vy - PHYSICS.gravity * dt, -PHYSICS.maxFallSpeed);

    const wallX = moveHorizontal(b, 'x', b.vx * dt, solids);
    const wallZ = moveHorizontal(b, 'z', b.vz * dt, solids);
    // Jumping into a wall and keeping pushing climbs it all the way over the top.
    if (b.jumped && (wallX || wallZ))
        b.vy = Math.max(b.vy, PHYSICS.climbSpeed);

    const w = PLAYER.halfWidth;
    b.x = Math.min(Math.max(b.x, bounds.minX + w), bounds.maxX - w);
    b.z = Math.min(Math.max(b.z, bounds.minZ + w), bounds.maxZ - w);

    const falling = b.vy <= 0;
    const blocked = moveAxis(b, 'y', b.vy * dt, solids);
    b.onGround = falling && blocked;
    if (blocked)
        b.vy = 0;
    if (b.onGround)
        b.jumped = false;

    // The platform surface is the floor at y = 0.
    if (b.y <= 0) {
        b.y = 0;
        b.vy = 0;
        b.onGround = true;
        b.jumped = false;
    }
}
