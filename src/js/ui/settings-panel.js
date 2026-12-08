import { BUTTON_GROUPS } from '../engine/core/settings.js';
import { t } from '../i18n.js';

const labels = {
    joystick: 'joystick', jump: 'jump', run: 'run', build: 'buildButtons',
    rotate: 'rotate', edit: 'editButtons', history: 'historyButtons', interact: 'interact',
};

const SPEEDS = [
    ['lookSpeed', 'mouse'], ['touchSpeed', 'touch'], ['padSpeed', 'gamepad'],
];

/** renderAccount(container) fills the optional account card (see ui/account.js). */
export function createSettingsPanel(root, settings, onChange, onClose, renderAccount = () => { }) {
    const draw = () => {
        const { lang } = settings;
        root.innerHTML = `
      <div class="panel settings">
        <h2>${t(lang, 'settings')}</h2>
        <label>${t(lang, 'touchButtons')}
          <select name="touch">${['auto', 'on', 'off'].map((v) => `<option value="${v}"${v === settings.touch ? ' selected' : ''}>${t(lang, v)}</option>`).join('')}</select>
        </label>
        <fieldset><legend>${t(lang, 'shownButtons')}</legend>${BUTTON_GROUPS.map((g) => `<label>${t(lang, labels[g])}<input type="checkbox" name="${g}"${settings.buttons[g] ? ' checked' : ''}></label>`).join('')}
        </fieldset>
        <fieldset><legend>${t(lang, 'lookSpeed')}</legend>${SPEEDS.map(([name, label]) => `<label class="slider">${t(lang, label)}<input type="range" name="${name}" min="0.2" max="3" step="0.1" value="${settings[name]}"><output>${settings[name].toFixed(1)}×</output></label>`).join('')}
        </fieldset>
        <label class="slider">${t(lang, 'volume')}<input type="range" name="volume" min="0" max="1" step="0.1" value="${settings.volume}"><output>${Math.round(settings.volume * 100)}%</output></label>
        <label>${t(lang, 'ambient')}<input type="checkbox" name="ambient"${settings.ambient ? ' checked' : ''}></label>
        <label>${t(lang, 'quality')}
          <select name="quality">${['auto', 'high', 'low'].map((v) => `<option value="${v}"${v === settings.quality ? ' selected' : ''}>${t(lang, v)}</option>`).join('')}</select>
        </label>
        <label>${t(lang, 'night')}<input type="checkbox" name="night"${settings.night ? ' checked' : ''}></label>
        <label>${t(lang, 'showStats')}<input type="checkbox" name="showStats"${settings.showStats ? ' checked' : ''}></label>
        <label>${t(lang, 'language')}
          <select name="lang">
            <option value="ar"${lang === 'ar' ? ' selected' : ''}>العربية</option>
            <option value="en"${lang === 'en' ? ' selected' : ''}>English</option>
          </select>
        </label>
        <div class="account" hidden></div>
        <button class="primary" data-close>${t(lang, 'close')}</button>
      </div>`;
        renderAccount(root.querySelector('.account'));
    };

    root.addEventListener('input', (e) => {
        const field = e.target;
        if (field.name === 'touch')
            settings.touch = field.value;
        else if (field.name === 'lang')
            settings.lang = field.value;
        else if (field.name === 'lookSpeed' || field.name === 'touchSpeed' || field.name === 'padSpeed') {
            settings[field.name] = Number(field.value);
            field.nextElementSibling.textContent = `${Number(field.value).toFixed(1)}×`;
        }
        else if (field.name === 'quality')
            settings.quality = field.value;
        else if (field.name === 'volume') {
            settings.volume = Number(field.value);
            field.nextElementSibling.textContent = `${Math.round(settings.volume * 100)}%`;
        }
        else if (field.name === 'ambient')
            settings.ambient = field.checked;
        else if (field.name === 'night')
            settings.night = field.checked;
        else if (field.name === 'showStats')
            settings.showStats = field.checked;
        else
            settings.buttons[field.name] = field.checked;
        onChange();
        if (field.name === 'lang')
            draw();
    });
    root.addEventListener('click', (e) => {
        if (e.target.hasAttribute('data-close'))
            onClose();
    });

    return {
        setOpen(open) {
            root.hidden = !open;
            if (open)
                draw();
        },
    };
}
