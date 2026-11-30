import * as T from 'three';

// The observation window in the reference spans 1002 × 340 pixels.
const frameAspect = 1002 / 340;
const halfHeight = Math.tan(T.MathUtils.degToRad(29 / 2));
const eyeY = .65;
const eyeZ = 10;

export function fromWindow(u, v, depth) {
  return new T.Vector3((u - .5) * 2 * halfHeight * frameAspect * depth,
    eyeY + (.5 - v) * 2 * halfHeight * depth, eyeZ - depth);
}

// Map the reference photograph onto the far wall, left outcrop and rising seabed.
// Giving each surface depth keeps the backdrop fixed in the tank when the viewer turns.
export async function addReef(scene) {
  const texture = await new T.TextureLoader().loadAsync('./assets/reef.webp');
  texture.colorSpace = T.SRGBColorSpace;
  const geometry = new T.PlaneGeometry(1, 1, 120, 52);
  const positions = geometry.attributes.position;
  const contour = [[0,.22],[.05,.25],[.10,.30],[.15,.40],[.19,.53],[.23,.60],[.26,.74],[.30,.84]];
  for (let i = 0; i < positions.count; i++) {
    const u = geometry.attributes.uv.getX(i);
    const v = 1 - geometry.attributes.uv.getY(i);
    let depth = 23;
    if (v > .5) depth = Math.min(depth, 1.65 / ((v - .5) * 2 * halfHeight));
    if (u < .30) {
      const right = contour.findIndex(([x]) => x > u);
      const [x0,y0] = contour[right - 1], [x1,y1] = contour[right];
      const top = T.MathUtils.lerp(y0, y1, (u - x0) / (x1 - x0));
      const weight = T.MathUtils.smoothstep(v, top - .03, top + .07)
        * (1 - T.MathUtils.smoothstep(u,.24,.30));
      depth = T.MathUtils.lerp(depth, Math.min(depth,10.4), weight);
    }
    const p = fromWindow(u,v,depth);
    positions.setXYZ(i,p.x,p.y,p.z);
  }
  geometry.computeVertexNormals();
  const material = new T.MeshBasicMaterial({map:texture, side:T.DoubleSide,toneMapped:false});
  // Project from the reference eye to avoid affine smearing across the rock crest.
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv = vec2(position.x / ${2 * halfHeight * frameAspect},
                    (position.y - ${eyeY}) / ${2 * halfHeight});
      referenceDepth = ${eyeZ.toFixed(1)} - position.z;
    `).replace('void main()', 'varying float referenceDepth;\nvoid main()');
    shader.fragmentShader = shader.fragmentShader.replace('void main()','varying float referenceDepth;\nvoid main()')
      .replace('#include <map_fragment>','diffuseColor *= texture2D(map, vMapUv / referenceDepth + vec2(0.5));');
  };
  material.fog = false;
  const reef=new T.Mesh(geometry,material);
  scene.add(reef);
  return reef;
}

export function aimOutside(camera, yaw, pitch) {
  const aspect = camera.aspect;
  camera.fov =
    Math.min(29,2 * T.MathUtils.radToDeg(Math.atan(halfHeight * frameAspect / aspect)));
  camera.updateProjectionMatrix();
  camera.position.set(Math.sin(yaw)*eyeZ, eyeY + Math.sin(pitch)*eyeZ, Math.cos(yaw)*eyeZ);
  camera.lookAt(0,eyeY,0);
}

export function addRockyHabitat(scene,floor,sandRoutes) {
  const loader=new T.TextureLoader();
  function tiled(name,x,y){
    const map=loader.load('./assets/'+name+'.webp');
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.repeat.set(x,y);
    return map;
  }
  floor.material.map=tiled('gravel',48,84);
  floor.material.color.setHex(0x899aa2);
  const material=new T.MeshStandardMaterial({map:tiled('basalt',2,2),color:0x929da5,roughness:.96});
  let seed=42;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const form=new T.IcosahedronGeometry(1,5);
  const pos=form.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const d=.92+.12*Math.sin(x*9+z*6)*Math.cos(y*7-x*3)+.10*Math.cos(z*11-y);
    pos.setXYZ(i,x*d,y*d,z*d);
  }
  form.computeVertexNormals();
  const reef=new T.InstancedMesh(form,material,105);
  const transform=new T.Object3D();
  let visible=0;
  for(let i=0;i<reef.count;i++){
    const cluster=i<43;
    const angle=random()*Math.PI*2;
    const rad=cluster?random()*2.4:3+random()*11;
    const x=(cluster?-5.2:0)+Math.cos(angle)*rad;
    const z=(cluster?-.8:0)+Math.sin(angle)*rad;
    const size=cluster?.23+random()*.83:.07+random()**2*.66;
    // Leave a clear patch of sand around each benthic route, including its turning radius.
    if(sandRoutes.some(p=>Math.hypot(x-p.x,z-p.z)<1.12+2.7*size))continue;
    transform.position.set(x,-1.01+(cluster?.65*(1-rad/2.4):0),z);
    transform.rotation.set(random()*.4,angle,random()*.37);
    transform.scale.set(size*(1+random()),size*(.45+random()*.53),size);
    transform.updateMatrix();reef.setMatrixAt(visible++,transform.matrix);
  }
  reef.count=visible;
  scene.add(reef);
  return reef;
}
