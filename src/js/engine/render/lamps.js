import { PointLight } from 'three';

const POOL = 8;

/**
 * A fixed pool of lights follows the lamps nearest to the player, so the cost
 * stays flat however many lamps are built.
 */
export function createLamps(scene, world) {
    const lights = Array.from({ length: POOL }, () => {
        const light = new PointLight('#ffcf8a', 0, 11, 1.6);
        scene.add(light);
        return light;
    });
    let wait = 0;

    return {
        update(dt, from, changed) {
            wait -= dt;
            if (wait > 0 && !changed)
                return;
            wait = 0.25;
            const distance = (b) => (b.x - from.x) ** 2 + (b.y - from.y) ** 2 + (b.z - from.z) ** 2;
            const nearest = [...world.lamps.values()].sort((a, b) => distance(a) - distance(b)).slice(0, POOL);
            lights.forEach((light, i) => {
                const lamp = nearest[i];
                light.intensity = lamp ? 9 : 0;
                if (!lamp)
                    return;
                // Surfaces glow from just inside the room; cubes from their centre.
                const lift = lamp.face === 1 ? 0.3 : lamp.face === 0 ? 1.2 : 0.5;
                light.position.set(lamp.x + 0.5, lamp.y + lift, lamp.z + 0.5);
            });
        },
    };
}
