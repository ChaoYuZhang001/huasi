import test from 'node:test';
import assert from 'node:assert/strict';
import {CatmullRomCurve3,Vector3} from '../three.module.min.js';
import {SKIFF_MOORINGS,SKIFF_WATER_LEVEL,skiffBedHeight,skiffPoseIsClear} from '../world/skiff-water.js';

test('the skiff can enter and leave both berths along either heading without sweeping the quay with its oar',()=>{
  for(const berth of SKIFF_MOORINGS){
    for(let i=-100;i<=100;i++){
      for(const yaw of [0,Math.PI])assert(skiffPoseIsClear(berth.x,berth.z+i*.05,yaw));
    }
  }
});

test('the hull can complete both an offshore circuit and a direct crossing',()=>{
  const [a,b]=SKIFF_MOORINGS;
  const start=[a.x,a.z],end=[b.x,b.z];
  const routes=[
    [start,[25.4,5],[28,9],[34,13],[38,11],[b.x,10],[b.x,14],end],
    [start,[25.4,7],[28,16],[34,24],[37,29],[39,39],[52,37],[52,28],[42,25],[37,23],[36,16],[35,9],[42,3],[55,1],
      [58,-11],[54,-21],[43,-22],[34,-16],[34,-4],[34,8],[38,9],[b.x,10],[b.x,14],end]
  ];
  for(const route of routes){
    const path=new CatmullRomCurve3(route.map(([x,z])=>new Vector3(x,0,z)));
    const steps=Math.ceil(path.getLength()/.15);
    for(let i=0;i<=steps;i++){
      const t=i/steps,p=path.getPointAt(t),heading=path.getTangentAt(t);
      assert(skiffPoseIsClear(p.x,p.z,Math.atan2(heading.x,heading.z)),p.toArray().join(','));
      assert(skiffBedHeight(p.x,p.z)<SKIFF_WATER_LEVEL-.44);
    }
  }
});

test('riverbanks, islets, walkable decks, and a crosswise hull beside a pier block movement',()=>{
  for(const [x,z] of [[4,4],[73,13],[48,-10],[29,35],[20.8,4],[43.1,17.8],[46,18.4],[58,18]])
    assert.equal(skiffPoseIsClear(x,z,0),false);
  for(const berth of SKIFF_MOORINGS)assert.equal(skiffPoseIsClear(berth.x,berth.z,Math.PI/2),false);
  assert.equal(skiffPoseIsClear(NaN,0,0),false);
});
