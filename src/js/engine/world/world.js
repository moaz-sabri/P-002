import { getBlock } from '../blocks/registry.js';
import { localBoxes } from '../blocks/shapes.js';
import { platformBounds } from './platform.js';

export const CHUNK_SIZE = 16;

const key = (x, y, z) => `${x},${y},${z}`;

export const chunkKey = (x, y, z) => key(Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));

/** Boxes of a block in world coordinates. */
export function blockBoxes(cell, x, y, z) {
    return localBoxes(getBlock(cell.id).shape, cell).map(([x0, y0, z0, x1, y1, z1]) => {
        return { minX: x + x0, minY: y + y0, minZ: z + z0, maxX: x + x1, maxY: y + y1, maxZ: z + z1 };
    });
}

/** Block data only; rendering listens to the changed chunk keys. */
export class World {
    height;
    chunks = new Map();
    dirty = new Set();
    /** Kept aside so surfaces and lights need no full scan. */
    pictures = new Map();
    lamps = new Map();
    bounds;
    /** Notified for every edit; used by autosave. */
    onChange = () => { };

    constructor(size, height) {
        this.height = height;
        this.bounds = platformBounds(size);
    }

    contains({ x, y, z }) {
        const b = this.bounds;
        return x >= b.minX && x < b.maxX && z >= b.minZ && z < b.maxZ && y >= 0 && y < this.height;
    }

    get(x, y, z) {
        return this.chunks.get(chunkKey(x, y, z))?.get(key(x, y, z));
    }

    set(at, cell) {
        const { x, y, z } = at;
        const ck = chunkKey(x, y, z);
        let chunk = this.chunks.get(ck);
        if (!chunk)
            this.chunks.set(ck, (chunk = new Map()));
        const block = { ...cell, x, y, z };
        chunk.set(key(x, y, z), block);
        this.index(key(x, y, z), block);
        this.dirty.add(ck);
        this.onChange(ck);
    }

    remove({ x, y, z }) {
        const ck = chunkKey(x, y, z);
        const chunk = this.chunks.get(ck);
        if (!chunk?.delete(key(x, y, z)))
            return;
        this.index(key(x, y, z));
        if (chunk.size === 0)
            this.chunks.delete(ck);
        this.dirty.add(ck);
        this.onChange(ck);
    }

    /** Replaces everything without reporting it as an edit. */
    load(blocks) {
        const notify = this.onChange;
        this.onChange = () => { };
        this.chunks.forEach((_, key) => this.dirty.add(key));
        this.chunks.clear();
        this.pictures.clear();
        this.lamps.clear();
        blocks.forEach((block) => this.set(block, block));
        this.onChange = notify;
    }

    all() {
        return [...this.chunks.values()].flatMap((chunk) => [...chunk.values()]);
    }

    index(at, block) {
        this.pictures.delete(at);
        this.lamps.delete(at);
        const material = block && getBlock(block.id).material;
        if (material === 'picture')
            this.pictures.set(at, block);
        if (material === 'lamp')
            this.lamps.set(at, block);
    }

    blocksIn(chunk) {
        return this.chunks.get(chunk)?.values() ?? [];
    }

    takeDirty() {
        const keys = [...this.dirty];
        this.dirty.clear();
        return keys;
    }

    solidsIn = (r) => {
        const found = [];
        for (let x = Math.floor(r.minX); x <= Math.floor(r.maxX); x++)
            for (let y = Math.floor(r.minY); y <= Math.floor(r.maxY); y++)
                for (let z = Math.floor(r.minZ); z <= Math.floor(r.maxZ); z++) {
                    const block = this.get(x, y, z);
                    if (block && getBlock(block.id).solid)
                        found.push(...blockBoxes(block, x, y, z));
                }
        return found;
    };
}
