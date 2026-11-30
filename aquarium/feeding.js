import * as T from 'three';
import {motion} from './ecology.js';

const landing=6, searchEnd=13, end=18;
const {lerp,smoothstep}=T.MathUtils;
function routePoint(f,time){
  const step=motion(f,time);
  return {x:f.anchor.x+step.dx,z:f.anchor.z+step.dz};
}
function turn(from,to,amount){
  return from+amount*Math.atan2(Math.sin(to-from),Math.cos(to-from));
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
        this.waterStart=water;this.bottomStart=bottom;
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
    this.phase=age<landing?'sinking':'bottom';
    const water=Math.max(0,1-age/landing);
    const remaining=1-smoothstep(age,searchEnd,end-1);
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

  steer(f,step,time,width,scale){
    const swimming=f===this.swimmer,age=time-this.started;
    if(!swimming && (f!==this.walker || age<=landing))return;
    const approach=swimming?smoothstep(age,0,3.8):smoothstep(age,landing,landing+4.4);
    const leave=swimming?smoothstep(age,landing,landing+5):smoothstep(age,searchEnd,end);
    const interest=approach*(1-leave);
    if(interest<=0)return;
    const origin=swimming?this.waterStart:this.bottomStart;
    const dx=(this.x-origin.x)*width,dz=this.z-origin.z;
    const direction=Math.atan2(dz,dx);
    // Stop with the snout over the food. Keep the walker's clearance and terrain tilt.
    const reach=Math.min(f.length*.39*scale,.5*Math.hypot(dx,dz));
    const targetX=this.x-Math.cos(direction)*reach/width;
    const targetZ=this.z-Math.sin(direction)*reach;
    step.dx=lerp(lerp(origin.x,targetX,approach)-f.anchor.x,step.dx,leave);
    step.dz=lerp(lerp(origin.z,targetZ,approach)-f.anchor.z,step.dz,leave);
    let heading=Math.PI-direction;
    if(swimming){
      const foodHeight=1.8*Math.max(0,1-age/landing);
      step.clearance=lerp(step.clearance,Math.max(.38,foodHeight-f.halfHeight),interest);
      step.clipRate=lerp(step.clipRate,1.05,interest);
    }else{
      const probing=smoothstep(age,landing+3,landing+4.6);
      heading+=.33*Math.sin(2.7*age)*probing;
      step.clipRate=lerp(step.clipRate,lerp(1.15,.33,probing),approach*(1-leave));
      // Start stepping as soon as the fish leaves its resting position.
      step.clipRate=Math.max(step.clipRate,(1-leave)*Math.sin(Math.PI*approach));
    }
    const returning=turn(heading,heading+Math.PI,smoothstep(leave,0,.45));
    step.yaw=turn(step.yaw,returning,interest);
  }
}
