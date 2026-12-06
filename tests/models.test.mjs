import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const dir = 'public/assets/models/';
const catalog = JSON.parse(await readFile(`${dir}catalog.json`, 'utf8'));

describe('model catalog', () => {
    it('has unique ids and known categories', () => {
        const categories = new Set(catalog.categories.map((c) => c.id));
        assert.equal(new Set(catalog.models.map((m) => m.id)).size, catalog.models.length);
        for (const m of catalog.models) {
            assert.ok(categories.has(m.category), m.id);
            assert.ok(m.name.ar && m.name.en && m.height > 0, m.id);
            assert.ok(m.file.startsWith(`${m.category}/`) && m.file.endsWith('.glb'), m.id);
        }
    });

    it('points at real GLB files', async () => {
        for (const m of catalog.models) {
            const bytes = await readFile(dir + m.file);
            assert.equal(bytes.subarray(0, 4).toString('latin1'), 'glTF', m.id);
            assert.ok(bytes.length < 5 * 1024 * 1024, `${m.id} is too big for a PWA`);
        }
    });
});
