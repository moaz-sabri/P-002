import { icon, LOGO } from './icons.js';
import { t } from '../i18n.js';

export function createMenu(root, onPlay, onSettings, onAction) {
    let lang = 'ar';
    let started = false;
    let error = null;
    let world = null;
    let status = '';
    let about = false;
    let installable = false;
    let updatable = false;

    // Entries that are not translation keys are shown as written.
    const controls = [
        [{ text: 'WASD' }, 'move'], ['mouse', 'look'], [{ text: 'Space' }, 'jump'], [{ text: 'Shift' }, 'run'], ['climbKeys', 'climb'],
        ['leftClick', 'place'], ['rightClick', 'removeBlock'], ['middleClick', 'pick'], [{ text: 'R' }, 'rotate'], [{ text: '[ ]  - =' }, 'sizeKeys'], [{ text: 'F' }, 'interact'], [{ text: 'G' }, 'carKeys'], [{ text: 'P' }, 'paintAction'],
        ['wheel', 'quick'], [{ text: 'E' }, 'library'], [{ text: 'V' }, 'select'], [{ text: 'C / M / X' }, 'groupKeys'],
        [{ text: 'Z / Y' }, 'undoRedo'], [{ text: 'Esc' }, 'pause'],
    ];

    const draw = () => {
        root.innerHTML = `
      <div class="panel main-menu">
        <h1>${LOGO}<bdi>${t(lang, 'title')}</bdi></h1>
        <p class="sub"></p>
        <button class="primary" data-action="play">${icon('play')}${t(lang, started ? 'resume' : world === null ? 'start' : 'continue')}</button>
        <div class="menu-grid">${[['new', 'newWorld'], ['worlds', 'myWorlds'], ['import', 'importWorld'],
            ['settings', 'settings'], ['about', 'about'],
            ...(installable ? [['install', 'install']] : []),
            ...(updatable ? [['update', 'update']] : [])].map(([action, label]) => `<button data-action="${action}">${icon(action)}<span>${t(lang, label)}</span></button>`).join('')}</div>
        ${about ? `<p class="about">${t(lang, 'aboutText')} ${t(lang, 'installHelp')}<br><b>${t(lang, 'gamepad')}:</b> ${t(lang, 'gamepadHelp')} <bdi>v${__APP_VERSION__}</bdi></p>` : ''}
        <p class="status">${status}</p>
        <dl>${controls.map(([key, label]) => `<div><dt><kbd>${'text' in Object(key) ? key.text : t(lang, key)}</kbd></dt><dd>${t(lang, label)}</dd></div>`).join('')}</dl>
        <p class="error" role="alert">${error ? t(lang, error) : ''}</p>
      </div>`;
        // World names come from users and imported files: never inject them as HTML.
        root.querySelector('.sub').textContent = world ?? '';
    };

    root.addEventListener('click', (e) => {
        const action = e.target.dataset.action;
        if (action === 'play')
            onPlay();
        if (action === 'settings')
            onSettings();
        if (action === 'new' || action === 'worlds' || action === 'import'
            || action === 'install' || action === 'update')
            onAction(action);
        if (action === 'about') {
            about = !about;
            draw();
        }
    });
    draw();

    return {
        setPwa(canInstall, canUpdate) {
            installable = canInstall;
            updatable = canUpdate;
            draw();
        },
        setWorld(name) {
            if (name !== world)
                started = false;
            world = name;
            draw();
        },
        setStatus(text) {
            status = text;
            const line = root.querySelector('.status');
            if (line)
                line.textContent = text;
        },
        setVisible(visible) {
            started ||= !visible;
            error = null;
            root.hidden = !visible;
            draw();
        },
        setLang(next) {
            lang = next;
            document.documentElement.lang = lang;
            document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
            draw();
        },
        showError(key) {
            error = key;
            draw();
        },
    };
}
