import * as T from 'three';
import {addReef, addRockyHabitat, aimOutside, fromWindow} from './gallery.js';
import {habitats, motion, sandHeight, sandVertex} from './ecology.js';
import {connectVR} from './vr.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const $=s=>document.querySelector(s), root=$('#glass'), status=$('#status'), tau=Math.PI*2;
const facts={
  takaebi:['タカエビ','鹿児島でタカエビと呼ばれるヒゲナガエビ。薩摩半島沖の砂底にすみます。砂のすぐ上で動く長い触角と腹肢を探してみましょう。'],
  akakasago:['アカカサゴ','薩摩半島沖の深い海で底びき網に入る魚です。この水槽では左の海底にいます。立ち止まった横姿では、背びれの棘がよく見えます。'],
  sumikuiuo:['スミクイウオ','東シナ海の研究では、成魚が海底近くの水中で餌をとることが示されています。砂から少し離れて泳ぐ、銀色の魚を探してみましょう。'],
  kihoubou:['キホウボウ','胸びれの下に、左右それぞれ2本の独立したひれすじがあります。これを足のように使って海底を歩き、口ひげなどで餌を探ります。']
};
const sources={
  kihoubou:'https://www.tokyo-zoo.net/topics/news/kasai/7438_9594_2008-07-19.html',
  takaebi:'https://www.pref.kagoshima.jp/af05/documents/84588_20210326210231-1.pdf',
  akakasago:'https://www.jstage.jst.go.jp/article/ajscs/35/0/35_103/_article/-char/en',
  sumikuiuo:'https://www.sciencedirect.com/science/article/pii/S2352485525007340'
};
const explain=id=>{const f=facts[id];$('#name').textContent=f[0];$('#detail').textContent=f[1];$('#source').href=sources[id];$('#source').hidden=false;$('#info').hidden=false;};
document.querySelectorAll('[data-fish]').forEach(b=>b.onclick=()=>explain(b.dataset.fish));$('#close').onclick=()=>{$('#info').hidden=true;};
let renderer;try{renderer=new T.WebGLRenderer({alpha:false,antialias:true,powerPreference:'low-power'});}catch(e){status.textContent='このブラウザでは3Dを表示できません。';throw e}
root.prepend(renderer.domElement);renderer.setPixelRatio(Math.min(devicePixelRatio,1.55));renderer.xr.enabled=true;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.24;renderer.setClearColor(0x08212e,1);
const scene=new T.Scene();scene.fog=new T.FogExp2(0x08212e,.053);
const camera=new T.PerspectiveCamera(52,1,.045,76), rig=new T.Group();rig.add(camera);scene.add(rig);
const ambience=new T.HemisphereLight(0xb4eeff,0x486575,2.25);scene.add(ambience);
function point(color,power,x,y,z,range){const l=new T.PointLight(color,power,range,2);l.position.set(x,y,z);scene.add(l);}
point(0x93edff,150,-3,5,2,21);point(0x3bafac,53,5,3,-2,17);
const key=new T.DirectionalLight(0xb8dcff,2.6);key.position.set(2,5,5);scene.add(key);
let seed=8283;function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/2**32}
const bed=new T.PlaneGeometry(75,75,42,42);
const bp=bed.attributes.position;
for(let i=0;i<bp.count;i++)bp.setZ(i,sandVertex(bp.getX(i),-bp.getY(i)));
bed.computeVertexNormals();
const floor=new T.Mesh(bed,new T.MeshStandardMaterial({roughness:1,color:0x899aa2}));
floor.rotation.x=-Math.PI/2;scene.add(floor);
const sandRoutes=Object.entries(habitats).filter(([id])=>id!=='sumikuiuo').flatMap(([,points])=>
  points.map(([u,depth])=>fromWindow(u,.5,depth)));
