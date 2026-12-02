import * as THREE from 'three';
// In the authored glove the wrist is at +Z, the fingers point along -Z, and the palm faces +Y.
// The fish lies across the palm, between the curled fingers and the thumb.
export const palmContact = new THREE.Vector3(0, .015, -.061);
const segments = 12;
const rubber = new THREE.Color(0x489c98), tip = new THREE.Color(0x347c80);
const cuff = new THREE.Color(0x274f59), trim = new THREE.Color(0xd5b56d);
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .57 });
let gloveGeometry;
function gloveShape(pose, radius, height) {
    const vertices = [], colors = [], indices = [];
    const up = new THREE.Vector3(), across = new THREE.Vector3(), around = new THREE.Vector3();
    function ring(center, width, depth, color, join) {
        const start = vertices.length / 3;
        for (let j = 0; j < segments; j++) {
            const angle = 2 * Math.PI * j / segments, x = width * Math.cos(angle), y = depth * Math.sin(angle);
            vertices.push(center.x + across.x * x + around.x * y, center.y + across.y * x + around.y * y, center.z + across.z * x + around.z * y);
            colors.push(color.r, color.g, color.b);
            if (join) {
                const a = start - segments + j, b = start - segments + (j + 1) % segments;
                indices.push(a, b, a + segments, b, b + segments, a + segments);
            }
        }
    }
    function body(profile, shades) {
        across.set(1, 0, 0);
        around.set(0, -1, 0);
        profile.forEach(([z, width, depth], i) => {
            ring(new THREE.Vector3(0, 0, z), width, depth, shades[i], i > 0);
        });
    }
    const cloth = new THREE.Color(0x3f606b), fold = new THREE.Color(0x344f5a);
    body([[.194, .002, .002], [.184, .038, .031], [.158, .041, .034], [.128, .039, .031], [.117, .043, .032],
        [.111, .037, .030], [.082, .036, .028], [.074, .038, .028], [.050, .030, .021]], [fold, cloth, cloth, fold, cloth, fold, cloth, cloth, fold]);
    body([[.064, .001, .001], [.064, .036, .024], [.058, .037, .025], [.054, .035, .024], [.026, .031, .019], [.016, .030, .018]], [cuff, cuff, trim, cuff, cuff, rubber]);
    body([[.029, .026, .016], [.011, .034, .019], [-.012, .042, .019], [-.036, .045, .017], [-.054, .043, .014], [-.063, .034, .009], [-.064, .001, .001]], [rubber, rubber, rubber, rubber, rubber, rubber, rubber]);
    function digit(points, width) {
        const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
        for (let i = 0; i <= 28; i++) {
            const t = i / 28, center = curve.getPointAt(t), direction = curve.getTangentAt(t);
            up.set(1, 0, 0);
            across.copy(up).addScaledVector(direction, -direction.x).normalize();
            around.crossVectors(direction, across);
            const end = t > .82 ? Math.sqrt(Math.max(.002, 1 - ((t - .82) / .18) ** 2)) : 1;
            const r = width * (1 - .21 * t) * end;
            ring(center, r, r * .91, rubber.clone().lerp(tip, Math.max(0, (t - .50) * 1.5)), i > 0);
        }
    }
    // Follow the curved torso from below the flank to the top. Each finger
    // finishes at a different angle, with the little finger curling further inward.
    const z = palmContact.z;
    for (const [x, length, width] of [[-.029, .078, .0108], [-.009, .087, .011], [.012, .081, .0103], [.032, .061, .0091]]) {
        const base = [x, 0, -.047 + (x > .025 ? .008 : 0)];
        const path = [base];
        if (pose === 'closed') {
            const reach = length / .087;
            const knuckle = .85 + .15 * reach, halfHeight = height * .5 * knuckle + width * .68;
            const curl = x < -.02 ? 2.91 : x > .025 ? 2.52 : x > 0 ? 3.16 : 3.28;
            for (let j = 0; j <= 10; j++) {
                const t = j / 10, angle = -1.13 + t * curl;
                path.push([x * (1 + .055 * Math.sin(t * Math.PI) - .09 * t * t),
                    palmContact.y + height * .5 * knuckle + halfHeight * Math.sin(angle),
                    z - (radius * knuckle + width * .76) * Math.cos(angle) + .010 * (1 - reach)]);
            }
        }
        else if (pose === 'curl') {
            const bend = 1.45 + .25 * length / .087;
            for (let j = 1; j <= 9; j++) {
                const t = j / 9;
                path.push([x * (1 + .10 * t), length * (1 - Math.cos(bend * t)) / bend, base[2] - length * Math.sin(bend * t) / bend]);
            }
        }
        else {
            path.push([x * 1.08, .001, -.055 - length * .28], [x * 1.16, .005, -.055 - length * .60], [x * 1.22, .014, -.055 - length * .86], [x * 1.25, .023, -.055 - length]);
        }
        digit(path, width);
    }
    const thumb = [[-.028, -.001, -.003]];
    if (pose === 'closed') {
        thumb.push([-.041, .007, -.006]);
        for (let j = 0; j <= 9; j++) {
            const t = j / 9, angle = -.85 + t * 2.30;
            thumb.push([-.045 - .009 * Math.sin(t * Math.PI) + .020 * t * t,
                palmContact.y + height * .48 + (height * .48 + .008) * Math.sin(angle),
                z + (radius + .011) * Math.cos(angle) + .005 * (1 - t)]);
        }
    }
    else if (pose === 'curl') {
        thumb.push([-.044, .006, -.012], [-.055, .016, -.024], [-.057, .030, -.034], [-.050, .040, -.042]);
    }
    else
        thumb.push([-.046, .002, -.013], [-.058, .012, -.030], [-.067, .019, -.046], [-.069, .026, -.055]);
    digit(thumb, .013);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}
