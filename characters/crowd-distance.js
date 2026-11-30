// Keep authored colours, clothes and equipment in the distant crowd. A 2.5 cm
// cluster projects to less than a pixel at the switch distance in a 720p view.
let lastBuild=-1;
function makeDistant(T,figure){
  const close=new T.Group(),base=figure.g;
  close.name='crowd:articulated';
  for(const child of [...base.children]){
    if(child!==figure.tag&&child!==figure.blob&&!child.isSprite)close.add(child);
  }
  base.add(close);base.updateWorldMatrix(true,true);
  const inv=base.matrixWorld.clone().invert(),local=new T.Matrix4(),v=new T.Vector3();
  const pos=[],colors=[],stride=[],indices=[],counts=[];
  close.traverseVisible(o=>{
    if(!o.isMesh||o.isInstancedMesh||!o.geometry||Array.isArray(o.material)||o.material.transparent)return;
    const g=o.geometry,p=g.attributes.position,c=g.attributes.color,ink=o.material.color;
    const table=new Map(),remap=new Int32Array(p.count);
    local.multiplyMatrices(inv,o.matrixWorld);
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(local);
      const x=Math.round(v.x*40),y=Math.round(v.y*40),z=Math.round(v.z*40);
      const cell=(x+512)*1048576+(y+512)*1024+z+512;
      let k=table.get(cell);
      if(k===undefined){
        k=counts.length;table.set(cell,k);counts.push(0);pos.push(0,0,0);colors.push(0,0,0);
      }
      remap[i]=k;counts[k]++;const j=k*3;
      pos[j]+=v.x;pos[j+1]+=v.y;pos[j+2]+=v.z;
      colors[j]+=(ink?.r??1)*(c?.getX(i)??1);colors[j+1]+=(ink?.g??1)*(c?.getY(i)??1);colors[j+2]+=(ink?.b??1)*(c?.getZ(i)??1);
    }
    const src=g.index?.array,len=src?.length??p.count;
    for(let i=0;i<len;i+=3){
      const a=remap[src?src[i]:i],b=remap[src?src[i+1]:i+1],c=remap[src?src[i+2]:i+2];
      if(a!==b&&a!==c&&b!==c)indices.push(a,b,c);
    }
  });
  for(let i=0;i<counts.length;i++){
    const j=i*3;
    for(let c=0;c<3;c++){pos[j+c]/=counts[i];colors[j+c]/=counts[i];}
    const x=pos[j],y=pos[j+1];
    const foot=Math.max(0,1-y/.7),arm=Math.max(0,1-Math.abs(y-1.0)/.36)*Math.min(1,Math.max(0,(Math.abs(x)-.14)*12));
    stride.push(0,foot*.017,(x>0?1:-1)*(foot*.105-arm*.095));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();g.morphTargetsRelative=true;
  g.morphAttributes.position=[new T.Float32BufferAttribute(stride,3)];
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.9}));
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.name='crowd:distant';mesh.visible=false;base.add(mesh);
  return {close,mesh};
}
export function updateCrowdDistance(T,f,dist2,frame){
  if(!f.residentLook||f.player)return false;
  const existing=f.crowdDistance;
  const distant=dist2>(existing?.mesh.visible?30:36)**2;
  if(!existing){
    if(!distant||frame===lastBuild)return false;
    // Spread the one-time geometry work over frames as new streets stream in.
    lastBuild=frame;f.crowdDistance=makeDistant(T,f);
  }
  const {close,mesh}=f.crowdDistance;close.visible=!distant;mesh.visible=distant;
  if(distant){mesh.morphTargetInfluences[0]=f.moving?Math.sin(f.w):0;mesh.position.y=f.moving?f.bob:0;}
  return distant;
}
