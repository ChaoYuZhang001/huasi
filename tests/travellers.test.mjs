import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {travellers,travellerStyle} from '../characters/travellers.js';

const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('index.html',root),'utf8');
const expected=['lu','zhou','xu','cheng','lin','song','shen','gu'];

test('entry roster keeps eight selectable travellers wired to portraits',()=>{
 assert.deepEqual(Object.keys(travellers),expected);
 const options=[...html.matchAll(/<input type="radio" name="entryCharacter" value="([^"]+)" data-gender="([mf])">/g)];
 assert.equal(options.length,expected.length);
 for(const id of expected){
  const [gender,name,role]=travellers[id];
  assert.deepEqual([id,gender],options.find(option=>option[1]===id)?.slice(1),id);
  assert.match(html,new RegExp(`characters/cast/${id}\\.webp`));
  assert(existsSync(new URL(`characters/cast/${id}.webp`,root)),id);
  assert.equal(typeof name,'string');
  assert.equal(typeof role,'string');
  assert.equal(travellerStyle(id,gender),id);
  assert.equal(travellerStyle(id,gender==='m'?'f':'m'),undefined);
 }
});

test('entry status is present and updated on initial and persisted selection',()=>{
 assert.match(html,/id="entryCharacterStatus"[^>]*aria-live="polite"/);
 assert.match(html,/updateEntryCharacterStatus\(choice\)/);
 assert.match(html,/updateEntryCharacterStatus\(e\.target\)/);
 assert.match(html,/window\.updateEntryCharacterStatus\?\.\(\)/);
});
