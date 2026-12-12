// Offline support through the Foundation module. Reports when installing or updating is possible;
// the menu shows the buttons. An update is applied at once only when canAutoUpdate() allows it
// (title screen or menu) — never in the middle of building.
import { registerPwa } from '../foundation/pwa.js';

export function setupPwa(onChange, canAutoUpdate = () => false) {
    let waiting = false;
    let apply = null;
    const pwa = registerPwa({
        onUpdate: (update) => {
            waiting = true;
            apply = update;
            if (canAutoUpdate()) update();
            else onChange();
        },
    });
    pwa.onInstallable(() => onChange());
    // Browsers look for a new version only on navigation; installed apps stay open for days.
    pwa.ready.then((registration) => {
        if (!registration) return;
        const check = () => {
            if (!document.hidden && navigator.onLine) registration.update().catch(() => {}); // offline or server busy: the next check retries
        };
        document.addEventListener('visibilitychange', check);
        window.setInterval(check, 15 * 60 * 1000);
    });
    return {
        canInstall: () => pwa.canInstall(),
        canUpdate: () => waiting,
        install: () => pwa.install().then(() => onChange()),
        update: () => apply?.(),
    };
}
