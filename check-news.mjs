import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import editor from './cloud/news.mjs';
import {ask} from './cloud/group.mjs';
// The built-in AI serves chat only: any other request ends before reaching a model.
let spent=0;
const quota={NEWS_KEY:'k',MODEL:'m',AI:{run:async()=>{spent++;return {response:'{}'}}}};
assert.equal((await editor.fetch(new Request('https://local',{method:'POST',headers:{Authorization:'Bearer k'},body:'{}'}),quota)).status,404);
assert.equal(spent,0);

// A message must carry a conclusion. "X published a report" or a copied template label is not one.
function hollow(lead,title){
 const empty=/^据.{1,20}报道$|(?:采访|介绍|讨论|盘点|跟进|报道|聊|谈|谈到|公布|发布|分享|回应)了[^\d]*$/;
 return lead.length<24||/产品和具体变动|请看原文|详见原文|查阅原文/.test(lead+title)||
  lead.split(/[，。；！？]/).filter(Boolean).every(v=>empty.test(v.trim()));
}
const DOMAINS=['模型与研究','产品应用','编程工具','开源生态','机器人','芯片与算力','安全与隐私','创意工具','产业动态'];
const FIRSTHAND=['官方网站','官方社区','官方社交账号'];
const BLOCKED_HOSTS=/(?:^|\.)(?:ithome|v2ex|qbitai|jiqizhixin|36kr|techcrunch|theverge|therobotreport|reuters|bloomberg|cnbc|wired|venturebeat|engadget|arstechnica|zdnet|theinformation|reddit|zhihu|toutiao|sohu|163|huxiu|ifanr|geekpark)\.(?:com|cn|net)$|(?:^|\.)(?:linux\.do|tieba\.baidu\.com)$|^news\.(?:ycombinator|google|sina)\./;
// Check URL structure here. The editor must read the articles and verify editorial independence.
const forums=new Map([
 ['reddit.com',['Reddit',u=>/^\/r\/[\w]+\/comments\/[a-z0-9]+(?:\/[^/]+){0,2}\/?$/i.test(u.pathname)]],
 ['news.ycombinator.com',['Hacker News',u=>u.pathname==='/item'&&/^\d+$/.test(u.searchParams.get('id'))]],
 ['zhihu.com',['知乎',u=>/^\/question\/\d+\/answer\/\d+\/?$/.test(u.pathname)]],
 ['zhuanlan.zhihu.com',['知乎',u=>/^\/p\/\d+\/?$/.test(u.pathname)]],
 ['tieba.baidu.com',['百度贴吧',u=>/^\/p\/\d+\/?$/.test(u.pathname)]],
 ['v2ex.com',['V2EX',u=>/^\/t\/\d+\/?$/.test(u.pathname)]],
 ['linux.do',['Linux.DO',u=>/^\/t\/(?:[^/]+\/)?\d+\/?$/.test(u.pathname)]],
]);
function sourceLink(raw){
 const u=new URL(raw),host=u.hostname.replace(/\.$/,'').replace(/^www\./,''),path=u.pathname;
 assert.ok(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&path!=='/','needs a direct https link');
 if(host==='ithome.com'||host==='m.ithome.com'){
  assert.ok(/^\/[01]\/\d{3}\/\d{3}\.htm$/.test(path)||host==='m.ithome.com'&&/^\/html\/\d+\.htm$/.test(path),'IT之家 article required');
  return {type:'媒体报道',site:'IT之家'};
 }
 if(forums.has(host)){
  const [site,direct]=forums.get(host);
  assert.ok(direct(u),'forum permalink required');
  return {type:'论坛原帖',site};
 }
 assert.ok(!BLOCKED_HOSTS.test(host),'unsupported source '+raw);
 return {site:host};
}
// Keep legacy entries readable.
const SINCE=Date.parse('2027-01-01T09:30:00Z');
const words=(s,min,max)=>typeof s==='string'&&s.trim().length>=min&&s.length<=max&&!/https?:|[<>]/i.test(s);
function verify(m,now=Date.now()){
 const at=m.id||'(no id)',ok=(v,why)=>assert.ok(v,at+': '+why),r=m.report,stamp=Date.parse(m.at),url=new URL(m.url);
 ok(words(m.id,3,80)&&words(m.company,1,40)&&words(m.source,1,60)&&m.sourceType&&m.original,'missing basic fields');
 ok(url.protocol==='https:'&&url.pathname!=='/','needs a direct https link');
 ok(stamp>0&&/Z$/.test(m.at),'time must be UTC');
 ok(DOMAINS.includes(m.domain),'unknown domain');
 ok(r&&words(r.title,2,60)&&words(r.lead,24,170)&&!hollow(r.lead,r.title),'title or lead');
 const simple=['what','use','now'].map(k=>r.simple?.[k]);
 ok(simple.every(s=>words(s,6,100)&&!s.includes('\n')&&![r.lead,r.title,...(r.intro||[])].includes(s.trim()))&&new Set(simple.map(s=>s.trim())).size===3,'needs distinct plain-language what/use/now');
 ok(Array.isArray(r.intro)&&r.intro.length===2&&r.intro.every(s=>words(s,40,400)&&s!==r.lead),'needs a two-paragraph introduction');
 ok(Array.isArray(r.data)&&r.data.length>=2&&r.data.every(v=>v.length===2&&v.every(x=>words(x,1,120))),'data');
 ok(!r.compare||r.compare.cols.length===2&&r.compare.rows.length&&r.compare.rows.every(v=>v.length===3&&v.every(x=>words(x,1,140))),'compare');
 ok(Array.isArray(r.points)&&r.points.length>=1&&r.points.every(s=>words(s,4,300)),'points');
 ok(words(r.when,2,400)&&(!r.limit||words(r.limit,2,400)),'when or limit');
 for(const v of r.refs||[])ok(v.length===2&&new URL(v[1]).protocol==='https:','refs');
 for(const [name,line] of m.discussion||[])ok(name&&line,'discussion');
 if(stamp<=SINCE&&m.sourceType==='官方来源')return;
 ok(stamp<=now+600000,'published in the future');
 const primary=sourceLink(m.url);
 const refs=(r.refs||[]).map(([name,link])=>{
  ok(words(name,1,120),'reference name');
  return sourceLink(link);
 });
 if(primary.type){
  ok(m.sourceType===primary.type,'wrong source type');
  ok(m.source===primary.site,'wrong publication');
  ok(words(r.limit,12,400),'explain evidence and limitations');
  ok(refs.some(ref=>ref.site!==primary.site),'independent reference required');
  if(m.domain==='安全与隐私')ok(refs.some(ref=>!ref.type),'security requires primary evidence');
 }else ok(FIRSTHAND.includes(m.sourceType),'unsupported source type');
}
const data=JSON.parse(readFileSync(new URL('./assets/ai-hot-news.json',import.meta.url),'utf8'));
assert.equal(data.version,2);
assert.ok(Date.parse(data.updatedAt)>0);
for(const k of ['id','url'])assert.equal(new Set(data.messages.map(m=>m[k])).size,data.messages.length,'duplicate '+k);
data.messages.forEach(m=>verify(m));

