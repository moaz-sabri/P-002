import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, } from 'three';
import { CAR_COLORS } from '../vehicle/options.js';

/** Cabin and extras per shape; -z is the front. */
const SHAPES = {
    sport: { cabin: [1.2, 0.34, 0.9, 0, 0.86, 0.2], roof: [1.14, 0.08, 0.66, 0, 1.07, 0.24], extras: [[1.4, 0.07, 0.24, 0, 0.88, 1.12], [0.1, 0.18, 0.1, -0.55, 0.76, 1.12], [0.1, 0.18, 0.1, 0.55, 0.76, 1.12]] },
    jeep: { cabin: [1.3, 0.46, 1.35, 0, 0.92, 0.38], roof: [1.36, 0.1, 1.4, 0, 1.2, 0.38], extras: [[1, 0.08, 0.9, 0, 1.29, 0.38]] },
    pickup: { cabin: [1.28, 0.46, 0.72, 0, 0.92, -0.12], roof: [1.32, 0.1, 0.76, 0, 1.2, -0.12], extras: [[0.1, 0.26, 0.9, -0.65, 0.82, 0.75], [0.1, 0.26, 0.9, 0.65, 0.82, 0.75], [1.4, 0.26, 0.1, 0, 0.82, 1.18]] },
};

export function createCarView(scene) {
    const paint = new MeshStandardMaterial({ roughness: 0.35, metalness: 0.3 });
    const dark = new MeshStandardMaterial({ color: '#1b1e22', roughness: 0.8 });
    const glass = new MeshStandardMaterial({ color: '#9fd4ea', roughness: 0.1, metalness: 0.5 });
    const rim = new MeshStandardMaterial({ color: '#c9ced3', roughness: 0.3, metalness: 0.8 });
    const front = new MeshStandardMaterial({ color: '#fff6cf', emissive: '#fff0b0', emissiveIntensity: 0.9 });
    const rear = new MeshStandardMaterial({ color: '#d8362f', emissive: '#d8362f', emissiveIntensity: 0.5 });

    const root = new Group();
    root.rotation.order = 'YXZ';
    root.visible = false;
    scene.add(root);
    const body = new Group();
    const top = new Group();
    root.add(body);

    const box = (into, material, [w, h, d, x, y, z]) => {
        const mesh = new Mesh(new BoxGeometry(w, h, d), material);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        into.add(mesh);
    };
    box(body, paint, [1.4, 0.36, 2.4, 0, 0.51, 0]);
    box(body, dark, [1.44, 0.14, 2.46, 0, 0.33, 0]);
    for (const x of [-0.45, 0.45]) {
        box(body, front, [0.3, 0.12, 0.04, x, 0.55, -1.22]);
        box(body, rear, [0.3, 0.1, 0.04, x, 0.55, 1.22]);
    }
    body.add(top);

    const tyre = new CylinderGeometry(0.3, 0.3, 0.24, 18).rotateZ(Math.PI / 2);
    const hub = new CylinderGeometry(0.14, 0.14, 0.26, 10).rotateZ(Math.PI / 2);
    const wheels = [[-0.7, -0.8], [0.7, -0.8], [-0.7, 0.8], [0.7, 0.8]].map(([x, z]) => {
        const wheel = new Group();
        wheel.position.set(x, 0.3, z);
        wheel.add(new Mesh(tyre, dark), new Mesh(hub, rim));
        wheel.children[0].castShadow = true;
        root.add(wheel);
        return wheel;
    });

    let shown = '';
    return {
        setLook(style, color) {
            paint.color.set(CAR_COLORS[color] ?? CAR_COLORS[0]);
            if (style === shown)
                return;
            shown = style;
            for (const child of [...top.children]) {
                child.geometry.dispose();
                top.remove(child);
            }
            const { cabin, roof, extras } = SHAPES[style];
            box(top, glass, cabin);
            box(top, paint, roof);
            extras.forEach((part) => box(top, style === 'jeep' ? dark : paint, part));
        },
        update(car, dt) {
            root.visible = car !== null;
            if (!car)
                return;
            root.position.set(car.x, car.y, car.z);
            root.rotation.y = car.heading;
            // Only the body leans; the wheels stay on the ground.
            body.rotation.set(car.pitch, 0, car.roll);
            for (const wheel of wheels)
                wheel.rotation.x -= (car.speed * dt) / 0.3;
        },
    };
}
