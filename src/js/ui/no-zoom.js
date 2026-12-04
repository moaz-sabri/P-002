/**
 * Blocks page zoom so the controls cannot be pushed off screen.
 * CSS touch-action covers most browsers; this covers iOS Safari and desktop shortcuts.
 * Zoom chosen from the browser's own menu cannot be blocked by a page.
 */
export function preventZoom() {
    const stop = (e) => e.preventDefault();
    const active = { passive: false };

    for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
        document.addEventListener(type, stop, active);
    }
    document.addEventListener('touchmove', (e) => {
        // Two fingers on the controls still work: pointer events are unaffected.
        if (e.touches.length > 1)
            e.preventDefault();
    }, active);
    window.addEventListener('wheel', (e) => {
        if (e.ctrlKey || e.metaKey)
            e.preventDefault();
    }, active);
    window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey)
            && ['Equal', 'Minus', 'Digit0', 'NumpadAdd', 'NumpadSubtract', 'Numpad0'].includes(e.code)) {
            e.preventDefault();
        }
    });
}
