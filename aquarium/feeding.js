import * as T from 'three';
import {motion} from './ecology.js?v=return1';

const landing=6, searchEnd=13, returnDuration=8, end=searchEnd+returnDuration;
const {lerp,smoothstep}=T.MathUtils;
// Times are measured from the feed button press. Each strike consumes its own grain.
const bites={
  sumikuiuo:[4.42,5.18], kihoubou:[10.88,11.65,12.44],
  takaebi:[8.48,9.65,10.82,12.00], akakasago:[5.66,6.92,8.26]
};
const grainCount=Object.values(bites).reduce((n,times)=>n+times.length,0);
function biteStroke(age,times,lead,recover){
  for(const at of times){
    if(age>=at-lead && age<at+recover)
      return smoothstep(age,at-lead,at)*(1-smoothstep(age,at,at+recover));
  }
  return 0;
}
function routePoint(f,time,width){
  const step=motion(f,time,width);
  return {x:f.anchor.x+step.dx,z:f.anchor.z+step.dz,yaw:step.yaw};
}
function turnAngle(from,to){
  return Math.atan2(Math.sin(to-from),Math.cos(to-from));
}
function viewHeading(yaw,ratio){
  return Math.atan2(Math.sin(yaw),Math.cos(yaw)*ratio);
}
function viewTurn(from,angle,ratio){
  // Cross/dot of both directions after the frontal view scales their X axes.
  const to=from+angle;
  return Math.atan2(ratio*Math.sin(angle),
    ratio*ratio*Math.cos(from)*Math.cos(to)+Math.sin(from)*Math.sin(to));
}
function turnTime(from,angle,width){
  // Reserve enough turning time even if the visitor enters follow view mid-meal.
  return .80*Math.max(Math.abs(angle),Math.abs(viewTurn(from,angle,1/width)),
    Math.abs(viewTurn(from,angle,.18/width)));
}
function feedingRoute(f,startTime,atFood,depart,foodX,foodZ,width,scale){
  const from=routePoint(f,startTime,width);
  const rejoin=routePoint(f,startTime+depart+returnDuration,width);
  const dx=(foodX-from.x)*width,dz=foodZ-from.z;
  const distance=Math.hypot(dx,dz);
  const poisedReach=f.feedingPose.reach+(f.id==='akakasago' ? .16*f.length : 0);
  const reach=Math.min(poisedReach*scale,.85*distance);
  const fraction=distance>0?1-reach/distance:0;
  const at={x:lerp(from.x,foodX,fraction),z:lerp(from.z,foodZ,fraction)};
  const noseOffset=f.id==='akakasago'?Math.PI:0;
  const facing=distance>.0001?Math.atan2(dz,-dx)+noseOffset:from.yaw;
  const homeX=(rejoin.x-at.x)*width,homeZ=rejoin.z-at.z;
  const homeDistance=Math.hypot(homeX,homeZ);
  const homeYaw=homeDistance>.0001?Math.atan2(homeZ,-homeX)+noseOffset:facing;
  // Decide each signed turn once. A shortest turn against a moving heading
  // can otherwise switch sides at 180 degrees in the middle of a step.
  const approachTurn=turnAngle(from.yaw,facing);
  const departTurn=turnAngle(facing,homeYaw),joinTurn=turnAngle(homeYaw,rejoin.yaw);
  return {from,at,rejoin,facing,homeYaw,homeDistance,approachTurn,departTurn,joinTurn,width,atFood,depart,
    approachTime:turnTime(from.yaw,approachTurn,width),departureTime:turnTime(facing,departTurn,width),
    joinTime:turnTime(homeYaw,joinTurn,width)};
}
function progress(t,duration){
  return duration>0?T.MathUtils.clamp(t/duration,0,1):1;
}

