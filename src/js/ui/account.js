// The optional account: sign-in through MS, then sync between devices. The game never waits for it.
// createAccount() runs at boot; render() fills the card in Settings (nothing is shown where sign-in is off).
import { t } from '../i18n.js';
import { SYNCED, cleanRecord, syncId } from '../domain/sync-records.js';
import { createSync } from '../foundation/sync.js';
import * as account from '../foundation/account.js';

const SYNC_DELAY = 3000;
const SYNC_EVERY = 60000;
const AUTH_ERRORS = ['state', 'failed', 'unavailable', 'expired', 'denied'];

/**
 * @param {import('../repositories/world-repository.js').WorldRepository} repo
 * @param {{ lang: () => string, beforeLeave: () => Promise<unknown>, onNotice: (error: boolean) => void }} hooks
 */
export function createAccount(repo, { lang, beforeLeave, onNotice }) {
    const sync = createSync({ store: repo.storage(), api: account.api, stores: SYNCED, clean: cleanRecord, idOf: syncId });
    const state = { enabled: false, user: null, offline: false, pending: 0, lastSync: 0, notice: null };
    let view = () => { };
    let timer = 0;

    const say = (key, error = false, n) => {
        state.notice = { key, error, n };
        if (error)
            onNotice(true);
        redraw();
    };
    const redraw = () => view();
    async function refresh() {
        state.pending = await sync.pending();
        state.lastSync = (await sync.meta()).at;
        redraw();
    }

    async function run(manual = false) {
        if (!state.user)
            return;
        try {
            const result = await sync.sync();
            state.offline = false;
            if (result?.rejected.length)
                say('sync.limit', true, result.rejected.length);
            else if (manual)
                say('sync.done');
        }
        catch (e) {
            state.offline = e.status === 0;
            if (e.status === 401) {
                state.user = null;
                await sync.release();
                say('account.error.expired', true);
            }
            else if (manual) {
                say(state.offline ? 'account.offline' : 'sync.failed', true);
            }
            if (e.status !== 0 && e.status !== 401)
                console.warn('sync failed:', e.code);
        }
        await refresh();
    }

    const actions = {
        now: () => run(true),
        async login() {
            await beforeLeave();
            account.login();
        },
        async logout() {
            // A failed last sync is not fatal: pending() below still warns about unsent changes.
            await sync.sync().catch((error) => console.warn("[sync] final sync before logout failed", error));
            const pending = await sync.pending();
            if (pending && !confirm(t(lang(), 'account.logoutPending', pending)))
                return;
            try {
                await account.logout();
            }
            catch (e) {
                if (e.status === 0)
                    return say('account.offline', true);
            }
            await sync.release();
            state.user = null;
            say('account.signedOut');
            await refresh();
        },
    };

    repo.onSyncedChange(() => {
        if (!state.user)
            return;
        clearTimeout(timer);
        timer = setTimeout(run, SYNC_DELAY);
    });
    addEventListener('online', () => run());
    setInterval(() => {
        if (!document.hidden)
            run();
    }, SYNC_EVERY);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden)
            run();
    });

    const ready = (async () => {
        const back = account.takeReturn();
        try {
            Object.assign(state, await account.status(), { offline: false });
        }
        catch {
            state.offline = Boolean((await sync.meta()).owner);
            return;
        }
        if (state.user) {
            if (await sync.adopt(String(state.user.id)) === 'replaced')
                say('account.replaced');
            await run();
        }
        else if ((await sync.meta()).cursor !== null) {
            await sync.release();   // the session ended elsewhere: stay local
        }
        if (back === 'signed_in')
            say('account.signedIn');
        else if (back)
            say(`account.error.${AUTH_ERRORS.includes(back) ? back : 'failed'}`, true);
        await refresh();
    })().catch((e) => console.warn(e));

    return {
        ready,
        /** Fills the Settings card. Names come from MS: they are set as text, never as HTML. */
        render(root) {
            const draw = () => {
                root.replaceChildren();
                root.hidden = !state.enabled && !state.offline;
                if (root.hidden)
                    return;
                const l = lang();
                const line = (text, className = 'sub') => {
                    const p = Object.assign(document.createElement('p'), { textContent: text, className });
                    root.append(p);
                };
                const button = (label, onClick, className = '') => {
                    const b = Object.assign(document.createElement('button'), { textContent: t(l, label), className });
                    b.addEventListener('click', () => void onClick());
                    root.append(b);
                };
                const title = document.createElement('h3');
                title.textContent = t(l, 'account');
                root.append(title);
                if (!state.user) {
                    line(t(l, 'account.hint'));
                    if (state.offline)
                        line(t(l, 'account.offline'));
                    else
                        button('account.login', actions.login, 'primary');
                }
                else {
                    line(t(l, 'account.as', state.user.name), '');
                    line(t(l, 'account.plan', state.user.plan));
                    line(state.lastSync ? t(l, 'account.lastSync', new Date(state.lastSync).toLocaleString(l)) : t(l, 'account.never'));
                    if (state.pending > 0)
                        line(t(l, 'account.pending', state.pending));
                    if (state.offline)
                        line(t(l, 'account.offline'));
                    button('account.syncNow', actions.now);
                    button('account.logout', actions.logout);
                }
                if (state.notice)
                    line(t(l, state.notice.key, state.notice.n), state.notice.error ? 'error' : 'sub');
            };
            view = draw;
            draw();
        },
    };
}
