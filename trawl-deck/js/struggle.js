// Each stroke advances the original swim animation by half a cycle. Between
// strokes the pose stays still and the controller has no motor command.
const strokes = [
    { start: 0, duration: 150 },
    { start: 195, duration: 125 },
    { start: 380, duration: 185 },
];
const cycleMs = 760;
export function sampleStruggle(elapsedMs) {
    const elapsed = Math.max(0, elapsedMs);
    const cycle = Math.floor(elapsed / cycleMs);
    const time = elapsed - cycle * cycleMs;
    const index = time >= strokes[2].start ? 2 : time >= strokes[1].start ? 1 : 0;
    const { start, duration } = strokes[index];
    const beat = cycle * strokes.length + index;
    const progress = Math.min(1, (time - start) / duration);
    return {
        beat,
        phase: ((beat % 2) + progress) / 2,
        bend: (beat % 2 ? -1 : 1) * Math.sin(Math.PI * progress),
        remaining: Math.max(0, Math.ceil(start + duration - time))
    };
}
// Use the actual size on the tray, independent of the inspection zoom. The
// middle of the curve gives the narrower range of deep-sea fish a distinct feel.
export function gripStrength(length) {
    const size = Math.min(.576, Math.max(.288, length));
    let strength = .88 + .12 * ((size - .44) / (.576 - .44));
    if (size < .36)
        strength = .32 + .16 * (size - .288) / .072;
    else if (size < .44)
        strength = .48 + .40 * (size - .36) / .08;
    return .85 * strength;
}
export function controllerRumble(source, strength) {
    const pad = source?.gamepad;
    const legacy = pad?.hapticActuators?.[0];
    const effects = pad?.vibrationActuator ?? legacy;
    const pulse = typeof legacy?.pulse === 'function' ? legacy : pad?.vibrationActuator;
    let useEffects = typeof effects?.playEffect === 'function';
    let motor;
    let generation = 0;
    return {
        async beat(duration) {
            const ticket = ++generation, end = performance.now() + duration;
            if (useEffects && effects) {
                motor = effects;
                try {
                    const result = await effects.playEffect('dual-rumble', { duration, strongMagnitude: strength, weakMagnitude: strength });
                    if (result === 'complete' || result === 'preempted')
                        return;
                }
                catch { /* Some XR runtimes expose dual-rumble but accept only pulse(). */ }
                if (ticket !== generation)
                    return;
                useEffects = false;
            }
            const remaining = Math.ceil(end - performance.now());
            if (remaining <= 0 || typeof pulse?.pulse !== 'function')
                return;
            motor = pulse;
            try {
                await pulse.pulse(strength, remaining);
            }
            catch { /* Optional hardware may disconnect during a stroke. */ }
        },
        async stop() {
            ++generation;
            const active = motor;
            motor = undefined;
            if (!active)
                return;
            try {
                if (typeof active.reset === 'function')
                    await active.reset();
                else if (typeof active.pulse === 'function')
                    await active.pulse(0, 0);
                else
                    await active.playEffect('dual-rumble', { duration: 0, strongMagnitude: 0, weakMagnitude: 0 });
            }
            catch { /* A finite pulse also expires on a disconnected controller. */ }
        }
    };
}
