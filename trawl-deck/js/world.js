import * as THREE from 'three';
import { createSeascape } from './seascape.js';
import { createSpecimens } from './specimens.js';
import { createImmersive } from './immersive.js';
import { createBasketOutline } from './basket-outline.js';
import { baskets, basketIds, basketRim, sortingTable } from './lesson.js';
export function createWorld(canvas, inputs) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
    const scene = new THREE.Scene();
    const highlight = createBasketOutline(scene);
    const sea = createSeascape(scene);
    const specimens = createSpecimens(scene);
    const opening = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(basketRim.baseY + basketRim.height));
    const crates = basketIds.map(id => {
        const { x, z } = baskets[id], { halfX, halfZ, baseY, height } = basketRim;
        return { id, box: new THREE.Box3(new THREE.Vector3(x - halfX, baseY, z - halfZ), new THREE.Vector3(x + halfX, baseY + height, z + halfZ)) };
    });
    const basketHit = new THREE.Vector3();
    const xr = createImmersive(scene, renderer, inputs.action, {
        updateRulers: specimens.updateRulers,
        target(key, ray) { return specimens.basketBelow(key) ?? (ray ? overBasket(ray) : undefined); },
        interact(ray, action) {
            if (stage !== 'sort' || !inputs.canHandle())
                return null;
            const bin = overBasket(ray);
            if (action === 'select' && bin) {
                inputs.deposit(bin.id, false, undefined, bin);
                return null;
            }
            const key = specimens.hit(ray);
            if (key === null || !inputs.select(key))
                return null;
            return action === 'grab' ? specimens.grab(key) : null;
        },
        hold(key, position, orientation, stroke) {
            return stage === 'sort' && specimens.holdAt(key, position, orientation, stroke, inputs.reducedMotion());
        },
        release(key, score, bin) { specimens.release(key, score, bin); },
    }, inputs.audioVisibility);
    renderer.xr.addEventListener('sessionstart', inputs.xrChanged);
    renderer.xr.addEventListener('sessionend', inputs.xrChanged);
    const camera = new THREE.PerspectiveCamera(42, 1, .05, 550);
    let stage = 'intro', yaw = 0, pitch = 0;
    function aim() {
        const sort = stage === 'sort';
        camera.position.set(0, sort ? 5.6 : 3.1, sort ? 2.40 : 5.6);
        const target = new THREE.Vector3(0, sort ? 1.04 : 1, sort ? .22 : -3.8);
        const direction = target.sub(camera.position).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
        camera.lookAt(camera.position.clone().add(direction));
    }
    function reset() { yaw = 0; pitch = 0; aim(); }
    function turn(dx, dy) {
        if (stage === 'sort')
            specimens.rotate(dx * .011);
        else {
            yaw = THREE.MathUtils.clamp(yaw + dx * .002, -.85, .85);
            pitch = THREE.MathUtils.clamp(pitch + dy * .002, -.30, .3);
            aim();
        }
    }
    const ray = new THREE.Raycaster();
    const halfWidth = sortingTable.width / 2, halfDepth = sortingTable.depth / 2;
    const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.04);
    function overBasket(pointerRay) {
        let nearest = Infinity, target;
        for (const { id, box } of crates) {
            // From above the first hit is on the opening. From the side the visible wall is selectable too.
            if (!pointerRay.ray.intersectBox(box, basketHit))
                continue;
            const distance = pointerRay.ray.origin.distanceToSquared(basketHit);
            if (distance < nearest) {
                nearest = distance;
                target = { id, x: basketHit.x, z: basketHit.z };
            }
        }
        return target;
    }
    function aimPointer(e) {
        const rect = canvas.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height), camera);
    }
    const dragPoint = new THREE.Vector3();
    function dragToPointer() {
        const bin = overBasket(ray);
        highlight(bin);
        if (bin) {
            specimens.carry(bin.x, bin.z);
            return;
        }
        const hit = ray.ray.intersectPlane(tablePlane, dragPoint);
        if (hit && Math.abs(hit.x) > sortingTable.trayWidth / 2)
            ray.ray.intersectPlane(opening, hit);
        if (hit)
            specimens.carry(THREE.MathUtils.clamp(hit.x, -halfWidth, halfWidth), THREE.MathUtils.clamp(hit.z, -halfDepth, halfDepth));
    }
    let pointer;
    canvas.addEventListener('pointerdown', e => {
        if (pointer || e.button !== 0)
            return;
        aimPointer(e);
        const key = stage === 'sort' && inputs.canHandle() ? specimens.hit(ray) : null;
        pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, distance: 0, key };
        canvas.setPointerCapture(e.pointerId);
        if (key !== null && inputs.select(key))
            specimens.measureSelection();
    });
    canvas.addEventListener('pointermove', e => {
        if (pointer?.id !== e.pointerId)
            return;
        const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
        pointer.distance += Math.abs(dx) + Math.abs(dy);
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        if (pointer.key !== null && inputs.canHandle() && pointer.distance > 4) {
            aimPointer(e);
            dragToPointer();
        }
        else if (stage !== 'sort' || (pointer.key === null && inputs.canHandle()))
            turn(dx, dy);
    });
    canvas.addEventListener('pointerup', e => {
        if (pointer?.id !== e.pointerId)
            return;
        const distance = pointer.distance + Math.abs(e.clientX - pointer.x) + Math.abs(e.clientY - pointer.y);
        const { key } = pointer;
        pointer = undefined;
        if (key !== null)
            specimens.stopRuler(key);
        if (stage !== 'sort' || !inputs.canHandle())
            return;
        aimPointer(e);
        const bin = overBasket(ray);
        if (key !== null && distance >= 4) {
            dragToPointer();
            highlight();
            specimens.dropSelection(bin);
        }
        else if (bin && key === null && distance < 6)
            inputs.deposit(bin.id, false, undefined, bin);
        else if (key !== null)
            specimens.restore();
    });
    canvas.addEventListener('lostpointercapture', () => {
        highlight();
        if (pointer && pointer.key !== null) {
            specimens.stopRuler(pointer.key);
            specimens.restore();
        }
        pointer = undefined;
    });
    canvas.addEventListener('keydown', e => {
        if (stage === 'sort') {
            if (!inputs.canHandle())
                return;
            const shortcuts = { ArrowLeft: 'previous-item', ArrowRight: 'next-item', r: 'turn', R: 'turn', Enter: 'fish', ' ': 'fish', '1': 'fish', '2': 'small', '3': 'medium', '4': 'large' };
            if (shortcuts[e.key]) {
                e.preventDefault();
                inputs.action(shortcuts[e.key]);
            }
        }
        else {
            const direction = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, 14], ArrowDown: [0, -14] };
            if (direction[e.key]) {
                e.preventDefault();
                turn(...direction[e.key]);
            }
        }
    });
    let width = 0, height = 0, lastSeconds = 0;
    function draw(next, p, seconds, still) {
        if (stage !== next) {
            stage = next;
            reset();
            xr.position(next);
            width = 0;
        }
        const dt = Math.max(0, seconds - lastSeconds);
        lastSeconds = seconds;
        if (next === 'sort' && dt > 0)
            specimens.advanceDrops(dt, (key, bin) => inputs.deposit(bin, true, key));
        sea.update(next, p, seconds, still);
        if (xr.active)
            return;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h)
            return;
        if (width !== w || height !== h) {
            width = w;
            height = h;
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.fov = 42;
            if (stage === 'sort') {
                camera.updateMatrixWorld();
                let tangent = 0;
                for (const x of [-halfWidth, halfWidth])
                    for (const y of [1.03 - sortingTable.basketDrop, 1.35])
                        for (const z of [-halfDepth, halfDepth]) {
                            const corner = camera.worldToLocal(new THREE.Vector3(x, y, z));
                            tangent = Math.max(tangent, 1.05 * Math.abs(corner.x) / (camera.aspect * -corner.z), 1.26 * Math.abs(corner.y) / -corner.z);
                        }
                camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tangent));
            }
            camera.updateProjectionMatrix();
        }
        specimens.updateRulers(camera.position);
        renderer.render(scene, camera);
    }
    aim();
    return { specimens, xr, reset, draw };
}
