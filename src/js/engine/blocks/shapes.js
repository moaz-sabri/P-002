
const RAMP_STEPS = 8;
const PLATE = 0.04;

export const DOOR_OPEN = 1;
export const DOOR_TOP = 2;

// Rotation 0 rises towards -Z, i.e. away from a player looking along -Z.
export const SHAPE_BOXES = {
    cube: [[0, 0, 0, 1, 1, 1]],
    slab: [[0, 0, 0, 1, 0.5, 1]],
    stair: [[0, 0, 0, 1, 0.5, 1], [0, 0.5, 0, 1, 1, 0.5]],
    // The slope collides as thin steps, which the step-up logic walks smoothly.
    ramp: Array.from({ length: RAMP_STEPS }, (_, i) => [0, 0, 0, 1, (i + 1) / RAMP_STEPS, 1 - i / RAMP_STEPS]),
    pillar: [[0.25, 0, 0.25, 0.75, 1, 0.75]],
    door: [[0, 0, 0.84, 1, 1, 1]],
    doorOpen: [[0, 0, 0, 0.16, 1, 1]],
    window: [[0, 0, 0.44, 1, 1, 0.56]],
    fence: [[0.4, 0, 0.4, 0.6, 1, 0.6], [0, 0.3, 0.45, 1, 0.45, 0.55], [0, 0.7, 0.45, 1, 0.85, 0.55]],
    // Models stand in one cell; the collision box is the same for all of them.
    model: [[0.15, 0, 0.15, 0.85, 1, 0.85]],
    // Drawn lying on the floor; other faces rotate it.
    panel: [[0, 0, 0, 1, PLATE, 1]],
};

const PANEL_BOXES = [
    [0, 0, 0, 1, PLATE, 1], [0, 1 - PLATE, 0, 1, 1, 1],
    [0, 0, 0, 1, 1, PLATE], [0, 0, 0, PLATE, 1, 1],
    [0, 0, 1 - PLATE, 1, 1, 1], [1 - PLATE, 0, 0, 1, 1, 1],
];

/** Rotates a box around the cell's vertical axis, matching a +90° turn per step. */
export function rotateBox(box, rotation) {
    let [x0, y0, z0, x1, y1, z1] = box;
    for (let i = 0; i < rotation; i++)
        [x0, z0, x1, z1] = [z0, 1 - x1, z1, 1 - x0];
    return [x0, y0, z0, x1, y1, z1];
}

export const rotateFace = (face) => (face < 2 ? face : (2 + ((face - 1) % 4)));

export const geometryKey = (shape, state = 0) => shape === 'door' && state & DOOR_OPEN ? 'doorOpen' : shape;

/** Boxes of a block inside its cell, after orientation. */
export function localBoxes(shape, { rotation, face = 0, state = 0 }) {
    if (shape === 'panel')
        return [PANEL_BOXES[face]];
    return SHAPE_BOXES[geometryKey(shape, state)].map((box) => rotateBox(box, rotation));
}
