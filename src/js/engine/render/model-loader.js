import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODELS, modelOf } from '../blocks/models.js';

const BASE = './assets/models/';
const loader = new GLTFLoader();
const loaded = new Map();

/** Loads every model in the catalog; a model that fails is skipped and the rest still appear. */
export async function preloadModels() {
    await Promise.all(MODELS.map(async ({ id, file }) => {
        try {
            loaded.set(id, (await loader.loadAsync(`${BASE}${file}`)).scene);
        }
        catch (error) {
            console.warn(`model ${id}`, error);
        }
    }));
    return loaded.size;
}

/** A fresh clone standing on y = 0, scaled to its catalog height in cells; null until loaded. */
export function modelObject(id) {
    const source = loaded.get(id);
    if (!source)
        return null;
    const root = source.clone(true);
    root.scale.setScalar(modelOf(id).height);
    root.traverse((o) => {
        if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
        }
    });
    return root;
}
