import { blockBoxes } from '../world/world.js';

const AXES = ['x', 'y', 'z'];

function rayBox(o, d, box) {
    let near = -Infinity;
    let far = Infinity;
    const normal = { x: 0, y: 0, z: 0 };
    for (const axis of AXES) {
        const up = axis.toUpperCase();
        const min = box[`min${up}`];
        const max = box[`max${up}`];
        if (d[axis] === 0) {
            if (o[axis] < min || o[axis] > max)
                return null;
            continue;
        }
        const a = (min - o[axis]) / d[axis];
        const b = (max - o[axis]) / d[axis];
        const enter = Math.min(a, b);
        if (enter > near) {
            near = enter;
            normal.x = normal.y = normal.z = 0;
            normal[axis] = -Math.sign(d[axis]);
        }
        far = Math.min(far, Math.max(a, b));
    }
    return near <= far && near >= 0 ? { t: near, normal } : null;
}

/** Walks the grid cell by cell (DDA); never raycasts against meshes. */
export function raycast(world, origin, dir, reach) {
    const cell = { x: Math.floor(origin.x), y: Math.floor(origin.y), z: Math.floor(origin.z) };
    const next = { x: Infinity, y: Infinity, z: Infinity };
    const delta = { x: Infinity, y: Infinity, z: Infinity };
    for (const a of AXES) {
        if (dir[a] === 0)
            continue;
        delta[a] = Math.abs(1 / dir[a]);
        next[a] = (dir[a] > 0 ? cell[a] + 1 - origin[a] : origin[a] - cell[a]) * delta[a];
    }

    for (let entered = 0; entered <= reach;) {
        const block = world.get(cell.x, cell.y, cell.z);
        if (block) {
            let best = null;
            for (const box of blockBoxes(block, cell.x, cell.y, cell.z)) {
                const hit = rayBox(origin, dir, box);
                if (hit && hit.t <= reach && (!best || hit.t < best.t))
                    best = hit;
            }
            if (best) {
                const n = best.normal;
                return { block: { ...cell }, place: { x: cell.x + n.x, y: cell.y + n.y, z: cell.z + n.z } };
            }
        }
        if (cell.y === 0 && dir.y < 0) {
            const t = -origin.y / dir.y;
            if (t <= next.y + 1e-9 && t <= Math.min(next.x, next.z)) {
                const floor = { x: cell.x, y: 0, z: cell.z };
                return t <= reach && world.contains(floor) ? { block: null, place: floor } : null;
            }
        }
        const axis = next.x < next.y ? (next.x < next.z ? 'x' : 'z') : (next.y < next.z ? 'y' : 'z');
        entered = next[axis];
        next[axis] += delta[axis];
        cell[axis] += Math.sign(dir[axis]);
    }
    return null;
}
