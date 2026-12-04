import { getBlock } from '../blocks/registry.js';
import { DOOR_OPEN, DOOR_TOP } from '../blocks/shapes.js';
import { overlaps } from '../physics/aabb.js';
import { blockBoxes } from '../world/world.js';
import { blocksInRegion, normalize, regionOf, rotateGroup } from './group.js';
import { History } from './history.js';
import { canPlace, faceFor, playerBox, rotationFor } from './placement.js';
import { clampSize, SIZE_PRESETS, stampOffsets } from './stamp.js';

const keyOf = ({ x, y, z }) => `${x},${y},${z}`;
const cellOf = ({ x, y, z, ...cell }) => cell;
const removal = (b) => ({ at: { x: b.x, y: b.y, z: b.z }, before: cellOf(b) });

/** All building rules; keyboard, mouse and touch only call into this. */
export class Editor {
    world;
    selected;
    player;
    yaw;
    brush;
    mode = 'build';
    history;
    first = null;
    second = null;
    clipboard = null;
    offset = 0;
    /** How wide and high one click builds. */
    size = { width: 1, height: 1 };
    /** Something other than blocks standing there, such as the car. */
    occupied = () => false;

    constructor(world, selected, player, yaw, brush = { color: 0, image: 'art:sunset' }) {
        this.world = world;
        this.selected = selected;
        this.player = player;
        this.yaw = yaw;
        this.brush = brush;
        this.history = new History(world);
    }

    set onEdit(listener) {
        this.history.onRun = listener;
    }

    held(target = null) {
        const { shape, material } = getBlock(this.selected());
        const cell = { id: this.selected(), rotation: rotationFor(this.yaw(), this.offset) };
        if (material === 'paint')
            cell.color = this.brush.color;
        if (material === 'picture')
            cell.image = this.brush.image;
        if (shape === 'panel')
            cell.face = target ? faceFor(target) : 0;
        if (shape === 'door')
            cell.state = 0;
        return cell;
    }

    /** Cells the held block would fill; a door is two cells high. */
    preview(target) {
        const cell = this.held(target);
        // Nothing can rest on a surface: aim at one and the preview turns red on it.
        const aimed = target.block && this.world.get(target.block.x, target.block.y, target.block.z);
        const at = aimed && getBlock(aimed.id).shape === 'panel' ? target.block : target.place;
        const bottom = { ...cell, ...at };
        const { shape } = getBlock(cell.id);
        if (shape !== 'door') {
            const flat = shape === 'panel' && cell.face < 2;
            const all = stampOffsets(this.size, this.yaw(), flat)
                .map((o) => ({ ...cell, x: at.x + o.x, y: at.y + o.y, z: at.z + o.z }));
            // A large wall is trimmed to the free cells inside the platform.
            const free = all.filter((b) => canPlace(this.world, b, b, this.player()) && !this.occupied(b));
            return free.length ? free : all.filter((b) => this.world.contains(b));
        }
        return [bottom, { ...bottom, y: bottom.y + 1, state: DOOR_TOP }];
    }

    resize(width, height) {
        this.size = { width: clampSize(this.size.width + width), height: clampSize(this.size.height + height) };
    }

    resetSize() {
        this.size = { width: 1, height: 1 };
    }

    nextSize() {
        const at = SIZE_PRESETS.findIndex((p) => p.width === this.size.width && p.height === this.size.height);
        this.size = { ...SIZE_PRESETS[(at + 1) % SIZE_PRESETS.length] };
    }

    canBuild(blocks) {
        return blocks.length > 0 && blocks.every((b) => canPlace(this.world, b, b, this.player()) && !this.occupied(b));
    }

    /** Opens or closes the aimed door. */
    interact(target) {
        const door = this.doorParts(target);
        if (!door.length)
            return;
        const next = door.map((b) => ({ ...b, state: b.state ^ DOOR_OPEN }));
        const body = playerBox(this.player());
        // A door never closes on the player.
        if (next.some((b) => blockBoxes(b, b.x, b.y, b.z).some((box) => overlaps(box, body))))
            return;
        this.history.run(next.map((b, i) => ({ at: { x: b.x, y: b.y, z: b.z }, before: cellOf(door[i]), after: cellOf(b) })));
    }

    /** Repaints the aimed block with the current colour. */
    paint(target) {
        const at = target?.block;
        const block = at && this.world.get(at.x, at.y, at.z);
        if (!block || block.color === undefined || block.color === this.brush.color)
            return;
        this.history.run([{ at, before: cellOf(block), after: { ...cellOf(block), color: this.brush.color } }]);
    }

