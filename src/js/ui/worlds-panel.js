import { ImportError, MAX_FILE_BYTES, parseWorld } from '../domain/world-format.js';
import { t } from '../i18n.js';

const el = (tag, text = '', className = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
};

function download(name, json) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    link.download = `${name.replace(/[\\/:*?"<>|]+/g, '_')}.joudcraft.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** World list and import. Built with DOM nodes so names are never parsed as HTML. */
export function createWorldsPanel(root, session, lang, onOpened, onClose, onChanged) {
    const picker = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    const card = el('div', '', 'panel worlds');
    root.append(card);
    let message = null;
    let pending = null;
    let editing = null;

    const button = (label, action, className = '') => {
        const node = el('button', t(lang(), label), className);
        node.addEventListener('click', () => void run(action));
        return node;
    };

    /** Runs an action, reports failures and redraws. */
    async function run(action) {
        message = null;
        try {
            await action();
        }
        catch (error) {
            console.warn(error);
            message = error instanceof ImportError ? error.reason : 'failed';
        }
        onChanged();
        await draw();
    }

    async function draw() {
        if (root.hidden)
            return;
        const store = session();
        const worlds = store ? await store.list() : [];
        const title = el('h2', t(lang(), 'myWorlds'));
        const alert = el('p', message ? t(lang(), message) : store ? '' : t(lang(), 'noStorage'), 'error');
        alert.setAttribute('role', 'alert');
        const nodes = [title, alert];

        if (pending && store) {
            const { text, name, count } = pending;
            const box = el('div', '', 'confirm');
            box.append(el('strong', name), el('p', `${t(lang(), 'blocksCount')}: ${count}`), button('confirmImport', async () => {
                await store.import(text);
                pending = null;
                onOpened();
            }, 'primary'), button('cancel', () => (pending = null)));
            nodes.push(box);
        }

        const list = el('ul');
        for (const world of worlds) {
            const row = el('li');
            const actions = el('div', '', 'strip');
            const isCurrent = world.id === store.current?.id;
            row.className = isCurrent ? 'current' : '';
            const when = new Date(world.updatedAt).toLocaleString(lang(), { dateStyle: 'medium', timeStyle: 'short' });
            row.append(el('strong', world.name), el('small', `${when}${isCurrent ? ` · ${t(lang(), 'current')}` : ''}`));

            if (editing?.id === world.id && editing.mode === 'rename') {
                const field = el('input');
                field.value = world.name;
                field.maxLength = 60;
                actions.append(field, button('save', async () => {
                    await store.rename(world.id, field.value);
                    editing = null;
                }), button('cancel', () => (editing = null)));
            }
            else if (editing?.id === world.id) {
                actions.append(button('confirmDelete', async () => {
                    await store.delete(world.id);
                    editing = null;
                }, 'danger'), button('cancel', () => (editing = null)));
            }
            else {
                actions.append(button('open', async () => {
                    if (!isCurrent)
                        await store.open(world.id);
                    onOpened();
                }), button('rename', () => (editing = { id: world.id, mode: 'rename' })), button('export', async () => {
                    const file = await store.export(world.id);
                    download(file.name, file.json);
                }), button('delete', () => (editing = { id: world.id, mode: 'delete' }), 'danger'));
            }
            row.append(actions);
            list.append(row);
        }
        nodes.push(worlds.length ? list : el('p', t(lang(), 'empty')));

        const footer = el('div', '', 'strip');
        if (store)
            footer.append(button('importWorld', () => picker.click()));
        footer.append(button('close', onClose));
        nodes.push(footer);
        card.replaceChildren(...nodes);
    }

    picker.addEventListener('change', () => void run(async () => {
        const file = picker.files?.[0];
        picker.value = '';
        if (!file)
            return;
        if (file.size > MAX_FILE_BYTES)
            throw new ImportError('tooLarge');
        const text = await file.text();
        const { name, blocks } = parseWorld(text);
        pending = { text, name, count: blocks.length };
    }));

    return {
        setOpen(open) {
            root.hidden = !open;
            if (!open) {
                pending = editing = message = null;
                return;
            }
            void draw();
        },
        chooseFile: () => picker.click(),
        run,
    };
}
