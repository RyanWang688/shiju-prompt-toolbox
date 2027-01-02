import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context={window:{}};
vm.runInNewContext(readFileSync('assets/bookmarks.js','utf8'),context);
const create=context.window.ShijuBookmarks.store;
const memory=()=>{const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}};
const cloud=new Map([['a',new Set(['news:remote'])]]);
async function rpc({owner_id,additions,removals}){
 const set=cloud.get(owner_id)||new Set();
 for(const id of additions)set.add(id);
 for(const id of removals)set.delete(id);
 cloud.set(owner_id,set);
 return [...set];
}
const local=memory();
const a=create(local,'a',['news:old','card:old']);
await a.sync(rpc);
assert.deepEqual([...a.ids()].sort(),['card:old','news:old','news:remote']);
const phone=create(memory(),'a',[]);
await phone.sync(rpc);
phone.edit([['card:old',false],['news:remote',false],['card:phone',true]]);
await phone.sync(rpc);
const restart=create(local,'a',['news:old','card:old']);
await restart.sync(rpc);
assert.deepEqual([...restart.ids()].sort(),['card:phone','news:old']);
restart.edit([['news:old',false],['card:offline',true]]);
await assert.rejects(restart.sync(async()=>{throw Error('Offline')}));
const resumed=create(local,'a',['news:old','card:old']);
assert(resumed.pending());
await resumed.sync(async args=>{
 resumed.edit([['news:old',true]]);
 return rpc(args);
});
assert(resumed.pending());
assert(resumed.ids().has('news:old'));
await resumed.sync(rpc);
assert(!resumed.pending());
assert.deepEqual([...cloud.get('a')].sort(),['card:offline','card:phone','news:old']);
const b=create(local,'b',['news:old','card:old']);
await b.sync(rpc);
assert.equal(b.ids().size,0);
console.log('Bookmark merge, two devices, offline edits, in-flight edits and account isolation passed');

const elements={},listeners={},storage=memory();
storage.removeItem=k=>storage.setItem(k,null);
const $=id=>elements[id]??={dataset:{},setAttribute(){},showModal(){this.open=true}};
let shown,redirect,sent,reader,readCalls=0;
const reads={
 setReader(id){reader=id},
 async syncReads(owner,request){
  assert.equal(owner,reader);
  const ids=await request({owner_id:owner,initial_ids:[],additions:['opened']});
  assert.equal(ids[0],'opened');
  readCalls++;
  return false;
 }
};
const user={id:'test',email:'test@example.com'};
const api={
 auth:{
  onAuthStateChange(){},
  async exchangeCodeForSession(code){assert.equal(code,'test');return {data:{session:{user}}}},
  async signOut({scope}){assert.equal(scope,'local');return {}},
  async signInWithOtp(params){sent=params;return {}}
 },
 rpc(name,args){
  if(name==='sync_shiju_news_reads')return {abortSignal:async()=>({data:args.additions})};
  assert.equal(name,'sync_shiju_bookmarks');
  return {abortSignal:async()=>({data:await rpc(args)})};
 }
};
const env={window:context.window,localStorage:storage,URL,URLSearchParams,AbortSignal,setTimeout,clearTimeout,
 document:{addEventListener(){}},navigator:{onLine:true},setInterval(){},
 location:{href:'https://example.com/?code=test&section=news'},history:{replaceState(a,b,url){redirect=url.search}}};
env.window.addEventListener=(name,fn)=>listeners[name]=fn;
vm.runInNewContext(readFileSync('assets/account.js','utf8'),env);
const controller=env.window.startBookmarkAccount({reads,$,tr:x=>x,client:async()=>api,
 guest:()=>['news:guest','card:guest'],display:ids=>shown=ids});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
await tick();
assert.equal(reader,'test');
assert(readCalls>0);
assert.equal(redirect,'?section=news');
assert.equal($('accountLogin').hidden,true);
assert.equal($('accountBtn').dataset.state,'ready');
assert.deepEqual([...cloud.get('test')].sort(),['card:guest','news:guest']);
cloud.get('test').delete('news:guest');
listeners.focus?.();
await tick();
assert(!shown.has('news:guest'),'Returning to window should pull other device changes');
env.navigator.onLine=false;
controller.edit([['news:offline',true]]);
await $('accountRefresh').onclick();
assert(!cloud.get('test').has('news:offline'));
env.navigator.onLine=true;
listeners.online();
await tick();
assert(cloud.get('test').has('news:offline'));
await $('accountLogout').onclick();
assert.equal(shown,null);
assert.equal(reader,null);
assert.equal(controller.edit([['card:guest',false]]),false);
$('loginEmail').value=user.email;
await $('accountLogin').onsubmit({preventDefault(){}});
assert.equal(sent.email,user.email);
assert.equal(sent.options.emailRedirectTo,'https://ryanwang688.github.io/shiju-prompt-toolbox/');
console.log('Mock email callback, focus sync, reconnect, guest restore and sign-in request passed');
