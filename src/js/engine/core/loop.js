/** Fixed-timestep simulation with interpolated rendering. */
export function startLoop(step, update, render) {
    let last = performance.now();
    let pending = 0;
    const tick = (now) => {
        const frame = Math.min((now - last) / 1000, 0.25);
        last = now;
        pending += frame;
        while (pending >= step) {
            update();
            pending -= step;
        }
        render(pending / step, frame);
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}
