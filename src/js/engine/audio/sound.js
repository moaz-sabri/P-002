
export function surfaceOf(material) {
    if (material === 'wood')
        return 'wood';
    if (material === 'glass' || material === 'lamp')
        return 'glass';
    return material === 'metal' ? 'metal' : 'stone';
}

/** Filter frequency, tone and length that make a material recognisable. */
const SURFACES = {
    wood: { noise: 900, tone: 190, length: 0.12 },
    stone: { noise: 1800, tone: 110, length: 0.1 },
    glass: { noise: 5200, tone: 1250, length: 0.2 },
    metal: { noise: 3200, tone: 520, length: 0.28 },
};

export function createSound() {
    let context = null;
    let master;
    let hiss;
    let engine = null;
    let volume = 0.7;
    let ambient = true;
    let chirp = 3;

    // Browsers allow sound only after a touch, click or key.
    const unlock = () => {
        if (!context) {
            if (!window.AudioContext)
                return;
            context = new AudioContext();
            master = context.createGain();
            master.gain.value = volume;
            master.connect(context.destination);
            hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
            const data = hiss.getChannelData(0);
            for (let i = 0; i < data.length; i++)
                data[i] = Math.random() * 2 - 1;
        }
        if (context.state === 'suspended')
            void context.resume();
    };
    for (const type of ['pointerdown', 'pointerup', 'keydown'])
        window.addEventListener(type, unlock);
    document.addEventListener('visibilitychange', () => {
        if (context)
            void (document.hidden ? context.suspend() : context.resume());
    });

    const ready = () => context !== null && context.state === 'running' && volume > 0;

    /** A gain that fades out by itself. */
    function envelope(level, length, delay = 0) {
        const at = context.currentTime + delay;
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(level, at + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        gain.connect(master);
        return gain;
    }

    function tone(from, to, length, level, type = 'sine', delay = 0) {
        const at = context.currentTime + delay;
        const osc = context.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(from, at);
        osc.frequency.exponentialRampToValueAtTime(to, at + length);
        osc.connect(envelope(level, length, delay));
        osc.start(at);
        osc.stop(at + length);
    }

    function noise(frequency, length, level, type = 'bandpass') {
        const source = context.createBufferSource();
        source.buffer = hiss;
        const filter = context.createBiquadFilter();
        filter.type = type;
        // A little variation keeps repeated steps from sounding mechanical.
        filter.frequency.value = frequency * (0.85 + Math.random() * 0.3);
        source.connect(filter).connect(envelope(level, length));
        source.start(context.currentTime, Math.random() * 0.5, length);
    }

    const effects = {
        place(surface) {
            const s = SURFACES[surface];
            noise(s.noise, s.length * 0.6, 0.35);
            tone(s.tone * 1.3, s.tone, s.length, 0.3, 'triangle');
        },
        remove(surface) {
            const s = SURFACES[surface];
            noise(s.noise * 0.7, s.length * 1.6, 0.5);
            tone(s.tone, s.tone * 0.5, s.length, 0.18, 'triangle');
        },
        door() {
            tone(240, 150, 0.22, 0.2, 'sawtooth');
            noise(700, 0.14, 0.3);
        },
        paint: () => noise(2600, 0.22, 0.2),
        step: () => noise(520, 0.07, 0.16, 'lowpass'),
        jump: () => tone(220, 420, 0.14, 0.14),
        land: () => noise(300, 0.14, 0.45, 'lowpass'),
        crash(strength) {
            const level = Math.min(0.8, 0.2 + strength * 0.06);
            noise(500, 0.35, level, 'lowpass');
            tone(130, 45, 0.3, level * 0.6, 'square');
        },
        car() {
            noise(400, 0.12, 0.4, 'lowpass');
            tone(90, 160, 0.35, 0.18, 'sawtooth');
        },
        click: () => tone(700, 900, 0.05, 0.08),
    };
    const play = (name, ...args) => {
        if (ready())
            effects[name](...args);
    };

    return {
        play,
        set(level, withAmbient) {
            volume = level;
            ambient = withAmbient;
            if (context)
                master.gain.value = level;
        },
        /** Continuous engine note; speed is 0..1, or null when not driving. */
        engine(speed) {
            if (speed === null || !ready()) {
                engine?.osc.stop();
                engine?.sub.stop();
                engine?.gain.disconnect();
                engine = null;
                return;
            }
            if (!engine) {
                const gain = context.createGain();
                const filter = context.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.value = 600;
                const osc = context.createOscillator();
                const sub = context.createOscillator();
                osc.type = 'sawtooth';
                sub.type = 'square';
                osc.connect(filter);
                sub.connect(filter);
                filter.connect(gain).connect(master);
                osc.start();
                sub.start();
                engine = { osc, sub, gain };
            }
            const at = context.currentTime;
            engine.osc.frequency.setTargetAtTime(55 + speed * 110, at, 0.08);
            engine.sub.frequency.setTargetAtTime(28 + speed * 55, at, 0.08);
            engine.gain.gain.setTargetAtTime(0.06 + speed * 0.08, at, 0.1);
        },
        /** Now and then a bird by day or a cricket by night. */
        ambience(dt, night) {
            if (!ambient || !ready())
                return;
            chirp -= dt;
            if (chirp > 0)
                return;
            chirp = night ? 1.5 + Math.random() * 2 : 4 + Math.random() * 8;
            const base = night ? 4200 : 2200 + Math.random() * 1400;
            for (let i = 0; i < (night ? 4 : 3); i++) {
                tone(base, night ? base : base * (1.15 + Math.random() * 0.2), night ? 0.04 : 0.09, night ? 0.025 : 0.05, 'sine', i * (night ? 0.07 : 0.13));
            }
        },
    };
}