    doorParts(target) {
        const at = target?.block;
        const block = at && this.world.get(at.x, at.y, at.z);
        if (!block || getBlock(block.id).shape !== 'door')
            return [];
        const top = block.state & DOOR_TOP;
        const other = this.world.get(block.x, block.y + (top ? -1 : 1), block.z);
        const paired = other && other.id === block.id && (other.state & DOOR_TOP) !== top;
        return paired ? [block, other] : [block];
    }

    /** Selected region, including a live preview while the second corner is aimed. */
    region(target) {
        if (this.mode !== 'select' || !this.first)
            return null;
        const second = this.second ?? (target ? target.block ?? target.place : this.first);
        return regionOf(this.first, second);
    }

    hasSelection() {
        return this.mode === 'select' && this.second !== null;
    }

    /** Where the clipboard would land. */
    pasted(target) {
        const { x, y, z } = target.place;
        return (this.clipboard?.blocks ?? []).map((b) => ({ ...b, x: b.x + x, y: b.y + y, z: b.z + z }));
    }

    canPaste(blocks) {
        const freed = new Set((this.clipboard?.source ?? []).map(keyOf));
        const body = playerBox(this.player());
        return blocks.length > 0 && blocks.every((b) => this.world.contains(b)
            && !this.occupied(b)
            && (!this.world.get(b.x, b.y, b.z) || freed.has(keyOf(b)))
            && !(getBlock(b.id).solid && blockBoxes(b, b.x, b.y, b.z).some((box) => overlaps(box, body))));
    }

    primary(target) {
        if (!target)
            return;
        if (this.mode === 'build') {
            const blocks = this.preview(target);
            if (this.canBuild(blocks)) {
                this.history.run(blocks.map((b) => ({ at: { x: b.x, y: b.y, z: b.z }, after: cellOf(b) })));
            }
        }
        else if (this.mode === 'select') {
            const corner = { ...(target.block ?? target.place) };
            if (!this.first || this.second) {
                this.first = corner;
                this.second = null;
            }
            else
                this.second = corner;
        }
        else
            this.drop(target);
    }

    /** Removes a block while building; otherwise leaves the current tool. */
    secondary(target) {
        if (this.mode !== 'build')
            return this.cancel();
        if (!target?.block)
            return;
        const { x, y, z } = target.block;
        const door = this.doorParts(target);
        this.history.run((door.length ? door : [this.world.get(x, y, z)]).map(removal));
    }

    rotate() {
        if (this.mode === 'paste' && this.clipboard)
            this.clipboard.blocks = rotateGroup(this.clipboard.blocks);
        else
            this.offset = (this.offset + 1) % 4;
    }

    toggleSelect() {
        const enter = this.mode === 'build';
        this.cancel();
        if (enter)
            this.mode = 'select';
    }

    copy() {
        this.lift(false);
    }

    move() {
        this.lift(true);
    }

    deleteSelection() {
        if (!this.hasSelection())
            return;
        this.history.run(this.selection().map(removal));
        this.cancel();
    }

    cancel() {
        this.mode = 'build';
        this.first = this.second = null;
        this.clipboard = null;
    }

    /** Forgets history and tools when another world is loaded. */
    reset() {
        this.cancel();
        this.resetSize();
        this.history.clear();
    }

    undo() {
        this.cancel();
        this.history.undo();
    }

    redo() {
        this.cancel();
        this.history.redo();
    }

    selection() {
        return blocksInRegion(this.world, regionOf(this.first, this.second));
    }

    lift(moving) {
        if (!this.hasSelection())
            return;
        const blocks = this.selection();
        if (blocks.length === 0)
            return;
        this.clipboard = { blocks: normalize(blocks), source: moving ? blocks : null };
        this.first = this.second = null;
        this.mode = 'paste';
    }

    drop(target) {
        const blocks = this.pasted(target);
        if (!this.canPaste(blocks))
            return;
        const source = this.clipboard.source;
        const changes = new Map((source ?? []).map((b) => [keyOf(b), removal(b)]));
        for (const b of blocks) {
            const at = { x: b.x, y: b.y, z: b.z };
            changes.set(keyOf(b), { at, before: changes.get(keyOf(b))?.before, after: cellOf(b) });
        }
        this.history.run([...changes.values()]);
        // A move happens once; a copy can be stamped again.
        if (source)
            this.cancel();
    }
}
