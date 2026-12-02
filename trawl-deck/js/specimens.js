import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { createShrimpRuler } from './shrimp-ruler.js';
import { baskets, basketIds, basketAt, basketRim, destination, shrimpExamples, shrimpDisplayLength, sortingTable } from './lesson.js';
const surfaceY = 1.04;
const speciesIds = ['takaebi', 'akakasago', 'kihoubou', 'sumikuiuo'];
const block = new THREE.BoxGeometry();
function box(parent, size, at, material) {
    const mesh = new THREE.Mesh(block, material);
    mesh.scale.set(size[0], size[1], size[2]);
    mesh.position.set(at[0], at[1], at[2]);
    parent.add(mesh);
    return mesh;
}
function coating(color, roughness = 0.65, metalness = 0) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
// One instance batch for each crate keeps the openings real from every angle.
function basket(parent, id) {
    const bin = baskets[id];
    const crate = new THREE.Group();
    crate.name = 'basket-' + id;
    crate.position.set(bin.x, basketRim.baseY, bin.z);
    parent.add(crate);
    const plastic = new THREE.MeshStandardMaterial({ color: bin.color, roughness: .52 });
    const bars = [];
    const matrix = new THREE.Matrix4();
    function bar(x, y, z, width, height, depth) {
        matrix.makeScale(width, height, depth).setPosition(x, y, z);
        bars.push(matrix.clone());
    }
    bar(0, 0.015, 0, .82, .03, 1.07);
    for (const sign of [-1, 1]) {
        const { halfX, halfZ, thickness } = basketRim;
        bar(0, .226, sign * (halfX - thickness / 2), 2 * halfZ, .046, thickness);
        bar(sign * (halfZ - thickness / 2), .226, 0, thickness, .046, 2 * halfX);
        for (const y of [.07, .14]) {
            bar(0, y, sign * .515, .81, .024, .027);
            bar(sign * .397, y, 0, .03, .024, 1.03);
        }
        for (let i = -3; i <= 3; i++)
            bar(i * .126, .118, sign * .515, .025, .218, .029);
        for (let i = -4; i <= 4; i++)
            bar(sign * .397, .118, i * .122, .028, .218, .025);
    }
    const cage = new THREE.InstancedMesh(block, plastic, bars.length);
    bars.forEach((m, index) => cage.setMatrixAt(index, m));
    cage.rotation.y = Math.PI / 2;
    cage.scale.y = 1.18;
    crate.add(cage);
    const label = document.createElement('canvas');
    label.width = 384;
    label.height = 112;
    const ctx = label.getContext('2d');
    ctx.fillStyle = bin.color;
    ctx.fillRect(0, 0, label.width, label.height);
    ctx.strokeStyle = '#eee8cf';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 378, 106);
    ctx.font = 'bold 70px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff9e7';
    ctx.fillText(bin.name, 192, 59);
    const texture = new THREE.CanvasTexture(label);
    texture.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(.76, .215), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, side: THREE.DoubleSide }));
    plaque.name = 'basket-label';
    plaque.position.set(0, .325, .34);
    plaque.rotation.x = -1.43;
    crate.add(plaque);
}
function workbench() {
    const bench = new THREE.Group();
    const { width, depth, trayZ, trayWidth, trayDepth, basketDrop } = sortingTable;
    const steel = coating(0x648888, .4, .4);
    const frame = coating(0x436060, .54, .22);
    const deckFinish = coating(0xb1c6bd);
    box(bench, [width, .09, depth], [0, .956 - basketDrop, 0], steel);
    box(bench, [width - .07, .024, depth - .04], [0, 1.012 - basketDrop, 0], deckFinish);
    box(bench, [trayWidth + .04, basketDrop, trayDepth + .04], [0, 1.024 - basketDrop / 2, trayZ], deckFinish);
    const tray = coating(0xb8c6d1);
    box(bench, [trayWidth, .018, trayDepth], [0, surfaceY - .009, trayZ], tray).name = 'catch-tray';
    for (const sign of [-1, 1]) {
        box(bench, [trayWidth + .032, .038, .033], [0, surfaceY + .008, trayZ + sign * trayDepth / 2], tray);
        box(bench, [.032, .038, trayDepth + .033], [sign * trayWidth / 2, surfaceY + .008, trayZ], tray);
    }
    const legX = width / 2 - .18, legZ = depth / 2 - .18, legHeight = .92 - basketDrop;
    for (const x of [-legX, legX]) {
        for (const z of [-legZ, legZ])
            box(bench, [.065, legHeight, .065], [x, legHeight / 2, z], frame);
        box(bench, [.04, .045, 2 * legZ], [x, .24, 0], frame);
    }
    box(bench, [2 * legX, .045, .04], [0, .24, -legZ], frame);
    for (const x of [-.92, .92])
        box(bench, [.035, .57, .035], [x, 1.06, -1.26], frame);
    for (const id of basketIds)
        basket(bench, id);
    return bench;
}
function landed(root, id) {
    const tilt = new THREE.Group();
    tilt.add(root);
    tilt.rotation.x = id === 'takaebi' ? -1.30 : -1.25;
    const bounds = new THREE.Box3().setFromObject(tilt, true);
    const center = bounds.getCenter(new THREE.Vector3());
    const length = bounds.max.x - bounds.min.x;
    // The shrimp's longest antennae reach far ahead of its thorax. Put the
    // interaction pivot on its body, where a learner is likely to point.
    const pivotX = center.x + (id === 'takaebi' ? length * .18 : 0);
    const pivotZ = center.z - (id === 'takaebi' ? length * .067 : 0);
    tilt.position.set(-pivotX, -bounds.min.y, -pivotZ);
    const wrapper = new THREE.Group();
    wrapper.add(tilt);
    wrapper.scale.setScalar(1 / length);
    wrapper.updateMatrixWorld(true);
    return wrapper;
}
function prepareModel(root, id, clips) {
    const surfaces = [];
    const shapes = new Map();
    const colors = new Set();
    function shapeFor(material) {
        const cached = shapes.get(material);
        if (cached)
            return cached;
        const original = material;
        const shape = new THREE.MeshLambertMaterial({
            color: 0x58979b, map: original.map, alphaTest: original.alphaTest,
            opacity: original.opacity, transparent: original.transparent, side: original.side,
            depthWrite: original.depthWrite, toneMapped: false,
        });
        // The original alpha cuts away the empty regions of photographed fins.
        shape.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = diffuse;');
        };
        shapes.set(material, shape);
        return shape;
    }
    root.traverse(node => {
        if (!(node instanceof THREE.Mesh))
            return;
        const photo = node.material;
        const materials = Array.isArray(photo) ? photo : [photo];
        materials.forEach(material => colors.add(material));
        const shape = Array.isArray(photo) ? photo.map(shapeFor) : shapeFor(photo);
        surfaces.push({ mesh: node, photo, shape });
    });
    // The local specimens have photograph-based colour atlases. Retain those
    // colours in daylight while allowing a little of the deck light to show.
    for (const material of colors) {
        material.toneMapped = false;
        material.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(diffuseColor.rgb, min(outgoingLight, vec3(1.0)), 0.33);\n#include <opaque_fragment>');
        };
    }
    const clip = clips.find(c => c.name.toLowerCase() === (id === 'takaebi' ? 'escape' : 'swim'));
    const motion = clip && new THREE.AnimationMixer(root).clipAction(clip);
    return { root: landed(root, id), surfaces, motion };
}
// Measure the torso at the existing pickup pivot. Percentiles keep thin fins
// and antennae from setting the opening between the thumb and fingertips.
function bodySection(parts) {
    const ys = [], zs = [];
    for (const { geometry } of parts) {
        const pos = geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++)
            if (Math.abs(pos.getX(i)) < .085) {
                ys.push(pos.getY(i));
                zs.push(pos.getZ(i));
            }
    }
    if (!ys.length)
        return { base: 0, center: 0, depth: .13, height: .13 };
    ys.sort((a, b) => a - b);
    zs.sort((a, b) => a - b);
    const lo = Math.floor((ys.length - 1) * .12), hi = Math.ceil((ys.length - 1) * .88);
    return { base: ys[lo], center: (zs[lo] + zs[hi]) / 2, depth: zs[hi] - zs[lo], height: ys[hi] - ys[lo] };
}
async function loadModels() {
    const loader = new GLTFLoader();
    const detailed = new Map();
    const [reduced] = await Promise.all([
        loader.loadAsync('./models/catch-lod.glb'),
        ...speciesIds.map(async (id) => {
            const source = await loader.loadAsync('./models/' + id + '.glb');
            detailed.set(id, prepareModel(source.scene, id, source.animations));
        }),
    ]);
    const parts = new Map();
    for (const id of speciesIds) {
        const model = detailed.get(id);
        const originals = new Map();
        for (const part of model.surfaces) {
            const photos = Array.isArray(part.photo) ? part.photo : [part.photo];
            const shapes = Array.isArray(part.shape) ? part.shape : [part.shape];
            photos.forEach((photo, index) => originals.set(photo.name, { photo, shape: shapes[index] }));
        }
        const source = reduced.scene.getObjectByName(id + '_landed');
        const normal = landed(source, id);
        const meshes = [];
        normal.traverse(node => {
            if (!(node instanceof THREE.Mesh))
                return;
            const bakedName = node.material.name.replace(/\.\d{3}$/, '');
            const pair = originals.get(bakedName);
            if (!pair)
                throw new Error('軽量モデルの材質を特定できません: ' + bakedName);
            const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
            meshes.push({ geometry, ...pair });
        });
        parts.set(id, meshes);
    }
    return { detailed, parts };
}
function catchShadows(count) {
    const side = 32;
    const pixels = new Uint8Array(side * side * 4);
    for (let y = 0; y < side; y++) {
        for (let x = 0; x < side; x++) {
            const dx = (x + .5) / side * 2 - 1;
            const dy = (y + .5) / side * 2 - 1;
            const fade = Math.max(0, 1 - dx * dx - dy * dy);
            pixels.set([255, 255, 255, Math.round(84 * fade * fade)], (y * side + x) * 4);
        }
    }
    const texture = new THREE.DataTexture(pixels, side, side);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({
        map: texture, color: 0x273b39, transparent: true, depthWrite: false, toneMapped: false,
    });
    const shadows = new THREE.InstancedMesh(geometry, material, count);
    shadows.renderOrder = -1;
    return shadows;
}
function ellipse(radius, thickness, color) {
    const geometry = new THREE.RingGeometry(radius - thickness, radius, 72);
    geometry.rotateX(-Math.PI / 2);
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false }));
}
const opacityMaps = new WeakMap();
function hitsVisiblePixel(hit) {
    const m = hit.object.material;
    if (!hit.uv || !m.map || (!m.transparent && m.alphaTest === 0))
        return true;
    let pixels = opacityMaps.get(m.map);
    if (!pixels) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context)
            return true;
        context.drawImage(m.map.image, 0, 0, 256, 256);
        pixels = context.getImageData(0, 0, 256, 256).data;
        opacityMaps.set(m.map, pixels);
    }
    const uv = m.map.transformUv(hit.uv.clone());
    const x = THREE.MathUtils.clamp(Math.floor(uv.x * 256), 0, 255);
    const y = THREE.MathUtils.clamp(Math.floor(uv.y * 256), 0, 255);
    return pixels[(y * 256 + x) * 4 + 3] > 255 * Math.max(.12, m.alphaTest);
}
function storedPose(item, index) {
    // Ten fish fit side by side in two rows. Fill the same footprint in
    // shallow layers so later catches also land inside the crate.
    const layer = Math.floor(index / 10);
    const slot = (index % 10 * 3 + layer) % 10;
    const bin = baskets[destination(item)];
    const angle = (index % 2 ? 0 : Math.PI) + Math.sin(index * 2.1) * .16;
    const shrimp = item.bodyCm !== null;
    // The display pivot lies on the shrimp's thorax. Center its full antenna
    // span inside the crate after rotating it into the storage row.
    const dx = shrimp ? item.length * .18 : 0, dz = shrimp ? -item.length * .067 : 0;
    return {
        x: bin.x + (slot < 5 ? -1 : 1) * (shrimp ? .15 : .22) + Math.cos(index * 1.9) * .029 + dx * Math.cos(angle) + dz * Math.sin(angle),
        y: surfaceY - sortingTable.basketDrop + .016 + layer * .039,
        z: bin.z + (2 - slot % 5) * .113 - Math.sin(index * 2.8) * .009 - dx * Math.sin(angle) + dz * Math.cos(angle),
        angle,
    };
}
// Three models use the same normalized shrimp geometry and length conversion as the catch.
function sizeGuide(parts) {
    const guide = new THREE.Group();
    guide.name = 'shrimp-size-guide';
    guide.position.set(0, 1.32, -1.19);
    guide.rotation.x = .69;
    const board = document.createElement('canvas');
    board.width = 1536;
    board.height = 336;
    const ctx = board.getContext('2d');
    ctx.fillStyle = '#f1e9d2';
    ctx.fillRect(0, 0, board.width, board.height);
    ctx.fillStyle = '#194448';
    ctx.fillRect(0, 0, 1536, 75);
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff5df';
    ctx.fillText('タカエビの見本　／　ひげを除いた体長', 768, 54);
    const models = [];
    shrimpExamples.forEach(({ bin, label, cm }, i) => {
        const cx = 256 + i * 512;
        ctx.fillStyle = baskets[bin].color;
        ctx.font = 'bold 43px sans-serif';
        ctx.fillText(label + '　' + cm + ' cm', cx, 272);
        ctx.font = '34px sans-serif';
        ctx.fillText('かご　' + baskets[bin].range, cx, 317);
        if (i) {
            ctx.fillStyle = '#c5baa0';
            ctx.fillRect(i * 512, 90, 3, 226);
        }
        const sample = new THREE.Group();
        sample.name = 'shrimp-example-' + bin;
        sample.position.set((i - 1) * .78 + .036, .009, -.008);
        sample.scale.setScalar(shrimpDisplayLength(cm));
        guide.add(sample);
        for (const part of parts) {
            const mesh = new THREE.Mesh(part.geometry, part.shape);
            sample.add(mesh);
            models.push(mesh);
        }
    });
    const tex = new THREE.CanvasTexture(board);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.34, .51), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    sign.rotation.x = -Math.PI / 2;
    guide.add(sign);
    return { guide, showPhoto(real) { models.forEach((mesh, i) => { const part = parts[i % parts.length]; mesh.material = real ? part.photo : part.shape; }); } };
}
function landingAt(position, rotation, target) {
    const below = basketAt(position);
    const bin = (target ?? below)?.id;
    const aimed = target !== undefined && target.id !== below?.id;
    const { x, z } = target ?? position;
    const onTray = Math.abs(x) <= sortingTable.trayWidth / 2 && Math.abs(z - sortingTable.trayZ) <= sortingTable.trayDepth / 2;
    const onTable = Math.abs(x) <= sortingTable.width / 2 && Math.abs(z) <= sortingTable.depth / 2;
    const y = bin ? surfaceY - sortingTable.basketDrop + .018 : onTray ? surfaceY + .005 : onTable ? 1.024 - sortingTable.basketDrop + .003 : .015;
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
    return { bin, aimed, surface: { x, y, z, angle: Math.atan2(-side.z, side.x) } };
}
export function createSpecimens(scene) {
    const bench = workbench();
    const detail = new THREE.Group();
    detail.name = 'selected-catch';
    const marker = new THREE.Group();
    marker.add(ellipse(.57, .027, 0xffe59a), ellipse(.606, .034, 0x176c68));
    bench.add(detail, marker);
    scene.add(bench);
    bench.visible = false;
    const rulers = new Map();
    function stopRuler(key) {
        rulers.get(key)?.dispose();
        rulers.delete(key);
    }
    function measure(item, model) {
        if (item.bodyCm === null)
            return;
        stopRuler(item.key);
        const ruler = createShrimpRuler(model.root, item.bodyCm);
        ruler.mesh.userData.catchKey = item.key;
        rulers.set(item.key, ruler);
        scene.add(ruler.mesh);
    }
    let guide;
    const moving = new Map();
    const resting = new Map();
    const spare = new Map();
    let photo = true, selectedKey = null;
    const sections = new Map();
    const offset = new THREE.Vector3();
    let generation = 0;
    let pending;
    let assets;
    const batches = [];
    let shadows;
    const lookup = new Map();
    let items = [];
    let active;
    let pulled = new Set();
    let closeUp = false;
    let yaw = 0;
    const pose = new THREE.Object3D();
    function height(item) { return surfaceY + .004 + .0011 * (item.key % 17); }
    function rest(item) {
        return resting.get(item.key) ?? { x: item.x, y: height(item), z: item.z, angle: item.angle };
    }
    function placeInBasket(item, bin, surface) {
        // Keep the whole landed mesh inside the rails, including fins and antennae.
        const bounds = new THREE.Box3(), corner = new THREE.Vector3();
        const c = Math.cos(surface.angle), s = Math.sin(surface.angle);
        for (const part of assets.parts.get(item.species)) {
            const vertices = part.geometry.getAttribute('position');
            for (let i = 0; i < vertices.count; i++) {
                const x = vertices.getX(i) * item.length, z = vertices.getZ(i) * item.length;
                bounds.expandByPoint(corner.set(c * x + s * z, 0, -s * x + c * z));
            }
        }
        const innerX = basketRim.halfX - basketRim.thickness - .002, innerZ = basketRim.halfZ - basketRim.thickness - .002;
        const minX = baskets[bin].x - innerX - bounds.min.x, maxX = baskets[bin].x + innerX - bounds.max.x;
        const minZ = baskets[bin].z - innerZ - bounds.min.z, maxZ = baskets[bin].z + innerZ - bounds.max.z;
        const wantedX = THREE.MathUtils.clamp(surface.x, minX, maxX), wantedZ = THREE.MathUtils.clamp(surface.z, minZ, maxZ);
        const floor = surfaceY - sortingTable.basketDrop + .018;
        // Test the solid bodies in their own axes. Transparent fins and whiskers can interleave.
        function footprint(animal) {
            return { length: animal.length * (animal.bodyCm === null ? .35 : .22),
                width: Math.max(.032, animal.length * sections.get(animal.species).depth * .48) };
        }
        const body = footprint(item);
        const supports = [];
        for (const other of items) {
            if (other.key === item.key)
                continue;
            const flight = moving.get(other.key);
            const at = flight ? flight.drop?.surface : resting.get(other.key);
            if (!at || basketAt(at)?.id !== bin)
                continue;
            const oc = Math.cos(at.angle), os = Math.sin(at.angle), size = footprint(other);
            const parallel = Math.abs(c * oc + s * os), across = Math.abs(s * oc - c * os);
            const top = at.y + sections.get(other.species).height * other.length * .62;
            const along = body.length + size.length * parallel + size.width * across;
            const acrossBody = body.width + size.length * across + size.width * parallel;
            const otherAlong = size.length + body.length * parallel + body.width * across;
            const otherAcross = size.width + body.length * across + body.width * parallel;
            supports.push((x, z) => {
                const dx = x - at.x, dz = z - at.z;
                const overlaps = Math.abs(dx * c - dz * s) < along && Math.abs(dx * s + dz * c) < acrossBody &&
                    Math.abs(dx * oc - dz * os) < otherAlong && Math.abs(dx * os + dz * oc) < otherAcross;
                return overlaps ? top : floor;
            });
        }
        function supportAt(x, z) {
            let y = floor;
            for (const support of supports)
                y = Math.max(y, support(x, z));
            return y;
        }
        surface.x = wantedX;
        surface.z = wantedZ;
        surface.y = supportAt(wantedX, wantedZ);
        if (surface.y === floor)
            return;
        // Slide to the nearest low spot. Reserve it immediately so the other hand sees it too.
        let nearest = 0;
        const cols = Math.ceil((maxX - minX) / .065), rows = Math.ceil((maxZ - minZ) / .065);
        for (let i = 0; i <= cols; i++)
            for (let j = 0; j <= rows; j++) {
                const x = THREE.MathUtils.lerp(minX, maxX, i / Math.max(cols, 1)), z = THREE.MathUtils.lerp(minZ, maxZ, j / Math.max(rows, 1));
                const y = supportAt(x, z), distance = (x - wantedX) ** 2 + (z - wantedZ) ** 2;
                if (y < surface.y || (y === surface.y && distance < nearest)) {
                    surface.x = x;
                    surface.y = y;
                    surface.z = z;
                    nearest = distance;
                }
            }
    }
    function acquire(item) {
        const pool = spare.get(item.species) ?? [];
        spare.set(item.species, pool);
        let model = pool.pop();
        if (!model) {
            const original = assets.detailed.get(item.species);
            const root = cloneSkeleton(original.root);
            const surfaces = [];
            root.traverse(node => {
                if (node instanceof THREE.Mesh) {
                    const part = original.surfaces[surfaces.length];
                    surfaces.push({ mesh: node, photo: part.photo, shape: part.shape });
                }
            });
            const clip = original.motion?.getClip();
            const motion = clip && new THREE.AnimationMixer(root.children[0].children[0]).clipAction(clip);
            model = { root, surfaces, motion };
        }
        const body = new THREE.Group();
        body.name = 'moving-catch';
        body.userData.catchKey = item.key;
        body.userData.species = item.species;
        body.scale.setScalar(item.length);
        body.add(model.root);
        bench.add(body);
        const entry = { body, item, model };
        moving.set(item.key, entry);
        return entry;
    }
    function recycle(entry) {
        moving.delete(entry.item.key);
        entry.body.removeFromParent();
        entry.model.root.removeFromParent();
        entry.model.motion?.stop();
        spare.get(entry.item.species).push(entry.model);
    }
    function positionDetail(x, z, y, length) {
        detail.position.set(x, y, z);
        detail.rotation.set(0, yaw, 0, 'YXZ');
        detail.scale.setScalar(length);
        marker.position.set(x, y - .001, z);
        marker.rotation.y = yaw;
        marker.scale.set(length * 1.13, 1, length * .70);
    }
    function restore() {
        if (!active)
            return;
        assets?.detailed.get(active.species)?.motion?.stop();
        marker.visible = true;
        if (closeUp)
            positionDetail(0, sortingTable.trayZ, surfaceY + .47, 1.08);
        else {
            const at = rest(active);
            positionDetail(at.x, at.z, at.y + .003, active.length * 1.025);
        }
    }
    function sync(selected, removed, realistic, close) {
        if (!assets || !bench.visible)
            return;
        photo = realistic;
        selectedKey = selected;
        guide?.showPhoto(photo);
        for (const entry of moving.values()) {
            for (const part of entry.model.surfaces)
                part.mesh.material = photo ? part.photo : part.shape;
        }
        const next = selected === null || moving.has(selected) || removed.has(selected) ? undefined : lookup.get(selected);
        if (active !== next) {
            if (active)
                stopRuler(active.key);
            if (active)
                assets.detailed.get(active.species)?.motion?.stop();
            yaw = next ? rest(next).angle : 0;
        }
        active = next;
        pulled = removed;
        closeUp = close;
        detail.clear();
        detail.visible = marker.visible = !!active;
        if (active) {
            detail.userData.species = active.species;
            const model = assets.detailed.get(active.species);
            for (const part of model.surfaces)
                part.mesh.material = realistic ? part.photo : part.shape;
            detail.add(model.root);
            restore();
        }
        const counts = { fish: 0, small: 0, medium: 0, large: 0 };
        for (const key of removed) {
            const item = lookup.get(key);
            const index = counts[destination(item)]++;
            if (!resting.has(key))
                resting.set(key, storedPose(item, index));
        }
        if (shadows) {
            let count = 0;
            for (const item of items) {
                if (item === active || removed.has(item.key) || moving.has(item.key))
                    continue;
                const at = rest(item);
                pose.position.set(at.x, at.y - .001, at.z);
                pose.rotation.set(0, at.angle, 0);
                const shrimp = item.species === 'takaebi';
                pose.scale.set(item.length * (shrimp ? .69 : .99), 1, item.length * (shrimp ? .24 : .43));
                pose.updateMatrix();
                shadows.setMatrixAt(count++, pose.matrix);
            }
            shadows.count = count;
            shadows.instanceMatrix.needsUpdate = true;
            shadows.computeBoundingSphere();
        }
        for (const batch of batches) {
            batch.keys.length = 0;
            batch.mesh.material = realistic ? batch.part.photo : batch.part.shape;
            for (const item of items) {
                if (item.species !== batch.species || item === active || moving.has(item.key))
                    continue;
                const location = rest(item);
                pose.position.set(location.x, location.y, location.z);
                pose.rotation.set(0, location.angle, 0);
                pose.scale.setScalar(item.length);
                pose.updateMatrix();
                batch.mesh.setMatrixAt(batch.keys.length, pose.matrix);
                const shade = .85 + .15 * ((item.key * 19 + 3) % 13) / 12;
                batch.mesh.setColorAt(batch.keys.length, new THREE.Color(shade, shade, shade));
                batch.keys.push(item.key);
            }
            if (batch.mesh.instanceColor)
                batch.mesh.instanceColor.needsUpdate = true;
            batch.mesh.count = batch.keys.length;
            batch.mesh.instanceMatrix.needsUpdate = true;
            batch.mesh.computeBoundingSphere();
        }
        bench.updateMatrixWorld(true);
    }
    return {
        measureSelection() { if (active)
            measure(active, assets.detailed.get(active.species)); },
        stopRuler,
        updateRulers(eye) { for (const ruler of rulers.values())
            ruler.update(eye); },
        async load(contents, realistic) {
            const ticket = ++generation;
            bench.visible = true;
            if (!pending)
                pending = loadModels().catch((error) => { pending = undefined; throw error; });
            try {
                const loaded = await pending;
                if (ticket !== generation)
                    return false;
                for (const key of rulers.keys())
                    stopRuler(key);
                assets = loaded;
                for (const entry of moving.values())
                    recycle(entry);
                resting.clear();
                if (!guide) {
                    guide = sizeGuide(assets.parts.get('takaebi'));
                    bench.add(guide.guide);
                }
                for (const [id, parts] of assets.parts)
                    if (!sections.has(id))
                        sections.set(id, bodySection(parts));
                for (const batch of batches) {
                    bench.remove(batch.mesh);
                    batch.mesh.dispose();
                }
                batches.length = 0;
                if (shadows) {
                    bench.remove(shadows);
                    shadows.geometry.dispose();
                    shadows.material.map?.dispose();
                    shadows.material.dispose();
                    shadows.dispose();
                }
                shadows = catchShadows(contents.length);
                bench.add(shadows);
                items = contents;
                lookup.clear();
                for (const item of contents)
                    lookup.set(item.key, item);
                for (const id of speciesIds) {
                    const count = items.filter(item => item.species === id).length;
                    if (!count)
                        continue;
                    for (const part of assets.parts.get(id)) {
                        const mesh = new THREE.InstancedMesh(part.geometry, realistic ? part.photo : part.shape, count);
                        mesh.name = id;
                        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
                        bench.add(mesh);
                        batches.push({ mesh, part, keys: [], species: id });
                    }
                }
                sync(null, new Set(), realistic, false);
                return true;
            }
            catch (error) {
                console.warn('選別台のモデル読み込みに失敗しました', error);
                return false;
            }
        },
        sync,
        hit(ray) {
            if (!bench.visible || !assets)
                return null;
            bench.updateMatrixWorld(true);
            const targets = batches.map(batch => batch.mesh);
            if (active)
                targets.push(detail);
            for (const entry of moving.values())
                targets.push(entry.body);
            for (const intersection of ray.intersectObjects(targets, true)) {
                if (!hitsVisiblePixel(intersection))
                    continue;
                if (intersection.instanceId === undefined) {
                    for (let node = intersection.object; node; node = node.parent) {
                        if (node === detail)
                            return active?.key ?? null;
                        if (node.userData.catchKey !== undefined)
                            return null;
                    }
                    continue;
                }
                const batch = batches.find(candidate => candidate.mesh === intersection.object);
                const key = batch?.keys[intersection.instanceId];
                if (key !== undefined && !pulled.has(key))
                    return key;
            }
            // Thin legs and glints can fall between pixels on smaller screens. Only
            // after an exact miss, allow a fingertip-sized radius around the body.
            let nearestKey = null;
            let nearestGap = .040 * .040;
            const body = new THREE.Vector3();
            for (const item of items) {
                if (pulled.has(item.key) || moving.has(item.key))
                    continue;
                if (item === active)
                    body.copy(detail.position);
                else {
                    const at = rest(item);
                    body.set(at.x, at.y, at.z);
                }
                body.y += item.length * .055;
                const gap = ray.ray.distanceSqToPoint(body);
                if (gap < nearestGap) {
                    nearestGap = gap;
                    nearestKey = item.key;
                }
            }
            return nearestKey;
        },
        busy(key) { return moving.has(key); },
        storeInBasket(key, target) {
            const item = lookup.get(key);
            const bin = destination(item);
            let index = 0;
            for (const [other, at] of resting)
                if (other !== key && basketAt(at)?.id === bin)
                    index++;
            const at = storedPose(item, index);
            if (target) {
                at.x = target.x;
                at.z = target.z;
            }
            placeInBasket(item, bin, at);
            resting.set(key, at);
        },
        grab(key) {
            const item = lookup.get(key);
            if (!item || moving.has(key) || pulled.has(key))
                return null;
            const entry = acquire(item);
            sync(selectedKey, pulled, photo, closeUp);
            measure(item, entry.model);
            const section = sections.get(item.species);
            return { key, length: item.length, fish: item.bodyCm === null, depth: section.depth * item.length, height: section.height * item.length };
        },
        holdAt(key, point, orientation, stroke, reduced) {
            const entry = moving.get(key);
            if (!entry || entry.drop)
                return false;
            const { body, item, model } = entry;
            const motion = model.motion;
            if (motion) {
                motion.play().setEffectiveWeight(reduced ? .35 : 1);
                motion.getMixer().setTime(stroke.phase * motion.getClip().duration);
            }
            const bend = stroke.bend * (reduced ? .35 : 1);
            body.rotation.set(bend * .22, bend * .42, bend * .27, 'YXZ');
            body.quaternion.premultiply(orientation);
            const section = sections.get(item.species);
            offset.set(0, section.base, section.center).multiplyScalar(item.length).applyQuaternion(body.quaternion);
            body.position.copy(point).sub(offset);
            return true;
        },
        basketBelow(key) {
            const entry = moving.get(key);
            return entry && basketAt(entry.body.position);
        },
        release(key, score, target) {
            const entry = moving.get(key);
            if (!entry || entry.drop)
                return;
            stopRuler(key);
            const { body } = entry;
            const { surface, bin, aimed } = landingAt(body.position, body.quaternion, target);
            if (bin)
                placeInBasket(entry.item, bin, surface);
            else
                for (const other of items) {
                    if (other.key === key)
                        continue;
                    const inFlight = moving.get(other.key);
                    const at = inFlight ? inFlight.drop?.surface : resting.get(other.key) ?? (!pulled.has(other.key) ? rest(other) : undefined);
                    if (at && Math.hypot(at.x - surface.x, at.z - surface.z) < .09) {
                        const overlapHeight = sections.get(other.species).height * other.length * .62;
                        surface.y = Math.max(surface.y, at.y + overlapHeight);
                    }
                }
            entry.drop = { surface, bin: score ? bin : undefined, aimed, initial: body.quaternion.clone(), start: body.position.clone(), elapsed: 0 };
        },
        dropSelection(target) {
            if (!active || moving.has(active.key))
                return;
            const key = active.key;
            const entry = acquire(active);
            entry.body.position.copy(detail.position);
            entry.body.quaternion.copy(detail.quaternion);
            sync(selectedKey, pulled, photo, false);
            this.release(key, true, target);
        },
        advanceDrops(dt, onBasket) {
            for (const [key, entry] of moving) {
                const d = entry.drop;
                if (!d)
                    continue;
                d.elapsed += dt;
                const fall = Math.sqrt(2 * Math.max(0, d.start.y - d.surface.y) / 9.81);
                const progress = Math.min(1, d.elapsed / Math.max(d.aimed ? .40 : .08, fall));
                const travel = d.aimed ? progress : progress * progress;
                entry.body.position.x = THREE.MathUtils.lerp(d.start.x, d.surface.x, travel);
                entry.body.position.z = THREE.MathUtils.lerp(d.start.z, d.surface.z, travel);
                entry.body.position.y = d.aimed
                    ? THREE.MathUtils.lerp(d.start.y, d.surface.y, progress) + .72 * progress * (1 - progress)
                    : Math.max(d.surface.y, d.start.y - 4.905 * d.elapsed * d.elapsed);
                pose.rotation.set(0, d.surface.angle, 0);
                entry.body.quaternion.slerpQuaternions(d.initial, pose.quaternion, progress);
                if (progress < 1)
                    continue;
                resting.set(key, d.surface);
                recycle(entry);
                if (d.bin)
                    onBasket(key, d.bin);
                sync(selectedKey, pulled, photo, closeUp);
            }
        },
        carry(x, z) {
            if (!active)
                return;
            const lowering = THREE.MathUtils.smoothstep(Math.abs(x), sortingTable.trayWidth / 2, baskets.large.x);
            positionDetail(x, z, surfaceY + .24 - sortingTable.basketDrop * lowering, active.length * 1.08);
        },
        restore,
        rotate(delta) {
            yaw = (yaw + delta) % (Math.PI * 2);
            detail.rotation.y = marker.rotation.y = yaw;
        },
        hide() {
            ++generation;
            for (const key of rulers.keys())
                stopRuler(key);
            for (const entry of moving.values())
                recycle(entry);
            bench.visible = false;
            active = undefined;
            detail.clear();
            detail.visible = marker.visible = false;
        },
    };
}
