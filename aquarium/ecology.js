// Coordinates are exhibit units. Horizontal anchors are fractions of the front window.
export const habitats = {
  takaebi: [[.755,13.5],[.56,10.8],[.72,8.2]],
  akakasago: [[.17,8.05],[.22,9.45]],
  sumikuiuo: [[.26,13.5],[.43,15.2],[.59,16.4],[.68,12.5]],
  kihoubou: [[.33,10.4],[.44,7.9],[.54,12.6]]
};

const span = 75, segments = 42, cell = span / segments;
export function sandVertex(x,z) {
  return -1 + .042*Math.sin(x*.57-z*.31)+.031*Math.cos(z*.72)+.035*Math.sin(-z*.36-x*.32);
}

// Match the diagonal and interpolation of Three's PlaneGeometry after rotation onto XZ.
export function sandHeight(x,z) {
  const ix=Math.floor((x+span/2)/cell), iz=Math.floor((z+span/2)/cell);
  const x0=ix*cell-span/2, z0=iz*cell-span/2;
  const u=(x-x0)/cell, v=(z-z0)/cell;
  const b=sandVertex(x0+cell,z0), c=sandVertex(x0,z0+cell);
  if(u+v<=1)return (1-u-v)*sandVertex(x0,z0)+u*b+v*c;
  return (1-v)*b+(1-u)*c+(u+v-1)*sandVertex(x0+cell,z0+cell);
}

// Separate, gently turning routes. Slopes, heights, speeds and pauses are exhibit choices.
const routes={
  kihoubou:{width:.47,depth:.20,rate:.14},
  takaebi:{width:.23,depth:.11,rate:.14},
  akakasago:{width:.11,depth:.055,rate:.09},
  sumikuiuo:{width:.90,depth:.32,rate:.22}
};
export function motion(f,t,width=1) {
  const {id,phase,direction}=f, route=routes[id];
  const cycle=t*route.rate+phase;
  // A smooth move-and-rest cycle with zero speed during the second half.
  const leg=cycle/Math.PI, n=Math.floor(leg), u=Math.min(1,(leg-n)*1.65);
  const eased=u*u*(3-2*u);
  const a=id==='sumikuiuo'?cycle:(n+eased)*Math.PI;
  const effort=id==='sumikuiuo'?1:4*u*(1-u);
  const dx=route.width*Math.sin(a), dz=route.depth*Math.cos(a)*direction;
  const vx=route.width*Math.cos(a), vz=-route.depth*Math.sin(a)*direction;
  // All but the scorpionfish face -X in the source mesh.
  const yaw=Math.atan2(vz,-vx*width)+(id==='akakasago'?Math.PI:0);
  let clearance=.006,clipRate=.08+.24*effort;
  if(id==='takaebi'){clearance=.038+.12*effort;clipRate=.44+.30*effort;}
  if(id==='sumikuiuo'){clearance=.58+.21*Math.sin(phase)+.13*Math.sin(.73*a);clipRate=.77;}
  if(id==='kihoubou'){clearance=.002;clipRate=effort;}
  return {dx,dz,yaw,clearance,clipRate};
}
