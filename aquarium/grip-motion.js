import * as T from 'three';
import {hookedPoses,beatDuration,tailReversals} from './grip-poses.js?v=long-grip1';

export {beatDuration};
export const shrimpFlickDuration=beatDuration/2;
export const gripCues={...tailReversals,takaebi:[shrimpFlickDuration]};

export function makeGripClip(id,animations){
  if(id==='takaebi'){
    // Retain the authored abdomen and tail-fan motion; the palm supplies root travel.
    const escape=animations.find(a=>a.name==='escape');
    return escape && new T.AnimationClip('Held tail flip',escape.duration,
      escape.tracks.filter(track=>!track.name.endsWith('.position')));
  }
  const poses=hookedPoses[id];
  const swim=animations.find(a=>a.name.toLowerCase()==='swim');
  if(!poses || !swim)return null;
  const times=poses.map((_,i)=>i/30);
  const tracks=swim.tracks.filter(t=>t.name.endsWith('.morphTargetInfluences')).map(t=>{
    const count=t.getValueSize(),weights=new Float32Array(count*poses.length);
    poses.forEach(([a,b],i)=>{weights[i*count]=a;weights[i*count+1]=b;});
    return new T.NumberKeyframeTrack(t.name,times,weights);
  });
  const q=new T.Quaternion(),e=new T.Euler();
  const rotations=poses.flatMap(([, ,roll,yaw,tilt])=>q.setFromEuler(e.set(roll,yaw,tilt)).toArray());
  tracks.push(new T.QuaternionKeyframeTrack('.quaternion',times,rotations));
  return new T.AnimationClip('Held body flick',beatDuration,tracks);
}

export function blendGripPose(f,action,weight){
  f.baseAction.setEffectiveWeight(1-weight);
  if(weight>0)action.setEffectiveWeight(weight);
  else action.stop();
  // Sample the hand-driven pose even while the observation's simulation clock is paused.
  f.mix.update(0);
}
