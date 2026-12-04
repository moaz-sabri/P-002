import { rotateFace } from '../blocks/shapes.js';

export function regionOf(a, b) {
    return {
        min: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), z: Math.min(a.z, b.z) },
        max: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z) },
    };
}

export function blocksInRegion(world, { min, max }) {
    const found = [];
    for (let x = min.x; x <= max.x; x++)
        for (let y = min.y; y <= max.y; y++)
            for (let z = min.z; z <= max.z; z++) {
                const block = world.get(x, y, z);
                if (block)
                    found.push(block);
            }
    return found;
}

/** Shifts blocks so the group's lowest corner is the origin. */
export function normalize(blocks) {
    const min = (axis) => blocks.reduce((m, b) => Math.min(m, b[axis]), Infinity);
    const x = min('x'), y = min('y'), z = min('z');
    return blocks.map((b) => ({ ...b, x: b.x - x, y: b.y - y, z: b.z - z }));
}

/** Turns a group +90° around Y, matching the rotation of single blocks. */
export function rotateGroup(blocks) {
    return normalize(blocks.map((b) => ({
        ...b, x: b.z, z: -b.x,
        // Pictures on walls keep their upright orientation; the face turns instead.
        rotation: ((b.rotation + 1) % 4),
        ...(b.face === undefined ? {} : { face: rotateFace(b.face) }),
    })));
}
