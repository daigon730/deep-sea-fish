import * as THREE from 'three';
import { basketRim, baskets } from './lesson.js';
export function createBasketOutline(scene) {
    const { halfX, halfZ, thickness } = basketRim;
    const outer = new THREE.Shape();
    outer.moveTo(-halfX, -halfZ);
    outer.lineTo(-halfX, halfZ);
    outer.lineTo(halfX, halfZ);
    outer.lineTo(halfX, -halfZ);
    outer.closePath();
    const x = halfX - thickness, z = halfZ - thickness, inside = new THREE.Path();
    inside.moveTo(-x, -z);
    inside.lineTo(x, -z);
    inside.lineTo(x, z);
    inside.lineTo(-x, z);
    inside.closePath();
    outer.holes.push(inside);
    const marker = new THREE.Mesh(new THREE.ShapeGeometry(outer), new THREE.MeshBasicMaterial({ color: 0xffdc85, side: THREE.DoubleSide, toneMapped: false }));
    marker.name = 'basket-target';
    marker.rotation.x = -Math.PI / 2;
    marker.visible = false;
    scene.add(marker);
    return (target) => {
        marker.visible = !!target;
        if (target)
            marker.position.set(baskets[target.id].x, basketRim.baseY + basketRim.height + .003, baskets[target.id].z);
    };
}
