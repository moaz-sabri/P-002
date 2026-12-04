import { DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { BLOCKS } from '../blocks/registry.js';
import { assetsFor } from './block-assets.js';

/** Renders a small picture of every block once, with the game's renderer settings. */
export function renderThumbnails() {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(96, 96);
    const scene = new Scene();
    scene.add(new HemisphereLight('#ffffff', '#8a735a', 2));
    const sun = new DirectionalLight('#ffffff', 1.5);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const camera = new OrthographicCamera(-0.9, 0.9, 0.9, -0.9, 0.1, 10);
    camera.position.set(2, 1.6, 2);
    camera.lookAt(0, 0, 0);

    const images = new Map();
    const mesh = new Mesh();
    scene.add(mesh);
    for (const def of BLOCKS) {
        const assets = assetsFor(def);
        mesh.geometry = assets.geometry;
        mesh.material = assets.material;
        // Show the stepped or sloped side to the camera.
        mesh.rotation.y = def.shape === 'stair' || def.shape === 'ramp' ? -Math.PI / 2 : 0;
        // A surface is shown lifted to the middle of the picture.
        mesh.position.y = def.shape === 'panel' ? 0.45 : 0;
        renderer.render(scene, camera);
        images.set(def.id, renderer.domElement.toDataURL());
    }
    renderer.dispose();
    renderer.forceContextLoss();
    return images;
}
