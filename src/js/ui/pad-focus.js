
/** Moves focus between the controls of the open panel, so a TV needs no mouse. */
export function createPadFocus(panel) {
    let current = null;
    const items = () => [...(panel()?.querySelectorAll('button, select, input') ?? [])]
        .filter((e) => e.offsetParent !== null && e.type !== 'file');

    const set = (next) => {
        current?.classList.remove('pad-focus');
        current = next ?? null;
        current?.classList.add('pad-focus');
        current?.focus({ preventScroll: true });
        current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    const active = () => (current && items().includes(current) ? current : null);
    const changed = (field) => {
        field.dispatchEvent(new Event('input', { bubbles: true }));
    };

    return {
        clear: () => set(),
        move(direction) {
            const from = active();
            if (!from)
                return set(items()[0]);
            const horizontal = direction === 'left' || direction === 'right';
            const sign = direction === 'left' || direction === 'up' ? -1 : 1;
            if (horizontal && from instanceof HTMLInputElement && from.type === 'range') {
                if (sign > 0)
                    from.stepUp();
                else
                    from.stepDown();
                changed(from);
                return;
            }
            // Nearest control lying in that direction, preferring the same row or column.
            const centre = (e) => {
                const r = e.getBoundingClientRect();
                return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            };
            const a = centre(from);
            let best;
            let score = Infinity;
            for (const item of items()) {
                const b = centre(item);
                const along = (horizontal ? b.x - a.x : b.y - a.y) * sign;
                const across = Math.abs(horizontal ? b.y - a.y : b.x - a.x);
                if (item === from || along < 4)
                    continue;
                if (along + across * 3 < score) {
                    score = along + across * 3;
                    best = item;
                }
            }
            if (best)
                set(best);
        },
        confirm() {
            const target = active();
            if (!target)
                return set(items()[0]);
            if (target instanceof HTMLSelectElement) {
                target.selectedIndex = (target.selectedIndex + 1) % target.options.length;
                changed(target);
            }
            else
                target.click();
            // Panels redraw themselves; keep a highlight on screen.
            setTimeout(() => active() ?? set(items()[0]), 150);
        },
    };
}
