import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from './cloud/worker.mjs';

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
  if (!data.candidates) return {response:JSON.stringify({goal:'绘画教学',terms:['互动课堂','自由画笔','手绘风']})};
  assert.ok(data.candidates.length<=18);
  const step=(title,stage)=>({n:data.candidates.find(row=>row[1].includes(title))[0],stage,why:'演示'});
  const steps=[step('OpenMAIC',0),step('Drawnix',1)];
  if (mode==='invented') steps[1].n=200;
  if (mode==='duplicate') steps.push(steps[1]);
  if (mode==='conflict') steps.push(step('Excalidraw',2));
  return {response:JSON.stringify({steps})};
}};
const run=async(query='做画画教学',origin=env.ORIGIN)=>{
  const body=JSON.stringify({query,lang:'zh'});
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
  for(const [scenario,status] of Object.entries({quota:429,offline:503,invalid:503,invented:422,duplicate:422,conflict:422})) {
    mode=scenario;
    assert.equal((await run()).status,status,mode);
  }
  const before=calls;
  env.REQUESTS.limit=async()=>({success:false});
  assert.equal((await run()).status,429);
  assert.equal(calls,before);
} finally {globalThis.fetch=original}
console.log('Cloud Worker simulation passed: retrieval, validation, conflicts, rate limit, quota and failures.');
