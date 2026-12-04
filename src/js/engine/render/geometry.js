import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHAPE_BOXES } from '../blocks/shapes.js';

/** Maps UVs from positions so textures keep one scale on partial shapes. */
function planarUv(geometry) {
    const p = geometry.getAttribute('position');
    const n = geometry.getAttribute('normal');
    const uv = [];
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) + 0.5;
        const y = p.getY(i) + 0.5;
        const z = p.getZ(i) + 0.5;
        if (Math.abs(n.getX(i)) > 0.9)
            uv.push(z, y);
        else if (Math.abs(n.getY(i)) > 0.9 || Math.abs(n.getY(i)) > Math.abs(n.getZ(i)))
            uv.push(x, z);
        else
            uv.push(x, y);
    }
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    return geometry;
}

function wedge() {
    // Corners in cell-centred space; the high edge is at -Z.
    const a = [-0.5, -0.5, 0.5], b = [0.5, -0.5, 0.5], c = [0.5, -0.5, -0.5], d = [-0.5, -0.5, -0.5];
    const e = [-0.5, 0.5, -0.5], f = [0.5, 0.5, -0.5];
    const triangles = [
        a, d, c, a, c, b, // bottom
        d, e, f, d, f, c, // back
        a, b, f, a, f, e, // slope
        a, e, d, // left
        b, c, f, // right
    ];
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(triangles.flat(), 3));
    geometry.computeVertexNormals();
    return geometry;
}

/** One geometry per shape, centred on the cell so instances can rotate around Y. */
export function shapeGeometry(shape) {
    if (shape === 'ramp')
        return planarUv(wedge());
    const parts = SHAPE_BOXES[shape].map(([x0, y0, z0, x1, y1, z1]) => new BoxGeometry(x1 - x0, y1 - y0, z1 - z0)
        .translate((x0 + x1) / 2 - 0.5, (y0 + y1) / 2 - 0.5, (z0 + z1) / 2 - 0.5));
    const merged = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    return planarUv(merged);
}
