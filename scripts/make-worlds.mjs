// Generates importable worlds of known sizes for performance testing.
import { mkdirSync, writeFileSync } from 'node:fs';

const types = ['cube_wood', 'cube_stone', 'cube_brick', 'cube_concrete', 'slab_wood', 'stair_stone'];
mkdirSync('tests/fixtures/perf-worlds', { recursive: true });

for (const count of [5000, 20000, 60000]) {
  const blocks = [];
  // Every other cell, so faces stay exposed (a demanding but realistic case).
  for (let y = 0; blocks.length < count; y += 2)
    for (let z = -64; z < 64 && blocks.length < count; z += 2)
      for (let x = -64; x < 64 && blocks.length < count; x += 2) {
        if (Math.abs(x) < 4 && Math.abs(z) < 4) continue; // leave the spawn point free
        blocks.push([types[blocks.length % types.length], x, y, z, 0]);
      }
  const file = { app: 'joudcraft', formatVersion: 2, name: `perf ${count}`, settings: { size: 128, height: 64 }, blocks, images: {} };
  writeFileSync(`tests/fixtures/perf-worlds/perf-${count}.joudcraft.json`, JSON.stringify(file));
  console.log(`tests/fixtures/perf-worlds/perf-${count}.joudcraft.json`);
}
