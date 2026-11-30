import * as T from 'three';

// A fine-grained sand bed around the walking routes. Sample a small tile with
// mipmaps so grains merge in the distance instead of shimmering in the glass.
export function addWalkingSand(floor,sites){
  const size=128, pixels=new Uint8Array(size*size*4);
  let seed=9453;
  for(let i=0;i<pixels.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    pixels[i]=seed>>>24;pixels[i+3]=255;
  }
  const grains=new T.DataTexture(pixels,size,size);
  grains.wrapS=grains.wrapT=T.RepeatWrapping;
  grains.generateMipmaps=true;
  grains.minFilter=T.LinearMipmapLinearFilter;
  grains.magFilter=T.LinearFilter;
  grains.needsUpdate=true;
  floor.material.onBeforeCompile=shader=>{
    shader.uniforms.grainTile={value:grains};
    shader.uniforms.sandSites={value:sites.map(p=>new T.Vector2(p.x,p.z))};
    shader.vertexShader='varying vec2 sandXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsandXZ=vec2(position.x,-position.y);');
    shader.fragmentShader='varying vec2 sandXZ; uniform sampler2D grainTile; uniform vec2 sandSites['+sites.length+'];\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float nearest=1000.0;
      for(int i=0;i<${sites.length};i++)nearest=min(nearest,length(sandXZ-sandSites[i]));
      float edge=0.28*sin(sandXZ.x*3.0+sin(sandXZ.y*2.7))+0.18*cos(sandXZ.y*4.0);
      float sand=1.0-smoothstep(1.4,3.6,nearest+edge);
      float speck=texture2D(grainTile,sandXZ*.65).r;
      float mottling=texture2D(grainTile,sandXZ*.048).r;
      float ripple=sin(sandXZ.x*12.0+sandXZ.y*3.5+1.7*sin(sandXZ.y*2.1));
      vec3 sandColor=vec3(.088,.078,.061)*(.61+.46*speck+.23*mottling+.06*ripple);
      diffuseColor.rgb=mix(diffuseColor.rgb,sandColor,.94*sand);
    `);
  };
}

// In the Kihoubou specimen the outermost vertices on each side are the tips of
// the free pectoral rays. GLTFLoader shares these positions across primitives.
export function walkingContact(specimen,scene){
  const skin=specimen.getObjectByProperty('isMesh',true);
  const vertices=skin.geometry.attributes.position;
  let left=0,right=0;
  for(let i=1;i<vertices.count;i++){
    if(vertices.getZ(i)<vertices.getZ(left))left=i;
    if(vertices.getZ(i)>vertices.getZ(right))right=i;
  }
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1,6,4),new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    uniforms:{feet:{value:[new T.Vector3(),new T.Vector3()]}},
    vertexShader:`varying vec2 patchUV;
      void main(){patchUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec2 patchUV; uniform vec3 feet[2];
      void main(){
        vec2 p=2.0*patchUV-1.0;
        float belly=1.0-smoothstep(0.05,1.0,length((p-vec2(-0.13,0.0))*vec2(1.2,1.35)));
        float tail=1.0-smoothstep(0.0,1.0,length((p-vec2(0.44,0.0))*vec2(2.1,2.8)));
        float contact=0.0;
        for(int i=0;i<2;i++){
          float radius=length((patchUV-feet[i].xy)*vec2(34.0,17.0));
          contact+=feet[i].z*(1.0-smoothstep(0.0,1.0,radius));
        }
        gl_FragColor=vec4(0.018,0.040,0.048,min(.82,0.60*belly+0.19*tail+.46*contact));
        #include <colorspace_fragment>
      }`
  }));
  shadow.name='キホウボウの接地影';
  shadow.frustumCulled=false;
  shadow.renderOrder=1;
  shadow.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
  scene.add(shadow);
  return {skin,tips:[left,right],points:[new T.Vector3(),new T.Vector3()],shadow};
}

const point=new T.Vector3();
export function alignWalkingContact(f,groundAt){
  const {skin,tips,points,shadow}=f.contact;
  skin.updateWorldMatrix(true,false);
  let lift=-Infinity;
  for(let i=0;i<tips.length;i++){
    const toe=skin.getVertexPosition(tips[i],points[i]).applyMatrix4(skin.matrixWorld);
    lift=Math.max(lift,groundAt(toe.x,toe.z)-toe.y);
  }
  f.path.position.y+=lift;

  const {x,z}=f.path.position,ground=groundAt(x,z);
  // Read the longitudinal axis from the quaternion also on sloping triangles.
  point.set(1,0,0).applyQuaternion(f.path.quaternion);
  const angle=Math.atan2(-point.z,point.x);
  shadow.position.set(x,ground,z);
  shadow.rotation.y=angle;
  const cosine=Math.cos(angle),sine=Math.sin(angle);
  const length=f.length*f.path.scale.x;
  points.forEach((toe,i)=>{
    const dx=toe.x-x,dz=toe.z-z;
    const gap=toe.y+lift-groundAt(toe.x,toe.z);
    shadow.material.uniforms.feet.value[i].set(.5+(cosine*dx-sine*dz)/(length*1.06),
      .5-(sine*dx+cosine*dz)/(length*.40),1-T.MathUtils.smoothstep(gap,0,.02*length));
  });
  const {position,uv}=shadow.geometry.attributes;
  for(let i=0;i<uv.count;i++){
    const dx=(uv.getX(i)-.5)*length*1.06;
    const dz=(.5-uv.getY(i))*length*.40;
    const height=groundAt(x+dx*cosine+dz*sine,z-dx*sine+dz*cosine);
    position.setXYZ(i,dx,height-ground+.001,dz);
  }
  position.needsUpdate=true;
}
