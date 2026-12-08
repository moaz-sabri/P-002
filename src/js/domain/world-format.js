import { BUILTIN_IMAGES, PALETTE } from '../engine/blocks/palette.js';
import { getBlock } from '../engine/blocks/registry.js';
import { PLATFORM } from '../engine/core/config.js';
import { platformBounds } from '../engine/world/platform.js';

export const FORMAT_VERSION = 2;
export const MAX_IMAGE_CHARS = 2 * 1024 * 1024;
const MAX_IMAGES = 100;
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
export const MAX_NAME = 60;

export class ImportError extends Error {
    reason;
    constructor(reason) {
        super(reason);
        this.reason = reason;
    }
}

/** Upgrades from older versions: migrations[1] turns a v1 file into v2, and so on. */
const migrations = {
    // v2 added colours, surfaces, doors and pictures; v1 blocks are unchanged.
    1: (file) => ({ ...file, images: {} }),
};

/** Content-derived id, so equal pictures are stored once and none can be overwritten. */
export function imageId(data) {
    let a = 0x811c9dc5, b = 5381;
    for (let i = 0; i < data.length; i++) {
        const c = data.charCodeAt(i);
        a = Math.imul(a ^ c, 0x01000193);
        b = Math.imul(b, 33) ^ c;
    }
    return `img:${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${data.length.toString(36)}`;
}

export const toRow = ({ id, x, y, z, rotation, ...extra }) => Object.keys(extra).length ? [id, x, y, z, rotation, extra] : [id, x, y, z, rotation];

export const fromRow = ([id, x, y, z, rotation, extra]) => ({ ...extra, id, x, y, z, rotation: rotation });

export function serialize(name, blocks, images = {}) {
    const file = {
        app: 'joudcraft',
        formatVersion: FORMAT_VERSION,
        name,
        settings: { size: PLATFORM.size, height: PLATFORM.height },
        blocks: blocks.map(toRow),
        // Only pictures actually used travel with the file.
        images: Object.fromEntries(blocks.flatMap((b) => b.image && images[b.image] ? [[b.image, images[b.image]]] : [])),
    };
    return JSON.stringify(file);
}

const inRange = (value, count) => Number.isInteger(value) && value >= 0 && value < count;

/** Exactly the properties this kind of block needs, each within range. */
function validExtra(def, extra, images) {
    const rules = {};
    if (def.material === 'paint')
        rules.color = (v) => inRange(v, PALETTE.length);
    if (def.material === 'picture') {
        rules.image = (v) => typeof v === 'string'
            && (BUILTIN_IMAGES.includes(v) || images === null || Object.hasOwn(images, v));
    }
    if (def.shape === 'panel')
        rules.face = (v) => inRange(v, 6);
    if (def.shape === 'door')
        rules.state = (v) => inRange(v, 4);
    const given = (extra ?? {});
    if (typeof given !== 'object' || Array.isArray(given))
        return false;
    return Object.keys(given).length === Object.keys(rules).length
        && Object.entries(rules).every(([name, valid]) => Object.hasOwn(given, name) && valid(given[name]));
}

/** Raster data URLs only: no SVG, no remote addresses. The id must be the picture's own. */
export const validImage = (id, data) => typeof data === 'string' && data.length <= MAX_IMAGE_CHARS
    && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(data) && imageId(data) === id;

function parseImages(value) {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
        throw new ImportError('notWorld');
    const entries = Object.entries(value);
    if (entries.length > MAX_IMAGES)
        throw new ImportError('tooLarge');
    for (const [id, data] of entries) {
        if (!validImage(id, data))
            throw new ImportError('badBlock');
    }
    return value;
}

/** images = the file's pictures, or null when the pictures arrive separately (sync). */
export function isRow(row, images) {
    if (!Array.isArray(row) || row.length < 5 || row.length > 6)
        return false;
    const [id, x, y, z, rotation, extra] = row;
    if (typeof id !== 'string' || ![x, y, z].every(Number.isInteger))
        return false;
    if (![0, 1, 2, 3].includes(rotation))
        return false;
    let def;
    try {
        def = getBlock(id);
    }
    catch {
        return false;
    }
    if (!validExtra(def, extra, images))
        return false;
    const b = platformBounds(PLATFORM.size);
    return x >= b.minX && x < b.maxX && z >= b.minZ && z < b.maxZ && y >= 0 && y < PLATFORM.height;
}

/** Validates the whole file before anything is written. */
export function parseWorld(text) {
    if (text.length > MAX_FILE_BYTES)
        throw new ImportError('tooLarge');
    let data;
    try {
        data = JSON.parse(text);
    }
    catch {
        throw new ImportError('notJson');
    }
    if (data?.app !== 'joudcraft' || !Number.isInteger(data.formatVersion))
        throw new ImportError('notWorld');
    let version = data.formatVersion;
    if (version > FORMAT_VERSION)
        throw new ImportError('newerVersion');
    for (; version < FORMAT_VERSION; version++) {
        const upgrade = migrations[version];
        if (!upgrade)
            throw new ImportError('notWorld');
        data = upgrade(data);
    }
    if (version !== FORMAT_VERSION || typeof data.name !== 'string' || !Array.isArray(data.blocks)) {
        throw new ImportError('notWorld');
    }

    const images = parseImages(data.images);
    const seen = new Set();
    const blocks = data.blocks.map((row) => {
        if (!isRow(row, images))
            throw new ImportError('badBlock');
        seen.add(`${row[1]},${row[2]},${row[3]}`);
        return fromRow(row);
    });
    if (seen.size !== blocks.length)
        throw new ImportError('badBlock');
    return { name: data.name.trim().slice(0, MAX_NAME) || 'World', blocks, images };
}
