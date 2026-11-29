import {MOUNTAIN_PROFILES,hash2,mountainField,noise2} from './landscape-field.js';
import {elevation,ridgeMaterial} from './mountain-pass.js';
import {scatterForest} from './landscape.js';

const clamp=v=>Math.max(0,Math.min(1,v));
function smooth(t){t=clamp(t);return t*t*(3-2*t);}

// Surround the occupied valley with one continuous surface. Local mountain
// samples are smoothly blended before triangulation, including across districts.
// The occupied aisle remains below every road, stream, bridge and courtyard.
export function buildValleyBasin(T,stations,origin,rock){
 const ranges=stations.map(s=>({
  ...s,profile:MOUNTAIN_PROFILES[s.id]||MOUNTAIN_PROFILES.escort,
  field:mountainField(MOUNTAIN_PROFILES[s.id]?s.id:'escort'),z:origin(s.id)[1],elevation:elevation(s.id)
 }));
 function ground(x,z){
  const gx=Math.max(0,Math.min(ranges.length-1,(x-ranges[0].x)/200));
  const i=Math.floor(gx),left=ranges[i],right=ranges[Math.min(ranges.length-1,i+1)],u=smooth(gx-i);
  const n=noise2(x*.012,z*.012,201),small=noise2(x*.051,z*.043,207);
  if(z>120){
   const fall=smooth((z-128)/65),spurs=9+20*(.6+.4*n)**2+10*(1-Math.abs(noise2(x*.025,z*.018,241)));
   return -7+fall*(spurs+13*Math.sin(x*.012+z*.018))+small*.8;
  }
  const occupied=-3.9-1.15*n+.28*small,back=smooth((-z-160)/101);
  if(!back)return occupied;
  const a=left.field.height(x-left.x,z-left.z)+left.elevation;
  const b=right.field.height(x-right.x,z-right.z)+right.elevation;
  const sampled=a+(b-a)*u;
  const axis=-343-29*Math.sin(x*.009)+13*n;
  const broad=(58+30*n+15*small)*Math.exp(-((z-axis)**2)/9700);
  const ridge=Math.max(broad,sampled*.85+broad*.16);
  return occupied+(ridge-occupied)*back;
 }
 const group=new T.Group();group.name='连贯的山河盆地';
 const stepsX=280,stepsZ=117,verts=[],indices=[],rgb=[],colour=new T.Color(),earth=new T.Color(),stone=new T.Color(),neighbor=new T.Color(),snow=new T.Color(0xcbd9dc);
 const treesByRegion=new Map();
 for(let j=0;j<=stepsZ;j++)for(let i=0;i<=stepsX;i++){
  const x=-1080+2160*i/stepsX;
  const side=smooth((Math.abs(x)-838)/242);
  const north=(-525+32*Math.cos(x*.0051)+17*Math.sin(x*.011))*(1-side*.77);
  const south=(231+27*Math.sin(x*.0062)+12*Math.cos(x*.015))*(1-side*.57);
  const t=j/stepsZ,z=north+(south-north)*t;
  const edge=smooth(Math.min(i/5,(stepsX-i)/5,j/5,(stepsZ-j)/5));
  const y=(-22)+(ground(x,z)+22)*edge,k=j*(stepsX+1)+i;
  verts.push(x,y,z);
  const range=ranges[Math.min(ranges.length-1,Math.max(0,Math.round((x-ranges[0].x)/200)))];
  const patch=noise2(x*.034,z*.029,range.profile.seed),crag=(1-Math.abs(noise2(x*.021,z*.019,33)));
  if(z<0){
   const axis=Math.max(0,Math.min(ranges.length-1,(x-ranges[0].x)/200)),a=Math.floor(axis);
   const p=ranges[a].profile,q=ranges[Math.min(a+1,ranges.length-1)].profile,t=smooth(axis-a);
   earth.setHex(p.earth).lerp(neighbor.setHex(q.earth),t);
   stone.setHex(p.rock).lerp(neighbor.setHex(q.rock),t);
  }else{earth.setHex(0x4c6248);stone.setHex(0x777b69);}
  colour.copy(earth).lerp(stone,clamp(.14+crag*.18+Math.max(0,y-32)/164+patch*.14));
  if(range.id==='kunlun')colour.lerp(snow,smooth((y-30)/66)*smooth((-x-630)/150)*.9);
  colour.multiplyScalar(.8+.15*patch);rgb.push(colour.r,colour.g,colour.b);
  if(i<stepsX&&j<stepsZ){const a=k,b=a+1,c=a+stepsX+1;indices.push(a,c,b,b,c,c+1);}
  if(y>6&&(z< -185||z>154)&&y<(range.id==='kunlun'?45:145)&&hash2(i,j,205)<range.profile.density*.58){
   const trees=treesByRegion.get(range)||[];if(!treesByRegion.has(range))treesByRegion.set(range,trees);
   trees.push({x,y:y-.08,z,size:3.9+hash2(i,j,219)*4.8,turn:hash2(i,j,227)*6.28,tint:.72+hash2(i,j,229)*.42});
  }
 }
 const geom=new T.BufferGeometry();
 geom.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geom.setIndex(indices);geom.computeVertexNormals();
 const surface=new T.Mesh(geom,ridgeMaterial(T,rock));surface.name='全境盆地地表';surface.receiveShadow=true;group.add(surface);
 for(const [range,trees] of treesByRegion)scatterForest(T,group,range.id+':basin',range.profile,trees);
 return group;
}
