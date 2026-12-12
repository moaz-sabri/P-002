import { openDB } from 'idb';
import { chunkKey } from '../engine/world/world.js';
import { FORMAT_VERSION, fromRow, toRow } from '../domain/world-format.js';
import { chunkRid, parseChunkRid } from '../domain/sync-records.js';

const chunksOf = (worldId) => IDBKeyRange.bound([worldId, ''], [worldId, '￿']);

/** Every change of a synced store is noted in "outbox" inside the same transaction, so it is never lost
 *  (also offline and before any sign-in); foundation/sync.js sends the notes when there is an account. */
const note = (tx, store, rid, at) => tx.objectStore('outbox').put({ id: `${store}/${rid}`, store, rid, at });

export class WorldRepository {
    db;
    listeners = new Set();
    constructor(db) {
        this.db = db;
    }

    /** Called after a change that has to reach the account. */
    onSyncedChange(listener) {
        this.listeners.add(listener);
    }

    changed() {
        for (const listener of this.listeners)
            listener();
    }

    /** The raw storage for foundation/sync.js: remote changes are applied without being noted as local edits. */
    storage() {
        const { db } = this;
        return {
            all: (store) => db.getAll(store),
            async commit(ops) {
                if (!ops.length)
                    return;
                const tx = db.transaction([...new Set(ops.map((op) => op.store))], 'readwrite');
                const writes = ops.map((op) => {
                    const store = tx.objectStore(op.store);
                    if (op.clear)
                        return store.clear();
                    if (op.put)
                        return store.put(op.put);
                    return store.delete(op.store === 'chunks' ? parseChunkRid(op.remove) : op.remove);
                });
                await Promise.all([...writes, tx.done]);
            },
        };
    }

    static async open(name = 'p002') {
        const db = await openDB(name, 3, {
            upgrade(database, from) {
                if (from < 1) {
                    database.createObjectStore('worlds', { keyPath: 'id' });
                    database.createObjectStore('chunks', { keyPath: ['worldId', 'key'] });
                }
                if (from < 2)
                    database.createObjectStore('images', { keyPath: 'id' });
                if (from < 3) {
                    // outbox: what changed and when; sync: which account this device syncs with, and the pull cursor.
                    database.createObjectStore('outbox', { keyPath: 'id' });
                    database.createObjectStore('sync', { keyPath: 'id' });
                }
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
        const tx = this.db.transaction(['images', 'outbox'], 'readwrite');
        const known = await tx.objectStore('images').get(id);
        if (!known) {
            // Pictures never change (the id comes from the content): only a new one is sent.
            tx.objectStore('images').put({ id, data });
            note(tx, 'images', id, Date.now());
        }
        await tx.done;
        if (!known)
            this.changed();
    }

    /** Adds worlds read from another database, in one transaction; what is already here stays. Returns how many were added. */
    async adopt({ worlds, chunks, images }) {
        const tx = this.db.transaction(['worlds', 'chunks', 'images', 'outbox'], 'readwrite');
        const at = Date.now();
        const added = new Set();
        for (const world of worlds) {
            if (await tx.objectStore('worlds').get(world.id))
                continue;
            added.add(world.id);
            tx.objectStore('worlds').put(world);
            note(tx, 'worlds', world.id, at);
        }
        for (const chunk of chunks) {
            if (!added.has(chunk.worldId))
                continue;
            tx.objectStore('chunks').put(chunk);
            note(tx, 'chunks', chunkRid(chunk.worldId, chunk.key), at);
        }
        for (const image of images) {
            if (await tx.objectStore('images').get(image.id))
                continue;
            tx.objectStore('images').put(image);
            note(tx, 'images', image.id, at);
        }
        await tx.done;
        if (added.size)
            this.changed();
        return added.size;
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
        const tx = this.db.transaction(['worlds', 'chunks', 'outbox'], 'readwrite');
        const store = tx.objectStore('chunks');
        const at = Date.now();
        const writes = [tx.objectStore('worlds').put(meta), note(tx, 'worlds', meta.id, at)];
        for (const [key, blocks] of chunks) {
            writes.push(blocks.length
                ? store.put({ worldId: meta.id, key, blocks: blocks.map(toRow) })
                : store.delete([meta.id, key]), note(tx, 'chunks', chunkRid(meta.id, key), at));
        }
        await Promise.all([...writes, tx.done]);
        this.changed();
    }

    async blocks(id) {
        const chunks = await this.db.getAll('chunks', chunksOf(id));
        return chunks.flatMap((chunk) => chunk.blocks.map(fromRow));
    }

    async rename(id, name) {
        const meta = await this.get(id);
        if (meta)
            await this.save({ ...meta, name, updatedAt: Date.now() });
    }

    async delete(id) {
        const tx = this.db.transaction(['worlds', 'chunks', 'outbox'], 'readwrite');
        const at = Date.now();
        const keys = await tx.objectStore('chunks').getAllKeys(chunksOf(id));
        await Promise.all([
            tx.objectStore('worlds').delete(id),
            note(tx, 'worlds', id, at),
            tx.objectStore('chunks').delete(chunksOf(id)),
            ...keys.map(([worldId, key]) => note(tx, 'chunks', chunkRid(worldId, key), at)),
            tx.done,
        ]);
        this.changed();
    }
}
