import { icon, LOGO } from './icons.js';
import { t } from '../i18n.js';

/** Title screen shown once per launch, before the menu. */
export function createWelcome(root, onStart) {
    let lang = 'ar';
    let blocks = [];

    const draw = () => {
        root.innerHTML = `
      <div class="blocks" aria-hidden="true">${blocks.map((src) => `<img src="${src}" alt="">`).join('')}</div>
      <h1>${LOGO}<bdi>${t(lang, 'title')}</bdi></h1>
      <p>${t(lang, 'tagline')}</p>
      <button data-start>${icon('play')}${t(lang, 'play')}</button>`;
    };

    root.addEventListener('click', (e) => {
        if (e.target.closest('[data-start]'))
            onStart();
    });

    return {
        setLang(next) {
            lang = next;
            draw();
        },
        setBlocks(images) {
            blocks = images;
            draw();
        },
        hide() {
            root.hidden = true;
        },
    };
}