export class FeedingObservation {
  constructor(scene){
    this.phase='idle';
    this.meals=new Map();
    this.round=0;
    this.mouthWorld=new T.Vector3();
    this.clawWorld=new T.Vector3();
    this.grains=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
      new T.MeshStandardMaterial({color:0xb37553,roughness:.94}),grainCount);
    this.grains.name='観察用の餌';
    this.grains.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.grains.frustumCulled=false;
    this.grains.visible=false;
    this.shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
      uniforms:{opacity:{value:0}},
      vertexShader:`varying vec2 grainUV;void main(){grainUV=uv;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 grainUV;uniform float opacity;void main(){
        gl_FragColor=vec4(.012,.021,.024,opacity*(1.-smoothstep(0.,.5,length(grainUV-.5))));
        #include <colorspace_fragment>
      }`
    }),this.grains.count);
    this.shadows.visible=false;
    this.shadows.frustumCulled=false;
    this.shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.shadows.renderOrder=1;
    this.transform=new T.Object3D();
    scene.add(this.grains,this.shadows);
  }

  responder(id){
    for(const f of this.meals.keys())if(f.id===id)return f;
    return null;
  }

  start(fish,focus,time,width=1,scale=1){
    if(this.phase!=='idle' || !fish.length)return false;
    const candidates=id=>fish.filter(f=>f.id===id && (focus?.id!==id || f===focus));
    const choose=id=>{const group=candidates(id);return group.length?group[this.round%group.length]:null;};
    let walker=choose('kihoubou'),swimmer=choose('sumikuiuo'),shared=null,nearest=Infinity;
    for(const k of candidates('kihoubou')){
      const bottom=routePoint(k,time+landing,width);
      for(const s of candidates('sumikuiuo')){
        const water=routePoint(s,time,width);
        const dx=water.x-bottom.x,dz=water.z-bottom.z;
        const distance=Math.hypot(dx,dz);
        if(distance>=nearest)continue;
        nearest=distance;walker=k;swimmer=s;
        const angle=Math.atan2(dz,dx)+.42,side=Math.cos(angle),depth=Math.sin(angle);
        const forward=Math.sign(depth || 1)*Math.max(Math.abs(depth),.50);
        const extent=Math.hypot(side,forward);
        const screenStride=Math.hypot(side*width,forward)/extent;
        const span=Math.max(.95,(walker.feedingPose.reach+.50)*scale/screenStride);
        shared={x:bottom.x+span*side/extent,z:bottom.z+span*forward/extent};
      }
    }

    const add=(f,delay,arrival,depart,site)=>{
      if(!f)return;
      const from=routePoint(f,time+delay,width);
      if(!site){
        // Drop a small portion just ahead of this animal, in its own patch of habitat.
        const facing=from.yaw-(f.id==='akakasago'?Math.PI:0);
        const distance=Math.max(.23*scale,(f.feedingPose.reach+.29)*scale);
        site={x:from.x-Math.cos(facing)*distance/width,z:from.z+Math.sin(facing)*distance};
      }
      const route=feedingRoute(f,time+delay,arrival-delay,depart-delay,site.x,site.z,width,scale);
      this.meals.set(f,{delay,route,site,times:bites[f.id]});
    };
    add(swimmer,0,4.05,landing,shared);
    add(walker,landing,10.4,searchEnd,shared);
    add(choose('akakasago'),0,5.05,9.1);
    add(choose('takaebi'),2.4,7.9,searchEnd);
    this.focus=focus;
    const site=this.meals.get(focus)?.site ?? shared ?? this.meals.values().next().value.site;
    this.x=site.x;this.z=site.z;
    this.round++;
    this.started=time;
    this.phase='sinking';
    return true;
  }

  update(time){
    if(this.phase==='idle')return;
    const age=time-this.started;
    if(age>=end){
      this.phase='idle';
      this.grains.visible=this.shadows.visible=false;
      this.meals.clear();this.focus=null;
      return;
    }
    this.phase=age<landing?'sinking':age<searchEnd?'bottom':'returning';
    if(this.phase==='returning')this.grains.visible=this.shadows.visible=false;
  }

  drawFood(time,width,scale,groundAt){
    if(this.phase==='idle')return;
    if(this.phase==='returning')return;
    const age=time-this.started, water=Math.max(0,1-age/landing);
    const pose=this.transform;
    let index=0,anyVisible=false;
    for(const [f,{times,site}] of this.meals){
      const mouth=f.feedingPose.head.localToWorld(this.mouthWorld.copy(f.feedingPose.mouth));
      for(const [i,at] of times.entries()){
        const angle=i*2.4,spread=.050*Math.sqrt(i)*scale;
        const x=site.x*width+spread*Math.cos(angle)+water*.045*Math.sin(age+i)*scale;
        const z=site.z+spread*Math.sin(angle);
        const radius=(.021+.003*(i%3))*scale;
        const ground=groundAt(x,z);
        const y=ground+radius*.48+water*(1.65+.04*i)*scale;
        // Each piece travels the last short distance to the moving mouth, then disappears.
        const claws=f.feedingPose.claws;
        const gather=smoothstep(age,at-(claws.length ? .55 : .26),at-.04);
        const remaining=1-smoothstep(age,at-.055,at+.025);
        anyVisible ||= remaining>0;
        pose.position.set(x,y,z);
        if(claws.length && gather>0 && gather<1){
          const claw=claws[i%claws.length];
          const tip=claw.node.localToWorld(this.clawWorld.copy(claw.tip));
          pose.position.lerp(tip,smoothstep(age,at-.55,at-.34));
          pose.position.lerp(mouth,smoothstep(age,at-.34,at-.04));
        }else{
          pose.position.lerp(mouth,gather);
        }
        pose.rotation.set(.21*Math.sin(angle),age*water+i,.16*Math.cos(angle));
        pose.scale.set(1.4,.58,.82).multiplyScalar(radius*remaining);
        pose.updateMatrix();
        this.grains.setMatrixAt(index,pose.matrix);
        pose.position.y=ground+.0009;
        pose.rotation.set(-Math.PI/2,0,0);
        pose.scale.set(radius*4*remaining*(1-gather),radius*3*remaining*(1-gather),1);
        pose.updateMatrix();
        this.shadows.setMatrixAt(index++,pose.matrix);
      }
    }
    this.grains.count=this.shadows.count=index;
    this.grains.visible=anyVisible;
    this.shadows.visible=anyVisible && water<.17;
    this.shadows.material.uniforms.opacity.value=.62*(1-smoothstep(water,0,.17));
    this.grains.instanceMatrix.needsUpdate=true;
    if(this.shadows.visible)this.shadows.instanceMatrix.needsUpdate=true;
  }

  steer(f,step,time,width,scale){
    const meal=this.meals.get(f);
    const age=time-this.started;
    if(!meal || age<meal.delay)return;
    const {route,times}=meal, elapsed=age-meal.delay;
    const swimming=f.id==='sumikuiuo',walking=f.id==='kihoubou';
    const sinceMeal=elapsed-route.depart;
    if(sinceMeal>=returnDuration)return;
    const ratio=width/route.width;
    if(sinceMeal<0){
      const pivotTime=route.approachTime;
      const pivot=progress(elapsed,pivotTime);
      const stride=progress(elapsed-pivotTime*.75,route.atFood-pivotTime*.75);
      const blend=smoothstep(stride,0,1);
      step.dx=lerp(route.from.x,route.at.x,blend)-f.anchor.x;
      step.dz=lerp(route.from.z,route.at.z,blend)-f.anchor.z;
      step.yaw=viewHeading(route.from.yaw,ratio)+viewTurn(route.from.yaw,route.approachTurn,ratio)*smoothstep(pivot,0,1);
      if(swimming){
        const foodHeight=1.8*Math.max(0,1-age/landing);
        step.clearance=lerp(step.clearance,Math.max(.20,foodHeight-f.halfHeight),blend);
        step.clipRate=lerp(step.clipRate,1.05,blend);
      }else if(walking){
        step.clipRate=.24+.62*Math.sin(Math.PI*pivot)+Math.sin(Math.PI*stride);
      }else if(f.id==='takaebi'){
        step.clearance=lerp(step.clearance,.008,blend);
        step.clipRate=lerp(step.clipRate,.35,blend);
      }
      const shrimp=f.id==='takaebi';
      const stroke=biteStroke(age,times,shrimp ? .52 : .24,shrimp ? .40 : .27);
      step.bite=stroke;
      if(f.id==='akakasago'){
        // A short forward strike with the +X-facing head, then recoil to the waiting pose.
        const thrust=f.length*.16*scale*stroke;
        step.dx+=Math.cos(step.yaw)*thrust/width;
        step.dz-=Math.sin(step.yaw)*thrust;
        step.noseDip=-.24*stroke;
      }else{
        step.noseDip=(walking ? .10 : shrimp ? .12 : .16)*stroke;
      }
    }else{
      const walkTime=returnDuration-route.departureTime-route.joinTime;
      const pivot=progress(sinceMeal,route.departureTime);
      const stride=progress(sinceMeal-route.departureTime,walkTime);
      const align=progress(sinceMeal-(returnDuration-route.joinTime),route.joinTime);
      const blend=smoothstep(stride,0,1);
      step.dx=lerp(route.at.x,route.rejoin.x,blend)-f.anchor.x;
      step.dz=lerp(route.at.z,route.rejoin.z,blend)-f.anchor.z;
      step.yaw=viewHeading(route.facing,ratio)+viewTurn(route.facing,route.departTurn,ratio)*smoothstep(pivot,0,1)
        +viewTurn(route.homeYaw,route.joinTurn,ratio)*smoothstep(align,0,1);
      if(swimming){
        step.clearance=lerp(.20,step.clearance,smoothstep(sinceMeal,0,returnDuration));
      }else if(f.id==='takaebi'){
        step.clearance=lerp(.008,step.clearance,smoothstep(sinceMeal,0,returnDuration));
      }else if(walking){
        const speed=route.homeDistance*6*stride*(1-stride)/walkTime;
        const stepping=Math.min(1.5,4*speed)+.65*(Math.sin(Math.PI*pivot)+Math.sin(Math.PI*align));
        step.clipRate=lerp(stepping,step.clipRate,smoothstep(sinceMeal,returnDuration-.4,returnDuration));
      }
    }
  }
}
