import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Editor } from '../src/js/engine/building/editor.js';
import { rotateGroup } from '../src/js/engine/building/group.js';
import { World } from '../src/js/engine/world/world.js';

const at = (x, y, z) => ({ block: null, place: { x, y, z } });
const on = (x, y, z) => ({ block: { x, y, z }, place: { x, y: y + 1, z } });

function setup() {
    const world = new World(128, 64);
    const player = { x: 30, y: 0, z: 30 };
    const editor = new Editor(world, () => 'cube_wood', () => player, () => 0);
    const has = (...p) => world.get(...p) !== undefined;
    const row = () => [0, 1].forEach((x) => editor.primary(at(x, 0, 0)));
    const selectRow = (from = { x: 0, y: 0, z: 0 }) => {
        editor.toggleSelect();
        editor.primary(on(from.x, from.y, from.z));
        editor.primary(on(from.x + 1, from.y, from.z));
    };
    return { world, editor, has, row, selectRow };
}

describe('editor', () => {
    it('undoes and redoes placing and removing', () => {
        const { editor, has } = setup();
        editor.primary(at(0, 0, 0));
        editor.secondary(on(0, 0, 0));
        editor.undo();
        assert.equal(has(0, 0, 0), true);
        editor.undo();
        assert.equal(has(0, 0, 0), false);
        editor.redo();
        assert.equal(has(0, 0, 0), true);
    });

    it('copies a group, keeps the original and can stamp again', () => {
        const { editor, has, row, selectRow } = setup();
        row();
        selectRow();
        editor.copy();
        editor.primary(at(0, 0, 5));
        editor.primary(at(0, 0, 8));
        assert.deepEqual([has(0, 0, 0), has(1, 0, 5), has(1, 0, 8), editor.mode], [true, true, true, 'paste']);
    });

    it('moves a group onto an overlapping spot in one undo step', () => {
        const { editor, has, row, selectRow } = setup();
        row();
        selectRow();
        editor.move();
        editor.primary(at(1, 0, 0));
        assert.deepEqual([has(0, 0, 0), has(1, 0, 0), has(2, 0, 0)], [false, true, true]);
        editor.undo();
        assert.deepEqual([has(0, 0, 0), has(1, 0, 0), has(2, 0, 0)], [true, true, false]);
    });

    it('refuses to paste over blocks or outside the platform', () => {
        const { editor, row, selectRow, world } = setup();
        row();
        selectRow();
        editor.copy();
        assert.equal(editor.canPaste(editor.pasted(at(1, 0, 0))), false);
        assert.equal(editor.canPaste(editor.pasted(at(63, 0, 0))), false);
        editor.primary(at(63, 0, 0));
        assert.equal(world.get(63, 0, 0), undefined);
    });

    it('deletes a selection and restores it', () => {
        const { editor, has, row, selectRow } = setup();
        row();
        selectRow();
        editor.deleteSelection();
        assert.deepEqual([has(0, 0, 0), has(1, 0, 0)], [false, false]);
        editor.undo();
        assert.deepEqual([has(0, 0, 0), has(1, 0, 0)], [true, true]);
    });

    it('keeps positions and directions through four turns', () => {
        const start = [
            { x: 0, y: 0, z: 0, id: 'stair_wood', rotation: 0 },
            { x: 2, y: 1, z: 1, id: 'cube_wood', rotation: 1 },
        ];
        const once = rotateGroup(start);
        assert.equal(once[0].rotation, 1);
        assert.deepEqual(once.map((b) => [b.x, b.y, b.z]), [[0, 0, 2], [1, 1, 0]]);
        assert.deepEqual(rotateGroup(rotateGroup(rotateGroup(once))), start);
    });
});

describe('build size', () => {
    it('builds a wall in one click and undoes it in one step', () => {
        const { world, editor } = setup();
        editor.resize(2, 1);
        editor.primary(at(0, 0, 0));
        assert.equal((world.all()).length, 6);
        editor.undo();
        assert.equal((world.all()).length, 0);
    });

    it('limits the size and trims what falls outside the platform', () => {
        const { world, editor } = setup();
        editor.resize(99, 99);
        assert.deepEqual(editor.size, { width: 8, height: 8 });
        editor.primary(at(63, 60, 0));
        assert.ok(world.all().length > 0);
        assert.equal(world.all().every((b) => world.contains(b)), true);
    });
});
