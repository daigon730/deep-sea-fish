import * as THREE from 'three';
const up = new THREE.Vector3(0, 1, 0);
// Repeatable weathering keeps the deck the same between visits.
function randomGenerator(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}
function deckTexture() {
    const random = randomGenerator(41);
    const surface = document.createElement('canvas');
    surface.width = 768;
    surface.height = 1024;
    const ctx = surface.getContext('2d');
    if (!ctx)
        return undefined;
    ctx.fillStyle = '#6f8882';
    ctx.fillRect(0, 0, surface.width, surface.height);
    for (let i = 0; i < 32000; i++) {
        const x = random() * surface.width;
        const y = random() * surface.height;
        ctx.fillStyle = i % 3 ? 'rgba(228,222,192,.09)' : 'rgba(39,61,56,.17)';
        ctx.fillRect(x, y, 0.5 + random() * 2.4, 0.4 + random() * 3.1);
    }
    for (let i = 0; i < 330; i++) {
        const x = random() * surface.width;
        const y = random() * surface.height;
        ctx.strokeStyle = i % 4 ? 'rgba(194,195,171,.30)' : 'rgba(56,73,62,.25)';
        ctx.lineWidth = 0.5 + random();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + 4, y - 2, x + 10, y - random() * 10, x + random() * 22, y - random() * 17);
        ctx.stroke();
    }
    for (let x = 96; x < surface.width; x += 160) {
        ctx.fillStyle = 'rgba(44,63,60,.43)';
        ctx.fillRect(x, 0, 1.3, surface.height);
        ctx.fillStyle = 'rgba(209,215,195,.36)';
        ctx.fillRect(x + 2, 0, 1, surface.height);
        for (let y = 16; y < surface.height; y += 70) {
            ctx.fillStyle = 'rgba(57,72,64,.65)';
            ctx.fillRect(x + 7, y + (x % 13), 2.3, 2.3);
        }
    }
    // Fixed shadows from sunlight on the rail and drum are baked into the deck
    // finish, keeping the small mobile scene free of full-size shadow maps.
    ctx.save();
    ctx.setTransform(surface.width / 5.48, 0, 0, surface.height / 9.35, surface.width / 2, 4.305 * surface.height / 9.35);
    ctx.fillStyle = 'rgba(43,65,69,.19)';
    ctx.fillRect(2.37, -4.1, .36, 9.3);
    ctx.lineCap = 'round';
    function shadowLine(x, z, ex, ez, weight) {
        if (!ctx)
            return;
        ctx.beginPath();
        ctx.lineWidth = weight;
        ctx.strokeStyle = 'rgba(46,66,70,.27)';
        ctx.moveTo(x, z);
        ctx.lineTo(ex, ez);
        ctx.stroke();
    }
    shadowLine(2.03, -3.25, 2.03, 5, .055);
    shadowLine(2.18, -3.36, 2.18, 5, .034);
    for (const z of [-3.73, -1.72, .30, 2.32, 4.34])
        shadowLine(2.39, z + .25, 2.03, z + .53, .057);
    shadowLine(-2.6, -3.92, -1.02, -3.92, .08);
    shadowLine(.46, -3.77, 2.12, -3.77, .054);
    const shadow = ctx.createRadialGradient(-1.92, -2.10, .15, -1.92, -2.10, .95);
    shadow.addColorStop(0, 'rgba(30,48,49,.54)');
    shadow.addColorStop(.57, 'rgba(35,51,49,.28)');
    shadow.addColorStop(1, 'rgba(40,64,63,0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(-2.88, -3.10, 2, 2);
    ctx.restore();
    const texture = new THREE.CanvasTexture(surface);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}
