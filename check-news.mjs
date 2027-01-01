import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse,select,markTrending,prepare,attachReport} from './scripts/update_ai_hot.mjs';
import editor from './cloud/news.mjs';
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
assert.equal((await editor.fetch(new Request('https://local',{method:'POST'}),{})).status,403);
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
const result={title:'发布',lead:'我们更新了工具',facts:'更新内容',impact:'影响',try:'操作',limit:'范围',evidence:'Introducing',chat:['你怎么看？','我会先试试。']};
attachReport(launch,{...result,lead:'提速999倍'});
assert.equal(launch.report,undefined);
attachReport(launch,{...result,evidence:'not in this source'});
assert.equal(launch.report,undefined);
attachReport(launch,result);
assert.equal(launch.discussion.length,2);
assert.ok(!launch.report.chat);
for(const m of data.messages){
 assert.ok(m.sourceType);
 for(const [name,line] of m.discussion||[])assert.ok(name&&line);
}

import {players} from './scripts/news_media.mjs';
import {ask} from './cloud/group.mjs';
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
assert.equal(eligible({...release,original:'Rumored launch'},now),false);
assert.equal(eligible({...release,source:'IT之家'},now),false);
assert.equal(eligible(release,now+7200000),false);
assert.equal(review({...launch,report:null},{...result,publish:false}),false);
assert.equal(review({...launch,report:null},{...result,publish:true,evidence:'not supported'}),false);
assert.equal(review({...launch,report:null},{...result,publish:true}),true);
