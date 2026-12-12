import { Vector3 } from 'three';
import { createTheme } from './foundation/theme.js';
import { createSound, surfaceOf } from './engine/audio/sound.js';
import { Editor } from './engine/building/editor.js';
import { getBlock } from './engine/blocks/registry.js';
import { BUILD, PHYSICS, PLATFORM, PLAYER } from './engine/core/config.js';
import { startLoop } from './engine/core/loop.js';
import { loadSettings, saveSettings } from './engine/core/settings.js';
import { createBody, stepBody } from './engine/physics/body.js';
import { raycast } from './engine/physics/raycast.js';
import { Input } from './engine/player/input.js';
import { createEffects } from './engine/render/effects.js';
import { createGhost } from './engine/render/ghost.js';
import { drawArt } from './engine/render/art.js';
import { createLamps } from './engine/render/lamps.js';
import { createMuralView } from './engine/render/mural-view.js';
import { readImage } from './ui/read-image.js';
import { createGamepad } from './engine/player/gamepad.js';
import { createPadFocus } from './ui/pad-focus.js';
import { createView } from './engine/render/scene.js';
import { preloadModels } from './engine/render/model-loader.js';
import { renderModelThumbnails, renderThumbnails } from './engine/render/thumbnails.js';
import { createWorldView } from './engine/render/world-view.js';
import { createHotbar } from './ui/hotbar.js';
import { t } from './i18n.js';
import { createLibrary } from './ui/library.js';
import { createMenu } from './ui/menu.js';
import { createWelcome } from './ui/welcome.js';
import { createSettingsPanel } from './ui/settings-panel.js';
import { createTouchControls } from './ui/touch-controls.js';
import { createWorldsPanel } from './ui/worlds-panel.js';
import { preventZoom } from './ui/no-zoom.js';
import { setupPwa } from './ui/pwa.js';
import { createCarView } from './engine/render/car-view.js';
import { overlaps } from './engine/physics/aabb.js';
import { CAR, carBlocked, carBoxes, createCar, stepCar } from './engine/vehicle/car.js';
import { WorldRepository } from './repositories/world-repository.js';
import { copyOldWorlds } from './repositories/old-worlds.js';
import { createAccount } from './ui/account.js';
import { WorldSession } from './services/session.js';

// Light / dark / auto like every Foundation project (menus and HUD; the 3D sky is the scene's own).
createTheme({ storageKey: 'p002.theme' }).apply();
import { imageId } from './domain/world-format.js';
import { blockBoxes, World } from './engine/world/world.js';

const KEY_ACTIONS = {
    KeyE: 'library', KeyR: 'rotate', KeyV: 'select', KeyC: 'copy', KeyM: 'move',
    KeyF: 'interact', KeyG: 'car', KeyP: 'paint', KeyX: 'delete', Delete: 'delete', KeyZ: 'undo', KeyY: 'redo', Escape: 'menu',
    BracketRight: 'wider', BracketLeft: 'narrower', Equal: 'higher', Minus: 'lower', Digit0: 'oneBlock',
};

const element = (selector) => document.querySelector(selector);
const canvas = element('#game');
const hud = element('#hud');
const stats = element('#stats');
const settings = loadSettings();
const coarse = window.matchMedia('(pointer: coarse)');
/** Phones and tablets play in landscape only; matches the overlay in style.css. */
const portrait = window.matchMedia('(pointer: coarse) and (orientation: portrait)');
let screen = 'welcome';
/** Closing the settings returns to wherever they were opened from. */
let settingsFrom = 'menu';

/** A mouse locks the pointer; touch screens and forced buttons use dragging. */
const usesPointerLock = () => !padActive && !coarse.matches && settings.touch !== 'on';
const showsButtons = () => settings.touch === 'on'
    || (settings.touch === 'auto' && coarse.matches && !padActive);
/** True while a gamepad is the last thing used; it cannot lock the pointer. */
let padActive = false;