function skyTexture() {
    const sky = document.createElement('canvas');
    sky.width = 2048;
    sky.height = 512;
    const g = sky.getContext('2d');
    if (!g)
        return undefined;
    const gradient = g.createLinearGradient(0, 0, 0, 512);
    for (const [height, color] of [[0, '#5897b2'], [.23, '#74abc4'], [.39, '#89b8ca'], [.463, '#c6d9d9'], [.495, '#e3e5d7'], [.54, '#e0e7dc'], [1, '#ccddd8']]) {
        gradient.addColorStop(height, color);
    }
    g.fillStyle = gradient;
    g.fillRect(0, 0, sky.width, sky.height);
    const random = randomGenerator(743);
    for (let cluster = 0; cluster < 52; cluster++) {
        const cx = random() * 2048;
        const cy = 128 + random() * 120;
        const spread = 14 + random() * 62;
        for (let puff = 0; puff < 19; puff++) {
            const x = cx + (random() - 0.5) * spread * 2.7;
            const y = cy + (random() - 0.5) * 5;
            const r = 10 + random() * spread;
            g.save();
            g.translate(x, y);
            g.scale(r, 1 + r * .10);
            const cloud = g.createRadialGradient(0, 0, .01, 0, 0, 1);
            cloud.addColorStop(0, 'rgba(255,251,232,.25)');
            cloud.addColorStop(.44, 'rgba(253,249,232,.14)');
            cloud.addColorStop(1, 'rgba(244,242,222,0)');
            g.fillStyle = cloud;
            g.fillRect(-1, -1, 2, 2);
            g.restore();
        }
    }
    const texture = new THREE.CanvasTexture(sky);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}
