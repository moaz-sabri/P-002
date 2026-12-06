import { MODELS, MODEL_CATEGORIES, modelOf } from './models.js';

export const CATEGORIES = ['basic', 'geometry', 'openings', 'decor', ...MODEL_CATEGORIES];

// Adding a block is one entry here.
const variants = {
    cube: ['wood', 'stone', 'brick', 'concrete', 'metal', 'glass', 'paint', 'lamp'],
    pillar: ['stone', 'wood', 'paint'],
    slab: ['wood', 'stone', 'paint'],
    stair: ['wood', 'stone', 'brick', 'paint'],
    ramp: ['wood', 'concrete'],
    door: ['wood', 'pane'],
    window: ['pane'],
    fence: ['wood', 'stone'],
    panel: ['picture', 'paint', 'lamp'],
    model: MODELS.map((m) => m.id),
};

function categoryOf(shape, material) {
    if (shape === 'model')
        return modelOf(material).category;
    if (shape === 'door' || shape === 'window' || shape === 'fence')
        return 'openings';
    if (shape === 'panel' || material === 'paint' || material === 'lamp')
        return 'decor';
    return shape === 'cube' || shape === 'pillar' ? 'basic' : 'geometry';
}

export const BLOCKS = Object.keys(variants).flatMap((shape) => variants[shape].map((material) => ({
    id: `${shape}_${material}`,
    shape,
    material,
    category: categoryOf(shape, material),
    // Surfaces are decoration on a face; they never block movement.
    solid: shape !== 'panel',
})));

const byId = new Map(BLOCKS.map((b) => [b.id, b]));

export function getBlock(id) {
    const def = byId.get(id);
    if (!def)
        throw new Error(`Unknown block: ${id}`);
    return def;
}
