import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker,{assemble} from './cloud/worker.mjs';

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
  if (!data.candidates) {
    const tasks=[{name:'备课',terms:['互动课堂'],why:'列出示范步骤',output:'教案'},{name:'示范',terms:['自由画笔','手绘风'],why:'按教案绘画',output:'分步图'}];
    return {response:JSON.stringify({goal:'绘画教学',tasks})};
  }
  assert.ok(data.candidates.length<=18);
  const pick=title=>data.candidates.find(row=>row[1].includes(title))[0];
  const matches=[[pick('OpenMAIC')],[pick('Drawnix')]];
  if(mode==='single')matches.shift();
  if(mode==='incomplete')matches[0]=[];
  if(mode==='invented')matches[1]=['T99'];
  if(mode==='duplicate')matches[1]=matches[0];
  if(mode==='conflict')matches[0]=[pick('Excalidraw')];
  return {response:JSON.stringify({matches})};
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
  for(const [scenario,status] of Object.entries({quota:429,offline:503,invalid:503,single:422,incomplete:422,invented:422,duplicate:422,conflict:422})) {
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
console.log('Cloud Worker simulation passed: retrieval, validation, conflicts, rate limit, quota and failures.');

const row=(id,task,group=null)=>({id,task,group});
assert.equal(assemble('test',[[row('a','one','g')],[row('b','two','g')]]),null);
assert.equal(assemble('test',[[row('a','one')],[row('a','two')]]),null);
assert.equal(assemble('test',[[row('a','one')],[row('b','two')],[row('a','three')]]).steps.length,3);
assert.equal(assemble('test',[[row('a','one')],[row('b','two'),row('c','two')]]).alternatives.length,1);
