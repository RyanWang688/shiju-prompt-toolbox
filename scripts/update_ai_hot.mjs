// Public newsroom feeds and release logs. Preview discovery is restricted to trusted publishers.
import {article,discover} from './news_media.mjs';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const file=new URL('../assets/ai-hot-news.json',import.meta.url);
const feeds=[
 ['OpenAI','OpenAI News','https://openai.com/news/rss.xml','模型与研究'],
 ['Google','Google AI','https://blog.google/technology/ai/rss/','产品应用'],
 ['DeepMind','DeepMind','https://deepmind.google/blog/rss.xml','模型与研究'],
 ['NVIDIA','NVIDIA Blog','https://blogs.nvidia.com/feed/','芯片与算力'],
 ['NVIDIA','NVIDIA Developer','https://developer.nvidia.com/blog/feed/','芯片与算力'],
 ['Microsoft','Microsoft Research','https://www.microsoft.com/en-us/research/feed/','模型与研究'],
 ['Hugging Face','Hugging Face Blog','https://huggingface.co/blog/feed.xml','开源生态'],
 ['Cloudflare','Cloudflare AI','https://blog.cloudflare.com/tag/ai/rss/','芯片与算力'],
 ['GitHub','GitHub Changelog','https://github.blog/changelog/feed/','编程工具',/copilot|agents?|LLM|AI\b/i],
 ['机器人观察','The Robot Report','https://www.therobotreport.com/feed/','机器人',/robot|autonom|humanoid/i],
 ['量子位','量子位','https://www.qbitai.com/feed','产业动态',/人工智能|机器人|芯片|模型|AI|智能体|具身|开源|推理|编程/i],
 ['IT之家','IT之家','https://www.ithome.com/rss/','产业动态',/大模型|AI 助手|生成式 AI|机器人|算力芯片|智能体|人工智能|ChatGPT|DeepSeek|Claude|Gemini/i],
 ...[
  ['Anthropic','anthropics/claude-code','编程工具'],
  ['OpenAI','openai/codex','编程工具'],
  ['阿里通义','QwenLM/Qwen-Agent','开源生态'],
  ['ComfyUI','Comfy-Org/ComfyUI','创意工具'],
  ['Hugging Face','huggingface/lerobot','机器人'],
  ['LangChain','langchain-ai/langchain','开源生态'],
  ['vLLM','vllm-project/vllm','芯片与算力'],
  ['Ollama','ollama/ollama','开源生态'],
  ['DeepSeek','deepseek-ai/DeepSeek-V3','模型与研究'],
  ['字节跳动','bytedance/deer-flow','开源生态'],
  ['Dify','langgenius/dify','产品应用']
 ].map(([name,repo,topic])=>[name,repo,'https://github.com/'+repo+'/releases.atom',topic])
];
const clean=s=>String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
 .replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/<[^>]*>/g,' ')
 .replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&(?:apos|#39);/g,"'")
 .replace(/&nbsp;/g,' ').replace(/&#(x[\da-f]+|\d+);/gi,(_,n)=>String.fromCodePoint(Math.min(1114111,parseInt(n.replace(/^x/i,''),/^x/i.test(n)?16:10))))
 .replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').trim();
const get=(block,key)=>block.match(new RegExp('<'+key+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+key+'>','i'))?.[1]||'';
const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
const key=s=>s.toLowerCase().replace(/[^\p{L}\d]/gu,'');
const topics=[
 ['安全与隐私',/隐私|数据收集|上传本地|偷传|privacy/i],
 ['机器人',/机器[人狗]|具身|robot|humanoid|manipulat|autonomous driv/i],
 ['创意工具',/视频生成|生图|图像生成|视频模型|文生图|image generat|video generat|diffusion|comfyui|midjourney/i],
 ['编程工具',/编程|代码助手|copilot|codex|claude code/i],
 ['芯片与算力',/芯片|算力|推理加速|显卡|\bGPU|CUDA|inference engine|data center/i],
 ['模型与研究',/大模型|论文|基准测试|research|benchmark/i]
];
const companies=[
 ['xAI',/Grok|xAI/i],
 ['宇树',/宇树|unitree/i],['Figure',/Figure AI|Figure 0\d/i],['Boston Dynamics',/Boston Dynamics|波士顿动力/i],
 ['Tesla',/特斯拉|Optimus/i],['DeepSeek',/deepseek|深度求索/i],['字节跳动',/字节跳动|豆包|即梦|Seedance/i],
 ['阿里通义',/千问|Qwen|阿里云/i],['Anthropic',/Anthropic|Claude/i],['OpenAI',/OpenAI|ChatGPT|GPT-|Codex/i],
 ['Google',/谷歌|Google|Gemini/i],['NVIDIA',/英伟达|NVIDIA/i],['小米',/小米/],['百度',/百度/],['腾讯',/腾讯/],['华为',/华为/]
];
export function parse(xml,[agent,source,url,topic,keep],now=Date.now()){
 const results=[];
 for(const b of (xml.match(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1>/gi)||[]).slice(0,45)){
  try{
   const atom=b.startsWith('<entry');
   const raw=clean(get(b,'title'));
   if(!raw||atom&&/(?:alpha|beta|nightly|preview|rc\d|dev\d)/i.test(raw))continue;
   const title=atom&&source.includes('/')?source.split('/')[1]+' · '+raw:raw;
   const link=new URL((get(b,'link')||b.match(/<link\b[^>]*href=["']([^"']+)/i)?.[1]||'').replace(/<!\[CDATA\[|\]\]>/g,'').replaceAll('&amp;','&').trim());
   if(link.protocol!=='https:'||link.pathname==='/'||link.username||link.password)continue;
   for(const k of [...link.searchParams.keys()])if(k.startsWith('utm_'))link.searchParams.delete(k);
   link.hash='';
   const stamp=Date.parse(get(b,'pubDate')||get(b,'published')||get(b,'dc:date'));
   if(!Number.isFinite(stamp)||stamp>now||now-stamp>35*86400000)continue;
   const desc=clean(get(b,'description')||get(b,'summary')||get(b,'content')||get(b,'content:encoded')).slice(0,900);
   if(keep&&!keep.test(title+' '+desc.slice(0,100)))continue;
   const named=companies.filter(([,re])=>re.test(title));
   const company=['量子位','IT之家','机器人观察'].includes(agent)&&named.length===1?named[0][0]:agent;
   const domain=topics.find(([,re])=>re.test(title))?.[0]||topic;
   results.push({id:digest(link.href),at:new Date(stamp).toISOString(),company,domain,source,url:link.href,original:title.slice(0,220),excerpt:desc.slice(0,230),desc});
  }catch{continue}
 }
 return results;
}
export function select(candidates,existing,limit){
 const links=new Set(existing.map(x=>x.url)),titles=new Set(existing.map(x=>key(x.original))),counts=new Map(),result=[];
 const sorted=candidates.sort((a,b)=>b.at.localeCompare(a.at));
 for(let round=1;round<=2;round++)for(const c of sorted){
  if(result.length>=limit)return result;
  if(links.has(c.url)||titles.has(key(c.original))||(counts.get(c.company)||0)>=round)continue;
  result.push(c);links.add(c.url);titles.add(key(c.original));counts.set(c.company,round);
 }
 return result;
}
const media=new Set(['IT之家','量子位','The Robot Report']);
const text=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/https?:|[<>\r\n]/i.test(s);
export function prepare(m){
 m.sourceType=media.has(m.source)?'媒体报道':'官方来源';
 const t=m.original;
 const major=/\b(?:introducing|announcing|launching|unveiling|releasing)\b/i.test(t)&&
   /(?:GPT[-‑ ]\d|Claude (?:Opus|Sonnet|Haiku)|Gemini \d|Llama \d|DeepSeek[- ]V\d|Veo \d|new flagship|next.generation (?:GPU|robot|model))/i.test(t);
 const milestone=/^[\w.-]+ · v?[1-9]\d*\.0\.0$/i.test(t);
 if(!media.has(m.source)&&(major||milestone))
  m.highlight=milestone?'官方版本日志中的主版本发布。':'官方发布标题明确提及重要模型或新一代硬件。';
 return m;
}
// A message must carry a conclusion. "X published a report" or a copied template label is not one.
export function hollow(lead,title){
 const empty=/^据.{1,20}报道$|(?:采访|介绍|讨论|盘点|跟进|报道|聊|谈|谈到|公布|发布|分享|回应)了[^\d]*$/;
 return lead.length<24||/产品和具体变动|请看原文|详见原文|查阅原文/.test(lead+title)||
  lead.split(/[，。；！？]/).filter(Boolean).every(v=>empty.test(v.trim()));
}
export const sentences=item=>[item.original,item.desc||item.excerpt||'',item.body||''].flatMap(s=>s.split(/(?<=[.!?])\s+|(?<=[。！？])/)).map(s=>s.trim()).filter(Boolean);
const MONTHS='January February March April May June July August September October November December'.split(' ').map((m,i)=>[new RegExp('\\b'+m+'\\b'),String(i+1)]);
const COUNTS='one two three four five six seven eight nine ten'.split(' ').map((w,i)=>[new RegExp('\\b'+w+'\\b','i'),String(i+1)]);
export function attachReport(item,body){
 const raw=[item.original,item.desc||item.excerpt||'',item.body||''].join(' ');
 const plain=s=>s.replace(/(\d),(?=\d{3})/g,'$1');
 // English sources spell out months and small counts that Chinese writes as digits.
 const numbers=s=>plain(s).match(/\d+(?:\.\d+)*/g)||[];
 const spelled=s=>[...MONTHS,...COUNTS].flatMap(([re,n])=>re.test(s)?[n]:[]);
 const known=new Set([...numbers(raw),...spelled(raw)]);
 // Each row ends with the numbers of the source sentences behind it, and those must contain every figure in the row.
 const lines=sentences(item);
 const backed=(n,max,most=4)=>v=>{
  if(!Array.isArray(v)||v.length!==n+1||!v.slice(0,n).every(x=>text(x,max)))return false;
  const refs=[v[n]].flat();
  if(!refs.length||refs.length>most||refs.some(i=>!Number.isInteger(i)||!lines[i]))return false;
  const quote=refs.map(i=>lines[i]).join(' '),quoted=new Set([...numbers(quote),...spelled(quote)]);
  return v.slice(0,n).every(x=>numbers(x).every(d=>quoted.has(d)));
 };
 const keep=(rows,n,max,limit,most)=>(Array.isArray(rows)?rows:[]).filter(backed(n,max,most)).slice(0,limit).map(v=>v.slice(0,n).map(x=>x.trim()));
 if(!text(body?.title,60)||!text(body.lead,150)||!Number.isInteger(body.evidence)||!lines[body.evidence])return;
 const data=keep(body.data,2,90,5),points=keep(body.points,1,220,4).flat();
 const intro=keep(body.intro,1,260,2,6).flat();
 if(data.length<2||points.length<2||intro.length!==2||intro.some(s=>s.length<40))return;
 const cols=body.compare?.cols,rows=Array.isArray(cols)&&cols.length===2&&cols.every(x=>text(x,40)&&!/上一代或对手|^(?:这次|前者|后者)$|写出/.test(x))?keep(body.compare.rows,3,90,6):[];
 const compare=rows.length?{cols,rows}:null;
 const when=backed(1,200)(body.when)?body.when[0].trim():'原文没有给出时间';
 const limit=text(body.limit,200)&&numbers(body.limit).every(n=>known.has(n))?body.limit.trim():'';
 if(numbers(body.title+' '+body.lead).some(n=>!known.has(n))||/全球第一|史上最强|业内首个|实锤|吊打|碾压/.test(body.lead)||hollow(body.lead,body.title))return;
 const secondary=media.has(item.source);
 if(secondary&&/我们|我司|本公司/.test(body.lead))return;
 item.report={title:body.title.trim(),lead:body.lead.trim(),intro,data,...(compare?{compare}:{}),points,when,...(limit?{limit}:{})};
 if(secondary&&!item.report.lead.includes(item.source))item.report.lead='据'+item.source+'报道，'+item.report.lead;
 item.evidence=lines[body.evidence].slice(0,100);
 const actors=({
  '机器人':['宇树','NVIDIA','Boston Dynamics','Tesla'],
  '编程工具':['GitHub','Anthropic','OpenAI','Microsoft'],
  '芯片与算力':['NVIDIA','Cloudflare','Microsoft','Google'],
  '创意工具':['ComfyUI','Google','OpenAI'],
  '开源生态':['Hugging Face','Ollama','Dify','GitHub']
 }[item.domain]||['Google','Anthropic','OpenAI','Microsoft']).filter(x=>x!==item.company);
 if(Array.isArray(body.chat)&&body.chat.length===2&&body.chat[0]!==body.chat[1]&&
    body.chat.every(v=>text(v,75)&&!/\d|官宣|证实|据说|已发布|实测|宣布|我们公司|内部消息|[“”]/.test(v)))
   item.discussion=body.chat.map((v,i)=>[actors[i],v.trim()]);
}
// Independent of Gemini App schedules. Never auto-publish a search result or media tip.
export function eligible(m,now=Date.now()){
 const age=now-Date.parse(m.at);
 const feed=feeds.find(([company,source])=>m.company===company&&m.source===source);
 if(!feed||media.has(m.source)||!(age>=0&&age<10800000)||!m.desc?.trim())return false;
 const url=new URL(m.url);
 if(url.origin!==new URL(feed[2]).origin)return false;
 if(url.hostname==='github.com'&&!url.pathname.startsWith('/'+m.source+'/releases/tag/'))return false;
 if(/\b(?:rumou?r(?:s|ed)?|reportedly|leaked|webinar|roundup|recap|tutorial|how to)\b|据传|疑似|爆料|周报|教程/i.test(m.original))return false;
 return !/ · v?\d+\.\d+\.[1-9]\d*$/i.test(m.original)||/security advisory|critical vulnerability|CVE-\d+/i.test(m.desc);
}
export function review(item,body){
 if(body?.publish!==true)return false;
 attachReport(item,body);
 return Boolean(item.report&&item.evidence);
}
async function edit(item){
 if(!process.env.NEWS_KEY)return;
 item.body=await article(item);
 const res=await fetch('https://shiju-news-editor.shiju-prompt-toolbox.workers.dev/',{
  method:'POST',signal:AbortSignal.timeout(150000),headers:{Authorization:'Bearer '+process.env.NEWS_KEY},
  body:JSON.stringify({title:item.original,source:item.source,sourceType:item.sourceType,company:item.company,sentences:sentences(item).map((s,i)=>'['+i+'] '+s).join('\n')})});
 if(!res.ok)throw Error('editor '+res.status);
 return review(item,await res.json());
}
export function markTrending(messages,hits,now=Date.now()){
 for(const hit of hits){
  if(!Number.isInteger(hit.points)||hit.points<300||!/^\d+$/.test(hit.objectID)||!Number.isInteger(hit.created_at_i))continue;
  const age=now-hit.created_at_i*1000;
  if(age<0||age>48*3600000)continue;
  const m=messages.find(v=>v.url===hit.url);
  if(m&&!m.trend)m.trend={points:hit.points,id:hit.objectID,at:new Date(now).toISOString()};
 }
}
async function main(){
 const prev=JSON.parse(fs.readFileSync(file,'utf8'));
 const existing=prev.version===2?prev.messages:prev.messages.filter(m=>new URL(m.sourceUrl).pathname!=='/').map(m=>({
  id:m.id,company:prev.companies[m.companyId].shortName,source:m.sourceName,url:m.sourceUrl,original:m.title,excerpt:m.details.slice(0,230),domain:'模型与研究',at:m.date+'T'+m.time+':00.000Z'}));
 const all=await Promise.all(feeds.map(async f=>{
  try{
   const res=await fetch(f[2],{signal:AbortSignal.timeout(14000),headers:{'User-Agent':'ShijuNews/2.0'}});
   if(!res.ok)throw Error(String(res.status));
   const list=parse(await res.text(),f);
   console.log(f[1],list.length);
   return list;
  }catch{console.warn('Unavailable:',f[1]);return []}
 }));
 if(!all.flat().length)throw Error('No recent dated items; keeping previous feed');
 const now=Date.now();
 const candidates=select(all.flat().filter(m=>eligible(m,now)),existing,8);
 if(!process.env.NEWS_KEY&&candidates.length)throw Error('Missing editor credentials');
 const accepted=[];
 let failed=0;
 for(let i=0;i<candidates.length;i+=2){
  const batch=await Promise.all(candidates.slice(i,i+2).map(async m=>{
   try{return await edit(prepare(m))?m:null}
   catch(e){failed++;console.warn('Review unavailable',e.name);return null}
  }));
  accepted.push(...batch.filter(Boolean));
 }
 if(failed&&failed===candidates.length)throw Error('Editorial service unavailable');
 const added=select(accepted,existing,3);
 console.log('Candidates',candidates.length,'approved',added.length,'review errors',failed);
 if(!added.length){console.log('No publication. Feed unchanged.');return}
 await Promise.all(added.map(discover));
 const messages=structuredClone([...existing,...added]).sort((a,b)=>a.at.localeCompare(b.at)).slice(-160);
 for(const m of messages)if(!m.sourceType)prepare(m);
 try{
  const since=Math.floor(Date.now()/1000-172800);
  const r=await fetch('https://hn.algolia.com/api/v1/search?tags=story&numericFilters=points%3E%3D300,created_at_i%3E'+since+'&hitsPerPage=100',{signal:AbortSignal.timeout(8000)});
  if(r.ok)markTrending(messages,(await r.json()).hits);
 }catch{console.warn('Community signals unavailable')}
 for(const m of messages){
  delete m.desc;delete m.body;
  if(m.report)delete m.excerpt;
 }
 if(JSON.stringify(messages)!==JSON.stringify(prev.messages)){
  fs.writeFileSync(file,JSON.stringify({version:2,updatedAt:new Date().toISOString(),messages},null,2)+'\n')
 }
 console.log('Added',added.length,'reports',messages.filter(x=>x.report).length,'total',messages.length);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
