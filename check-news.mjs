import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse,select,markTrending,prepare,attachReport,hollow} from './scripts/update_ai_hot.mjs';
import editor from './cloud/news.mjs';
import {write,gemini} from './scripts/news_editor.mjs';
const now=Date.parse('2027-01-01T00:00:00Z');
const source=['Anthropic','anthropics/claude-code','https://github.com/anthropics/claude-code/releases.atom','编程工具'];
const atom='<entry><title>v2.1</title><published>2026-12-31T23:00:00Z</published><link href="https://github.com/example/release"/><content>Fix</content></entry>';
const rss='<item><title><![CDATA[机器人演示]]></title><link>https://example.com/article?utm_source=feed</link><pubDate>Thu, 31 Dec 2026 21:12:00 GMT</pubDate></item>';
const [a]=parse(atom,source,now),[b]=parse(rss,['Tesla','Tesla News','','产业动态'],now);
assert.equal(a.original,'claude-code · v2.1');
assert.equal(b.url,'https://example.com/article');
assert.equal(b.domain,'机器人');
assert.equal(parse(atom.replace('https:','javascript:'),source,now).length,0);
assert.equal(parse(atom.replace('2026-','2028-'),source,now).length,0);
assert.deepEqual(select([b,a,a,{...a,url:'https://example.com/two',original:'Other'}],[],2),[a,b]);
assert.deepEqual(select([a,b],[a],4),[b]);
// The built-in AI serves chat only: any other request ends before reaching a model.
let spent=0;
const quota={NEWS_KEY:'k',MODEL:'m',AI:{run:async()=>{spent++;return {response:'{}'}}}};
assert.equal((await editor.fetch(new Request('https://local',{method:'POST',headers:{Authorization:'Bearer k'},body:'{}'}),quota)).status,404);
assert.equal(spent,0);
{
 const draft=()=>({publish:true,title:'修错更快',lead:'十二分钟收工',intro:[['甲',[1]],['乙',[1]]],data:[['耗时','12 分钟',[1]],['范围','全部',[1]]],points:[['先定位',[1]]],when:['现在',[1]],compare:{cols:['旧','新'],rows:[['耗时','30','12',[1]]]},limit:'自测'});
 const run=(...replies)=>write({company:'Test'},async()=>replies.shift());
 assert.deepEqual(await run({publish:false}),{publish:false});
 assert.deepEqual(await run(draft(),{wrong:['intro1']}),{publish:false});
 const kept=await run(draft(),{wrong:['data0','compare0','when','limit']});
 assert.deepEqual([kept.data.length,kept.compare.rows.length,kept.when[0],kept.limit],[1,0,'原文没有给出时间','']);
 await assert.rejects(run(draft(),{}));
 // Gemini: one retry when the free tier is busy, thinking text ignored, key kept out of the URL.
 const real=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,init)=>{calls.push([url,init]);return calls.length===1?new Response('',{status:429}):Response.json({candidates:[{content:{parts:[{thought:true,text:'{x'},{text:'{"publish":false}'}]}}]})};
 try{assert.deepEqual(await gemini('s','c',{key:'secret',wait:0}),{publish:false})}finally{globalThis.fetch=real}
 assert.equal(calls.length,2);
 assert.ok(!calls[1][0].includes('secret')&&calls[1][1].headers['x-goog-api-key']==='secret');
}
const data=JSON.parse(readFileSync(new URL('./assets/ai-hot-news.json',import.meta.url)));
assert.equal(data.version,2);
assert.equal(new Set(data.messages.map(m=>m.id)).size,data.messages.length);
assert.ok(data.messages.every((m,i)=>/^https:/.test(m.url)&&new URL(m.url).pathname!=='/'&&Date.parse(m.at)>0&&(!i||m.at>=data.messages[i-1].at)));
console.log('Checked news sources, publication order, deduplication, source rotation and editor access');

