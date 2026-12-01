import * as T from 'three';
import {addReef, addRockyHabitat, aimOutside, fromWindow} from './gallery.js';
import {habitats, motion, sandHeight, sandVertex} from './ecology.js?v=return1';
import {connectVR} from './vr.js?v=grip2';
import {setupFishGrabbing} from './vr-grab.js?v=long-grip1';
import {makeGripClip} from './grip-motion.js?v=long-grip1';
import {FeedingObservation} from './feeding.js?v=meals1';
import {feedingPose} from './feeding-pose.js?v=meals1';
import {walkingContact,alignWalkingContact,addWalkingSand} from './sand-contact.js';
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
let selectedId=null, selectedFish=null, followed=null;
const followButton=$('#follow'), stopButton=$('#stop-follow'), hint=$('#hint');
const feedButton=$('#feed');
const normalHint=hint.textContent;
let vrAvailable=false;
function explain(id, specimen=null){
  selectedId=id;
  $('#quest-link').hidden=true;
  const responder=feeding.responder(id);
  selectedFish=specimen ?? (followed?.id===id ? followed : responder) ?? fish.find(f=>f.id===id);
  const [name,detail]=facts[id];
  $('#name').textContent=name;
  $('#detail').textContent=detail;
  $('#source').href=sources[id];
  $('#source').hidden=false;
  followButton.hidden=!selectedFish || selectedFish===followed;
  $('#info').hidden=false;
}
document.querySelectorAll('[data-fish]').forEach(b=>b.onclick=()=>explain(b.dataset.fish));$('#close').onclick=()=>{$('#info').hidden=true;};
let renderer;try{renderer=new T.WebGLRenderer({alpha:false,antialias:true,powerPreference:'low-power'});}catch(e){status.dataset.error='webgl';status.textContent='このブラウザでは3Dを表示できません。';throw e}
root.prepend(renderer.domElement);renderer.setPixelRatio(Math.min(devicePixelRatio,1.55));renderer.xr.enabled=true;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.24;renderer.setClearColor(0x08212e,1);
const scene=new T.Scene();scene.fog=new T.FogExp2(0x08212e,.053);
const feeding=new FeedingObservation(scene);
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
addWalkingSand(floor,habitats.kihoubou.map(([u,depth])=>fromWindow(u,.5,depth)));
const motes=new Float32Array(380*3);for(let i=0;i<motes.length;i+=3){motes[i]=(rnd()-.5)*40;motes[i+1]=rnd()*11-.9;motes[i+2]=(rnd()-.5)*40;}const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(motes,3));const dust=new T.Points(pg,new T.PointsMaterial({color:0xa2d9e2,size:.026,transparent:true,opacity:.40,depthWrite:false}));scene.add(dust);
const fish=[], loader=new GLTFLoader();
const updateGrabs=setupFishGrabbing(renderer.xr,rig,fish);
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

