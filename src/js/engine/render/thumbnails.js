import { DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { BLOCKS } from '../blocks/registry.js';
import { MODELS } from '../blocks/models.js';
import { assetsFor } from './block-assets.js';
import { modelObject } from './model-loader.js';

/** A tiny studio with the game's lighting; `shoot` renders one thing and returns its picture. */
function studio() {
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
    return {
        scene,
        shoot() {
            renderer.render(scene, camera);
            return renderer.domElement.toDataURL();
        },
        close() {
            renderer.dispose();
            renderer.forceContextLoss();
        },
    };
}

/** Renders a small picture of every block once, with the game's renderer settings. */
export function renderThumbnails() {
    const { scene, shoot, close } = studio();
    const images = new Map();
    const mesh = new Mesh();
    scene.add(mesh);
    for (const def of BLOCKS) {
        if (def.shape === 'model')
            continue; // Pictured by renderModelThumbnails() once the models are loaded.
        const assets = assetsFor(def);
        mesh.geometry = assets.geometry;
        mesh.material = assets.material;
        // Show the stepped or sloped side to the camera.
        mesh.rotation.y = def.shape === 'stair' || def.shape === 'ramp' ? -Math.PI / 2 : 0;
        // A surface is shown lifted to the middle of the picture.
        mesh.position.y = def.shape === 'panel' ? 0.45 : 0;
        images.set(def.id, shoot());
    }
    close();
    return images;
}

/** Adds the model blocks' pictures to `images`; call after preloadModels(). */
export function renderModelThumbnails(images) {
    const { scene, shoot, close } = studio();
    for (const { id, height } of MODELS) {
        const object = modelObject(id);
        if (!object)
            continue;
        // Centred in the frame whatever its height.
        object.position.y = -height / 2;
        scene.add(object);
        images.set(`model_${id}`, shoot());
        scene.remove(object);
    }
    close();
}
