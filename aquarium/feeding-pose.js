import * as T from 'three';

// Mouth landmarks in the original GLBs. For the shrimp, the feelers extend
// well beyond the head; the bounding-box tip would put food at an antenna.
const landmarks={
  takaebi:[-.028,-.010,0], akakasago:[.108,0,0],
  sumikuiuo:[-.103,.002,0], kihoubou:[-.106,-.024,0]
};

export function feedingPose(id,obj,mix,baseAction,center,modelScale){
  const mouth=new T.Vector3(...landmarks[id]);
  const head=obj.children[0];
  const reach=(mouth.x-center.x)*modelScale*(id==='akakasago'?1:-1);
  const tracks=[],claws=[];
  if(id==='sumikuiuo' && baseAction){
    // Use the jaw/operculum morph on every material group, layering it over swimming.
    for(const track of baseAction.getClip().tracks){
      if(!track.name.endsWith('.morphTargetInfluences'))continue;
      const count=track.getValueSize(), weights=new Float32Array(2*count);
      weights[count+2]=1;
      tracks.push(new T.NumberKeyframeTrack(track.name,[0,1],weights));
    }
  }
  if(id==='takaebi'){
    obj.traverse(node=>{
      const leg=/^Pereiopod_([123])_(-?1)$/.exec(node.name);
      if(!leg)return;
      if(leg[1]==='2'){
        const side=Number(leg[2]);
        claws.push({node,tip:new T.Vector3(-.03254,-.02025,.00272*side)});
      }
      const lift=new T.Quaternion().setFromEuler(new T.Euler(.21*Number(leg[2]),0,-.78+.10*Number(leg[1])));
      tracks.push(new T.QuaternionKeyframeTrack(node.name+'.quaternion',[0,1],[0,0,0,1,...lift.toArray()]));
    });
  }
  const clip=tracks.length?new T.AnimationClip('Take food',1,tracks,T.AdditiveAnimationBlendMode):null;
  let action=null;
  return {head,mouth,reach,claws,sample(weight){
    if(!mix || !clip || (!weight && !action))return;
    if(weight){
      if(!action){action=mix.clipAction(clip);action.play();action.paused=true;}
      action.time=Math.min(.9999,weight);
    }else{action.stop();action=null;}
    mix.update(0);
  }};
}