const input = new Input(() => isPlaying());
const sound = createSound();
// One soft click for every menu and panel button; on-screen game buttons stay quiet.
window.addEventListener('click', (e) => {
    const button = e.target.closest?.('button');
    if (button && !button.closest('#controls'))
        sound.play('click');
});
let onPlay = () => { };
let onMenuAction = (_action) => { };
preventZoom();
const menu = createMenu(element('#menu'), () => onPlay(), () => show('settings'), (a) => onMenuAction(a));
menu.setLang(settings.lang);
const welcome = createWelcome(element('#welcome'), () => {
    screen = 'menu';
    welcome.hide();
});
welcome.setLang(settings.lang);
// Before anything was played there is nothing unsaved, so a new version can load by itself.
let hasPlayed = false;
const pwa = setupPwa(() => menu.setPwa(pwa?.canInstall() ?? false, pwa?.canUpdate() ?? false), () => !hasPlayed && (screen === 'welcome' || screen === 'menu'));

const isPlaying = () => screen === 'playing' && !portrait.matches;
portrait.addEventListener('change', () => input.reset());

let onScreen = (_next) => { };

function show(next) {
    if (next === 'settings')
        settingsFrom = screen;
    screen = next;
    hasPlayed ||= next === 'playing';
    input.reset();
    menu.setVisible(next === 'menu');
    hud.hidden = next !== 'playing';
    onScreen(next);
    if (next !== 'playing' && document.pointerLockElement)
        document.exitPointerLock();
}

function play() {
    if (!usesPointerLock())
        return show('playing');
    lockPointer();
}

/** Some browsers return a promise, others report failure only through an event. */
function lockPointer() {
    if (!canvas.requestPointerLock)
        return playUnlocked();
    Promise.resolve(canvas.requestPointerLock()).catch(playUnlocked);
}

/** TV browsers and gamepad cursors cannot lock the pointer: play anyway, dragging to look. */
function playUnlocked() {
    if (screen !== 'playing')
        show('playing');
}

document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas)
        show('playing');
    // Esc releases the lock; panels that release it on purpose set the screen first.
    else if (screen === 'playing')
        show('menu');
});
document.addEventListener('pointerlockerror', playUnlocked);

