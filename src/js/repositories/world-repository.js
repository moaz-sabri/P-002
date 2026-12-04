import { openDB } from 'idb';
import { chunkKey } from '../engine/world/world.js';
import { FORMAT_VERSION, fromRow, toRow } from '../domain/world-format.js';

const chunksOf = (worldId) => IDBKeyRange.bound([worldId, ''], [worldId, '￿']);

export class WorldRepository {
    db;
    constructor(db) {
        this.db = db;
    }

    static async open(name = 'joudcraft') {
        const db = await openDB(name, 2, {
            upgrade(database, from) {
                if (from < 1) {
                    database.createObjectStore('worlds', { keyPath: 'id' });
                    database.createObjectStore('chunks', { keyPath: ['worldId', 'key'] });
                }
                database.createObjectStore('images', { keyPath: 'id' });
            },
            // Let a newer version of the game upgrade instead of waiting on this tab.
            blocking() {
                db.close();
            },
        });
        return new WorldRepository(db);
    }

    async images() {
        return Object.fromEntries((await this.db.getAll('images')).map((i) => [i.id, i.data]));
    }

    async saveImage(id, data) {
        await this.db.put('images', { id, data });
    }

    async list() {
        return (await this.db.getAll('worlds')).sort((a, b) => b.updatedAt - a.updatedAt);
    }

    get(id) {
        return this.db.get('worlds', id);
    }

    async create(name, blocks = []) {
        const now = Date.now();
        // randomUUID needs a secure context, which a phone on the local network lacks.
        const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        const meta = { id, name, updatedAt: now, openedAt: now, version: FORMAT_VERSION };
        const chunks = new Map();
        for (const block of blocks) {
            const key = chunkKey(block.x, block.y, block.z);
            const list = chunks.get(key);
            if (list)
                list.push(block);
            else
                chunks.set(key, [block]);
        }
        await this.save(meta, chunks);
        return meta;
    }

    /** Metadata and changed chunks are written in one transaction. */
    async save(meta, chunks = new Map()) {
        const tx = this.db.transaction(['worlds', 'chunks'], 'readwrite');
        const store = tx.objectStore('chunks');
        const writes = [tx.objectStore('worlds').put(meta)];
        for (const [key, blocks] of chunks) {
            writes.push(blocks.length
                ? store.put({ worldId: meta.id, key, blocks: blocks.map(toRow) })
                : store.delete([meta.id, key]));
        }
        await Promise.all([...writes, tx.done]);
    }

    async blocks(id) {
        const chunks = await this.db.getAll('chunks', chunksOf(id));
        return chunks.flatMap((chunk) => chunk.blocks.map(fromRow));
    }

    async rename(id, name) {
        const meta = await this.get(id);
        if (meta)
            await this.db.put('worlds', { ...meta, name, updatedAt: Date.now() });
    }

    async delete(id) {
        const tx = this.db.transaction(['worlds', 'chunks'], 'readwrite');
        await Promise.all([
            tx.objectStore('worlds').delete(id),
            tx.objectStore('chunks').delete(chunksOf(id)),
            tx.done,
        ]);
    }
}
