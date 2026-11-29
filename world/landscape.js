import {hash2} from './landscape-field.js';

export function scatterForest(T,group,id,p,trees){
 if(!trees.length)return;
 const cells=new Map();
 for(const tree of trees){const key=Math.floor(tree.x/128)+','+Math.floor(tree.z/128);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(tree);}
 const bark=new T.MeshStandardMaterial({color:0x4a4434,roughness:1}),foliage=new T.MeshStandardMaterial({color:p.foliage,map:crownTexture(T,p),alphaTest:.48,side:T.DoubleSide,roughness:1});
 // Leaf clusters receive soft upward lighting on both sides. Flipping their
 // back-face normals downward would leave black cutouts between the sunlit cards.
 foliage.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal *= faceDirection;');};
 foliage.customProgramCacheKey=()=> 'sansi-distant-crowns-v1';
 const trunkGeo=new T.CylinderGeometry(.025,.05,1,5),leafGeo=crownPlanes(T);
 const matrix=new T.Matrix4(),position=new T.Vector3(),scale=new T.Vector3(),rotation=new T.Quaternion(),axis=new T.Vector3(0,1,0),tint=new T.Color();
 const lobes=p.forest==='pine'?1:3;
 for(const [key,list]of cells){
  const trunks=new T.InstancedMesh(trunkGeo,bark,list.length),leaves=new T.InstancedMesh(leafGeo,foliage,list.length*lobes);
  trunks.name=id+':forest-trunks:'+key;leaves.name=id+':forest-crowns:'+key;
  for(let i=0;i<list.length;i++){const t=list[i];rotation.setFromAxisAngle(axis,t.turn);position.set(t.x,t.y+t.size*.4,t.z);scale.set(t.size,t.size*.8,t.size);matrix.compose(position,rotation,scale);trunks.setMatrixAt(i,matrix);
   for(let j=0;j<lobes;j++){
    const angle=j*2.399+t.turn,spread=j===0?0:.2*t.size;
    position.set(t.x+Math.cos(angle)*spread,t.y+t.size*(p.forest==='pine'?.08:(j===0?.26:.14)),t.z+Math.sin(angle)*spread);
    const k=p.forest==='pine'?1:(j===0?.84:.7);scale.set(t.size*k,t.size*k*(p.forest==='scrub'?.65:1.05),t.size*k);
    matrix.compose(position,rotation,scale);leaves.setMatrixAt(i*lobes+j,matrix);tint.setScalar(t.tint*(1-j*.025));leaves.setColorAt(i*lobes+j,tint);
   }
  }
  trunks.computeBoundingSphere();leaves.computeBoundingSphere();group.add(trunks,leaves);
 }
}

// Only the distant forest uses crossed cards; close bamboo and pines keep their
// existing volumetric geometry. Three fixed planes preserve depth on camera turns.
function crownPlanes(T){
 const positions=[],uv=[],normals=[],indices=[];
 for(let j=0;j<3;j++){const a=j*Math.PI/3,c=Math.cos(a),s=Math.sin(a),n=j*4;
  for(const [x,y,u,v]of[[-.5,0,0,0],[.5,0,1,0],[-.5,1,0,1],[.5,1,1,1]]){positions.push(x*c,y,x*s);uv.push(u,v);normals.push(-s*.6,.8,c*.6);}
  indices.push(n,n+1,n+2,n+1,n+3,n+2);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);return g;
}
function crownTexture(T,p){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d');
 const pine=p.forest==='pine';
 if(pine){
  // Separate boughs leave wedges of sky through the crown. Their tips turn
  // upward and the lower boughs reach farther than the high ones.
  c.lineCap='round';
  for(let branch=0;branch<29;branch++){
   const t=(branch+1)/30,side=branch%2?1:-1;
   const reach=(12+89*t**.65)*(.66+.34*hash2(branch,1,p.seed));
   const origin=20+t*191,endX=128+side*reach,endY=origin-4+9*t;
   c.strokeStyle='#767873';c.lineWidth=1.7;
   c.beginPath();c.moveTo(128,origin-6);c.quadraticCurveTo(128+side*reach*.6,origin+10,endX,endY);c.stroke();
   for(let n=0;n<60;n++){
    const u=hash2(branch,n,p.seed+1),q=hash2(branch,n,p.seed+2)-.5;
    const x=128+side*reach*(.11+.87*u),y=origin+8*Math.sin(u*Math.PI)-4*u+q*(10+9*t)*(1-.46*u);
    const depth=Math.round(115+70*u+hash2(branch,n,p.seed+3)*37);
    c.fillStyle='rgb('+depth+','+depth+','+depth+')';c.beginPath();c.ellipse(x,y,2+u*2.5,1.4+2.5*(1-u),side*(.35-u*.8),0,Math.PI*2);c.fill();
   }
  }
 }else for(let i=0;i<1800;i++){
  const a=hash2(i,1,p.seed)*Math.PI*2,r=Math.sqrt(hash2(i,2,p.seed));
  const x=.5+Math.cos(a)*r*.43*(.88+.12*Math.sin(a*5)),cy=.5+Math.sin(a)*r*.43;
  const shade=Math.floor(108+hash2(i,6,p.seed)*100+(1-cy)*24);c.fillStyle=`rgb(${shade},${shade},${shade})`;c.beginPath();c.ellipse(x*256,cy*256,2+hash2(i,7,p.seed)*3,1.4+hash2(i,8,p.seed)*2,a,0,Math.PI*2);c.fill();
 }
 // Pine drawing coordinates run from tip to base; the card UV supplies the flip.
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
