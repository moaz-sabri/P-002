
const DEBOUNCE_MS = 1000;
const MAX_WAIT_MS = 5000;

/** Groups rapid edits into one write and retries what failed. */
export class AutoSave {
    write;
    onState;
    state = 'saved';
    savedAt = null;
    changed = new Set();
    dirty = false;
    timer;
    since = 0;
    running = Promise.resolve(true);

    constructor(write, onState = () => { }) {
        this.write = write;
        this.onState = onState;
    }

    /** Call after a change; without a chunk only the world metadata is dirty. */
    mark(chunk) {
        if (chunk)
            this.changed.add(chunk);
        if (!this.dirty)
            this.since = Date.now();
        this.dirty = true;
        this.set('pending');
        clearTimeout(this.timer);
        // Continuous building must not postpone saving forever.
        const wait = Math.max(0, Math.min(DEBOUNCE_MS, this.since + MAX_WAIT_MS - Date.now()));
        this.timer = setTimeout(() => void this.flush(), wait);
    }

    /** Writes now. Resolves to false when the data could not be stored. */
    flush() {
        clearTimeout(this.timer);
        this.running = this.running.then(() => this.run());
        return this.running;
    }

    reset() {
        clearTimeout(this.timer);
        this.changed.clear();
        this.dirty = false;
        this.savedAt = null;
        this.set('saved');
    }

    async run() {
        if (!this.dirty)
            return true;
        const chunks = this.changed;
        this.changed = new Set();
        this.dirty = false;
        this.set('saving');
        try {
            await this.write(chunks);
            this.savedAt = Date.now();
            this.set(this.dirty ? 'pending' : 'saved');
            return true;
        }
        catch (error) {
            console.error('Autosave failed', error);
            chunks.forEach((c) => this.changed.add(c));
            this.dirty = true;
            this.set(error?.name === 'QuotaExceededError' ? 'full' : 'error');
            return false;
        }
    }

    set(state) {
        this.state = state;
        this.onState();
    }
}
