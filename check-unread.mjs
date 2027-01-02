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