const launch=prepare({...a,original:'Introducing GPT-7'});
assert.ok(launch.highlight);
assert.equal(prepare({...launch,highlight:null,source:'IT之家'}).highlight,null);
const hit={points:300,objectID:'1234',created_at_i:now/1000-100,url:a.url};
markTrending([a],[{...hit,url:a.url+'x'},{...hit,points:299},{...hit,created_at_i:now/1000-180000}],now);
assert.equal(a.trend,undefined);
markTrending([a],[hit],now);
assert.equal(a.trend.points,300);
const Q='Fixes take 12 minutes, down from 30 minutes.',P='It tests each fix and is available to subscribers now.';
const result={title:'编程模型更省时间',lead:'我们的新模型把修一个错误的时间压到 12 分钟，上一代要 30 分钟，订阅用户现在就能用。',intro:[['我们推出了新的编程模型，它能自己定位错误、修改代码并运行测试，订阅用户现在就可以在编辑器里直接使用它。',[2,3]],['以前修一个错误要来回折腾很久，新模型会先找到问题在哪，再动手改，改完自己检查一遍，适合每天写代码的人。',[2]]],data:[['修复时间','12 分钟',[2]],['开放范围','订阅用户',[3]]],compare:{cols:['上一代','新模型'],rows:[['修复时间','30 分钟','12 分钟',[2]],['准确率','30%','99%',[2]]]},points:[['先定位再改，少走弯路。',[2]],['改完会自己跑测试。',[3]]],when:['订阅用户现在就能用。',[3]],limit:'范围',evidence:0,chat:['你怎么看？','我会先试试。']};
launch.body=Q+' '+P;
attachReport(launch,{...result,lead:result.lead+'提速 999 倍。'});
assert.equal(launch.report,undefined);
attachReport(launch,{...result,evidence:99});
assert.equal(launch.report,undefined);
for(const bad of [{lead:'量子位采访了清华创业团队，聊了他们对 Skydive 和视觉模型创新的看法。'},{title:'产品和具体变动'},{data:[]},{points:[['只有一条',[2]]]},{intro:null},{intro:[['太短',[2]],['也太短',[2]]]},{intro:[['以前修一个错误要来回折腾很久，新模型会先找到问题在哪，再动手改，改完自己检查一遍，适合每天写代码的人。',[2]],['以前修一个错误要来回折腾很久，新模型会先找到问题在哪，再动手改，改完自己检查一遍，适合每天写代码的人。提速 88%。',[2]]]},{data:[['提升','88%',[2]],['范围','全部',[3]]]},{data:[['修复时间','12 分钟',[99]],['范围','全部',[3]]]}]){
 attachReport(launch,{...result,...bad});
 assert.equal(launch.report,undefined,JSON.stringify(bad));
}
attachReport(launch,{...result,compare:null});
assert.ok(launch.report&&!launch.report.compare);
attachReport(launch,result);
assert.deepEqual(launch.report.compare.rows,[['修复时间','30 分钟','12 分钟']]);
assert.deepEqual(launch.report.data[0],['修复时间','12 分钟']);
attachReport(launch,{...result,when:['2030 年普及',[3]]});
assert.equal(launch.report.when,'原文没有给出时间');
assert.equal(launch.discussion.length,2);
assert.ok(!launch.report.chat);
for(const m of data.messages){
 if(m.report)assert.ok(Array.isArray(m.report.intro)&&m.report.intro.length===2&&m.report.intro.every(s=>typeof s==='string'&&s.length>=40&&s!==m.report.lead),m.id+' needs a two-paragraph introduction');
 assert.ok(m.sourceType);
 // Older automatic items may predate this format, but every stored report must fill the dialog.
 const r=m.report;
 if(r){
  assert.ok(r.title&&r.when&&r.data.length>=2&&r.points.length>=1&&!hollow(r.lead,r.title),m.id);
  assert.ok(r.data.every(v=>v.length===2)&&(!r.compare||r.compare.cols.length===2&&r.compare.rows.every(v=>v.length===3)),m.id);
  for(const [,url] of r.refs||[])assert.ok(url.startsWith('https://'));
 }
 for(const [name,line] of m.discussion||[])assert.ok(name&&line);
}

import {players,readable} from './scripts/news_media.mjs';
import {ask} from './cloud/group.mjs';
assert.equal(readable('<nav>Menu</nav><main><h1>A&amp;B</h1><script>x()</script><p>12&nbsp;minutes</p></main>'),'A&B 12 minutes');
assert.deepEqual(players('<iframe src="//www.youtube.com/embed/QdqXwaX1sqg"></iframe><iframe src="https://player.bilibili.com/player.html?bvid=BV1TT2Yz6EUE"></iframe>'),[{site:'youtube',id:'QdqXwaX1sqg'},{site:'bilibili',id:'BV1TT2Yz6EUE'}]);
assert.deepEqual(players('<iframe src="https://youtube.com.example.org/embed/QdqXwaX1sqg"></iframe>'),[]);
{
 const originalFetch=globalThis.fetch;
 const request=(id='first',origin='https://ryanwang688.github.io')=>new Request('https://local/ask',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({id,question:'可以量产了吗？',who:'Google'})});
 const response={answer:'尚不能判断。',refs:[1],peer:'需要看产线数据。'};
 const env={CHAT_RATE:{limit:()=>({success:true})},AI:{run:()=>({response})}};
 try{
  globalThis.fetch=async()=>Response.json({messages:[{...b,id:'first'},{...a,company:'Google',id:'second'}]});
  assert.equal((await ask(request('first','https://example.org'),env)).status,403);
  assert.equal((await ask(request('unknown'),env)).status,410);
  const answer=await (await ask(request(),env)).json();
  assert.deepEqual(answer.ids,['first']);
  assert.equal(answer.other.name,'Tesla');
  response.refs=[88];
  assert.equal((await ask(request(),env)).status,422);
  env.CHAT_RATE.limit=()=>({success:false});
  assert.equal((await ask(request(),env)).status,429);
 }finally{globalThis.fetch=originalFetch}
}

import {eligible,review} from './scripts/update_ai_hot.mjs';
const release={...a,url:'https://github.com/anthropics/claude-code/releases/tag/v3.0.0',original:'claude-code · v3.0.0'};
assert.ok(eligible(release,now));
assert.equal(eligible({...release,original:'claude-code · v3.0.1'},now),false);
assert.equal(eligible({...release,url:'https://github.com/fake/fake/releases/tag/v3.0.0'},now),false);
assert.equal(eligible({...release,company:'GitHub',source:'GitHub Changelog',original:'Copilot agents can now schedule work',url:'https://blog.github.com/changelog/x/'},now),true);
assert.equal(eligible({...release,original:'Rumored launch'},now),false);
assert.equal(eligible({...release,source:'IT之家'},now),false);
assert.equal(eligible(release,now+7200000),false);
assert.equal(review({...launch,report:null},{...result,publish:false}),false);
assert.equal(review({...launch,report:null},{...result,publish:true,evidence:99}),false);
assert.equal(review({...launch,report:null},{...result,publish:true}),true);
