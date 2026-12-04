
export function platformBounds(size) {
    const half = size / 2;
    return { minX: -half, maxX: half, minZ: -half, maxZ: half };
}
