import * as THREE from 'three';
import { sortingTable } from './lesson.js';
import { createBasketOutline } from './basket-outline.js';
import { controllerRumble, gripStrength, sampleStruggle } from './struggle.js';
import { createDeckGlove, palmContact } from './glove.js';
// Quest shares immersive mode across tabs. Keep the lock through the native
// permission prompt and release it when the session actually ends.
function requestDeckSession(request) {
    if (!navigator.locks)
        return request();
    return new Promise((resolve, reject) => {
        void navigator.locks.request('trawl-deck:immersive-vr', { ifAvailable: true }, async (lock) => {
            if (!lock)
                throw new Error('別の選別台がVRを開始中か使用中です。そちらのVRを閉じるか、開始確認を取り消してから再試行してください。');
            const session = await request();
            const ended = new Promise(done => session.addEventListener('end', () => done(), { once: true }));
            resolve(session);
            await ended;
        }).catch(reject);
    });
}
function startError(error) {
    if (error instanceof DOMException) {
        switch (error.name) {
            case 'InvalidStateError':
            case 'NotSupportedError':
                return new Error('VRを開始できませんでした。ほかのVR体験や開始確認を閉じて再試行してください。何も開いていない場合はQuest Browserを再起動してください。', { cause: error });
            case 'NotAllowedError':
            case 'SecurityError':
                return new Error('Quest Browserで選別台を手前に表示し、VR開始を押してください。権限の確認が出たら、このサイトのVRを許可してください。', { cause: error });
        }
    }
    return new Error('Quest BrowserでVRの開始を再試行してください。', { cause: error });
}
export function createImmersive(scene, renderer, onAction, deck, onVisibility) {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    const rig = new THREE.Group();
    const eyes = new THREE.PerspectiveCamera(54, 1, .06, 550);
    rig.add(eyes);
    scene.add(rig);
    rig.visible = false;
    const sheet = document.createElement('canvas');
    sheet.width = 768;
    sheet.height = 790;
    const ctx = sheet.getContext('2d');
    const texture = new THREE.CanvasTexture(sheet);
    texture.colorSpace = THREE.SRGBColorSpace;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(.84, .864), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    rig.add(panel);
    let actions = [], base = 0, rowHeight = 72, pending = false;
    function setPanel(state) {
        actions = state.buttons;
        ctx.fillStyle = '#123e43';
        ctx.fillRect(0, 0, 768, 790);
        ctx.fillStyle = '#fae7c2';
        ctx.font = 'bold 38px sans-serif';
        ctx.fillText(state.title, 30, 53);
        ctx.fillStyle = '#fff9ec';
        ctx.font = '26px sans-serif';
        const lines = [];
        let line = '';
        for (const c of state.note) {
            if (ctx.measureText(line + c).width > 700) {
                lines.push(line);
                line = '';
            }
            line += c;
        }
        if (line)
            lines.push(line);
        lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, 30, 101 + i * 33));
        base = 194;
        rowHeight = Math.min(72, Math.floor((sheet.height - base - 12) / actions.length));
        actions.forEach((button, i) => {
            ctx.fillStyle = i === actions.length - 1 ? '#3a5657' : '#f1ead7';
            ctx.fillRect(30, base + i * rowHeight, 708, rowHeight - 9);
            ctx.fillStyle = i === actions.length - 1 ? '#f7f6eb' : '#153f43';
            ctx.font = 'bold 28px sans-serif';
            ctx.fillText(button.text, 56, base + i * rowHeight + rowHeight * .57);
        });
        texture.needsUpdate = true;
    }
    const ray = new THREE.Raycaster();
    const heldPosition = new THREE.Vector3();
    const orientation = new THREE.Quaternion();
    const hands = [];
    const eye = new THREE.Vector3();
    const recordKey = 'trawl:wrist-check:v2';
    let records = {};
    try {
        records = JSON.parse(localStorage.getItem(recordKey) || '{}') ?? {};
    }
    catch { /* Storage may be disabled. */ }
    const status = { left: '魚を握る', right: '魚を握る' };
    const profiles = { left: '', right: '' };
    const badge = document.createElement('canvas');
    badge.width = 900;
    badge.height = 150;
    const badgeCtx = badge.getContext('2d');
    const badgeTexture = new THREE.CanvasTexture(badge);
    badgeTexture.colorSpace = THREE.SRGBColorSpace;
    const readout = new THREE.Mesh(new THREE.PlaneGeometry(.84, .14), new THREE.MeshBasicMaterial({ map: badgeTexture, toneMapped: false }));
    readout.name = 'wrist-check';
    readout.position.set(0, .512, .004);
    panel.add(readout);
    function showStatus() {
        badgeCtx.fillStyle = '#123e43';
        badgeCtx.fillRect(0, 0, 900, 150);
        badgeCtx.fillStyle = '#fae7c2';
        badgeCtx.font = 'bold 35px sans-serif';
        badgeCtx.fillText('手首の動き', 24, 45);
        for (const [i, side] of ['left', 'right'].entries()) {
            const profile = profiles[side], saved = records[side];
            const recorded = !!saved && (!profile || saved.profile === profile);
            const label = recorded ? '記録できました' : status[side];
            readout.userData[side] = label;
            badgeCtx.fillStyle = recorded ? '#c1f3c9' : '#fff9ec';
            badgeCtx.font = 'bold 35px sans-serif';
            badgeCtx.fillText((i ? '右　' : '左　') + label, 24 + i * 442, 98);
            const source = profile || saved?.profile || '';
            badgeCtx.font = '24px sans-serif';
            badgeCtx.fillText(/touch/i.test(source) ? 'Touch' : /hand/i.test(source) ? '手のトラッキング' : source ? 'コントローラー' : '入力待ち', 24 + i * 442, 135);
        }
        badgeTexture.needsUpdate = true;
    }
    showStatus();
    for (let i = 0; i < 2; i++) {
        const hand = renderer.xr.getController(i);
        const grip = renderer.xr.getControllerGrip(i);
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -.17), new THREE.Vector3(0, 0, -4.2)]), new THREE.LineBasicMaterial({ color: 0xffcd81 }));
        hand.add(line);
        rig.add(hand, grip);
        const highlight = createBasketOutline(scene);
        let target, endTimer;
        const glove = createDeckGlove();
        rig.add(glove.frame);
        let input;
        const track = () => glove.track(input, grip, hand);
        let held;
        const oldForward = new THREE.Vector3(), oldPalm = new THREE.Vector3(), forward = new THREE.Vector3(), palm = new THREE.Vector3();
        const transport = new THREE.Quaternion(), cross = new THREE.Vector3(), rolled = new THREE.Vector3();
        let twist = 0, minRoll = 0, maxRoll = 0, sleeveError = 0, palmError = 0;
        let measured = false, validPrevious = false;
        function measure(initial) {
            if (!input || input.handedness === 'none' || !held?.fish)
                return;
            const side = input.handedness;
            const profile = input.profiles?.[0] ?? 'tracked-pointer';
            if (measured)
                return;
            forward.set(0, 0, -1).applyQuaternion(hand.quaternion);
            palm.set(side === 'right' ? -1 : 1, 0, 0).applyQuaternion(input.gripSpace ? grip.quaternion : hand.quaternion);
            palm.addScaledVector(forward, -palm.dot(forward));
            if (palm.lengthSq() < 1e-6) {
                validPrevious = false;
                return;
            }
            palm.normalize();
            if (!initial && validPrevious) {
                rolled.copy(oldPalm).applyQuaternion(transport.setFromUnitVectors(oldForward, forward));
                twist += THREE.MathUtils.radToDeg(Math.atan2(forward.dot(cross.crossVectors(rolled, palm)), rolled.dot(palm)));
                minRoll = Math.min(minRoll, twist);
                maxRoll = Math.max(maxRoll, twist);
            }
            validPrevious = true;
            oldForward.copy(forward);
            oldPalm.copy(palm);
            sleeveError = Math.max(sleeveError, THREE.MathUtils.radToDeg(forward.angleTo(cross.set(0, 0, -1).applyQuaternion(glove.frame.quaternion))));
            palmError = Math.max(palmError, THREE.MathUtils.radToDeg(palm.angleTo(cross.set(0, 1, 0).applyQuaternion(glove.frame.quaternion))));
            if (maxRoll - minRoll < 12)
                return;
            measured = true;
            records[side] = { profile, turnDegrees: maxRoll - minRoll, sleeveError, palmError };
            try {
                localStorage.setItem(recordKey, JSON.stringify(records));
            }
            catch { /* Keep the visible record for this session. */ }
            showStatus();
        }
        function move(now) {
            if (!held)
                return;
            if (!glove.frame.visible) {
                release(false);
                return;
            }
            if (endTimer !== undefined)
                return;
            const stroke = sampleStruggle(now - held.started);
            glove.frame.localToWorld(heldPosition.copy(palmContact));
            glove.frame.getWorldQuaternion(orientation);
            if (!deck.hold(held.key, heldPosition, orientation, stroke)) {
                release(false);
                return;
            }
            hand.updateWorldMatrix(true, false);
            ray.setFromXRController(hand);
            target = deck.target(held.key, ray.intersectObject(panel, false).length ? undefined : ray);
            highlight(target);
            measure(false);
            if (stroke.beat !== held.lastBeat && stroke.remaining > 0) {
                held.lastBeat = stroke.beat;
                void held.rumble.beat(stroke.remaining);
            }
        }
        function release(score) {
            clearTimeout(endTimer);
            endTimer = undefined;
            if (!held)
                return;
            const { key, rumble } = held;
            held = undefined;
            void rumble.stop();
            deck.release(key, score, score ? target : undefined);
            target = undefined;
            highlight();
            if (input && input.handedness !== 'none') {
                status[input.handedness] = '魚を握る';
                showStatus();
            }
        }
        hand.addEventListener('connected', event => {
            input = event.data;
            if (input.handedness !== 'none') {
                profiles[input.handedness] = input.profiles?.[0] ?? 'tracked-pointer';
                showStatus();
            }
        });
        const clear = () => {
            release(false);
            if (input && input.handedness !== 'none')
                profiles[input.handedness] = '';
            input = undefined;
            glove.reset();
            showStatus();
        };
        hands.push({ clear, track, drop: () => release(false), update(now, dt) { move(now); glove.pose(held ?? null, dt); } });
        function beginGrab(source, button) {
            if (endTimer !== undefined && held?.button === button)
                release(false);
            if (held || !renderer.xr.isPresenting)
                return;
            track();
            if (!glove.frame.visible)
                return;
            hand.updateWorldMatrix(true, false);
            ray.setFromXRController(hand);
            if (ray.intersectObject(panel, false).length)
                return;
            const target = deck.interact(ray, 'grab');
            if (!target)
                return;
            const now = performance.now();
            held = { ...target, button, started: now, lastBeat: -1, rumble: controllerRumble(source, gripStrength(target.length)) };
            measured = validPrevious = false;
            minRoll = maxRoll = twist = sleeveError = palmError = 0;
            if (source.handedness !== 'none') {
                status[source.handedness] = target.fish ? '手首を返す' : '深海魚で計測';
                showStatus();
            }
            measure(true);
            move(now);
        }
        function drop() { track(); move(performance.now()); release(true); }
        const owns = (button) => held?.button === button;
        function end(button) {
            if (!owns(button) || endTimer !== undefined)
                return;
            track();
            move(performance.now());
            // An end without a completed action cancels. Preserve the release pose
            // if the runtime delivers the matching completion just after the end.
            if (held)
                endTimer = window.setTimeout(() => release(false), 80);
        }
        hand.addEventListener('squeezestart', e => beginGrab(e.data, 'grip'));
        hand.addEventListener('selectstart', e => beginGrab(e.data, 'trigger'));
        hand.addEventListener('squeeze', () => { if (owns('grip'))
            drop(); });
        hand.addEventListener('squeezeend', () => end('grip'));
        hand.addEventListener('selectend', () => end('trigger'));
        hand.addEventListener('disconnected', clear);
        hand.addEventListener('select', () => {
            if (owns('trigger')) {
                drop();
                return;
            }
            if (held)
                return;
            ray.setFromXRController(hand);
            const uv = ray.intersectObject(panel, false)[0]?.uv;
            if (uv) {
                const y = (1 - uv.y) * sheet.height - base, x = uv.x * sheet.width;
                if (x < 30 || x > 738 || y < 0 || y % rowHeight > rowHeight - 9)
                    return;
                const hit = actions[Math.floor(y / rowHeight)];
                if (hit) {
                    if (hit.id === 'exit-vr')
                        void renderer.xr.getSession()?.end();
                    else
                        onAction(hit.id);
                }
                return;
            }
            deck.interact(ray, 'select');
        });
    }
    function position(stage) {
        const sorting = stage === 'sort';
        readout.visible = sorting;
        rig.position.set(0, sorting ? 1.90 : 2.05, sorting ? sortingTable.depth / 2 + .2 : 2.9);
        // Leave the line of sight from the learner's hand to the right rear basket clear.
        panel.position.set(1, sorting ? .39 : -.16, -1.54);
        panel.lookAt(rig.position);
    }
    function finish() { hands.forEach(h => h.clear()); rig.visible = false; renderer.setAnimationLoop(null); }
    renderer.xr.addEventListener('sessionend', finish);
    let abandoned = false;
    function end() {
        if (pending)
            abandoned = true;
        if (renderer.xr.isPresenting)
            return renderer.xr.getSession()?.end();
    }
    window.addEventListener('pagehide', () => { void end()?.catch(() => { }); });
    async function enter(stage, tick) {
        if (!navigator.xr || pending || renderer.xr.isPresenting)
            return;
        pending = true;
        abandoned = false;
        let session;
        try {
            session = await requestDeckSession(async () => {
                if (abandoned)
                    throw new Error('VRの開始を中断しました。');
                try {
                    return await navigator.xr.requestSession('immersive-vr');
                }
                catch (error) {
                    throw startError(error);
                }
            });
            if (abandoned) {
                await session.end();
                return;
            }
            const currentSession = session;
            currentSession.addEventListener('visibilitychange', () => {
                if (currentSession.visibilityState !== 'visible')
                    hands.forEach(h => h.drop());
                onVisibility();
            });
            position(stage);
            rig.visible = true;
            await renderer.xr.setSession(session);
            if (abandoned) {
                await end();
                return;
            }
            let last = performance.now();
            renderer.setAnimationLoop(time => {
                if (!renderer.xr.isPresenting)
                    return;
                const now = performance.now(), dt = Math.max(0, (now - last) / 1000);
                last = now;
                tick(time);
                for (const h of hands)
                    h.track();
                for (const h of hands)
                    h.update(now, dt);
                const views = renderer.xr.getCamera().cameras;
                if (views.length) {
                    eye.copy(views[0].position);
                    if (views.length > 1)
                        eye.lerp(views[1].position, .5);
                    deck.updateRulers(rig.localToWorld(eye));
                }
                renderer.render(scene, eyes);
            });
        }
        catch (error) {
            if (session) {
                await session.end().catch(() => { });
                finish();
                throw new Error('VRの描画を開始できませんでした。選別台に戻って再試行してください。', { cause: error });
            }
            if (!abandoned)
                throw error;
        }
        finally {
            pending = false;
        }
    }
    return { enter, position, setPanel, get active() { return renderer.xr.isPresenting; },
        get visible() { return renderer.xr.getSession()?.visibilityState === 'visible'; }, end };
}
