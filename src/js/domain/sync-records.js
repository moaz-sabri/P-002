// What syncs between devices and how a record is named and checked. The server stores each record as JSON.
// worlds: the list entry (name, player, times) · chunks: 16³ blocks of a world · images: the player's pictures.
import { CHUNK_SIZE } from '../engine/world/world.js';
import { FORMAT_VERSION, MAX_NAME, imageId, isRow, validImage } from './world-format.js';

export const SYNCED = ['worlds', 'chunks', 'images'];

const KEY = /^-?\d{1,6},-?\d{1,6},-?\d{1,6}$/;
const WORLD_ID = /^[A-Za-z0-9-]{1,60}$/;

/** A chunk is addressed by two fields; its sync id is "<world>:<x.y.z>" (commas are not allowed in ids). */
export const chunkRid = (worldId, key) => `${worldId}:${key.replaceAll(',', '.')}`;

export function parseChunkRid(rid) {
    const at = rid.indexOf(':');
    return [rid.slice(0, at), rid.slice(at + 1).replaceAll('.', ',')];
}

export const syncId = (store, record) => store === 'chunks' ? chunkRid(record.worldId, record.key) : record.id;

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** A record from the server, or an error when this version cannot read it (it then stays on the server). */
export function cleanRecord(store, d) {
    if (typeof d !== 'object' || d === null || Array.isArray(d))
        throw new Error('bad record');
    if (store === 'worlds') {
        const { id, name, updatedAt, openedAt, version, player } = d;
        if (!WORLD_ID.test(id) || typeof name !== 'string' || ![updatedAt, openedAt].every(finite) || !Number.isInteger(version) || version > FORMAT_VERSION)
            throw new Error('bad world');
        const ok = player === undefined || (typeof player === 'object' && player !== null && ['x', 'y', 'z', 'yaw', 'pitch'].every((k) => finite(player[k])));
        if (!ok)
            throw new Error('bad player');
        return { id, name: name.trim().slice(0, MAX_NAME) || 'World', updatedAt, openedAt, version, ...(player ? { player: { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch } } : {}) };
    }
    if (store === 'chunks') {
        const { worldId, key, blocks } = d;
        if (!WORLD_ID.test(worldId) || !KEY.test(key) || !Array.isArray(blocks) || blocks.length === 0 || blocks.length > CHUNK_SIZE ** 3)
            throw new Error('bad chunk');
        if (!blocks.every((row) => isRow(row, null)))
            throw new Error('bad block');
        return { worldId, key, blocks };
    }
    if (store === 'images') {
        if (!validImage(d.id, d.data) || imageId(d.data) !== d.id)
            throw new Error('bad image');
        return { id: d.id, data: d.data };
    }
    throw new Error('unknown store');
}
