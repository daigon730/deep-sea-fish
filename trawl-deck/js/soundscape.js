const files = { tide: 'tide.m4a', gull: 'gull.ogg', music: 'music.m4a' };
function sortingChime(ctx, result) {
    const pitches = result === 'correct' ? [659.25, 987.77] : [349.23, 261.63];
    const partial = result === 'correct' ? 2 : 3;
    const buffer = ctx.createBuffer(1, Math.ceil(.34 * ctx.sampleRate), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (const [index, hz] of pitches.entries()) {
        const offset = Math.round(index * .14 * ctx.sampleRate);
        const length = index === 0 ? Math.round(.115 * ctx.sampleRate) : samples.length - offset;
        for (let i = 0; i < length; i++) {
            const t = i / ctx.sampleRate, phase = 2 * Math.PI * hz * t;
            const fade = Math.min(1, t / .009, (length - 1 - i) / (.025 * ctx.sampleRate)) * Math.exp(-8 * t);
            samples[offset + i] = .36 * fade * (Math.sin(phase) + .15 * Math.sin(partial * phase));
        }
    }
    return buffer;
}
export function createSoundscape() {
    let ctx, sea, music, effects;
    let chimes, lastCueAt = -Infinity;
    const playingCues = new Set();
    let started = false, visible = true, muted = false;
    const volume = { sea: .64, music: .4, effects: .65 };
    const loading = new Set();
    const buffers = new Map();
    function setLevels() {
        if (!ctx)
            return;
        sea.gain.setTargetAtTime(muted ? 0 : volume.sea * .68, ctx.currentTime, .07);
        music.gain.setTargetAtTime(muted ? 0 : volume.music * .52, ctx.currentTime, .07);
        // Between verdicts this bus has no source to advance a gain ramp.
        effects.gain.value = muted ? 0 : volume.effects * .75;
    }
    function clearCues() {
        for (const source of playingCues)
            source.stop();
        playingCues.clear();
        lastCueAt = -Infinity;
    }
    function play(track, delay = 0) {
        const buffer = buffers.get(track);
        if (!ctx || !buffer)
            return;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        if (track === 'gull') {
            const distance = ctx.createGain(), pan = ctx.createStereoPanner();
            distance.gain.value = .33 + Math.random() * .19;
            pan.pan.value = (Math.random() - .5) * 1.35;
            source.playbackRate.value = .96 + Math.random() * .08;
            source.connect(distance).connect(pan).connect(sea);
            source.onended = () => {
                source.disconnect();
                distance.disconnect();
                pan.disconnect();
                play('gull', 14 + Math.random() * 16);
            };
        }
        else {
            source.loop = true;
            source.connect(track === 'music' ? music : sea);
        }
        source.start(ctx.currentTime + delay);
    }
    async function load(track) {
        if (!ctx || buffers.has(track) || loading.has(track))
            return;
        loading.add(track);
        try {
            const response = await fetch('./audio/' + files[track]);
            if (!response.ok)
                throw Error('Unavailable audio');
            buffers.set(track, await ctx.decodeAudioData(await response.arrayBuffer()));
            play(track, track === 'gull' ? 3.5 : 0);
        }
        catch { /* A later interaction can retry a failed track while the others play. */ }
        finally {
            loading.delete(track);
        }
    }
    function resume() {
        if (!ctx || !visible || !started)
            return;
        void ctx.resume().catch(() => { });
        for (const track of ['tide', 'gull', 'music'])
            void load(track);
    }
    return {
        start() {
            started = true;
            if (!ctx) {
                if (typeof AudioContext === 'undefined')
                    return;
                try {
                    ctx = new AudioContext({ latencyHint: 'interactive' });
                }
                catch {
                    return;
                }
                sea = ctx.createGain();
                music = ctx.createGain();
                effects = ctx.createGain();
                sea.gain.value = music.gain.value = effects.gain.value = 0;
                sea.connect(ctx.destination);
                music.connect(ctx.destination);
                effects.connect(ctx.destination);
                chimes = { correct: sortingChime(ctx, 'correct'), incorrect: sortingChime(ctx, 'incorrect') };
                setLevels();
            }
            resume();
        },
        sortingResult(result) {
            if (!ctx || ctx.state !== 'running' || muted || !visible || volume.effects === 0)
                return;
            const source = ctx.createBufferSource();
            source.buffer = chimes[result];
            source.connect(effects);
            source.onended = () => { playingCues.delete(source); source.disconnect(); };
            // Separate two landings in one frame while keeping rapid verdicts close to touchdown.
            const now = ctx.currentTime;
            lastCueAt = Math.min(now + .12, Math.max(now, lastCueAt + .075));
            playingCues.add(source);
            source.start(lastCueAt);
        },
        visible(value) {
            if (value === visible)
                return;
            visible = value;
            if (value)
                resume();
            else if (ctx) {
                clearCues();
                void ctx.suspend().catch(() => { });
            }
        },
        volume(channel, value) {
            if (value !== undefined) {
                volume[channel] = Math.min(1, Math.max(0, value));
                setLevels();
                if (channel === 'effects' && volume.effects === 0)
                    clearCues();
            }
            return volume[channel];
        },
        toggle() { muted = !muted; setLevels(); if (muted)
            clearCues(); },
        get muted() { return muted; }
    };
}