const freeReef=addRockyHabitat(scene,floor,sandRoutes);
const motes=new Float32Array(380*3);for(let i=0;i<motes.length;i+=3){motes[i]=(rnd()-.5)*40;motes[i+1]=rnd()*11-.9;motes[i+2]=(rnd()-.5)*40;}const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(motes,3));const dust=new T.Points(pg,new T.PointsMaterial({color:0xa2d9e2,size:.026,transparent:true,opacity:.40,depthWrite:false}));scene.add(dust);
const fish=[], loader=new GLTFLoader();
let photoReef=null, displayWidth=1, frontBlend=1, specimenScale=1;
const touchDisplay=matchMedia("(pointer: coarse)");
function preserveSpecimenColor(template) {
  const materials=new Set();
  template.traverse(node=>{if(node.isMesh)materials.add(node.material)});
  for(const material of materials){
    // The atlas already records the specimen under neutral light. Keep just
    // enough of the exhibit lighting for the moving segments to read as volumes.
    material.toneMapped=false;
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
        outgoingLight = mix(diffuseColor.rgb, min(outgoingLight, vec3(1.0)), 0.16);
        #include <opaque_fragment>
      `);
    };
  }
}

async function populate(id,size,animation,file=id) {
  const asset=await loader.loadAsync('./assets/'+file+'.glb');
  const template=asset.scene;
  const clip=asset.animations.find(a=>a.name.toLowerCase()===animation);
  if(id!=='akakasago')preserveSpecimenColor(template);
  const box=new T.Box3().setFromObject(template,true);
  const center=box.getCenter(new T.Vector3()),dim=box.getSize(new T.Vector3());
  const axis=dim.x>=dim.z?0:Math.PI/2;
  for(const [i,[u,depth]] of habitats[id].entries()){
    const obj=template.clone(true);
    obj.position.sub(center);
    const scaled=new T.Group();scaled.add(obj);
    scaled.scale.setScalar(size*(.92+.14*Math.random())/Math.max(dim.x,dim.y,dim.z));
    const path=new T.Group();path.add(scaled);path.userData.id=id;scene.add(path);
    const mix=clip?new T.AnimationMixer(obj):null;
    if(mix){const action=mix.clipAction(clip);action.play();action.time=Math.random()*clip.duration;}
    const anchor=fromWindow(u,.5,depth);
    const pointed=id==='takaebi' && i===0;
    anchor.x+=(Math.random()-.5)*(pointed?.06:.23);

    const direction=Math.random()<.5?-1:1;
    fish.push({id,path,mix,anchor,halfHeight:dim.y*scaled.scale.y/2,axis,phase:Math.random()*tau,direction,pointed});
  }
}
Promise.allSettled([populate('takaebi',.81,'hover'),populate('akakasago',.69,'swim'),
  populate('sumikuiuo',.85,'swim','sumikuiuo-tank'),populate('kihoubou',.76,'walk','kihoubou-tank'),addReef(scene).then(mesh=>{photoReef=mesh;updateGallery()})]).then(results=>{
  const failed=results.filter(r=>r.status==='rejected');
  positionFish(time);
  if(!failed.length){status.hidden=true;return;}
  status.textContent='一部の水槽データを読み込めませんでした。再読み込みを試してください。';
  for(const result of failed)console.error(result.reason);
});
let yaw=0,pitch=0,inside=false,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,drag=null,time=0,prev;
// The frontal exhibit contracts horizontally on small screens. The free view
// and immersive session always use the full-size habitat.
function updateGallery(){
  const front=!inside && !renderer.xr.isPresenting;
  const turn=front?Math.max(Math.abs(Math.sin(yaw/2))*2,Math.abs(pitch)*2):1;
  const blend=1-T.MathUtils.smoothstep(turn,.04,.32);
  frontBlend=blend;
  displayWidth=T.MathUtils.lerp(1,Math.min(1,camera.aspect/2.947),blend);
  // Use the physical screen here: an embedded tank may be narrow on desktop too.
  const phone=touchDisplay.matches && Math.min(screen.width,screen.height)<=600 && !renderer.xr.isPresenting;
  specimenScale=Math.sqrt(displayWidth)*(phone?1.3:1);
  if(photoReef){
    // On phones the camera crops the wide reef. Only habitat spacing adapts to the glass.
    photoReef.scale.x=phone?1:displayWidth;
    photoReef.visible=blend>0;
    photoReef.material.transparent=true;
    photoReef.material.depthWrite=blend>.99;
    photoReef.material.opacity=blend;
  }
  freeReef.visible=blend<.995;
  freeReef.material.transparent=blend>0;
  freeReef.material.opacity=1-blend;
  floor.visible=freeReef.visible;
  $('#akari').style.opacity=String(blend);
  positionFish(time);
}
function pose(){updateGallery();if(renderer.xr.isPresenting)return;const aspect=camera.aspect;
const fov=inside?Math.max(52,T.MathUtils.radToDeg(2*Math.atan(.78/aspect))):52;
if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
rig.position.set(0,0,0);camera.rotation.set(0,0,0);if(inside){camera.position.set(0,.2,0);camera.lookAt(Math.sin(yaw)*Math.cos(pitch)*6,.2+Math.sin(pitch)*6,-Math.cos(yaw)*Math.cos(pitch)*6)}else{aimOutside(camera,yaw,pitch);}}
function resize(){renderer.setSize(root.clientWidth,root.clientHeight,false);camera.aspect=root.clientWidth/root.clientHeight;camera.updateProjectionMatrix();pose()}addEventListener('resize',resize);resize();
const central=$('#camera');central.onclick=()=>{inside=!inside;$('#view').classList.toggle('inside',inside);resize();yaw=0;pitch=0;
if(inside){
  const target=fish.find(f=>f.id==='takaebi' && f.anchor.z<0)??fish[0];
  if(target){
    const {x,y,z}=target.path.position;
    yaw=Math.atan2(x,-z);
    pitch=Math.atan2(y-.2,Math.hypot(x,z));
  }
}central.setAttribute('aria-pressed',inside);central.textContent=inside?'水槽の外へ':'水槽の中央へ';pose();};
const pb=$('#pause');function pauseUI(){pb.setAttribute('aria-pressed',paused);pb.textContent=paused?'再開':'一時停止';pb.setAttribute('aria-label',paused?'魚の動きを再開':'魚の動きを止める');};pauseUI();pb.onclick=()=>{paused=!paused;pauseUI();};
let ray=new T.Raycaster();const cv3=renderer.domElement;
cv3.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,yaw,pitch,moved:false};cv3.setPointerCapture(e.pointerId)};
cv3.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>7)drag.moved=true;if(!drag.moved)return;yaw=drag.yaw-dx*.008;pitch=T.MathUtils.clamp(drag.pitch+dy*.006,inside?-1.2:-.12,inside?1.2:.49);pose();};
cv3.onpointerup=e=>{if(drag&&!drag.moved){const r=cv3.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);for(const hit of ray.intersectObjects(fish.map(x=>x.path),true)){let a=hit.object;while(a&&!a.userData.id)a=a.parent;if(a?.userData.id){explain(a.userData.id);break}}}drag=null;};cv3.onpointercancel=()=>{drag=null;};
const up=new T.Vector3(0,1,0), normal=new T.Vector3(), tilt=new T.Quaternion();
function positionFish(t){
  const scale=specimenScale;
  for(const f of fish){
    const step=motion(f,t);
    const x=(f.anchor.x+step.dx)*displayWidth,z=f.anchor.z+step.dz;
    // The frontal photograph projects its sand onto y=-1. Inside, sample the actual triangles.
    const ground=T.MathUtils.lerp(sandHeight(x,z),-1,frontBlend);
    f.path.scale.setScalar(scale);
    f.path.position.set(x,ground+(f.halfHeight+step.clearance)*scale,z);
    f.path.rotation.y=f.axis+step.yaw;
    if(f.id==='kihoubou' || f.id==='akakasago'){
      const slope=1-frontBlend;
      normal.set((sandHeight(x-.04,z)-sandHeight(x+.04,z))*slope/.08,1,
        (sandHeight(x,z-.04)-sandHeight(x,z+.04))*slope/.08).normalize();
      f.path.quaternion.setFromAxisAngle(up,f.axis+step.yaw);
      f.path.quaternion.premultiply(tilt.setFromUnitVectors(up,normal));
    }
    if(f.mix)f.mix.timeScale=step.clipRate;
  }
}
renderer.xr.addEventListener('sessionstart',updateGallery);
renderer.xr.addEventListener('sessionend',pose);
connectVR({
  button:$('#xr'),renderer,
  enter(){rig.position.set(0,.16,0);camera.position.set(0,0,0);camera.quaternion.identity();},
  leave:pose,
  notice(message){$('#source').hidden=true;$('#name').textContent='VRで見る';$('#detail').textContent=message;$('#info').hidden=false;}
});
renderer.setAnimationLoop(ms=>{const dt=prev===undefined?0:Math.min((ms-prev)*.001,.05);prev=ms;if(!paused){time+=dt;for(const f of fish)f.mix?.update(dt);positionFish(time);dust.rotation.y=time*.005;dust.position.y=Math.sin(time*.08)*.14;}renderer.render(scene,camera);});
