import * as THREE from 'three';
// In the source specimen these are the tip of the rostrum on the head joint,
// and the base and tip of the telson in the sixth abdominal joint's coordinates.
const rostrum = new THREE.Vector3(-.047789, .008284, 0);
const telsonBase = new THREE.Vector3(.008197, -.011105, 0);
const telsonTip = new THREE.Vector3(.008352, -.037052, 0);
const stripe = new THREE.DataTexture(new Uint8Array([
    18, 53, 58, 255, 255, 250, 218, 255, 255, 250, 218, 255, 18, 53, 58, 255,
]), 4, 1);
stripe.colorSpace = THREE.SRGBColorSpace;
stripe.needsUpdate = true;
const ink = new THREE.MeshBasicMaterial({ map: stripe, side: THREE.DoubleSide, toneMapped: false,
    transparent: true, depthTest: false, depthWrite: false, forceSinglePass: true });
// Only the strokes have geometry. Their width faces the viewer as the wrist rolls.
export function createShrimpRuler(model, cm) {
    const head = model.getObjectByName('Cephalothorax');
    const abdomen = Array.from({ length: 6 }, (_, i) => model.getObjectByName('Pleomere_' + (i + 1)));
    const tail = abdomen[5];
    // Joint offsets are in their parent's local space. Their lengths calibrate
    // the straight ruler once, independently of the animated head-to-tail chord.
    const modelLength = rostrum.distanceTo(abdomen[0].position)
        + abdomen.slice(1).reduce((sum, joint) => sum + joint.position.length(), 0)
        + telsonBase.length() + telsonBase.distanceTo(telsonTip);
    const segments = 1 + (cm + 1);
    const geometry = new THREE.BufferGeometry();
    const positions = new THREE.BufferAttribute(new Float32Array(segments * 12), 3).setUsage(THREE.DynamicDrawUsage);
    const uvs = [], indices = [];
    for (let i = 0; i < segments; i++) {
        const n = 4 * i;
        uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
        indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
    geometry.setAttribute('position', positions);
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, ink);
    mesh.name = 'shrimp-ruler';
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 10;
    const sight = new THREE.Vector3(), axis = new THREE.Vector3(), normal = new THREE.Vector3();
    const zero = new THREE.Vector3(), end = new THREE.Vector3();
    const width = new THREE.Vector3(), base = new THREE.Vector3(), tip = new THREE.Vector3();
    function stroke(index, a, b, radius) {
        width.subVectors(b, a).cross(sight).normalize().multiplyScalar(radius);
        const n = 4 * index;
        positions.setXYZ(n, a.x - width.x, a.y - width.y, a.z - width.z);
        positions.setXYZ(n + 1, a.x + width.x, a.y + width.y, a.z + width.z);
        positions.setXYZ(n + 2, b.x - width.x, b.y - width.y, b.z - width.z);
        positions.setXYZ(n + 3, b.x + width.x, b.y + width.y, b.z + width.z);
    }
    function update(eye) {
        tail.updateWorldMatrix(true, false);
        const length = modelLength * head.matrixWorld.getMaxScaleOnAxis();
        const unit = length / cm;
        zero.copy(rostrum).applyMatrix4(head.matrixWorld);
        axis.copy(telsonTip).applyMatrix4(tail.matrixWorld).sub(zero);
        if (axis.lengthSq() < 1e-10)
            axis.copy(abdomen[0].position).sub(rostrum).transformDirection(head.matrixWorld);
        axis.normalize();
        sight.subVectors(eye, zero);
        const distance = sight.length();
        sight.normalize();
        normal.crossVectors(sight, axis);
        if (normal.lengthSq() < 1e-8) {
            normal.set(0, 1, 0);
            if (Math.abs(axis.y) > .9)
                normal.set(1, 0, 0);
            normal.projectOnPlane(axis);
        }
        normal.normalize();
        zero.addScaledVector(normal, unit * 1.6).addScaledVector(sight, unit * .85);
        end.copy(zero).addScaledVector(axis, length);
        const radius = THREE.MathUtils.clamp(distance * .0028, .0018, unit * .19);
        stroke(0, zero, end, radius);
        for (let mark = 0; mark <= cm; mark++) {
            base.copy(zero).addScaledVector(axis, mark * unit);
            const longMark = mark === 0 || mark === cm || mark % 5 === 0;
            tip.copy(base).addScaledVector(normal, unit * (longMark ? .86 : .48));
            stroke(1 + mark, base, tip, radius);
        }
        positions.needsUpdate = true;
        mesh.visible = true;
    }
    return { mesh, update, dispose() { mesh.removeFromParent(); geometry.dispose(); } };
}
