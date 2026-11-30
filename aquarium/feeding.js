import * as T from 'three';
import {motion} from './ecology.js?v=return1';

const landing=6, searchEnd=13, returnDuration=8, end=searchEnd+returnDuration;
const {lerp,smoothstep}=T.MathUtils;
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
  const reach=Math.min(f.length*.39*scale,.5*distance);
  const fraction=distance>0?1-reach/distance:0;
  const at={x:lerp(from.x,foodX,fraction),z:lerp(from.z,foodZ,fraction)};
  const facing=distance>.0001?Math.atan2(dz,-dx):from.yaw;
  const homeX=(rejoin.x-at.x)*width,homeZ=rejoin.z-at.z;
  const homeDistance=Math.hypot(homeX,homeZ);
  const homeYaw=homeDistance>.0001?Math.atan2(homeZ,-homeX):facing;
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
    this.grains=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
      new T.MeshStandardMaterial({color:0xb37553,roughness:.94}),9);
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

  start(fish,followed,time,width=1,scale=1){
    if(this.phase!=='idle')return false;
    const candidates=id=>fish.filter(f=>f.id===id && (followed?.id!==id || f===followed));
    let distance=Infinity;
    for(const walker of candidates('kihoubou')){
      const bottom=routePoint(walker,time+landing);
      for(const swimmer of candidates('sumikuiuo')){
        const water=routePoint(swimmer,time);
        const dx=water.x-bottom.x,dz=water.z-bottom.z;
        const separation=Math.hypot(dx,dz);
        if(separation>=distance)continue;
        distance=separation;
        this.walker=walker;this.swimmer=swimmer;
        const angle=Math.atan2(dz,dx)+.42;
        const side=Math.cos(angle),depth=Math.sin(angle);
        // Keep room for walking even when portrait framing compresses the sand in X.
        const forward=Math.sign(depth || 1)*Math.max(Math.abs(depth),.50);
        const extent=Math.hypot(side,forward);
        const screenStride=Math.hypot(side*width,forward)/extent;
        const span=Math.max(.95,(walker.length*.39+.50)*scale/screenStride);
        this.x=bottom.x+span*side/extent;
        this.z=bottom.z+span*forward/extent;
      }
    }
    if(!Number.isFinite(distance))return false;
    this.swimRoute=feedingRoute(this.swimmer,time,4.1,landing,this.x,this.z,width,scale);
    this.walkRoute=feedingRoute(this.walker,time+landing,4.4,searchEnd-landing,this.x,this.z,width,scale);
    this.started=time;
    this.phase='sinking';
    this.grains.visible=true;
    return true;
  }

  update(time,width,scale,groundAt){
    if(this.phase==='idle')return;
    const age=time-this.started;
    if(age>=end){
      this.phase='idle';
      this.grains.visible=false;
      this.shadows.visible=false;
      this.swimmer=this.walker=null;
      return;
    }
    this.phase=age<landing?'sinking':age<searchEnd?'bottom':'returning';
    const water=Math.max(0,1-age/landing);
    const remaining=1-smoothstep(age,landing+4.6,searchEnd);
    this.grains.visible=remaining>0;
    this.shadows.visible=remaining>0 && water<.17;
    this.shadows.material.uniforms.opacity.value=.62*(1-smoothstep(water,0,.17));
    const pose=this.transform;
    for(let i=0;i<this.grains.count;i++){
      const angle=i*2.4,spread=.075*Math.sqrt(i);
      const x=(this.x+spread*Math.cos(angle))*width+water*.09*Math.sin(age+i)*scale;
      const z=this.z+spread*Math.sin(angle);
      const radius=(.014+.003*(i%3))*scale*remaining;
      const ground=groundAt(x,z);
      const y=ground+radius*.48+water*(1.65+.04*i)*scale;
      pose.position.set(x,y,z);
      pose.rotation.set(.21*Math.sin(angle),age*water+i,.16*Math.cos(angle));
      pose.scale.set(radius*1.4,radius*.55,radius*.82);
      pose.updateMatrix();
      this.grains.setMatrixAt(i,pose.matrix);
      if(this.shadows.visible){
        pose.position.set(x,ground+.0009,z);
        pose.rotation.set(-Math.PI/2,0,0);
        pose.scale.set(radius*4,radius*3,1);
        pose.updateMatrix();
        this.shadows.setMatrixAt(i,pose.matrix);
      }
    }
    this.grains.instanceMatrix.needsUpdate=true;
    if(this.shadows.visible)this.shadows.instanceMatrix.needsUpdate=true;
  }

  steer(f,step,time,width){
    const swimming=f===this.swimmer,age=time-this.started;
    if(!swimming && (f!==this.walker || age<=landing))return;
    const route=swimming?this.swimRoute:this.walkRoute;
    const elapsed=swimming?age:age-landing;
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
        step.clearance=lerp(step.clearance,Math.max(.38,foodHeight-f.halfHeight),blend);
        step.clipRate=lerp(step.clipRate,1.05,blend);
      }else{
        step.clipRate=.24+.62*Math.sin(Math.PI*pivot)+Math.sin(Math.PI*stride);
        const search=progress(elapsed-route.atFood,route.depart-route.atFood);
        step.noseDip=.05*Math.sin(2*Math.PI*search)**2;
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
        step.clearance=lerp(.38,step.clearance,smoothstep(sinceMeal,0,returnDuration));
      }else{
        const speed=route.homeDistance*6*stride*(1-stride)/walkTime;
        const stepping=Math.min(1.5,4*speed)+.65*(Math.sin(Math.PI*pivot)+Math.sin(Math.PI*align));
        step.clipRate=lerp(stepping,step.clipRate,smoothstep(sinceMeal,returnDuration-.4,returnDuration));
      }
    }
  }
}
