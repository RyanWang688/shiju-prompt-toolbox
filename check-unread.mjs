import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync('assets/news.js','utf8'),data=new Map();
const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
function message(id,domain,hour){
 return {id,domain,at:'2027-01-02T0'+hour+':00:00Z',company:'A',source:'A',original:id,url:'https://example.org/'+id};
}
const messages=[message('old','机器人',1),message('latest','编程工具',3)];
async function open(){
 const element={addEventListener(){},querySelector(){return null}};
 const window={ShijuNewsChat(){},addEventListener(){}};
 vm.runInNewContext(src,{window,localStorage:storage,document:{...element,getElementById:()=>element},
  location:{hostname:'localhost'},setInterval(){},AbortSignal,fetch:async()=>({ok:true,json:()=>({version:2,messages})})});
 const news=window.ShijuNews;
 await new Promise(resolve=>{
  news.init({paintRail:resolve});
  news.preload();
 });
 return news;
}
let news=await open();
assert.equal(news.unread(),1);
assert.equal(news.unread('机器人'),0);
assert.equal(news.unread('编程工具'),1);
messages.push({...message('late','机器人',2),highlight:'重点'});
news=await open();
assert.equal(news.unread(),2);
assert.equal(news.unread('重点消息'),1);
news.markRead('late');
news.markRead('late');
news=await open();
assert.equal(news.unread(),1);
assert.equal(news.unread('重点消息'),0);
assert.equal(news.unread('机器人'),0);
news.markRead('latest');
assert.equal((await open()).unread(),0);
console.log('Unread counts, late arrivals, overlapping topics and reload passed');
const cloud=new Map();
async function merge({owner_id,initial_ids,additions}){
 const ids=cloud.get(owner_id)||new Set(initial_ids);
 for(const id of additions)ids.add(id);
 cloud.set(owner_id,ids);
 return [...ids];
}
news.setReader('a',()=>{});
await news.syncReads('a',merge);
assert.equal(news.unread(),0);
messages.push(message('four','机器人',4),message('five','机器人',5));
data.clear();
const phone=await open();
assert.equal(phone.unread(),1);
phone.setReader('a',()=>{});
await phone.syncReads('a',merge);
assert.equal(phone.unread(),2,'Fresh browser defaults must not mark cloud messages read');
phone.markRead('five');
await assert.rejects(phone.syncReads('a',async()=>{throw Error('offline')}));
const restart=await open();
restart.setReader('a',()=>{});
await restart.syncReads('a',merge);
assert.equal(restart.unread(),1);
assert(!cloud.get('a').has('four'));
assert(cloud.get('a').has('five'));
await restart.syncReads('a',async args=>{
 restart.markRead('four');
 return merge(args);
});
await restart.syncReads('a',merge);
assert(cloud.get('a').has('four'));
await phone.syncReads('a',merge);
assert.equal(phone.unread(),0);
phone.setReader(null);
assert.equal(phone.unread(),1,'Signing out restores the guest view');
phone.setReader('b',()=>{});
await phone.syncReads('b',merge);
assert.equal(phone.unread(),1);
assert(!cloud.get('b').has('five'));
await phone.syncReads('b',async args=>{
 phone.setReader('a',()=>{});
 return merge(args);
});
assert.equal(phone.unread(),0,'Ignore stale responses from a previous account');
console.log('Cloud initialization, offline restart, in-flight reads, account isolation and sign-out passed');
data.clear();
cloud.set('existing',new Set(['old']));
const guest=await open();
guest.markRead('five');
guest.setReader('existing',()=>{});
await guest.syncReads('existing',merge);
assert.deepEqual([...cloud.get('existing')].sort(),['five','old']);
assert.equal(guest.unread(),3);
guest.setReader(null);
assert.equal(guest.unread(),0);
console.log('Guest reads merge without publishing the fresh browser baseline');
