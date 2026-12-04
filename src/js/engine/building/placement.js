import { PLAYER } from '../core/config.js';
import { overlaps } from '../physics/aabb.js';
import { getBlock } from '../blocks/registry.js';
import { blockBoxes } from '../world/world.js';

/** Turns the block to face the player, plus the manual offset chosen with R. */
export function rotationFor(yaw, offset) {
    const quadrant = Math.round(yaw / (Math.PI / 2));
    return ((((quadrant + offset) % 4) + 4) % 4);
}

/** A surface sticks to whatever face was aimed at. */
export function faceFor({ block, place }) {
    if (!block)
        return 0;
    const dx = block.x - place.x, dy = block.y - place.y, dz = block.z - place.z;
    if (dy)
        return dy < 0 ? 0 : 1;
    if (dz)
        return dz < 0 ? 2 : 4;
    return dx < 0 ? 3 : 5;
}

export function playerBox({ x, y, z }) {
    const w = PLAYER.halfWidth;
    return { minX: x - w, maxX: x + w, minY: y, maxY: y + PLAYER.height, minZ: z - w, maxZ: z + w };
}

export function canPlace(world, at, cell, player) {
    if (!world.contains(at) || world.get(at.x, at.y, at.z))
        return false;
    if (!getBlock(cell.id).solid)
        return true;
    const body = playerBox(player);
    return !blockBoxes(cell, at.x, at.y, at.z).some((box) => overlaps(box, body));
}
