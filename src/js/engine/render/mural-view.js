import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, SRGBColorSpace, TextureLoader, } from 'three';
import { axes, findMurals } from '../building/mural.js';

const LIFT = 0.045;

/** Draws connected picture surfaces as one mesh per picture. */
export function createMuralView(scene, world, source) {
    const loader = new TextureLoader();
    const textures = new Map();
    const meshes = [];
    let murals = [];

    const texture = (image) => {
        let found = textures.get(image);
        if (!found) {
            // The aspect ratio is known only after loading, so lay out again then.
            found = loader.load(source(image), () => build());
            found.colorSpace = SRGBColorSpace;
            textures.set(image, found);
        }
        return found;
    };

    function build() {
        for (const mesh of meshes.splice(0)) {
            scene.remove(mesh);
            mesh.geometry.dispose();
            mesh.material.dispose();
        }
        const byImage = new Map();
        for (const mural of murals) {
            let data = byImage.get(mural.image);
            if (!data)
                byImage.set(mural.image, (data = { position: [], normal: [], uv: [] }));
            const size = texture(mural.image).image;
            // Cover the area without distorting: crop the longer side.
            const ratio = (size?.width ? size.width / size.height : 1) / (mural.width / mural.height);
            const spanU = Math.min(1, 1 / ratio), spanV = Math.min(1, ratio);
            const { out, right, up } = axes(mural.face, mural.rotation);
            for (const { block, u, v } of mural.tiles) {
                for (const [du, dv] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
                    const at = (axis) => block[axis] + 0.5 + out[axis] * (0.5 - LIFT)
                        + right[axis] * (du - 0.5) + up[axis] * (dv - 0.5);
                    data.position.push(at('x'), at('y'), at('z'));
                    data.normal.push(-out.x, -out.y, -out.z);
                    data.uv.push((1 - spanU) / 2 + ((u + du) / mural.width) * spanU, (1 - spanV) / 2 + ((v + dv) / mural.height) * spanV);
                }
            }
        }
        for (const [image, data] of byImage) {
            const geometry = new BufferGeometry();
            geometry.setAttribute('position', new Float32BufferAttribute(data.position, 3));
            geometry.setAttribute('normal', new Float32BufferAttribute(data.normal, 3));
            geometry.setAttribute('uv', new Float32BufferAttribute(data.uv, 2));
            const map = texture(image);
            const mesh = new Mesh(geometry, new MeshStandardMaterial({
                map, roughness: 0.9, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12,
            }));
            mesh.receiveShadow = true;
            scene.add(mesh);
            meshes.push(mesh);
        }
    }

    return {
        sync() {
            if (!murals.length && !world.pictures.size)
                return;
            murals = findMurals(world.pictures);
            build();
        },
    };
}
