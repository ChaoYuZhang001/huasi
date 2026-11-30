// From the project root, start the ordinary game server, then run this script
// with playwright-core on NODE_PATH and Chrome installed. All positions are
// read from the live game's region roots. No external models or DEMs are used.
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const url=new URL(process.env.GAME_URL||'http://127.0.0.1:8000/').href;
const output=path.resolve(__dirname,'../models/terrain/sansi-relief.glb');

// This function runs in the real game page. Weld nearby vertices, discard
// triangles collapsed by welding, and keep all remaining triangle surfaces.
async function sampleRegion(id){
 const THREE=window.__SHANSI_THREE,{WORLD}=window.__g;
 const {ALL_STOPS,origin,station}=await import('./world/highroad.js');
 const {elevation}=await import('./world/mountain-pass.js');
 const {root}=WORLD.active,site=station(id),[ox,oz]=origin(id);
 root.updateWorldMatrix(true,true);
 const inverse=new THREE.Matrix4().copy(root.matrixWorld).invert();
 const matrix=new THREE.Matrix4(),point=new THREE.Vector3();
 const zones=['ground','mountain','summit','roof','timber','stone','water','tree'];
 const slots=Object.fromEntries(zones.map(key=>[key,{key,vertices:[],triangles:[],cells:new Map()}]));
 const materials=window.atlasBakePalette;
 const peers=id==='roads'?[]:ALL_STOPS.filter(s=>(s.edge<0)===(site.edge<0)).sort((a,b)=>a.x-b.x);
 const n=peers.findIndex(s=>s.id===id),lo=(peers[n-1]?.x??(ox-220))+ox,hi=(peers[n+1]?.x??(ox+220))+ox;
 const loX=lo/2-ox,hiX=hi/2-ox;
 function bucket(mesh){
  const m=mesh.material,tag=mesh.name;
  if(mesh.isSkinnedMesh||!m||Array.isArray(m)||m.isSpriteMaterial||mesh.userData?.avatar)return;
  if(tag.includes(':forest-crowns:')||tag.includes(':forest-trunks:'))return;
  if(m===materials.water||tag==='山麓溪流'||tag==='beggar:river')return 'water';
  if(m.transparent||m.alphaTest>.01)return;
  if(tag==='驿道山岭与河谷'||tag==='地方河岸'||tag==='beggar:river-bank')return 'ground';
  if(tag==='全境盆地地表')return 'mountain';
  if(tag.includes(':ridge:')||tag==='山门所在山脉')return id==='kunlun'?'summit':'mountain';
  if(m===materials.tile||m===materials.eave)return 'roof';
  if([materials.wood,materials.woodDark,materials.red,materials.paint,materials.crate].includes(m))return 'timber';
  if(m===materials.moss||m===materials.rock)return 'ground';
  if(m===materials.bark||m===materials.leaf)return 'tree';
  return 'stone';
 }
 // Preserve the actual bulk forest positions with simple crowns. Alpha cards
 // from the game would become intersecting opaque sheets in a white model.
 const inst=new THREE.Matrix4(),world=new THREE.Matrix4(),treePosition=new THREE.Vector3(),rot=new THREE.Quaternion(),size=new THREE.Vector3();
 function crowns(mesh){
  const distant=mesh.name.includes(':forest-trunks:');
  if(!distant)return;
  const slot=slots.tree;
  matrix.multiplyMatrices(inverse,mesh.matrixWorld);
  for(let i=0;i<mesh.count;i+=2){
   mesh.getMatrixAt(i,inst);world.multiplyMatrices(matrix,inst);world.decompose(treePosition,rot,size);
   const {x,y,z}=treePosition;
   if(id!=='roads'&&(x<loX||x>hiX||z< -456||z+oz>-46))continue;
   if(id==='roads'&&!mesh.name.includes(':basin:')&&(z< -48||z>32))continue;
   const height=size.x,radius=height*.25,base=slot.vertices.length/3;
   slot.vertices.push(x,y+height*.57,z);
   for(let j=0;j<5;j++){const a=j*2*Math.PI/5+i*.36;slot.vertices.push(x+Math.cos(a)*radius,y-height*.13,z+Math.sin(a)*radius);}
   for(let j=0;j<5;j++)slot.triangles.push(base,base+1+(j+1)%5,base+1+j);
  }
 }
 function sampleMesh(mesh){
  if(!mesh.isMesh)return;
  if(mesh.isInstancedMesh){crowns(mesh);return;}
  const key=bucket(mesh);if(!key)return;
  const geom=mesh.geometry,pos=geom.attributes.position;if(!pos)return;
  const source=geom.index?.array,slot=slots[key];
  const isRidge=key==='mountain'||key==='summit',distant=mesh.name.includes(':ridge:');
  const grid=mesh.name==='全境盆地地表'?5:distant?5:isRidge?2.1:key==='ground'?(id==='roads'?2:1.05):.78;
  const yGrid=distant?2:isRidge?.9:key==='ground'?.45:.36;
  matrix.multiplyMatrices(inverse,mesh.matrixWorld);
  const remap=new Int32Array(pos.count).fill(-1);
  for(let i=0;i<pos.count;i++){
   point.fromBufferAttribute(pos,i).applyMatrix4(matrix);let {x,y,z}=point;
   if(!Number.isFinite(x+y+z))continue;
   // Overlapping scenery is streamed separately in the game. Give each school
   // its longitudinal slice so adjacent backdrops do not bury other schools.
   if(isRidge&&id!=='roads'&&(x<loX-1||x>hiX+1||z+oz>-47||z< -466))continue;
   if(id==='roads'&&key==='ground'&&(z< -49||z>33))continue;
   if(!isRidge&&id!=='roads'&&!mesh.name.startsWith('beggar:river')&&(Math.abs(x)>150||z< -178||z>74))continue;
   y=Math.max(-32,y);
   const gx=Math.round(x/grid),gy=Math.round(y/yGrid),gz=Math.round(z/grid);
   const cell=(gx+12000)*67108864+(gy+1000)*8192+(gz+4000);
   const weldKey=isRidge?grid+','+cell:cell;
   let vi=slot.cells.get(weldKey);
   if(vi===undefined){vi=slot.vertices.length/3;slot.cells.set(weldKey,vi);slot.vertices.push(x,y,z);}
   remap[i]=vi;
  }
  const count=source?.length??pos.count;
  for(let j=0;j+2<count;j+=3){
   const a=remap[source?source[j]:j],b=remap[source?source[j+1]:j+1],c=remap[source?source[j+2]:j+2];
   if(a>=0&&b>=0&&c>=0&&a!==b&&b!==c&&a!==c)slot.triangles.push(a,b,c);
  }
 }
 root.traverseVisible(sampleMesh);
 if(id==='roads'){WORLD.valleyTerrain.updateWorldMatrix(true,true);WORLD.valleyTerrain.traverseVisible(sampleMesh);}
 const chunks=[];
 function base64(array){const bytes=new Uint8Array(array.buffer);let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(s);
 }
 for(const slot of Object.values(slots)){
  if(!slot.triangles.length)continue;
  const v=[],tri=[],used=new Map(),seen=new Set();
  for(let i=0;i<slot.triangles.length;i+=3){
   const a=slot.triangles[i],b=slot.triangles[i+1],c=slot.triangles[i+2],u=Math.min(a,b,c),w=Math.max(a,b,c);
   const face=u+','+(a+b+c-u-w)+','+w;
   if(seen.has(face))continue;seen.add(face);
   for(const src of [a,b,c]){let j=used.get(src);if(j===undefined){j=v.length/3;used.set(src,j);v.push(...slot.vertices.slice(3*src,3*src+3));}tri.push(j);}
  }
  const wide=v.length/3>=65536;
  chunks.push({key:slot.key,positions:base64(new Float32Array(v)),triangles:base64(wide?new Uint32Array(tri):new Uint16Array(tri)),wide});
 }
 return {id,name:site?.name||'山间驿道',origin:[ox,elevation(id),oz],chunks};
}

