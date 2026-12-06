import catalog from '../../../../public/assets/models/catalog.json' with { type: 'json' };

/** Models listed in public/assets/models/catalog.json; each one becomes a `model_<id>` block. */
export const MODELS = catalog.models;
export const MODEL_CATEGORIES = catalog.categories.map((c) => c.id);

const byId = new Map(MODELS.map((m) => [m.id, m]));

export const modelOf = (id) => byId.get(id);
