
/** Largest wall one click may build, in each direction. */
export const STAMP_MAX = 8;

/** Quick sizes for a gamepad, which has a single spare button. */
export const SIZE_PRESETS = [
    { width: 1, height: 1 }, { width: 3, height: 1 }, { width: 1, height: 3 },
    { width: 3, height: 3 }, { width: 5, height: 3 },
];

export const clampSize = (n) => Math.min(STAMP_MAX, Math.max(1, Math.round(n)));

/**
 * Offsets of a wall around the aimed cell: centred sideways, growing upwards.
 * Flat surfaces (floor or ceiling) grow forward instead.
 */
export function stampOffsets({ width, height }, yaw, flat = false) {
    const quadrant = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
    // Yaw 0 looks towards -z; each quadrant turns 90 degrees to the left.
    const [fx, fz] = [[0, -1], [-1, 0], [0, 1], [1, 0]][quadrant];
    const [rx, rz] = [[1, 0], [0, -1], [-1, 0], [0, 1]][quadrant];
    const left = Math.floor((width - 1) / 2);
    const offsets = [];
    for (let up = 0; up < height; up++)
        for (let i = 0; i < width; i++) {
            const side = i - left;
            offsets.push({
                x: rx * side + (flat ? fx * up : 0),
                y: flat ? 0 : up,
                z: rz * side + (flat ? fz * up : 0),
            });
        }
    return offsets;
}
