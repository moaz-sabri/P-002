
const LIMIT = 200;

/** Every edit is a list of cell changes, so undo and redo need no special cases. */
export class History {
    world;
    done = [];
    undone = [];

    /** Notified after a new edit, not on undo or redo. */
    onRun = () => { };

    constructor(world) {
        this.world = world;
    }

    run(changes) {
        if (changes.length === 0)
            return;
        this.write(changes, 'after');
        this.done.push(changes);
        if (this.done.length > LIMIT)
            this.done.shift();
        this.undone = [];
        this.onRun(changes);
    }

    clear() {
        this.done = [];
        this.undone = [];
    }

    undo() {
        const changes = this.done.pop();
        if (!changes)
            return false;
        this.write([...changes].reverse(), 'before');
        this.undone.push(changes);
        return true;
    }

    redo() {
        const changes = this.undone.pop();
        if (!changes)
            return false;
        this.write(changes, 'after');
        this.done.push(changes);
        return true;
    }

    write(changes, side) {
        for (const change of changes) {
            const cell = change[side];
            if (cell)
                this.world.set(change.at, cell);
            else
                this.world.remove(change.at);
        }
    }
}
