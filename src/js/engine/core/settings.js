
export const BUTTON_GROUPS = ['joystick', 'jump', 'run', 'build', 'rotate', 'interact', 'edit', 'history'];

const STORE = 'p002.settings';
/** Before Foundation v2 the settings lived under this key; read once so nobody loses them. */
const LEGACY_STORE = 'joudcraft.settings';

const defaults = () => ({
    lang: 'ar',
    touch: 'auto',
    buttons: Object.fromEntries(BUTTON_GROUPS.map((g) => [g, true])),
    lookSpeed: 1,
    touchSpeed: 1,
    padSpeed: 1,
    quality: 'auto',
    showStats: false,
    night: false,
    volume: 0.7,
    ambient: true,
    carStyle: 'sport',
    carColor: 0,
});

export function loadSettings() {
    const base = defaults();
    try {
        const saved = JSON.parse(localStorage.getItem(STORE) ?? localStorage.getItem(LEGACY_STORE) ?? '{}');
        // Older settings had a single speed; keep the player's choice for every device.
        const old = saved.lookSpeed ?? base.lookSpeed;
        return { ...base, touchSpeed: old, padSpeed: old, ...saved, buttons: { ...base.buttons, ...saved.buttons } };
    }
    catch {
        return base; // Storage may be unavailable or corrupted; defaults still work.
    }
}

export function saveSettings(settings) {
    try {
        localStorage.setItem(STORE, JSON.stringify(settings));
    }
    catch (error) {
        console.warn('Settings were not saved', error);
    }
}