function addSea(scene) {
    scene.background = new THREE.Color(0xd4e3df);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, toneMapped: false }));
    sky.name = '朝の水平線';
    scene.add(sky);
    const time = { value: 0 };
    const water = new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }
    `,
        fragmentShader: `
      varying vec3 vWorld;
      uniform float uTime;
      float hash(vec2 v) {
        vec3 p = fract(v.xyx*vec3(.1031,.11369,.13787));
        p += dot(p,p.yzx+19.19);
        return fract((p.x+p.y)*p.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0)),f.x),
          mix(hash(i+vec2(0,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
      }
      void main() {
        vec2 p = vWorld.xz;
        vec3 eye = normalize(cameraPosition - vWorld);
        float t = uTime * .55;
        float swell = noise(p*vec2(.18,.25)-t*.08);
        float a = sin(dot(p, vec2(.45,.81)) + 3.9*swell + t);
        float b = sin(dot(p, vec2(-.73,1.52)) - .7*t + a*.55);
        float c = sin(dot(p, vec2(.93,3.67)) + .9*t + .65*b);
        float crest = noise(p*vec2(.9,2.4)+t*.1);
        float d = sin(dot(p, vec2(1.88,7.91)) - t + 1.2*c + 2.5*crest);
        float fade = 1. - smoothstep(22., 100., length(cameraPosition-vWorld));
        vec3 normal = normalize(vec3(.065*a+.034*b+.012*c, 1., .085*b+.041*c+.034*d*fade));
        float reflection = pow(1.-max(dot(eye,normal),0.),3.4);
        vec3 sea = mix(vec3(.105,.34,.39),vec3(.40,.61,.65),reflection);
        sea += vec3(.023,.042,.040)*(a*.42 + b*.31 + c*.18 + .21*d*fade + .52*(crest-.5));
        vec3 light = normalize(vec3(0.48,0.20,-1.0));
        float spark = pow(max(dot(reflect(-light,normal),eye),0.), 115.);
        sea += vec3(.42,.37,.27)*spark*(.24+.88*crest);
        sea += vec3(.022,.033,.029) * smoothstep(.30,.84,crest)*max(0.,d)*fade;
        float mist = smoothstep(38.,210.,length(cameraPosition-vWorld));
        gl_FragColor = vec4(mix(sea,vec3(.71,.81,.81),mist*.92),1.);
      }
    `,
        toneMapped: false
    });
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), water);
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = -0.72;
    scene.add(surface);
    const random = randomGenerator(241);
    // Successive headlands lose contrast towards the horizon in the morning haze.
    for (const [x0, z, width, height, phase, color] of [
        [-82, -108, 154, 10, 1.25, 0xa6c0be], [104, -114, 99, 7, 0.25, 0xadc5c2],
        [-69, -83, 77, 8.5, 1.85, 0x839fa0], [84, -82, 90, 10, .2, 0x8da9a6],
        [-65, -66, 57, 5.8, .4, 0x718e91], [77, -68, 69, 6.3, .7, 0x799995]
    ]) {
        const vertices = [];
        const colors = [];
        const indices = [];
        const tint = new THREE.Color(color);
        const base = tint.clone().lerp(new THREE.Color(0xc0d4d0), .32);
        for (let i = 0; i <= 90; i++) {
            const u = i / 90;
            const x = x0 + (u - .5) * width;
            const profile = Math.pow(Math.max(0, Math.sin(u * Math.PI)), .85);
            const ridge = .55 + .21 * Math.sin(11 * u + phase) + .09 * Math.sin(27 * u - phase) + .072 * Math.sin(48 * u) + .028 * random();
            vertices.push(x, -.82, z, x, -.7 + height * profile * ridge, z);
            const shade = .975 + .022 * Math.sin(56 * u + phase) + .026 * random();
            colors.push(base.r * shade, base.g * shade, base.b * shade, tint.r * shade, tint.g * shade, tint.b * shade);
            if (i > 0) {
                const v = i * 2;
                indices.push(v - 2, v, v + 1, v - 2, v + 1, v - 1);
            }
        }
        const land = new THREE.BufferGeometry();
        land.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        land.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        land.setIndex(indices);
        scene.add(new THREE.Mesh(land, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })));
    }
    return time;
}
// Batch repeated dock hardware so coils, stanchions and bolts share draw calls.
function hardware(target) {
    const geometries = {
        box: new THREE.BoxGeometry(1, 1, 1),
        rod: new THREE.CylinderGeometry(1, 1, 1, 12),
        bead: new THREE.SphereGeometry(1, 14, 10)
    };
    const batches = new Map();
    const scratch = new THREE.Object3D();
    function place(kind, m, pos, size, rotation) {
        scratch.position.set(...pos);
        scratch.scale.set(...size);
        scratch.quaternion.copy(rotation ?? new THREE.Quaternion());
        scratch.updateMatrix();
        let batch = batches.get(m);
        if (!batch) {
            batch = new Map();
            batches.set(m, batch);
        }
        const transforms = batch.get(kind) ?? [];
        transforms.push(scratch.matrix.clone());
        batch.set(kind, transforms);
    }
    function rod(a, b, radius, m) {
        const direction = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const length = direction.length();
        const rotation = new THREE.Quaternion().setFromUnitVectors(up, direction.normalize());
        place('rod', m, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [radius, length, radius], rotation);
    }
    function flush() {
        for (const [m, batch] of batches) {
            for (const [kind, transforms] of batch) {
                const mesh = new THREE.InstancedMesh(geometries[kind], m, transforms.length);
                transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
                mesh.computeBoundingSphere();
                target.add(mesh);
            }
        }
    }
    return { rod, place, flush };
}
function paint(color, roughness = .76, metalness = .03) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function makeTube(points, width, mat, segments) {
    const path = new THREE.CatmullRomCurve3(points);
    return new THREE.Mesh(new THREE.TubeGeometry(path, segments, width, 5, false), mat);
}
function addDeck(scene) {
    const deck = new THREE.Group();
    deck.name = '体験用の作業甲板';
    scene.add(deck);
    const rail = paint(0xd1d6c8);
    const trim = paint(0x365953, .70);
    const steel = paint(0x6e8583, .35, .49);
    const rubber = paint(0x34484a);
    const winch = paint(0x476d67);
    const rope = paint(0xa0926c);
    const base = paint(0x344d4d);
    const ivory = paint(0xcfc8aa);
    const safety = paint(0xc76132);
    const orange = paint(0xd96b36, .50);
    const ochre = paint(0xd19c54, .60);
    const gear = hardware(deck);
    const box = (pos, size, m) => gear.place('box', m, pos, size);
    const deckTop = new THREE.Mesh(new THREE.PlaneGeometry(5.48, 9.35), new THREE.MeshStandardMaterial({ map: deckTexture(), roughness: .73, metalness: .08 }));
    deckTop.rotation.x = -Math.PI / 2;
    deckTop.position.set(0, .012, .37);
    deck.add(deckTop);
    box([0, -.38, .37], [5.5, .76, 9.35], base);
    for (const sign of [-1, 1]) {
        const x = sign * 2.68;
        box([x, .22, .36], [.12, .49, 9.25], rail);
        box([x, .46, .36], [.17, .075, 9.28], trim);
        // Open scuppers and regularly spaced inner frames along the bulwark.
        for (const z of [-3.92, -2.32, -.72, .88, 2.48, 4.08]) {
            box([x - sign * .078, .075, z], [.015, .064, .28], rubber);
            gear.rod([x - sign * .14, .05, z + .37], [x - sign * .066, .415, z + .37], .024, steel);
        }
        gear.rod([x, .9, -3.73], [x, .9, 4.34], .026, steel);
        gear.rod([x, .69, -3.73], [x, .69, 4.34], .014, steel);
        for (const z of [-3.73, -1.72, .30, 2.32, 4.34]) {
            gear.rod([x, .43, z], [x, .90, z], .031, rail);
            gear.rod([x, .44, z], [x, .53, z], .053, steel);
        }
        const edge = sign * 1.07;
        const side = sign * 2.68;
        box([(side + edge) * .5, .20, -4.24], [Math.abs(side - edge), .40, .15], rail);
        box([(side + edge) * .5, .41, -4.24], [Math.abs(side - edge) + .04, .07, .17], trim);
        gear.rod([side, .83, -4.23], [edge, .83, -4.23], .027, steel);
        for (const xPost of [side, edge])
            gear.rod([xPost, .41, -4.23], [xPost, .83, -4.23], .028, rail);
    }
    // Low stern roller gives a clear sight line as the bag crosses the waterline.
    gear.rod([-1.05, .21, -4.27], [1.05, .21, -4.27], .123, steel);
    for (const x of [-1.03, 1.03]) {
        box([x, .19, -4.21], [.12, .39, .28], base);
        gear.rod([x - .065, .21, -4.27], [x + .065, .21, -4.27], .14, trim);
    }
    // Drum with closely wound rope, gearbox, bearings and a sloping control panel.
    box([-1.73, .10, -2.46], [1.49, .16, .96], trim);
    for (const x of [-2.27, -1.26]) {
        box([x, .32, -2.45], [.14, .51, .71], winch);
        gear.rod([x - .09, .59, -2.45], [x + .09, .59, -2.45], .15, steel);
        gear.rod([x, .57, -2.45], [x + .045, .57, -2.45], .38, winch);
    }
    gear.rod([-2.25, .57, -2.45], [-1.23, .57, -2.45], .27, rope);
    for (let i = 0; i < 25; i++) {
        const x = -2.23 + i * .039;
        gear.rod([x, .57, -2.45], [x + .021, .57, -2.45], .285, ivory);
    }
    box([-2.35, .45, -1.57], [.34, .79, .37], winch);
    box([-2.35, .88, -1.57], [.38, .10, .42], base);
    for (const [i, m] of [orange, ochre].entries()) {
        gear.rod([-2.46 + i * .18, .91, -1.57], [-2.46 + i * .18, 1.03, -1.66], .014, steel);
        gear.place('bead', m, [-2.46 + i * .18, 1.04, -1.66], [.042, .043, .042]);
    }
    // Fixed pivot, a hydraulic lifting arm and a diagonal support stay.
    box([-2.36, .095, -3.13], [.57, .17, .63], trim);
    gear.rod([-2.36, .12, -3.13], [-2.36, 3.56, -3.13], .118, rail);
    gear.rod([-2.36, .18, -3.13], [-2.36, .65, -3.13], .15, winch);
    gear.rod([-2.36, 2.25, -3.13], [.12, 3.58, -4.14], .090, rail);
    gear.rod([-2.36, 3.53, -3.13], [.12, 3.58, -4.14], .019, rubber);
    gear.rod([-2.36, 1.26, -3.13], [-1.49, 2.73, -3.49], .073, winch);
    gear.rod([-1.75, 2.29, -3.38], [-1.16, 2.91, -3.64], .041, steel);
    gear.rod([-2.36, 3.5, -3.13], [-2.62, .43, -1.32], .015, steel);
    gear.rod([-2.10, .82, -2.46], [-2.35, 3.44, -3.13], .017, rope);
    gear.rod([-2.35, 3.44, -3.13], [.12, 3.50, -4.14], .017, rope);
    for (const x of [.065, .175])
        gear.rod([x, 3.53, -4.14], [x, 3.33, -4.14], .034, safety);
    gear.rod([.06, 3.35, -4.14], [.18, 3.35, -4.14], .084, rubber);
    // Dock lines laid in diminishing loops beside the starboard bulwark.
    const coil = [];
    for (let i = 0; i <= 250; i++) {
        const t = i / 250;
        const a = t * Math.PI * 2 * 6.6;
        const r = .14 + .29 * t;
        coil.push(new THREE.Vector3(1.90 + Math.cos(a) * r, .052 + .008 * Math.sin(a * 2), -1.84 + Math.sin(a) * r * .88));
    }
    coil.push(new THREE.Vector3(1.42, .055, -2.04), new THREE.Vector3(1.57, .045, -2.48), new THREE.Vector3(1.34, .045, -2.84));
    deck.add(makeTube(coil, .022, rope, 300));
    // Parked float line: individual buoys are visibly threaded on a dark line.
    const floats = [];
    for (let i = 0; i < 8; i++) {
        const x = 1.66 + .13 * Math.sin(i * 1.18);
        const z = -3.68 + .12 * i;
        const y = .14 + .016 * Math.cos(i);
        floats.push(new THREE.Vector3(x, y, z));
        gear.place('bead', i % 3 === 0 ? ochre : orange, [x, y, z], [.105, .103, .12]);
    }
    deck.add(makeTube(floats, .019, rubber, 32));
    // A modest hatch and actual lifting handles make the work area read at close range.
    box([.09, .027, -2.08], [1.48, .045, 1.02], trim);
    box([.09, .053, -2.08], [1.405, .026, .945], winch);
    for (const x of [-.48, .66]) {
        for (const z of [-2.43, -1.73])
            gear.place('bead', steel, [x, .069, z], [.022, .009, .022]);
    }
    for (const x of [-.28, .43]) {
        box([x, .073, -2.08], [.17, .012, .074], base);
        gear.rod([x - .058, .084, -2.08], [x + .058, .084, -2.08], .009, steel);
    }
    gear.flush();
}
function addBag(scene) {
    const bag = new THREE.Group();
    bag.name = '揚網する袋網';
    scene.add(bag);
    const sides = 28;
    const rows = 29;
    const bagHeight = 1.74;
    function radius(t) {
        return .048 + .65 * Math.pow(Math.sin(Math.PI * t), .64) * (.29 + .98 * t);
    }
    function vertex(t, angle) {
        const r = radius(t) * (1 + .026 * Math.sin(3 * angle + .5) * Math.sin(Math.PI * t));
        return new THREE.Vector3(Math.cos(angle) * r, -bagHeight * t, Math.sin(angle) * r * .85);
    }
    // A translucent backing lets daylight through the diamond mesh near the neck.
    const profile = Array.from({ length: rows + 1 }, (_, i) => new THREE.Vector2(radius(i / rows), -bagHeight * i / rows));
    const lining = new THREE.Mesh(new THREE.LatheGeometry(profile, 32), new THREE.MeshStandardMaterial({ color: 0x536551, side: THREE.DoubleSide, transparent: true, opacity: .28, roughness: 1, depthWrite: false }));
    lining.scale.z = .85;
    bag.add(lining);
    const wire = [];
    for (let row = 0; row < rows; row++) {
        for (let j = 0; j < sides; j++) {
            const angle = (j + (row % 2) * .5) * 2 * Math.PI / sides;
            const start = vertex(row / rows, angle);
            for (const sign of [-1, 1]) {
                const end = vertex((row + 1) / rows, angle + sign * Math.PI / sides);
                wire.push(start.x, start.y, start.z, end.x, end.y, end.z);
            }
        }
    }
    const wireGeometry = new THREE.BufferGeometry();
    wireGeometry.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    bag.add(new THREE.LineSegments(wireGeometry, new THREE.LineBasicMaterial({ color: 0x605840 })));
    const cord = paint(0x8c8058, .94);
    for (let j = 0; j < 6; j++) {
        const path = Array.from({ length: 21 }, (_, i) => vertex(i / 20, j * Math.PI / 3 + .24 * Math.sin(i / 20 * Math.PI)));
        bag.add(makeTube(path, .012, cord, 24));
    }
    const catchGear = hardware(bag);
    const colors = [paint(0xb97b5c), paint(0x9b8671), paint(0xe49c7c), paint(0x857d68)];
    const random = randomGenerator(67);
    // Only indistinct catch is visible through the bag; detailed specimens appear on request at the table.
    for (let i = 0; i < 70; i++) {
        const t = .62 + random() * .31;
        const a = random() * Math.PI * 2;
        const spread = Math.sqrt(random()) * .78 * radius(t);
        catchGear.place('bead', colors[i % colors.length], [spread * Math.cos(a), -bagHeight * t, spread * Math.sin(a) * .83], [.09 + random() * .065, .042 + random() * .03, .06 + random() * .045], new THREE.Quaternion().setFromAxisAngle(up, random() * 3));
    }
    catchGear.rod([0, -.034, 0], [0, .065, 0], .063, cord);
    catchGear.rod([0, -bagHeight - .09, 0], [0, -bagHeight + .015, 0], .042, cord);
    catchGear.flush();
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, 1, 9), paint(0x504d3d));
    const pulley = new THREE.Vector3(.12, 3.35, -4.14);
    const diff = new THREE.Vector3();
    scene.add(cable);
    return (stage, p, seconds, still) => {
        const visible = stage === 'haul';
        bag.visible = visible;
        // The taut cable leading out to sea marks the submerged gear before the haul.
        cable.visible = visible || stage === 'intro';
        if (!cable.visible)
            return;
        const t = stage === 'intro' ? 0 : THREE.MathUtils.clamp(p, 0, 1);
        const drift = still ? 0 : Math.sin(seconds * .7) * .033 * Math.sin(Math.PI * t);
        const lift = THREE.MathUtils.smoothstep(t, .04, .81);
        const swing = THREE.MathUtils.smoothstep(t, .65, 1);
        bag.position.set(.16 + drift, -.96 + 3.92 * lift - .39 * swing, -7.9 + 3.65 * lift + .63 * swing);
        bag.rotation.z = drift * .48;
        diff.subVectors(pulley, bag.position);
        cable.scale.set(1, diff.length(), 1);
        cable.quaternion.setFromUnitVectors(up, diff.normalize());
        cable.position.copy(pulley).add(bag.position).multiplyScalar(.5);
    };
}
export function createSeascape(scene) {
    const time = addSea(scene);
    const ambient = new THREE.HemisphereLight(0xfff1da, 0xa1b9ba, 1.72);
    const sunlight = new THREE.DirectionalLight(0xffe7c6, 2.05);
    sunlight.position.set(6.4, 9, -5.4);
    scene.add(ambient, sunlight);
    addDeck(scene);
    const updateBag = addBag(scene);
    function update(stage, progress, seconds, reducedMotion) {
        time.value = reducedMotion ? 0 : seconds;
        updateBag(stage, progress, seconds, reducedMotion);
    }
    update('intro', 0, 0, false);
    return { update };
}
