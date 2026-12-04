import { dragGain } from '../engine/player/input.js';
import { icon } from './icons.js';
import { t } from '../i18n.js';

const button = (action, icon, label, lang, extra = '') => `<button class="pad ${extra}" data-action="${action}" aria-label="${t(lang, label)}" title="${t(lang, label)}">${icon}</button>`;

/** On-screen joystick, action buttons and the context bar for the editing tools. */
export function createTouchControls(root, canvas, input, act, isPlaying) {
    let state;
    /** How much of the HUD touch screens show: all, essentials, walking only. */
    let level = 0;
    let sizing = false;
    let signature = '';
    let stickPointer = null;
    let lookPointer = null;
    let lookScale = 1;

    const draw = () => {
        const { lang, mode, selection, visible, buttons, size } = state;
        const big = size.width > 1 || size.height > 1;
        const stepper = (label, value, less, more) => `<span class="stepper">${t(lang, label)}<button data-action="${less}">−</button><b>${value}</b><button data-action="${more}">+</button></span>`;
        document.body.classList.toggle('hud-mini', visible && level === 1);
        document.body.classList.toggle('hud-clean', visible && level === 2);
        const keep = [[], ['joystick', 'jump', 'build'], ['joystick']];
        const on = (g) => visible && buttons[g] && (level === 0 || keep[level].includes(g));
        const editing = mode !== 'build';
        stickPointer = null;
        input.stick = { x: 0, y: 0 };
        root.innerHTML = `
      <div class="top">
        ${button('car', icon('car'), 'car', lang)}${button('menu', icon('menu'), 'pause', lang)}${button('settings', icon('settings'), 'settings', lang)}
        ${visible ? button('hud', icon('hud'), 'hudSize', lang, level ? 'lit' : '') : ''}
        ${visible && level < 2 ? button('sizing', icon('sizing'), 'buildSize', lang, sizing || big ? 'lit' : '') : ''}
        ${on('history') ? button('undo', icon('undo'), 'undo', lang) + button('redo', icon('redo'), 'redo', lang) : ''}
        ${on('edit') ? button('select', icon('select'), 'select', lang, editing ? 'lit' : '') + button('pick', icon('pick'), 'pick', lang) : ''}
      </div>
      <div class="context">
        ${!editing && sizing && visible && level < 2 ? `${stepper('width', size.width, 'narrower', 'wider')}
          ${stepper('height', size.height, 'lower', 'higher')}
          <button data-action="oneBlock">1×1</button>`
            : !editing && big ? `<span>▦ ${t(lang, 'width')} ${size.width} × ${t(lang, 'height')} ${size.height}</span>` : ''}
        ${selection ? `<button data-action="copy">${t(lang, 'copy')}</button>
          <button data-action="move">${t(lang, 'moveGroup')}</button>
          <button data-action="delete">${t(lang, 'delete')}</button>` : ''}
        ${editing ? `<span>${t(lang, mode === 'paste' ? 'hintPaste' : selection ? 'hintSelected' : 'hintSelect')}</span>
          <button data-action="cancel">${t(lang, 'cancel')}</button>` : ''}
      </div>
      ${on('joystick') ? '<div class="stick"><i></i></div>' : ''}
      <div class="actions">
        ${on('run') ? button('run', icon('run'), 'run', lang, input.touchRun ? 'lit' : '') : ''}
        ${on('interact') ? button('interact', icon('interact'), 'interact', lang) + button('paint', icon('paint'), 'paintAction', lang) : ''}
        ${on('rotate') ? button('rotate', icon('rotate'), 'rotate', lang) : ''}
        ${on('build') ? button('secondary', icon('remove'), 'removeBlock', lang) + button('primary', icon('place'), 'place', lang, 'big') : ''}
        ${on('jump') ? button('jump', icon('jump'), 'jump', lang, 'big') : ''}
      </div>`;
        if (!on('run'))
            input.touchRun = false;
    };

    root.addEventListener('pointerdown', (e) => {
        const target = e.target;
        const stick = target.closest('.stick');
        const pressed = target.closest('[data-action]');
        if (!stick && !pressed)
            return;
        e.preventDefault(); // Keeps focus off buttons, so Space stays a jump.
        if (stick) {
            stickPointer = e.pointerId;
            stick.setPointerCapture(e.pointerId);
            return moveStick(e, stick);
        }
        const name = pressed.dataset.action;
        if (name === 'hud' || name === 'sizing') {
            if (name === 'hud')
                level = (level + 1) % 3;
            else
                sizing = !sizing;
            draw();
        }
        else if (name === 'jump')
            input.jump();
        else if (name === 'run') {
            input.touchRun = !input.touchRun;
            pressed.classList.toggle('lit', input.touchRun);
        }
        else
            act(name);
    });

    function moveStick(e, stick) {
        const box = stick.getBoundingClientRect();
        const radius = box.width / 2;
        let x = (e.clientX - box.left - radius) / radius;
        let y = (e.clientY - box.top - radius) / radius;
        const length = Math.hypot(x, y);
        if (length > 1) {
            x /= length;
            y /= length;
        }
        input.stick = { x, y: -y };
        stick.querySelector('i').style.transform = `translate(${x * radius * 0.6}px, ${y * radius * 0.6}px)`;
    }

    root.addEventListener('pointermove', (e) => {
        const stick = e.target.closest('.stick');
        if (stick && e.pointerId === stickPointer)
            moveStick(e, stick);
    });
    const release = (e) => {
        if (e.pointerId !== stickPointer)
            return;
        stickPointer = null;
        input.stick = { x: 0, y: 0 };
        root.querySelector('.stick i')?.style.removeProperty('transform');
    };
    root.addEventListener('pointerup', release);
    root.addEventListener('pointercancel', release);

    // Dragging the scene looks around when the pointer is not locked.
    canvas.addEventListener('pointerdown', (e) => {
        if (!isPlaying() || document.pointerLockElement || lookPointer)
            return;
        lookPointer = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
        canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!lookPointer || e.pointerId !== lookPointer.id)
            return;
        const dx = e.clientX - lookPointer.x;
        const dy = e.clientY - lookPointer.y;
        // A mouse dragging (TV browsers) keeps a steady gain.
        const gain = e.pointerType === 'mouse' ? 1
            : dragGain(Math.hypot(dx, dy) / Math.max(8, e.timeStamp - lookPointer.time));
        input.look(dx * lookScale * gain, dy * lookScale * gain);
        lookPointer = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
    });
    const endLook = (e) => {
        if (e.pointerId === lookPointer?.id)
            lookPointer = null;
    };
    canvas.addEventListener('pointerup', endLook);
    canvas.addEventListener('pointercancel', endLook);

    return {
        /** Redraws only when something visible changed. */
        update(next) {
            const key = JSON.stringify(next);
            if (key === signature)
                return;
            signature = key;
            state = next;
            draw();
        },
        /** Touch drags are shorter than mouse travel, hence the base factor. */
        setLookSpeed(speed) {
            lookScale = 2.2 * speed;
        },
    };
}
