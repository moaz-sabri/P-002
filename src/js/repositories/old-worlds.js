import { openDB } from 'idb';

const OLD_DB = 'joudcraft';
const DONE = 'p002.old-worlds-copied';

/** Opens the database only if it already exists; asking for it must not create an empty one. */
async function openExisting(name) {
    let missing = false;
    try {
        return await openDB(name, undefined, {
            upgrade(_db, _from, _to, tx) {
                missing = true;
                tx.done.catch(() => { });
                tx.abort();
            },
        });
    }
    catch (error) {
        if (missing)
            return null;
        throw error;
    }
}

/**
 * Up to version 1.5 the game kept its worlds in the database "joudcraft". Copies them once into the current one;
 * the old database is only read, never changed or deleted. A world that is already here is left as it is.
 * When it fails nothing is kept, and the next start tries again.
 * @param {import('./world-repository.js').WorldRepository} repo
 * @returns {Promise<number>} how many worlds were copied
 */
export async function copyOldWorlds(repo, { name = OLD_DB, flags = localStorage } = {}) {
    // Without this note a world deleted here would come back at the next start.
    if (flags.getItem(DONE))
        return 0;
    const old = await openExisting(name);
    let copied = 0;
    if (old) {
        const found = {};
        try {
            for (const store of ['worlds', 'chunks', 'images'])
                found[store] = old.objectStoreNames.contains(store) ? await old.getAll(store) : [];
        }
        finally {
            old.close();
        }
        copied = await repo.adopt(found);
    }
    flags.setItem(DONE, '1');
    return copied;
}