let readySpecies=0;
const speciesCount=Object.keys(facts).length;
async function populate(id,size,animation,file=id+'.glb') {
  const asset=await loader.loadAsync('./assets/'+file);
  const template=asset.scene;
  const clip=asset.animations.find(a=>a.name.toLowerCase()===animation);
  const gripClip=makeGripClip(id,asset.animations);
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
    const baseAction=mix?.clipAction(clip);
    if(baseAction){
      baseAction.play();
      baseAction.time=Math.random()*clip.duration;
      mix.update(0);
    }
    const anchor=fromWindow(u,.5,depth);
    const pointed=id==='takaebi' && i===0;
    anchor.x+=(Math.random()-.5)*(pointed?.06:.23);

    const direction=Math.random()<.5?-1:1;
    const length=Math.max(dim.x,dim.y,dim.z)*scaled.scale.x;
    const contact=id==='kihoubou'?walkingContact(obj,scene):null;
    const halfSize=dim.clone().multiplyScalar(scaled.scale.x*.5);
    const grabBounds=new T.Box3(halfSize.clone().negate(),halfSize).expandByScalar(.025);
    const mealPose=feedingPose(id,obj,mix,baseAction,center,scaled.scale.x);
    fish.push({id,path,mix,baseAction,gripClip,feedingPose:mealPose,anchor,length,contact,grabBounds,halfHeight:dim.y*scaled.scale.y/2,axis,phase:Math.random()*tau,direction,pointed});
  }
  if(selectedId===id && !selectedFish && !$('#info').hidden)explain(id);
  readySpecies++;
  status.textContent=readySpecies===speciesCount
    ? '展示の背景を準備しています'
    : '生き物を準備しています（'+readySpecies+'／'+speciesCount+'種）';
}
status.textContent='生き物を準備しています（0／'+speciesCount+'種）';
Promise.allSettled([populate('takaebi',.81,'hover'),populate('akakasago',.69,'swim'),
  populate('sumikuiuo',.85,'swim','sumikuiuo-tank.glb?v=swim-light1'),populate('kihoubou',.76,'walk','kihoubou-tank.glb'),addReef(scene).then(mesh=>{photoReef=mesh;updateGallery()})]).then(results=>{
  const failed=results.filter(r=>r.status==='rejected');
  positionFish(time);
  refreshObservationUI();
  if(!failed.length){status.hidden=true;return;}
  status.textContent='一部の水槽データを読み込めませんでした。再読み込みを試してください。';
  for(const result of failed)console.error(result.reason);
});
let yaw=0,pitch=0,inside=false,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,time=0,prev;
let followYaw=0, followPitch=.32;
// The frontal exhibit contracts horizontally on small screens. The free view
// and immersive session always use the full-size habitat.
function updateGallery(){
  const front=!inside && !followed && !renderer.xr.isPresenting;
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
function aimAtFish(){
  const target=followed.path.position;
  const frameHeight=2*Math.tan(T.MathUtils.degToRad(camera.fov/2));
  const distance=followed.length*followed.path.scale.x/(.46*frameHeight*Math.min(1,camera.aspect));
  const horizontal=distance*Math.cos(followPitch);
  camera.position.set(target.x+horizontal*Math.sin(followYaw),
    target.y+distance*Math.sin(followPitch),target.z+horizontal*Math.cos(followYaw));
  camera.lookAt(target);
}
function pose(){updateGallery();if(renderer.xr.isPresenting)return;
if(followed){camera.fov=48;camera.updateProjectionMatrix();aimAtFish();return;}
const aspect=camera.aspect;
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
const pb=$('#pause');function pauseUI(){pb.setAttribute('aria-pressed',paused);pb.textContent=paused?'再開':'一時停止';pb.setAttribute('aria-label',paused?'魚の動きを再開':'魚の動きを止める');};pauseUI();pb.onclick=()=>{paused=!paused;pauseUI();refreshObservationUI();};
const ray=new T.Raycaster(), canvas=renderer.domElement;
const pointers=new Map();
let drag=null, pinch=null;
function setZoom(value){
  camera.zoom=T.MathUtils.clamp(value,.7,2.6);
  camera.updateProjectionMatrix();
}
function setFollow(specimen){
  followed=specimen;
  drag=null;pinch=null;pointers.clear();
  followYaw=0;followPitch=.32;setZoom(1);
  central.hidden=!!specimen;
  stopButton.hidden=!specimen;
  $('#info').hidden=true;
  $('#view').classList.toggle('inside',inside || !!specimen);
  refreshObservationUI();
  resize();
}
followButton.onclick=()=>{if(selectedFish){setFollow(selectedFish);stopButton.focus({preventScroll:true});}};
stopButton.onclick=()=>{
  const id=followed.id;
  setFollow(null);
  $('[data-fish="'+id+'"]').focus({preventScroll:true});
};
function refreshObservationUI(){
  const active=feeding.phase!=='idle';
  feedButton.disabled=active || paused || !fish.length;
  feedButton.textContent=active?'給餌中':'餌をまく';
  if(active){
    const subject=followed?.id ?? feeding.focus?.id;
    const observing={
      sumikuiuo:'スミクイウオが沈む餌に近づき、口を開いてくわえます',
      akakasago:'アカカサゴが海底の近くで餌に飛びつきます',
      takaebi:'タカエビが砂底の餌を前脚で口元に運びます',
      kihoubou:'キホウボウが砂底を歩き、口先で餌を探ります'
    };
    hint.textContent=feeding.phase==='returning'?'食べ終えた生き物がいつもの動きに戻ります'
      : observing[subject] ?? (feeding.phase==='sinking'?'沈む餌をスミクイウオがくわえます':'砂底ではキホウボウとタカエビが餌を探ります');
  }else{
    hint.textContent=followed
      ? facts[followed.id][0]+'を追従中　·　'+(touchDisplay.matches?'2本指で拡大・縮小':'ホイールで拡大・縮小')
      : vrAvailable?'VRでは魚に光線を合わせ、横のグリップを握って掴みます':normalHint;
  }
}
feedButton.onclick=()=>{
  if(paused || feeding.phase!=='idle')return;
  const focus=(!$('#info').hidden && selectedFish) || followed;
  if(focus && focus!==followed)setFollow(focus);
  if(!feeding.start(fish,focus,time,displayWidth,specimenScale))return;
  $('#info').hidden=true;
  if(!followed){
    const target=new T.Vector3(feeding.x*displayWidth,groundAt(feeding.x*displayWidth,feeding.z)+.7,feeding.z);
    const screen=target.clone().project(camera);
    if(inside){
      target.sub(camera.position);
      yaw=Math.atan2(target.x,-target.z);
      pitch=Math.atan2(target.y,Math.hypot(target.x,target.z));
    }else if(Math.abs(screen.x)>.78 || Math.abs(screen.y)>.74 || Math.abs(screen.z)>1){
      yaw=0;pitch=0;
    }
    pose();
  }
  positionFish(time);
  refreshObservationUI();
};
function pickFish(x,y){
  const rect=canvas.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2),camera);
  const [hit]=ray.intersectObjects(fish.map(f=>f.path),true);
  if(!hit)return;
  let path=hit.object;
  while(path && !path.userData.id)path=path.parent;
  const specimen=fish.find(f=>f.path===path);
  if(specimen)explain(specimen.id,specimen);
}
function fingerGap(){
  const [a,b]=pointers.values();
  return Math.hypot(a.x-b.x,a.y-b.y);
}
canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===1){
    drag={x:e.clientX,y:e.clientY,yaw:followed?followYaw:yaw,pitch:followed?followPitch:pitch,moved:false};
  }else{
    drag=null;
    pinch=followed && pointers.size===2 ? {gap:Math.max(1,fingerGap()),zoom:camera.zoom} : null;
  }
};
canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch){setZoom(pinch.zoom*fingerGap()/pinch.gap);return;}
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>7)drag.moved=true;
  if(!drag.moved)return;
  if(followed){
    followYaw=drag.yaw-dx*.008;
    followPitch=T.MathUtils.clamp(drag.pitch+dy*.006,.14,1.25);
    aimAtFish();
  }else{
    yaw=drag.yaw-dx*.008;
    pitch=T.MathUtils.clamp(drag.pitch+dy*.006,inside?-1.2:-.12,inside?1.2:.49);
    pose();
  }
};
function releasePointer(e){
  if(!pointers.delete(e.pointerId))return;
  if(e.type==='pointerup' && drag && !drag.moved)pickFish(e.clientX,e.clientY);
  drag=null;pinch=null;
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=releasePointer;
canvas.addEventListener('wheel',e=>{
  if(!followed)return;
  e.preventDefault();
  const unit=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
  setZoom(camera.zoom*Math.exp(-e.deltaY*unit*.0015));
},{passive:false});
const up=new T.Vector3(0,1,0), normal=new T.Vector3(), tilt=new T.Quaternion();
function groundAt(x,z){return T.MathUtils.lerp(sandHeight(x,z),-1,frontBlend);}
function positionFish(t){
  const scale=specimenScale;
  const oldPhase=feeding.phase;
  feeding.update(t);
  if(feeding.phase!==oldPhase)refreshObservationUI();
  for(const f of fish){
    const step=motion(f,t,displayWidth);
    if(feeding.phase!=='idle')feeding.steer(f,step,t,displayWidth,scale);
    const x=(f.anchor.x+step.dx)*displayWidth,z=f.anchor.z+step.dz;
    // The frontal photograph projects its sand onto y=-1. Inside, sample the actual triangles.
    const ground=groundAt(x,z);
    f.path.scale.setScalar(scale);
    f.path.position.set(x,ground+(f.halfHeight+step.clearance)*scale,z);
    f.path.rotation.set(0,f.axis+step.yaw,0);
    if(f.id==='kihoubou' || f.id==='akakasago'){
      const slope=1-frontBlend;
      normal.set((sandHeight(x-.04,z)-sandHeight(x+.04,z))*slope/.08,1,
        (sandHeight(x,z-.04)-sandHeight(x,z+.04))*slope/.08).normalize();
      f.path.quaternion.setFromAxisAngle(up,f.axis+step.yaw);
      f.path.quaternion.premultiply(tilt.setFromUnitVectors(up,normal));
    }
    if(step.noseDip)f.path.rotateZ(step.noseDip);
    f.feedingPose.sample(step.bite || 0);
    if(f.contact)alignWalkingContact(f,groundAt);
    if(f.mix)f.mix.timeScale=step.clipRate;
  }
  feeding.drawFood(t,displayWidth,scale,groundAt);
}
renderer.xr.addEventListener('sessionstart',updateGallery);
renderer.xr.addEventListener('sessionend',pose);
connectVR({
  button:$('#xr'),renderer,
  availability(supported){vrAvailable=supported;refreshObservationUI();},
  enter(){if(followed)setFollow(null);rig.position.set(0,.16,0);camera.position.set(0,0,0);camera.quaternion.identity();},
  leave:pose,
  notice(message,sendToQuest=false){$('#quest-link').hidden=!sendToQuest;selectedId=null;selectedFish=null;followButton.hidden=true;$('#source').hidden=true;$('#name').textContent='VRで見る';$('#detail').textContent=message;$('#info').hidden=false;}
});
renderer.setAnimationLoop(ms=>{
  const dt=prev===undefined?0:T.MathUtils.clamp((ms-prev)*.001,0,.05);
  prev=ms;
  if(!paused){
    time+=dt;
    for(const f of fish)f.mix?.update(dt);
    dust.rotation.y=time*.005;
    dust.position.y=Math.sin(time*.08)*.14;
  }
  if(!paused || renderer.xr.isPresenting)positionFish(time);
  if(renderer.xr.isPresenting)updateGrabs(dt);
  if(followed)aimAtFish();
  renderer.render(scene,camera);
});
