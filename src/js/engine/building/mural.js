
const v = (x, y, z) => ({ x, y, z });

const OUT = {
    0: v(0, -1, 0), 1: v(0, 1, 0), 2: v(0, 0, -1), 3: v(-1, 0, 0), 4: v(0, 0, 1), 5: v(1, 0, 0),
};
const HEADING = [v(0, 0, -1), v(-1, 0, 0), v(0, 0, 1), v(1, 0, 0)];
const RIGHT = [v(1, 0, 0), v(0, 0, -1), v(-1, 0, 0), v(0, 0, 1)];

/** Picture axes as seen by someone looking at the surface. */
export function axes(face, rotation) {
    const out = OUT[face];
    if (face >= 2)
        return { out, right: RIGHT[face - 2], up: v(0, 1, 0) };
    const heading = HEADING[rotation];
    const up = face === 0 ? heading : v(-heading.x || 0, 0, -heading.z || 0);
    return { out, right: RIGHT[rotation], up };
}

const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const key = ({ x, y, z }) => `${x},${y},${z}`;

/** Wall pictures are always upright, so their rotation does not split them. */
const style = (b) => `${b.image}|${b.face}|${b.face < 2 ? b.rotation : 0}`;

/** Groups touching surfaces with the same picture into one picture spanning them all. */
export function findMurals(pictures) {
    const seen = new Set();
    const murals = [];
    for (const start of pictures.values()) {
        if (seen.has(start))
            continue;
        seen.add(start);
        const rotation = (start.face < 2 ? start.rotation : 0);
        const { right, up } = axes(start.face, rotation);
        const group = [start];
        for (let i = 0; i < group.length; i++) {
            const at = group[i];
            for (const [step, sign] of [[right, 1], [right, -1], [up, 1], [up, -1]]) {
                const next = pictures.get(key({ x: at.x + step.x * sign, y: at.y + step.y * sign, z: at.z + step.z * sign }));
                if (next && !seen.has(next) && style(next) === style(start)) {
                    seen.add(next);
                    group.push(next);
                }
            }
        }
        const us = group.map((b) => dot(b, right));
        const vs = group.map((b) => dot(b, up));
        const minU = us.reduce((a, b) => Math.min(a, b));
        const minV = vs.reduce((a, b) => Math.min(a, b));
        murals.push({
            image: start.image,
            face: start.face,
            rotation,
            width: us.reduce((a, b) => Math.max(a, b)) - minU + 1,
            height: vs.reduce((a, b) => Math.max(a, b)) - minV + 1,
            tiles: group.map((block, i) => ({ block, u: us[i] - minU, v: vs[i] - minV })),
        });
    }
    return murals;
}
