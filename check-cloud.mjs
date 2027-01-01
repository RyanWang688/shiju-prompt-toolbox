import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker,{shortlist} from './cloud/worker.mjs';

const read = f => readFileSync(new URL(f,import.meta.url),'utf8');
const config=JSON.parse(read('./cloud/wrangler.jsonc'));
const catalog=JSON.parse(read('./assets/workflow-catalog.json'));
assert.deepEqual(catalog.map(row=>row[0]),JSON.parse(read('./prompts.json')).map(x=>x.id));
const env={...config.vars,REQUESTS:{limit:async()=>({success:true})}};
let calls=0, mode='ok';
env.AI={run:async(model,input)=>{
  assert.equal(model,env.MODEL);
  calls++;
  if (mode==='quota') throw Error('daily neurons quota exceeded');
  if (mode==='offline') throw Error('unavailable');
  if (mode==='invalid') return {response:'not json'};
  const data=JSON.parse(input.messages[1].content);
  if (data.tools) return {response:JSON.stringify({goal:'游戏',check:'重开后计分归零',actions:data.tools.map(()=> '测试操作')})};
  if (!data.candidates) return {response:{routes:['课堂演示','协作白板'].map(title=>({title,goal:title+'练习',terms:['互动课堂','自由画笔','手绘风']}))}};
  assert.ok(data.candidates.length<=14);
  const pick=title=>data.candidates.find(row=>row[1].includes(title))[0];
  const boards=data.candidates.filter(row=>/Excalidraw|Drawnix/.test(row[1]));
  assert.equal(boards.length,1);
  const steps=[pick('OpenMAIC'),boards[0][0]].map(n=>({n,basis:data.candidates[n-1][1].slice(0,8),task:'演示',why:'画图',output:'示意图'}));
  if(mode==='unsupported')steps[0].basis='不存在的能力';
  if(mode==='single')steps.shift();
  if(mode==='incomplete')delete steps[0].output;
  if(mode==='invented')steps[1].n=99;
  if(mode==='duplicate')steps[1]=steps[0];

  if(mode==='partial'&&data.route==='课堂演示')throw Error('offline');
  return {response:{steps,check:'检查比例',note:'先确定画布大小'}};
}};
const run=async(query='互动课堂搭配自由画笔与手绘风',origin=env.ORIGIN,track)=>{
  const body=JSON.stringify({query,lang:'zh',track});
  return worker.fetch(new Request('https://test.invalid/recommend',{method:'POST',body,
    headers:{Origin:origin,'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(body))}}),env);
};
const original=globalThis.fetch;
try {
  globalThis.fetch=async url=>{assert.equal(url,env.CATALOG);return Response.json(catalog)};
  assert.equal((await run('x','https://invalid.example')).status,403);
  assert.equal((await run('x'.repeat(501))).status,400);
  assert.equal(calls,0);
  assert.deepEqual((await (await run()).json()).steps.map(x=>x.id),['website-openmaic','website-drawnix']);
  const multi=await (await run()).json();
  assert.equal(multi.alternatives[0].title,'协作白板');
  mode='partial';
  assert.equal((await (await run()).json()).title,'协作白板');
  for(const [scenario,status] of Object.entries({quota:429,offline:503,invalid:503,unsupported:422,single:422,incomplete:422,invented:422,duplicate:422})) {
    mode=scenario;
    assert.equal((await run()).status,status,mode);
  }
  mode='ok';
  const game=['skill-claude-code-game-studios','website-opengame','skill-tdd'];
  assert.deepEqual((await (await run('我想做游戏',env.ORIGIN,game)).json()).track,game);
  assert.equal((await run('游戏',env.ORIGIN,['skill-gstack','skill-pstack'])).status,422);
  assert.equal((await run('游戏',env.ORIGIN,['skill-gstack','fake'])).status,422);
  assert.equal((await run('游戏',env.ORIGIN,['skill-gstack'])).status,400);
  const before=calls;
  env.REQUESTS.limit=async()=>({success:false});
  assert.equal((await run()).status,429);
  assert.equal(calls,before);
} finally {globalThis.fetch=original}


for(const k of ['s','w','p']){
  const row=['future-'+k,1,null,'新收录新领域','手工装帧','书脊装订',k];
  assert.equal(shortlist([{row,identity:row[3]+row[4],body:row[5]}],{terms:['装帧']},'我想做书')[0],row);
}
assert.ok(catalog.every(r=>['s','w','p'].includes(r[6])));

const records=JSON.parse(read('./prompts.json'));
const index=JSON.parse(read('./assets/workflow-index.json'));
const rows=catalog.map(row=>({row,identity:(row[3]+' '+row[4]).toLowerCase(),body:(row[5]+' '+row[7]).toLowerCase()}));
for(const [i,record] of records.entries()){
  assert.equal(catalog[i][6],({skill:'s',website:'w'})[record.kind]||'p');
}
for(const domain of index.domains){
  assert.ok(shortlist(rows,{terms:domain.kws.slice(0,6)},domain.zh).length>=2,domain.zh);
}
console.log('Cloud routes, grouping, coverage and fallback passed',index.domains.length,'domains',catalog.length,'items');
