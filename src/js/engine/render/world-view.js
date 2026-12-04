import { InstancedMesh, Matrix4 } from 'three';
import { getBlock } from '../blocks/registry.js';
import { geometryKey } from '../blocks/shapes.js';
import { assetsFor, cellMatrix, colors, isTransparent } from './block-assets.js';

/** One InstancedMesh per (chunk, block type, geometry); only changed chunks are rebuilt. */
export function createWorldView(scene, world) {
    const chunks = new Map();
    const matrix = new Matrix4();

    const rebuild = (chunk) => {
        for (const mesh of chunks.get(chunk) ?? []) {
            scene.remove(mesh);
            mesh.dispose();
        }
        const groups = new Map();
        for (const block of world.blocksIn(chunk)) {
            const def = getBlock(block.id);
            if (def.material === 'picture')
                continue; // Drawn by the mural view.
            const group = `${block.id}|${geometryKey(def.shape, block.state)}`;
            const list = groups.get(group);
            if (list)
                list.push(block);
            else
                groups.set(group, [block]);
        }
        const meshes = [...groups.values()].map((blocks) => {
            const def = getBlock(blocks[0].id);
            const { geometry, material } = assetsFor(def, blocks[0].state);
            const mesh = new InstancedMesh(geometry, material, blocks.length);
            blocks.forEach((block, i) => {
                mesh.setMatrixAt(i, cellMatrix(block, matrix));
                if (block.color !== undefined)
                    mesh.setColorAt(i, colors[block.color]);
            });
            mesh.computeBoundingSphere();
            mesh.castShadow = !isTransparent(def.material) && def.shape !== 'panel' && def.material !== 'lamp';
            mesh.receiveShadow = true;
            scene.add(mesh);
            return mesh;
        });
        if (meshes.length)
            chunks.set(chunk, meshes);
        else
            chunks.delete(chunk);
    };

    return {
        /** Returns true when something changed. */
        sync() {
            const dirty = world.takeDirty();
            dirty.forEach(rebuild);
            return dirty.length > 0;
        },
    };
}