// The sample in the prompt must be exactly what the site accepts.
const guide=readFileSync(new URL('./GEMINI_NEWS.md',import.meta.url),'utf8');
const shape=JSON.parse(guide.match(/^\{\r?\n[\s\S]*?^\}/m)[0]);
const fill={...shape,at:'2027-01-01T09:31:00.000Z',report:{...shape.report,lead:'vLLM 终于不挑食了：三家的显卡都能跑，部分量化模型的吞吐最高提到 3.4 倍。',intro:['甲'.repeat(60),'乙'.repeat(60)]}};
const then=SINCE+3600000;
verify(fill,then);
const media={...fill,sourceType:'媒体报道',source:'IT之家',url:'https://www.ithome.com/0/900/123.htm',
 report:{...fill.report,limit:'IT之家实测，仅覆盖文中列出的配置，社区另有独立复测。',refs:[['项目发布记录','https://github.com/example/project/releases/tag/v1']]}};
verify(media,then);
const forum={...media,sourceType:'论坛原帖',source:'Reddit',url:'https://www.reddit.com/r/LocalLLaMA/comments/abc123/test/',
 report:{...media.report,limit:'社区作者实测，另一站独立复核，仅限所列设备。',refs:[['IT之家复测',media.url]]}};
verify(forum,then);
verify({...media,domain:'安全与隐私'},then);
assert.throws(()=>verify({...forum,domain:'安全与隐私'},then),/primary evidence/);
for(const [source,url] of [['Hacker News','https://news.ycombinator.com/item?id=123'],['知乎','https://www.zhihu.com/question/12/answer/34'],['知乎','https://zhuanlan.zhihu.com/p/123'],['百度贴吧','https://tieba.baidu.com/p/123'],['V2EX','https://www.v2ex.com/t/123'],['Linux.DO','https://linux.do/t/topic/123']])
 verify({...forum,source,url},then);
verify({...media,url:'https://m.ithome.com/html/900123.htm',report:{...media.report,refs:[['社区复核',forum.url]]}},then);
for(const item of [forum,media]){
 for(const refs of [[],[['同站',item.url]],[['列表','https://news.ycombinator.com/news']]])
  assert.throws(()=>verify({...item,report:{...item.report,refs}},then));
 assert.throws(()=>verify({...item,report:{...item.report,limit:undefined}},then));
 for(const patch of [{sourceType:'官方网站'},{source:'其他'},{url:item.url.replace('.com/','.com.example.org/')},{url:'https://www.reddit.com/r/LocalLLaMA/'},{url:'https://www.ithome.com/list/'}])
  assert.throws(()=>verify({...item,...patch},then));
}

for(const simple of [undefined,{}, {...fill.report.simple,use:fill.report.lead}, {...fill.report.simple,now:fill.report.simple.what}, {...fill.report.simple,what:'字'.repeat(101)}])
 assert.throws(()=>verify({...fill,report:{...fill.report,simple}},then),/plain-language/);
for(const bad of [{sourceType:'媒体报道'},{url:'https://www.ithome.com/1/050/713.htm'},{url:'https://x.com/'},{at:'2027-01-01 09:31'},{at:'2099-01-01T00:00:00Z'},{domain:'其他'},{report:{...fill.report,intro:undefined}},{report:{...fill.report,lead:'量子位采访了清华创业团队，聊了他们对 Skydive 和视觉模型创新的看法。'}},{report:{...fill.report,refs:[['转载','https://www.qbitai.com/x.html']]}}])
 assert.throws(()=>verify({...fill,...bad},then),undefined,JSON.stringify(bad));

const a={id:'a',at:'2026-12-31T23:00:00.000Z',company:'Anthropic',source:'anthropics/claude-code',url:'https://github.com/example/release',original:'claude-code · v2.1',excerpt:'Fix'};
const b={id:'b',at:'2026-12-31T21:12:00.000Z',company:'Tesla',source:'Tesla News',url:'https://example.com/article',original:'机器人演示',excerpt:''};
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

console.log('Checked stored news, official, media and forum sources, the Gemini prompt sample and chat access');