async function main(){
 const gltf={asset:{version:'2.0',generator:'三四 · playable scene atlas'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],buffers:[],bufferViews:[],accessors:[]};
 const palette={ground:[.65,.70,.59],mountain:[.68,.71,.65],summit:[.88,.90,.88],roof:[.52,.58,.57],timber:[.74,.68,.59],stone:[.81,.82,.77],water:[.34,.59,.62],tree:[.29,.40,.28]};
 const ids=Object.keys(palette);gltf.materials=ids.map(name=>({name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...palette[name],1],roughnessFactor:1,metallicFactor:0}}));
 const buffers=[];let length=0;
 function view(bytes,target){const index=gltf.bufferViews.length;gltf.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,target});buffers.push(bytes);length+=bytes.length;
  const pad=(4-(length%4))%4;if(pad){buffers.push(Buffer.alloc(pad));length+=pad;}return index;}
 function accessor(bytes,target,componentType,count,type,bounds={}){
  const n=gltf.accessors.length;gltf.accessors.push({bufferView:view(bytes,target),componentType,count,type,...bounds});return n;
 }
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:520,height:360}});
  await page.addInitScript(()=>localStorage.setItem('huashan-temple-v1',JSON.stringify({mp:0,tod:1,todAt:Date.now()})));
  await page.route(url,async route=>{const response=await route.fetch(),html=await response.text();
   if(!html.includes('window.__g={'))throw Error('Game bootstrap not found at '+url);
   await route.fulfill({response,body:html.replace('window.__g={','window.atlasBakePalette=M;window.__g={')});
  });
  await page.goto(url,{waitUntil:'commit'});await page.locator('[data-entry="free"]:enabled').click({timeout:120000});
  const regions=await page.evaluate(async()=>['roads',...(await import('./world/highroad.js')).ALL_STOPS.map(s=>s.id)]);
  for(const id of regions){
   await page.evaluate(async id=>{if(__g.WORLD.id!==id&&!await __g.WORLD.go(id))throw Error('Could not enter '+id);},id);
   const info=await page.evaluate(sampleRegion,id),primitives=[];let faces=0;
   for(const item of info.chunks){
    const p=Buffer.from(item.positions,'base64'),i=Buffer.from(item.triangles,'base64'),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let k=0;k<p.length;k+=4){const value=p.readFloatLE(k),c=(k/4)%3;min[c]=Math.min(min[c],value);max[c]=Math.max(max[c],value);}
    const position=accessor(p,34962,5126,p.length/12,'VEC3',{min,max}),indices=accessor(i,34963,item.wide?5125:5123,i.length/(item.wide?4:2),'SCALAR');
    faces+=i.length/(item.wide?12:6);primitives.push({attributes:{POSITION:position},indices,material:ids.indexOf(item.key)});
   }
   if(!primitives.length)throw Error('Empty model '+id);
   const mesh=gltf.meshes.length;gltf.meshes.push({name:info.name,primitives});
   gltf.scenes[0].nodes.push(gltf.nodes.length);gltf.nodes.push({name:id,translation:info.origin,mesh,extras:{place:info.name,region:id}});
   console.log(id,Math.round(faces)+' triangles');
  }
 }finally{await browser.close();}
 gltf.buffers.push({byteLength:length});
 const json=Buffer.from(JSON.stringify(gltf)),size=Math.ceil(json.length/4)*4,jsonChunk=Buffer.alloc(size,32);json.copy(jsonChunk);
 const header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(28+size+length,8);header.writeUInt32LE(size,12);header.writeUInt32LE(0x4e4f534a,16);
 const binary=Buffer.alloc(8);binary.writeUInt32LE(length);binary.writeUInt32LE(0x004e4942,4);
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output+'.tmp',Buffer.concat([header,jsonChunk,binary,...buffers]));fs.renameSync(output+'.tmp',output);
 console.log(output,fs.statSync(output).size+' bytes');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