export function createDeckGlove() {
    if (!gloveGeometry) {
        gloveGeometry = gloveShape('open', 0, 0);
        const closed = [.018, .082].flatMap(height => [.013, .052].map(radius => gloveShape('closed', radius, height)));
        closed.push(gloveShape('curl', 0, 0));
        for (const attr of ['position', 'normal']) {
            gloveGeometry.morphAttributes[attr] = closed.map(g => g.getAttribute(attr));
        }
        gloveGeometry.computeBoundingSphere();
    }
    const mesh = new THREE.Mesh(gloveGeometry, material);
    mesh.name = 'deck-glove';
    const frame = new THREE.Group();
    frame.name = 'deck-hand-frame';
    frame.visible = false;
    frame.add(mesh);
    const back = new THREE.Vector3(), palm = new THREE.Vector3(), side = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const fistCenter = new THREE.Vector3(0, .023, -.055);
    let closure = 0, spread = 0, rise = 0;
    return { frame, mesh,
        track(source, grip, ray) {
            frame.visible = !!source && source.handedness !== 'none' && ray.visible && (!source.gripSpace || grip.visible);
            if (!source || !frame.visible)
                return;
            const anchor = source.gripSpace ? grip : ray;
            const right = source.handedness === 'right';
            mesh.scale.x = right ? -1 : 1;
            // Both poses are relative to the same rig. Aim defines the extended finger
            // and sleeve axis. Grip defines the fist center and the roll of the palm.
            back.set(0, 0, 1).applyQuaternion(ray.quaternion);
            palm.set(right ? -1 : 1, 0, 0).applyQuaternion(anchor.quaternion);
            side.crossVectors(palm, back);
            if (side.lengthSq() < 1e-6)
                side.set(0, 1, 0).applyQuaternion(ray.quaternion).multiplyScalar(right ? 1 : -1);
            side.normalize();
            palm.crossVectors(back, side);
            frame.quaternion.setFromRotationMatrix(basis.makeBasis(side, palm, back));
            frame.position.copy(fistCenter).applyQuaternion(frame.quaternion).negate().add(anchor.position);
        },
        pose(target, dt) {
            if (target) {
                spread = THREE.MathUtils.clamp((target.depth / 2 - .013) / .039, 0, 1);
                rise = THREE.MathUtils.clamp((target.height - .018) / .064, 0, 1);
            }
            closure = THREE.MathUtils.damp(closure, target === null ? 0 : 1, target ? 19 : 22, dt);
            const weights = mesh.morphTargetInfluences, closed = closure * closure;
            weights[0] = closed * (1 - rise) * (1 - spread);
            weights[1] = closed * (1 - rise) * spread;
            weights[2] = closed * rise * (1 - spread);
            weights[3] = closed * rise * spread;
            weights[4] = 2 * closure * (1 - closure);
        }, reset() { closure = 0; mesh.morphTargetInfluences.fill(0); frame.visible = false; } };
}
