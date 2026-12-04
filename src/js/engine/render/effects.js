import { BoxGeometry, Mesh, MeshBasicMaterial } from 'three';

const DURATION = 0.18;
const MAX_ACTIVE = 24;

/** A short pop where blocks appear or disappear. */
export function createEffects(scene) {
    const box = new BoxGeometry(1, 1, 1);
    const active = [];

    return {
        add(changes) {
            for (const { at, after } of changes.slice(0, MAX_ACTIVE - active.length)) {
                const material = new MeshBasicMaterial({ color: after ? '#fff3d6' : '#6b5844', transparent: true, depthWrite: false });
                const mesh = new Mesh(box, material);
                mesh.position.set(at.x + 0.5, at.y + 0.5, at.z + 0.5);
                scene.add(mesh);
                active.push({ mesh, age: 0, placed: after !== undefined });
            }
        },
        update(dt) {
            for (let i = active.length - 1; i >= 0; i--) {
                const effect = active[i];
                effect.age += dt;
                const left = Math.max(0, 1 - effect.age / DURATION);
                effect.mesh.scale.setScalar(effect.placed ? 1.01 + 0.18 * left : left);
                effect.mesh.material.opacity = 0.45 * left;
                if (left === 0) {
                    scene.remove(effect.mesh);
                    effect.mesh.material.dispose();
                    active.splice(i, 1);
                }
            }
        },
    };
}