async function boot() {
    const view = createView(canvas, PLATFORM.size);
    const world = new World(PLATFORM.size, PLATFORM.height);
    const worldView = createWorldView(view.scene, world);
    const ghost = createGhost(view.scene);
    const effects = createEffects(view.scene);
    const images = renderThumbnails();
    // Models are bigger files: the game starts without them and they appear once loaded.
    preloadModels().then(() => {
        renderModelThumbnails(images);
        worldView.refresh();
    });
    welcome.setBlocks(['cube_brick', 'cube_wood', 'cube_glass', 'stair_stone', 'cube_stone'].map((id) => images.get(id)));
    const body = createBody(0, 0, 0);

    const bar = createHotbar(element('#hotbar'), images, () => show('library'));
    const editor = new Editor(world, bar.selected, () => body, () => input.yaw);
    const art = new Map();
    const ownImages = () => session?.images ?? localImages;
    const localImages = {};
    const imageSource = (id) => {
        if (!id.startsWith('art:'))
            return ownImages()[id] ?? '';
        let data = art.get(id);
        if (!data)
            art.set(id, (data = drawArt(id)));
        return data;
    };
    const murals = createMuralView(view.scene, world, imageSource);
    const lamps = createLamps(view.scene, world);
    const library = createLibrary(element('#library'), images, bar.selected, (id) => {
        bar.assign(id);
        play();
    }, () => play(), {
        brush: editor.brush,
        ids: () => Object.keys(ownImages()),
        source: imageSource,
        upload: async (file) => {
            const data = await readImage(file);
            if (session)
                return session.addImage(data);
            const id = imageId(data);
            localImages[id] = data;
            return id;
        },
    }, {
        look: () => ({ style: settings.carStyle, color: settings.carColor }),
        change: (style, color) => {
            settings.carStyle = style;
            settings.carColor = color;
            carView.setLook(style, color);
            saveSettings(settings);
        },
        summon: () => {
            summonCar();
            play();
        },
    });

    // The car lives only while the game is open; its look is a saved setting.
    const carView = createCarView(view.scene);
    carView.setLook(settings.carStyle, settings.carColor);
    let car = null;
    let driving = false;
    let shake = 0;

    const solidsWithCar = (region) => car ? [...world.solidsIn(region), ...carBoxes(car).filter((b) => overlaps(b, region))] : world.solidsIn(region);

    editor.occupied = (b) => car !== null
        && blockBoxes(b, b.x, b.y, b.z).some((box) => carBoxes(car).some((c) => overlaps(box, c)));

    const setDriving = (on) => {
        if (driving !== on)
            sound.play('car');
        driving = on;
        document.body.classList.toggle('driving', on);
        editor.cancel();
        input.reset();
    };

    /** Puts the car just ahead of the player, trying farther and sideways spots. */
    function summonCar() {
        if (driving)
            return;
        const yaw = input.yaw;
        for (const turn of [0, 0.6, -0.6, 1.4, -1.4, Math.PI]) {
            for (const away of [3, 4.5]) {
                const next = createCar(body.x - Math.sin(yaw + turn) * away, body.y, body.z - Math.cos(yaw + turn) * away, yaw);
                if (!carBlocked(next, world.bounds, world.solidsIn)) {
                    car = next;
                    return;
                }
            }
        }
    }

    const nearCar = () => car !== null && Math.hypot(car.x - body.x, car.y - body.y, car.z - body.z) < 5;

    /** Steps out on the first free side, or onto the roof. */
    function leaveCar() {
        const { x, y, z, heading } = car;
        const sides = [-Math.PI / 2, Math.PI / 2, Math.PI, 0].map((turn) => {
            const away = turn === Math.PI || turn === 0 ? 2 : 1.4;
            return createBody(x - Math.sin(heading - turn) * away, y, z - Math.cos(heading - turn) * away);
        });
        const w = PLAYER.halfWidth;
        const free = sides.find((p) => {
            const box = { minX: p.x - w, maxX: p.x + w, minY: p.y, maxY: p.y + PLAYER.height, minZ: p.z - w, maxZ: p.z + w };
            return box.minX >= world.bounds.minX && box.maxX <= world.bounds.maxX
                && box.minZ >= world.bounds.minZ && box.maxZ <= world.bounds.maxZ
                && !solidsWithCar(box).some((s) => overlaps(box, s));
        });
        Object.assign(body, free ?? createBody(x, y + CAR.height + 0.05, z), { onGround: false });
        Object.assign(previous, { x: body.x, y: body.y, z: body.z });
        eye = body.y;
        car.speed = 0;
        input.pitch = -0.1;
        setDriving(false);
    }

    /** One key or button: leave, enter when close, otherwise bring the car. */
    const useCar = () => {
        if (driving)
            leaveCar();
        else if (nearCar())
            setDriving(true);
        else
            summonCar();
    };

    editor.onEdit = (changes) => {
        effects.add(changes);
        // One sound per action, however many blocks it touched.
        const { before, after } = changes[0] ?? {};
        const cell = after ?? before;
        if (!cell)
            return;
        const { shape, material } = getBlock(cell.id);
        if (before && after && before.id === after.id)
            sound.play(shape === 'door' ? 'door' : 'paint');
        else
            sound.play(after ? 'place' : 'remove', surfaceOf(material));
    };

    const direction = new Vector3();
    let target = null;
    const aim = () => {
        view.camera.getWorldDirection(direction);
        target = raycast(world, view.camera.position, direction, BUILD.reach);
    };

    const act = (action) => {
        aim();
        if (action === 'car')
            return useCar();
        // Behind the wheel only leaving and the menus work.
        if (driving && action === 'interact')
            return leaveCar();
        if (driving && !['menu', 'settings', 'library'].includes(action))
            return;
        if (action === 'interact' && nearCar() && !(target?.block && getBlock(world.get(target.block.x, target.block.y, target.block.z).id).shape === 'door')) {
            return setDriving(true);
        }
        switch (action) {
            case 'primary': return editor.primary(target);
            case 'secondary': return editor.secondary(target);
            case 'pick': {
                const at = target?.block;
                if (!at)
                    return;
                const block = world.get(at.x, at.y, at.z);
                bar.assign(block.id);
                if (block.color !== undefined)
                    editor.brush.color = block.color;
                if (block.image)
                    editor.brush.image = block.image;
                return;
            }
            case 'rotate': return editor.rotate();
            case 'interact': return editor.interact(target);
            case 'paint': return editor.paint(target);
            case 'select': return editor.toggleSelect();
            case 'copy': return editor.copy();
            case 'move': return editor.move();
            case 'delete': return editor.deleteSelection();
            case 'undo': return editor.undo();
            case 'redo': return editor.redo();
            case 'cancel': return editor.cancel();
            case 'wider': return editor.resize(1, 0);
            case 'narrower': return editor.resize(-1, 0);
            case 'higher': return editor.resize(0, 1);
            case 'lower': return editor.resize(0, -1);
            case 'oneBlock': return editor.resetSize();
            case 'nextSize': return editor.nextSize();
            default: return show(action);
        }
    };

    let session;
    const saveLine = element('#save');
    const showSaveState = () => {
        const { lang } = settings;
        let text = t(lang, 'noStorage');
        if (session) {
            const { state, savedAt } = session.autosave;
            const time = savedAt ? ` ${new Date(savedAt).toLocaleTimeString(lang, { timeStyle: 'short' })}` : '';
            text = session.current ? `${t(lang, state)}${state === 'saved' ? time : ''}` : '';
        }
        saveLine.textContent = text;
        menu.setStatus(text);
    };
    const refreshWorld = () => {
        menu.setWorld(session?.current?.name ?? null);
        showSaveState();
    };

    const worlds = createWorldsPanel(element('#worlds'), () => session, () => settings.lang, () => play(), () => show('menu'), refreshWorld);

    const newName = async () => `${t(settings.lang, 'worldName')} ${(await session.list()).length + 1}`;
    let busy = false;
    /** Creates the first world on demand, then starts playing. */
    onPlay = () => {
        if (!session || session.current)
            return play();
        if (busy)
            return;
        busy = true;
        // Pointer lock needs the click itself, so it is requested before any waiting.
        play();
        void worlds.run(async () => session.create(await newName())).finally(() => (busy = false));
    };
    onMenuAction = (action) => {
        if (action === 'install')
            return void pwa.install();
        if (action === 'update') {
            // Store everything before the page reloads into the new version.
            session?.savePlayer();
            return void (session?.autosave.flush() ?? Promise.resolve(true)).then(async (ok) => {
                if (ok)
                    await pwa.update();
            });
        }
        if (action === 'new' && session) {
            play();
            void worlds.run(async () => session.create(await newName()));
        }
        else {
            show('worlds');
            if (action === 'import' && session)
                worlds.chooseFile();
        }
    };

    const touch = createTouchControls(element('#controls'), canvas, input, act, isPlaying);

    const updateInputMode = () => document.body.classList.toggle('touch', showsButtons());
    const setPadActive = (active) => {
        if (padActive === active)
            return;
        padActive = active;
        document.body.classList.toggle('pad', active);
        updateInputMode();
    };

    const applySettings = () => {
        menu.setLang(settings.lang);
        welcome.setLang(settings.lang);
        element('#rotate p').textContent = t(settings.lang, 'rotateDevice');
        bar.setLang(settings.lang);
        library.setLang(settings.lang);
        touch.setLookSpeed(settings.touchSpeed);
        input.sensitivity = 0.0022 * settings.lookSpeed;
        updateInputMode();
        view.setLowQuality(settings.quality === 'low' || (settings.quality === 'auto' && coarse.matches));
        stats.hidden = !settings.showStats;
        view.setNight(settings.night);
        sound.set(settings.volume, settings.ambient);
        saveSettings(settings);
        showSaveState();
    };
    let accountView = null;
    const panel = createSettingsPanel(element('#settings'), settings, applySettings, () => (settingsFrom === 'playing' ? play() : show('menu')), (card) => accountView?.render(card));
    applySettings();
    coarse.addEventListener('change', applySettings);

    const focus = createPadFocus(() => element(`#${screen}`));
    const gamepad = createGamepad({
        isPlaying,
        hasSelection: () => editor.hasSelection(),
        move: (x, y) => (input.pad = { x, y }),
        look: (x, y, dt) => {
            // About 160 degrees per second at full tilt, scaled by the look speed.
            const pixels = (2.8 * dt * settings.padSpeed) / input.sensitivity;
            input.look(x * pixels, y * pixels * 0.75);
        },
        jump: () => input.jump(),
        toggleRun: () => (input.padRun = !input.padRun),
        slot: (step) => bar.scroll(step),
        act,
        focus: (direction) => focus.move(direction),
        confirm: () => focus.confirm(),
        back: () => {
            if (portrait.matches || screen === 'welcome')
                return;
            if (screen === 'menu' || screen === 'library')
                onPlay();
            else if (screen === 'settings' && settingsFrom === 'playing')
                play();
            else
                show('menu');
        },
        used: () => setPadActive(true),
    });
    // Real mouse or touch input hands control back.
    for (const type of ['mousemove', 'pointerdown']) {
        window.addEventListener(type, (e) => {
            if (!e.isTrusted)
                return;
            focus.clear();
            setPadActive(false);
        });
    }

    onScreen = (next) => {
        focus.clear();
        library.setOpen(next === 'library');
        panel.setOpen(next === 'settings');
        worlds.setOpen(next === 'worlds');
        if (next !== 'playing')
            session?.savePlayer();
    };

    window.addEventListener('mousedown', (e) => {
        if (screen !== 'playing')
            return;
        if (!document.pointerLockElement) {
            // A desktop browser may refuse just after Esc; the next click on the scene retries.
            if (e.target === canvas && usesPointerLock())
                lockPointer();
            return;
        }
        e.preventDefault();
        const action = ['primary', 'pick', 'secondary'][e.button];
        if (action)
            act(action);
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => {
        if (screen === 'playing' && e.deltaY !== 0 && !e.ctrlKey)
            bar.scroll(Math.sign(e.deltaY));
    }, { passive: true });
    window.addEventListener('keydown', (e) => {
        if (e.repeat || e.ctrlKey && /^(Equal|Minus|Digit0)$/.test(e.code))
            return;
        if (screen !== 'playing') {
            const typing = e.target instanceof HTMLInputElement;
            if (screen === 'library' && !typing && e.code === 'KeyE')
                play();
            else if (e.code === 'Escape' && screen !== 'menu' && screen !== 'welcome')
                show('menu');
            return;
        }
        const digit = /^Digit([1-9])$/.exec(e.code);
        if (digit)
            return bar.select(Number(digit[1]) - 1);
        const action = KEY_ACTIONS[e.code];
        if (action)
            act(action);
    });

    const previous = { x: body.x, y: body.y, z: body.z };
    const player = {
        get: () => ({ x: body.x, y: body.y, z: body.z, yaw: input.yaw, pitch: input.pitch }),
        set(state = { x: 0, y: 0, z: 0, yaw: 0, pitch: -0.1 }) {
            Object.assign(body, createBody(state.x, state.y, state.z), { onGround: state.y === 0 });
            Object.assign(previous, { x: state.x, y: state.y, z: state.z });
            input.yaw = state.yaw;
            input.pitch = state.pitch;
        },
    };
    try {
        const repo = await WorldRepository.open();
        await copyOldWorlds(repo).catch((error) => console.error('Old worlds were not copied', error));
        session = new WorldSession(repo, world, player, () => {
            car = null;
            setDriving(false);
            editor.reset();
            refreshWorld();
        }, showSaveState);
        await session.loadImages();
        await session.openLast();
        // Optional sign-in and sync: the game is fully usable without it.
        accountView = createAccount(repo, {
            lang: () => settings.lang,
            beforeLeave: () => session.autosave.flush(),
            // A failed sign-in or sync is explained in Settings.
            onNotice: () => screen === 'menu' && show('settings'),
        });
        void navigator.storage?.persist?.();
    }
    catch (error) {
        console.error('Storage unavailable', error);
        session = undefined;
    }
    refreshWorld();
    document.addEventListener('visibilitychange', () => {
        if (document.hidden)
            session?.savePlayer();
    });
    window.addEventListener('pagehide', () => session?.savePlayer());
    // Warn only while something is still waiting to be written.
    window.addEventListener('beforeunload', (e) => {
        if (session && session.autosave.state !== 'saved')
            e.preventDefault();
    });
    /** Follows from behind, coming closer instead of looking through walls. */
    const back = new Vector3();
    const pivot = new Vector3();
    function chaseCamera(c, dt) {
        const turn = Math.atan2(Math.sin(c.heading - input.yaw), Math.cos(c.heading - input.yaw));
        input.yaw += turn * (1 - Math.exp(-5 * dt));
        input.pitch = -0.28;
        pivot.set(c.x, c.y + 1.6, c.z);
        back.set(Math.sin(input.yaw), 0.3, Math.cos(input.yaw)).normalize();
        const wall = raycast(world, pivot, back, 6);
        const distance = wall ? Math.max(1, Math.hypot(wall.block.x + 0.5 - pivot.x, wall.block.z + 0.5 - pivot.z) - 1) : 6;
        view.camera.position.copy(pivot).addScaledVector(back, distance);
        shake *= Math.exp(-8 * dt);
        view.camera.position.y += Math.sin(performance.now() / 18) * shake;
        view.camera.rotation.set(input.pitch, input.yaw, 0);
    }
    let frames = 0;
    let elapsed = 0;
    let eye = 0;
    let stride = 0;
    let wasOnGround = true;
    /** Footsteps, jumps and landings follow what the body actually did. */
    function walkSounds(fallSpeed) {
        if (body.onGround && !wasOnGround && fallSpeed < -6)
            sound.play('land');
        else if (!body.onGround && wasOnGround && body.vy > 2)
            sound.play('jump');
        wasOnGround = body.onGround;
        if (!body.onGround)
            return;
        stride += Math.hypot(body.x - previous.x, body.z - previous.z);
        if (stride > 1.6) {
            stride = 0;
            sound.play('step');
        }
    }
    startLoop(PHYSICS.step, () => {
        Object.assign(previous, { x: body.x, y: body.y, z: body.z });
        if (!isPlaying())
            return;
        const walk = (solids) => {
            const fallSpeed = body.vy;
            stepBody(body, input.intent(), PHYSICS.step, world.bounds, solids);
            walkSounds(fallSpeed);
        };
        if (!car)
            return walk(world.solidsIn);
        if (!driving) {
            stepCar(car, { throttle: 0, steer: 0 }, PHYSICS.step, world.bounds, world.solidsIn);
            return walk(solidsWithCar);
        }
        const impact = stepCar(car, input.drive(), PHYSICS.step, world.bounds, world.solidsIn);
        if (impact > 3) {
            sound.play('crash', impact);
            shake = Math.min(0.25, impact * 0.02);
            navigator.vibrate?.(60);
        }
        // The player rides along, so saving and stepping out start from the car.
        Object.assign(body, { x: car.x, y: car.y, z: car.z, vx: 0, vy: 0, vz: 0 });
    }, (alpha, frame) => {
        gamepad.update(frame);
        const playing = isPlaying();
        const lerp = (a, b) => (playing ? a + (b - a) * alpha : b);
        const feet = lerp(previous.y, body.y);
        // Ease the eye over steps so stairs and ramps do not jolt the view.
        eye = body.onGround && Math.abs(feet - eye) < 0.7 ? eye + (feet - eye) * (1 - Math.exp(-18 * frame)) : feet;
        view.camera.position.set(lerp(previous.x, body.x), eye + PLAYER.eyeHeight, lerp(previous.z, body.z));
        view.camera.rotation.set(input.pitch, input.yaw, 0);
        if (driving && car)
            chaseCamera(car, frame);
        carView.update(car, playing ? frame : 0);
        const changed = worldView.sync();
        if (changed)
            murals.sync();

        ghost.hide();
        if (playing && !driving)
            aim();
        else
            target = null;
        element('#crosshair').hidden = driving;
        if (playing && target && editor.mode === 'build') {
            const blocks = editor.preview(target);
            ghost.show(blocks, editor.canBuild(blocks));
        }
        else if (playing && target && editor.mode === 'paste') {
            const blocks = editor.pasted(target);
            ghost.show(blocks, editor.canPaste(blocks));
        }
        ghost.frame(editor.region(target));
        touch.update({
            lang: settings.lang, mode: editor.mode, selection: editor.hasSelection(),
            visible: showsButtons(), buttons: { ...settings.buttons }, size: editor.size,
        });
        lamps.update(frame, view.camera.position, changed);
        effects.update(frame);
        sound.engine(playing && driving && car ? Math.min(1, Math.abs(car.speed) / CAR.maxSpeed) : null);
        if (playing)
            sound.ambience(frame, settings.night);
        view.render();

        frames++;
        elapsed += frame;
        if (elapsed >= 0.5) {
            stats.textContent = `${Math.round(frames / elapsed)} fps · ${view.renderer.info.render.calls} draws · ${Math.round(view.renderer.info.render.triangles / 1000)}k tris`;
            frames = elapsed = 0;
        }
    });
}

boot().catch((error) => {
    console.error(error);
    welcome.hide();
    screen = 'menu';
    menu.showError('noWebgl');
});
