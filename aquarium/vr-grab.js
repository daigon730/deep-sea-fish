import * as T from 'three';
import {beatDuration,blendGripPose} from './grip-motion.js';

// XRInputSource.gamepad identifies the physical controller that performed the squeeze.
function pulse(source,strength,duration){
  const pad=source?.gamepad;
  try{
    const motor=pad?.hapticActuators?.[0];
    const request=motor?.pulse ? motor.pulse(strength,duration)
      : pad?.vibrationActuator?.playEffect?.('dual-rumble',{
        duration,weakMagnitude:strength,strongMagnitude:strength*.5
      });
    request?.catch(()=>{}); // Haptics may be disabled or the controller disconnected.
  }catch{}
}

export function setupFishGrabbing(xr,rig,fish){
  const hands=[], returning=new Map();
  const reach=10, ray=new T.Ray(), localRay=new T.Ray(), inverse=new T.Matrix4();
  const gripPoint=new T.Vector3(), localPoint=new T.Vector3(), hit=new T.Vector3();
  const gripRotation=new T.Quaternion();
  const beamGeometry=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,-1)]);
  const markerGeometry=new T.SphereGeometry(.009,8,6);
  const markerMaterial=new T.MeshBasicMaterial({color:0xa1f5d7,toneMapped:false});
  let session=null;

  function canGrab(hand){
    return xr.isPresenting && session?.visibilityState==='visible' && hand.grip.visible &&
      hand.source?.targetRayMode==='tracked-pointer' && !hand.source.hand;
  }
  function palm(hand){
    return hand.grip.localToWorld(gripPoint.set(0,.035,-.07));
  }
  // The exhibit spans several metres. A squeeze can reach a pointed-at fish from the centre.
  // Prefer a fish already touching the palm. The boxes use each specimen's scaled model bounds.
  function target(hand){
    palm(hand);
    hand.pointer.updateWorldMatrix(true,false);
    ray.origin.setFromMatrixPosition(hand.pointer.matrixWorld);
    ray.direction.set(0,0,-1).transformDirection(hand.pointer.matrixWorld);
    let touched=null, aimed=null, near=Infinity, distance=reach;
    for(const f of fish){
      if(hands.some(other=>other.hold?.f===f))continue;
      f.path.updateWorldMatrix(true,false);
      inverse.copy(f.path.matrixWorld).invert();
      localPoint.copy(gripPoint).applyMatrix4(inverse);
      const gap=f.grabBounds.distanceToPoint(localPoint);
      if(gap<.065 && gap<near){touched=f;near=gap;}
      if(!hand.pointer.visible)continue;
      localRay.copy(ray).applyMatrix4(inverse);
      if(!localRay.intersectBox(f.grabBounds,hit))continue;
      const d=ray.origin.distanceTo(hit.applyMatrix4(f.path.matrixWorld));
      if(d<distance){aimed=f;distance=d;}
    }
    hand.beam.scale.z=aimed?distance:.55;
    hand.marker.position.z=-distance;
    hand.marker.visible=!!aimed;
    hand.beam.material.color.setHex(touched || aimed?0x9ce9d2:0x57727c);
    return touched ?? aimed;
  }

  function startBeat(hand,initial){
    const held=hand.hold;
    held.beatAge=0;
    held.initial=initial;
    held.returnKick=false;
    if(held.f.gripClip && held.f.baseAction){
      held.action=held.f.mix.clipAction(held.f.gripClip);
      held.action.reset().setEffectiveWeight(0).play();
      held.action.paused=true;
    }
    const duration=initial?95:65;
    pulse(hand.source,initial?.55:.25,duration);
    held.pulseUntil=held.elapsed+duration/1000;
  }

  function updateBeat(hand,dt){
    const held=hand.hold, f=held.f;
    if(!held.action)return;
    held.beatAge+=dt;
    const age=held.beatAge;
    if(age>=beatDuration){
      blendGripPose(f,held.action,0);
      held.action=null;
      return;
    }
    const shrimp=f.id==='takaebi';
    // The original escape folds at 0.36 s. Start there so the grip pulse coincides with the flick.
    held.action.time=shrimp?.36+age*1.7:age;
    const envelope=T.MathUtils.smoothstep(age,0,.05)*(1-T.MathUtils.smoothstep(age,.26,beatDuration));
    blendGripPose(f,held.action,(held.initial?1:.65)*envelope);
    // The fish reverse their bend mid-beat. The shrimp makes one thrust and then unfolds.
    if(!shrimp && !held.returnKick && age>=.19){
      pulse(hand.source,held.initial?.36:.18,55);
      held.pulseUntil=held.elapsed+.055;
      held.returnKick=true;
    }
  }

  function take(hand){
    if(hand.hold || !canGrab(hand))return;
    const f=target(hand);
    if(!f)return;
    const back=returning.get(f);
    if(back?.action)blendGripPose(f,back.action,0);
    returning.delete(f);
    const position=f.path.position.clone(), rotation=f.path.quaternion.clone();
    hand.hold={f,position,rotation,shown:position.clone(),facing:rotation.clone(),
      relative:hand.grip.getWorldQuaternion(new T.Quaternion()).invert().multiply(rotation),
      elapsed:0, travel:T.MathUtils.clamp(position.distanceTo(gripPoint)*.12,.08,.55),nextPulse:0};
    hand.beam.visible=hand.marker.visible=false;
    if(f.contact)f.contact.shadow.visible=false;
    startBeat(hand,true);
  }

  function release(hand){
    const held=hand.hold;
    if(!held)return;
    // Use the last displayed pose even if tracking was lost between two simulation frames.
    returning.set(held.f,{position:held.shown,rotation:held.facing,elapsed:0,duration:0,
      action:held.action,weight:held.action?.getEffectiveWeight() ?? 0});
    // Cancel a pulse that is still running when the grip or tracking is lost.
    if(held.elapsed<held.pulseUntil)pulse(hand.source,0,0);
    hand.hold=null;
  }
  function visibilityChanged(){
    if(session?.visibilityState!=='visible')hands.forEach(release);
  }
  for(let slot=0;slot<2;slot++){
    const pointer=xr.getController(slot), grip=xr.getControllerGrip(slot);
    const beam=new T.Line(beamGeometry,new T.LineBasicMaterial({transparent:true,opacity:.68,depthWrite:false}));
    const marker=new T.Mesh(markerGeometry,markerMaterial);
    beam.visible=marker.visible=false;
    pointer.add(beam,marker);
    rig.add(pointer,grip);
    const hand={pointer,grip,beam,marker,source:null,hold:null};
    hands.push(hand);
    pointer.addEventListener('connected',e=>{hand.source=e.data;});
    pointer.addEventListener('squeezestart',e=>{if(e.data===hand.source)take(hand);});
    pointer.addEventListener('squeezeend',e=>{if(e.data===hand.source)release(hand);});
    pointer.addEventListener('disconnected',()=>{
      release(hand);hand.source=null;beam.visible=marker.visible=false;
    });
  }
  xr.addEventListener('sessionstart',()=>{
    session=xr.getSession();
    session.addEventListener('visibilitychange',visibilityChanged);
  });
  xr.addEventListener('sessionend',()=>{
    session?.removeEventListener('visibilitychange',visibilityChanged);
    session=null;
    for(const hand of hands){
      release(hand);hand.source=null;hand.beam.visible=hand.marker.visible=false;
    }
    for(const [f,back] of returning){
      if(back.action)blendGripPose(f,back.action,0);
      if(f.contact)f.contact.shadow.visible=true;
    }
    returning.clear();
  });

  // The aquarium computes the current swimming/feeding pose before this visual override.
  // Blending back to that moving destination also returns bottom dwellers to their sand contact.
  return function update(dt){
    for(const hand of hands){
      if(!canGrab(hand))release(hand);
      const held=hand.hold;
      if(!held)continue;
      held.elapsed+=dt;
      const t=T.MathUtils.smoothstep(held.elapsed,0,held.travel);
      held.shown.lerpVectors(held.position,palm(hand),t);
      hand.grip.getWorldQuaternion(gripRotation).multiply(held.relative);
      held.facing.copy(held.rotation).slerp(gripRotation,t);
      held.f.path.position.copy(held.shown);
      held.f.path.quaternion.copy(held.facing);
      if(held.elapsed>=Math.max(held.travel+.7,held.nextPulse)){
        startBeat(hand,false);
        held.nextPulse=held.elapsed+1.15;
      }
      updateBeat(hand,dt);
    }
    for(const [f,back] of returning){
      if(!back.duration)back.duration=T.MathUtils.clamp(back.position.distanceTo(f.path.position)*.30,.4,2.2);
      back.elapsed+=dt;
      if(back.action){
        const weight=back.weight*(1-T.MathUtils.smoothstep(back.elapsed,0,.09));
        blendGripPose(f,back.action,weight);
        if(!weight)back.action=null;
      }
      if(back.elapsed>=back.duration){
        if(f.contact)f.contact.shadow.visible=true;
        returning.delete(f);
        continue;
      }
      const t=T.MathUtils.smoothstep(back.elapsed,0,back.duration);
      f.path.position.lerp(back.position,1-t);
      f.path.quaternion.slerp(back.rotation,1-t);
    }
    for(const hand of hands){
      hand.beam.visible=!hand.hold && canGrab(hand) && hand.pointer.visible;
      if(hand.beam.visible)target(hand);
      else hand.marker.visible=false;
    }
  };
}
