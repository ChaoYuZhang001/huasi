import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeedbackDiagnostics,describeAudioContext} from '../world/feedback-diagnostics.js';

test('feedback diagnostics explains unavailable audio and haptic fallbacks',()=>{
  let now=100;
  const diagnostics=createFeedbackDiagnostics({now:()=>now,navigatorRef:{}});
  diagnostics.markAudioContext(null,{source:'constructor'});
  diagnostics.recordHaptic({kind:'menu',pattern:6,accepted:false,reason:'unsupported'});
  const snapshot=diagnostics.snapshot({touchEnabled:true,mix:{fx:.8,amb:.7,chant:.35,chantOn:true,mus:.6}});
  assert.equal(snapshot.audio.state,'unavailable');
  assert.equal(snapshot.audio.initialized,false);
  assert.equal(snapshot.haptic.supported,false);
  assert.equal(snapshot.haptic.rejected,1);
  assert(snapshot.fallbacks.some(item=>item.path==='audio'&&item.reason==='AudioContext unavailable'));
  assert(snapshot.fallbacks.some(item=>item.path==='haptic'&&item.reason==='unsupported'));
  assert.match(snapshot.note,/真机/);
  now+=1;
});

test('feedback diagnostics records running context, layers and accepted haptic',()=>{
  let now=200;
  const context={state:'running',sampleRate:48000,currentTime:1.25,baseLatency:.01,outputLatency:.02};
  const diagnostics=createFeedbackDiagnostics({now:()=>now,navigatorRef:{vibrate(){}}});
  diagnostics.markAudioContext(context);
  diagnostics.recordAudioCue('tap',{source:'touchFeedback',gain:.72,pan:0});
  diagnostics.recordHaptic({kind:'menu',pattern:6,accepted:true});
  const snapshot=diagnostics.snapshot({touchEnabled:true,mix:{fx:.8,amb:.7,chant:.35,chantOn:false,mus:.6},buses:{fx:{},amb:null,chant:{},master:{}}});
  assert.deepEqual(describeAudioContext(context),snapshot.audio && {
    available:true,state:'running',sampleRate:48000,currentTime:1.25,baseLatency:.01,outputLatency:.02
  });
  assert.equal(snapshot.audio.cueCount,1);
  assert.deepEqual(snapshot.audio.lastCue,{name:'tap',source:'touchFeedback',gain:.72,pan:0,at:200});
  assert.deepEqual(snapshot.audio.recentCues,[snapshot.audio.lastCue]);
  assert.equal(snapshot.layers.mix.chantOn,false);
  assert.deepEqual(snapshot.layers.buses,{fx:true,amb:false,chant:true,master:true});
  assert.equal(snapshot.haptic.accepted,1);
  assert.equal(snapshot.ready.audio,true);
  assert.equal(snapshot.ready.haptic,true);
});

