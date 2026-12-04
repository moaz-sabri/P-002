
const DEADZONE = 0.18;
const REPEAT_FIRST = 0.4;
const REPEAT_NEXT = 0.15;

/** Radial dead zone, rescaled so movement still starts from zero. */
export function stick(x = 0, y = 0) {
    const length = Math.hypot(x, y);
    if (length < DEADZONE)
        return { x: 0, y: 0 };
    const scale = Math.min(1, (length - DEADZONE) / (1 - DEADZONE)) / length;
    return { x: x * scale, y: y * scale };
}

// Standard mapping indices: https://w3c.github.io/gamepad/#remapping
const PLAY = {
    1: 'interact', 2: 'paint', 3: 'library', 6: 'secondary', 7: 'primary',
    8: 'select', 9: 'menu', 11: 'rotate', 12: 'pick', 13: 'nextSize', 14: 'undo', 15: 'redo',
};
const SELECTION = { 1: 'delete', 2: 'copy', 3: 'move' };
const ARROWS = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

export function createGamepad(handlers, read = () => [...(navigator.getGamepads?.() ?? [])]) {
    let held = new Set();
    let repeat = 0;
    let heading = null;

    return {
        update(dt) {
            const pad = read().find((p) => p?.connected);
            if (!pad) {
                held.clear();
                handlers.move(0, 0);
                return;
            }
            const down = new Set(pad.buttons.flatMap((b, i) => (b.pressed || b.value > 0.5 ? [i] : [])));
            const pressed = [...down].filter((i) => !held.has(i));
            held = down;
            const left = stick(pad.axes[0], pad.axes[1]);
            const right = stick(pad.axes[2], pad.axes[3]);
            if (down.size || left.x || left.y || right.x || right.y)
                handlers.used();

            if (handlers.isPlaying()) {
                handlers.move(left.x, -left.y);
                // Squared response: fine aiming near the centre, fast turns at the edge.
                handlers.look(right.x * Math.abs(right.x), right.y * Math.abs(right.y), dt);
                for (const i of pressed) {
                    if (i === 0)
                        handlers.jump();
                    else if (i === 10)
                        handlers.toggleRun();
                    else if (i === 4 || i === 5)
                        handlers.slot(i === 4 ? -1 : 1);
                    else {
                        const action = (handlers.hasSelection() && SELECTION[i]) || PLAY[i];
                        if (action)
                            handlers.act(action);
                    }
                    // A press that opened a panel must not also act inside it.
                    if (!handlers.isPlaying())
                        break;
                }
                return;
            }

            handlers.move(0, 0);
            const arrow = [...down].map((i) => ARROWS[i]).find(Boolean)
                ?? (Math.abs(left.y) > 0.5 ? (left.y < 0 ? 'up' : 'down') : null)
                ?? (Math.abs(left.x) > 0.5 ? (left.x < 0 ? 'left' : 'right') : null);
            repeat -= dt;
            if (arrow && (arrow !== heading || repeat <= 0)) {
                handlers.focus(arrow);
                repeat = arrow !== heading ? REPEAT_FIRST : REPEAT_NEXT;
            }
            heading = arrow;
            if (pressed.includes(0))
                handlers.confirm();
            else if (pressed.includes(1))
                handlers.back();
            else if (pressed.includes(9))
                handlers.back();
        },
    };
}
