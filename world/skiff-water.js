// Local metres in 双溪渡, measured from the centre of the moving GLB.
// At yaw zero the bow points along +Z and the sculling oar trails on starboard.
export const SKIFF_WATER_LEVEL=-.72;
export const SKIFF_MOORINGS=[
  {x:25.4,z:-.2,yaw:0},
  {x:40.35,z:18,yaw:0}
];
export const SKIFF_SHORE=[
  [8,-24],[14,-28],[24,-30],[36,-26],[44,-29],[53,-25],[61,-19],[66,-11],
  [67,-3],[63,7],[66,17],[65,27],[59,38],[52,46],[41,50],[32,46],
  [24,49],[16,43],[12,35],[8,31]
];
export const SKIFF_ISLETS=[
  [[42,-11],[44,-15],[48,-16],[52,-13],[54,-9],[52,-5],[48,-4],[44,-6]],
  [[25,33],[27,30],[31,31],[33,34],[32,38],[29,40],[26,38]]
];

export const SKIFF_EAST_WALK={west:47.72,east:69.1,z:18,width:2.65};

const rectangle=(x0,z0,x1,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
// The main finger, its approach deck, the far finger, and the shelter apron.
// Mooring posts, their coils, and piles all lie within these deck footprints.
const obstructions=[
  ...SKIFF_ISLETS,
  rectangle(8,1.5,20,6.5),rectangle(20,-4.5,24,12.5),
  rectangle(41.65,15.8,44.35,20.2),rectangle(44,16.85,47.8,19.95),
  rectangle(SKIFF_EAST_WALK.west,SKIFF_EAST_WALK.z-SKIFF_EAST_WALK.width/2,
            SKIFF_EAST_WALK.east,SKIFF_EAST_WALK.z+SKIFF_EAST_WALK.width/2)
];
const hull=[
  [-.10,-2.56],[-.43,-2.17],[-.65,-1.57],[-.765,-.9],[-.795,0],
  [-.765,.9],[-.65,1.57],[-.43,2.17],[-.10,2.56],[.10,2.56],
  [.43,2.17],[.65,1.57],[.765,.9],[.795,0],[.765,-.9],[.65,-1.57],[.43,-2.17],[.10,-2.56]
];
// Includes the sculling arc through +/- .15 radians around the rig pivot.
const oar=[[.09,-1.50],[.614,-1.389],[1.139,-3.094],[1.193,-3.418],[.662,-3.563],[.11,-3.626],[-.069,-3.593],[-.052,-3.255]];
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function inside(p,poly){
  let yes=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;
  }
  return yes;
}
function crosses(a,b,c,d){
  if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||
     Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))return false;
  return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;
}
function touchesEdges(poly,boundary){
  return poly.some((p,i)=>boundary.some((q,j)=>crosses(p,poly[(i+1)%poly.length],q,boundary[(j+1)%boundary.length])));
}
function distanceToEdges(p,poly){
  let best=Infinity;
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1];
    const u=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz)));
    best=Math.min(best,(p[0]-a[0]-u*dx)**2+(p[1]-a[1]-u*dz)**2);
  }
  return Math.sqrt(best);
}
function wetDepthAt(p){
  let d=distanceToEdges(p,SKIFF_SHORE);
  if(!inside(p,SKIFF_SHORE))return -d;
  for(const island of SKIFF_ISLETS){
    const shore=distanceToEdges(p,island);
    if(inside(p,island))return -shore;
    d=Math.min(d,shore);
  }
  return d;
}
export function skiffBedHeight(x,z){
  const distance=wetDepthAt([x,z]);
  if(distance>=0)return SKIFF_WATER_LEVEL-Math.min(2.1,.78*distance);
  const rise=Math.min(1.6,-distance*.44);
  return SKIFF_WATER_LEVEL+rise*(1+.10*Math.sin(x*.31+z*.22)+.12*Math.cos(z*.37-x*.14));
}
export function skiffPoseIsClear(x,z,yaw){
  if(!Number.isFinite(x+z+yaw)||x<8||x>67||z< -30||z>50)return false;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  for(const shape of [hull,oar]){
    const poly=shape.map(([dx,dz])=>[x+cos*dx+sin*dz,z-sin*dx+cos*dz]);
    // The hull draws .42 m below its origin. Keep a shallow margin for the
    // rolling boat and for the triangulated lakebed between shoreline samples.
    if(poly.some(p=>wetDepthAt(p)<.85)||touchesEdges(poly,SKIFF_SHORE))return false;
    for(const obstacle of obstructions){
      if(inside(poly[0],obstacle)||inside(obstacle[0],poly)||touchesEdges(poly,obstacle))return false;
    }
  }
  return true;
}
