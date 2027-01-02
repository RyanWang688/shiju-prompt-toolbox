// AI 热搜榜 is a section of the main page: navigation, heading, search, topic tabs and entrance motion come from
// index.template.html; this module only fills #newsStage and #newsSheet.
window.ShijuNews=(()=>{
const $=id=>document.getElementById('news-'+id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=(key,def)=>{try{return JSON.parse(localStorage.getItem(key))||def}catch{return def}};
const save=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
const key='shiju-ai-hot-reactions-v1';
let reactions=get(key,{});
function guestIds(){
 return Object.entries(get(key,{})).filter(([k,v])=>v&&k.endsWith('|★')).map(([k])=>'news:'+k.slice(0,-2));
}
function applySaved(ids){
 const next=ids?Object.fromEntries([...ids].filter(id=>id.startsWith('news:')).map(id=>[id.slice(5)+'|★',true])):get(key,{});
 const changed=messages.some(m=>isSaved(m)!==!!next[m.id+'|★']);
 reactions=next;
 if(!active||!changed)return;
 rerender();
 const b=sheet.querySelector('[data-react]'),m=messages.find(x=>x.id===activeId);
 if(b&&m){b.textContent=isSaved(m)?tr('取消收藏'):'☆ '+tr('收藏报告');b.setAttribute('aria-pressed',isSaved(m))}
}
const domains={"Microsoft":"microsoft.com","NVIDIA":"nvidia.com","OpenAI":"openai.com","Cloudflare":"cloudflare.com","ComfyUI":"comfy.org","GitHub":"github.com","Ollama":"ollama.com","Dify":"dify.ai","vLLM":"vllm.ai","DeepMind":"deepmind.google","LangChain":"langchain.com","Google":"google.com","机器人观察":"therobotreport.com","Hugging Face":"huggingface.co","量子位":"qbitai.com","IT之家":"ithome.com","Tesla":"tesla.com","Anthropic":"anthropic.com","xAI":"x.ai","DeepSeek":"deepseek.com","阿里通义":"qwen.ai","字节跳动":"bytedance.com","宇树":"unitree.com","Boston Dynamics":"bostondynamics.com","Figure":"figure.ai","小米":"mi.com","腾讯":"tencent.com","百度":"baidu.com","华为":"huawei.com"};
const avatar=name=>`<span class="avatar">${Object.hasOwn(domains,name)?`<img src="assets/news-logos/${domains[name]}.png" alt="" width="30" height="30">`:esc(name.slice(0,2))}</span>`;
const ALL='全部',HOT='重点消息',CLIPS='发布短片',SAVED='收藏的报告';
const domainNames=['模型与研究','产品应用','编程工具','开源生态','机器人','芯片与算力','安全与隐私','创意工具','产业动态'];
const featured=m=>m.highlight||m.trend;
const agent=name=>esc(name)+(/AI$/i.test(name)?'':' AI');
let host,stage,log,sheet,chat;
let messages=[],visible=[],updated='',topic=ALL,query='',company='',activeId='',loading=false,failed=false,active=false,keepScroll=false,landed=Infinity;
const tr=s=>host.tr(s),fill=(s,v)=>Object.entries(v).reduce((t,[k,x])=>t.replace('{'+k+'}',x),tr(s));
const title=m=>m.report?.title||m.original;
const fmt=(m,options)=>new Date(m.at).toLocaleString(host.getLang()==='en'?'en':'zh-CN',options);
const day=m=>fmt(m,{year:'numeric',month:'long',day:'numeric',weekday:'short'});
const time=m=>(new Date(m.at).toDateString()===new Date().toDateString()?'':fmt(m,{month:'numeric',day:'numeric'})+' ')+fmt(m,{hour:'2-digit',minute:'2-digit',hour12:false});
const isSaved=m=>Boolean(reactions[m.id+'|★']);
const inTopic=(m,t)=>t===ALL||(t===SAVED?isSaved(m):t===CLIPS?!!m.clips?.length:t===HOT?!!featured(m):t===m.domain);
const readKey='shiju-news-read-v1';
const savedReads=()=>{const ids=get(readKey,null);return Array.isArray(ids)?ids:null};
let seen=null,reader=null,queueReads;
const accountKey=id=>readKey+':account:'+id;
const explicitKey=readKey+':opened';
const readerState=id=>get(accountKey(id),{ids:null,pending:[]});
const inherits=id=>get(readKey+':owner',null)===id;
const baseline=()=>messages.slice(0,-1).map(m=>m.id);
function restoreReads(){
 const guest=savedReads()??baseline();
 if(!reader){seen=new Set(guest);return}
 const state=readerState(reader);
 seen=new Set([...(state.ids??(inherits(reader)?guest:baseline())),...state.pending]);
}
function setReader(owner,queue){
 if(owner===reader)return;
 reader=owner;
 queueReads=queue;
 if(owner){
  const claim=readKey+':owner';
  if(!get(claim,null))save(claim,JSON.stringify(localStorage.getItem('shiju-bookmark-import-owner')||owner));
  if(inherits(owner)){
   const state=readerState(owner);
   const known=new Set(state.ids||[]);
   state.pending=[...new Set([...state.pending,...get(explicitKey,[])])].filter(id=>!known.has(id));
   save(accountKey(owner),JSON.stringify(state));
  }
 }
 if(messages.length){restoreReads();refreshBadges()}
}
async function syncReads(owner,request){
 if(!messages.length||owner!==reader)return false;
 const state=readerState(owner);
 const initial=state.ids??(inherits(owner)?savedReads()??baseline():baseline());
 const ids=await request({owner_id:owner,initial_ids:state.ids?[]:initial,additions:state.pending});
 if(!Array.isArray(ids))throw Error('Invalid read state');
 if(owner!==reader)return false;
 const known=new Set(ids);
 const pending=readerState(owner).pending.filter(id=>!known.has(id));
 save(accountKey(owner),JSON.stringify({ids,pending}));
 const previous=seen;
 restoreReads();
 if(messages.some(m=>previous.has(m.id)!==seen.has(m.id)))refreshBadges();
 return pending.length>0;
}
const unread=(t=ALL)=>messages.filter(m=>!seen?.has(m.id)&&inTopic(m,t)).length;
const count=t=>messages.filter(m=>inTopic(m,t)).length;
// Before the feed arrives every tab is listed, so the layout does not jump when it does.
const topics=()=>[HOT,CLIPS,SAVED,...domainNames.filter(d=>!messages.length||count(d)),...new Set(messages.map(m=>m.domain).filter(d=>!domainNames.includes(d)))];
const bottom=()=>log.scrollHeight-log.scrollTop-log.clientHeight<68;
let readTimer;
function refreshBadges(){
 host.paintRail();
 if(!active)return;
 host.renderTopics();
 $('rooms').querySelectorAll('[data-room]').forEach(row=>{
  const t=row.dataset.room,n=unread(t),badge=row.querySelector('em');
  badge.classList.toggle('news-unread',n>0);
  badge.textContent=n||count(t);
  badge.setAttribute('aria-label',fill(n?'{n} 条未读':'{n} 条',{n:n||count(t)}));
 });
 for(const post of $('feed').querySelectorAll('.news-post')){
  post.classList.toggle('is-unread',!seen.has(post.dataset.id));
 }
 $('readAll').hidden=!visible.some(m=>!seen.has(m.id));
}
function markRead(...ids){
 if(!seen||!ids.some(id=>!seen.has(id)))return;
 if(reader){
  const state=readerState(reader);
  state.pending=[...new Set([...state.pending,...ids])];
  save(accountKey(reader),JSON.stringify(state));
  queueReads();
 }else{
  for(const id of savedReads()||[])seen.add(id);
  save(explicitKey,JSON.stringify([...new Set([...get(explicitKey,[]),...ids])]));
 }
 for(const id of ids)seen.add(id);
 if(!reader)save(readKey,JSON.stringify([...seen]));
 refreshBadges();
}
function scheduleRead(){
 clearTimeout(readTimer);
 if(!active||document.hidden)return;
 readTimer=setTimeout(()=>{
  if(!active||document.hidden||!document.hasFocus()||document.querySelector('dialog[open]'))return;
  const box=log.getBoundingClientRect(),ids=[];
  for(const post of $('feed').querySelectorAll('.is-unread')){
   const r=post.querySelector('.bubble').getBoundingClientRect();
   const height=Math.min(box.bottom,r.bottom,innerHeight)-Math.max(box.top,r.top,0);
   if(height>0&&height>=Math.min(r.height,box.height)*.6)ids.push(post.dataset.id);
  }
  markRead(...ids);
 },1200);
}
function follow(){log.scrollTop=log.scrollHeight;$('latest').hidden=true;$('latest').textContent='↓ '+tr('回到最新')}
// Resume at the first unread message, otherwise show the latest one.
function land(){
 landed=Infinity;follow();
 const first=$('feed').querySelector('.is-unread');
 if(first){
  log.scrollTop+=first.getBoundingClientRect().top-log.getBoundingClientRect().top-10;
  $('latest').hidden=bottom();
  return;
 }
 const newest=$('personal').lastElementChild||$('feed').lastElementChild;
 if(newest)log.scrollTop=Math.min(log.scrollTop,log.scrollTop+newest.getBoundingClientRect().top-log.getBoundingClientRect().top-8);
 landed=log.scrollTop;$('latest').hidden=true;
}
const atNewest=()=>bottom()||log.scrollTop>=landed-8;
const marks={'模型与研究':'∑','产业动态':'↗','产品应用':'◎','开源生态':'⌘','芯片与算力':'▦','机器人':'⚙','编程工具':'{ }','创意工具':'✳','安全与隐私':'◇',[ALL]:'✦',[CLIPS]:'▷',[HOT]:'✧',[SAVED]:'☆'};
// The chat list mirrors the topic tabs, which take over on narrow screens.
function rooms(){
 const row=t=>{const list=messages.filter(m=>inTopic(m,t)),on=t===topic&&!company&&!query;return `<button type="button" class="news-plain news-row" data-room="${esc(t)}" aria-pressed="${on}"><i aria-hidden="true">${marks[t]||'#'}</i><span><strong>${esc(tr(t===ALL?'公司群聊':t))}</strong><small>${esc(list.length?title(list.at(-1)):messages.length?tr('暂无消息'):'…')}</small></span><em>${messages.length?list.length:''}</em></button>`};
 const all=topics(),box=$('rooms'),y=box.scrollTop;
 box.innerHTML=[ALL,...all.slice(0,3)].map(row).join('')+`<h3>${esc(tr('专题群'))}</h3>`+all.slice(3).map(row).join('');
 box.scrollTop=y;
}
function discussion(m){
 if(!m.discussion?.length)return '';
 return `<details class="discussion" ${featured(m)||m===visible.at(-1)?'open':''}>
 <summary data-open-label="${esc(tr('收起'))} ↑" data-closed-label="${esc(tr('展开'))} ↓">${esc(fill('{n} 条回复',{n:m.discussion.length}))}</summary>
 ${m.discussion.map(([who,words],i)=>`<div class="turn">${avatar(who)}<div><small><b>${agent(who)}</b> ${esc(fill('回复 {c}',{c:i?m.discussion[i-1][0]:m.company}))}</small><p>${esc(words)}</p></div></div>`).join('')}
 </details>`;
}
function controls(m){
 const on=isSaved(m);
 return `<button type="button" data-ask="${esc(m.id)}">↩ ${esc(tr('回复'))}</button><button type="button" class="news-plain" data-react="★" aria-label="${esc(tr('收藏报告'))}" aria-pressed="${on}">${esc(on?'★ '+tr('已收藏'):'☆ '+tr('收藏'))}</button>`
}
function paint(jump=true){
 const q=query.toLowerCase();
 visible=messages.filter(m=>(!company||company===m.company)&&inTopic(m,topic)&&(!q||[m.original,m.company,m.domain,m.source,...Object.values(m.report||{}),...Object.values(m.report?.simple||{})].flat(3).join(' ').toLowerCase().includes(q)));
 rooms();
 $('room').textContent=tr(q?'搜索结果':company||(topic===ALL?'AI 公司群':topic));
 $('sub').textContent=messages.length?fill('{n} 位 Agent · {m} 条',{n:new Set(visible.map(m=>m.company)).size,m:visible.length}):'';
 $('clear').hidden=!company;$('clear').textContent=company?tr('查看全部消息'):'';
 if(!messages.length){
  $('feed').innerHTML=failed?`<div class="news-day"><button type="button" class="primary" data-reload>${esc(tr('读取失败，点击重试'))}</button></div>`:`<div class="news-day">${esc(tr('正在读取群消息…'))}</div>`;
  $('personal').innerHTML='';return;
 }
 let last='',prior=new Map();
 $('feed').innerHTML=visible.map(m=>{
   const d=day(m),divider=d===last?'':`<div class="news-day">${d}</div>`;last=d;
   const prev=prior.get(m.domain);prior.set(m.domain,m);
   const related=prev&&prev.company!==m.company&&new Date(m.at)-new Date(prev.at)<86400000&&['机器人','编程工具','安全与隐私','芯片与算力'].includes(m.domain);
   return divider+`<article class="news-post${seen.has(m.id)?'':' is-unread'}" data-id="${esc(m.id)}"><button type="button" class="news-plain who" data-company="${esc(m.company)}" aria-label="${esc(fill('只看 {c}',{c:m.company}))}">${avatar(m.company)}</button>
    <div class="post"><div class="byline"><b>${agent(m.company)}</b><span class="news-new">${esc(tr('未读'))}</span><small>${esc(tr(m.sourceType||m.domain))} · ${time(m)}</small><small>${esc(m.source)}</small></div>
    ${related?`<button type="button" class="news-plain reply" data-report="${esc(prev.id)}">${esc(tr('同话题'))} · ${esc(prev.company)}　${esc(title(prev))}</button>`:''}
    <button type="button" class="news-plain bubble${featured(m)?' spotlight':''}" data-report="${esc(m.id)}">
    ${featured(m)?`<span class="flash">✦ ${esc(tr(m.trend?'社区热门':'重点消息'))}</span>`:''}
    <span class="lead">${esc(m.report?.lead||tr('来源快讯')+' · '+m.original)}</span>
    <span class="origin"><span class="origin-title">${esc(m.report?title(m):m.source)}</span><b>${esc(tr(m.report?'读报告':'看快讯'))} ↗</b></span></button>
    ${chat.media(m)}<div class="controls">${controls(m)}</div>${discussion(m)}</div></article>`
 }).join('')||`<div class="news-day">${esc(tr('这里暂时没有消息'))}<br><button type="button" class="primary" data-home>${esc(tr('查看全部消息'))}</button></div>`;
 chat.paint();
 refreshBadges();
 if(jump)land();
 scheduleRead();
}
// Called by the page's render(); returns how many messages match.
function show(next,q){
 if(next!==topic)company='';
 const jump=!keepScroll;
 active=true;topic=next;query=q;paint(jump);
 if(!messages.length)load();
 return visible.length;
}
function hide(){
 if(!active)return;
 active=false;
 stage.querySelectorAll('[data-stop]').forEach(b=>b.click());
 $('picks').hidden=true;
}
function home(name=''){host.reset();topic=ALL;query='';company=name;sheet.close();host.enter()}
function panel(heading,html){
 $('sheet-title').textContent=heading;$('panel').innerHTML=html;
 if(!sheet.open)sheet.showModal();
 sheet.scrollTop=0;
}
// The story first (what happened, why it matters), then how it works, the numbers, what changed against the last version or a rival, how, and when people can use it.
function brief(r){
 const part=(heading,html)=>html?`<h3>${esc(tr(heading))}</h3>${html}`:'';
 const p=s=>s?`<p>${esc(s)}</p>`:'';
 const [what,why]=r.intro||[r.lead];
 return part('发生了什么',p(what))
 +part('为什么值得看',p(why))
 +part('关键在哪',`<ul>${r.points.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`)
 +part('关键数据',`<dl class="figures">${r.data.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`)
 +part('对比',r.compare?`<div class="versus"><table><thead><tr><td></td>${r.compare.cols.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.compare.rows.map(([k,...v])=>`<tr><th scope="row">${esc(k)}</th>${v.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'')
 +part('什么时候能用上',p(r.when))
 +part('还差什么',p(r.limit));
}
const modeKey='shiju-news-reading-mode';
let mode=get(modeKey,'simple')==='detail'?'detail':'simple';
function reading(r){
 const labels={what:'简单说',use:'跟我有什么关系？',now:'现在能用吗？'};
 const keys=Object.keys(labels);
 if(!keys.every(k=>typeof r.simple?.[k]==='string'&&r.simple[k].trim()))return brief(r);
 const choices=[['simple','精简版'],['detail','详细版']];
 return `<div class="reading-mode" role="group" aria-label="${esc(tr('阅读模式'))}">
 ${choices.map(([value,label])=>`<button type="button" class="news-plain" data-reading="${value}" aria-pressed="${mode===value}">${esc(tr(label))}</button>`).join('')}
 </div>
 <section data-edition="simple" ${mode==='simple'?'':'hidden'}>${keys.map(k=>`<h3>${esc(tr(labels[k]))}</h3><p>${esc(r.simple[k])}</p>`).join('')}</section>
 <section data-edition="detail" ${mode==='detail'?'':'hidden'}>${brief(r)}</section>`;
}
function report(id){
 const m=messages.find(x=>x.id===id);
 if(!m)return;
 markRead(id);
 activeId=id;
 const r=m.report;
 panel(title(m),`<div class="sheet-by">${avatar(m.company)}<div><b>${esc(m.company)} · ${esc(tr(m.domain))}</b><small>${day(m)} ${time(m)} · ${esc(tr(m.sourceType||'公开来源'))} · ${esc(m.source)}</small></div></div>
 ${m.trend?`<p class="note">✦ ${esc(tr('社区热门'))} · <a target="_blank" rel="noopener noreferrer" href="https://news.ycombinator.com/item?id=${esc(m.trend.id)}">Hacker News · ${esc(m.trend.points)}</a> · ${esc(new Date(m.trend.at).toLocaleString())}</p>`:''}
 ${m.highlight?`<p class="note">✦ ${esc(tr('重点原因'))} · ${esc(m.highlight)}</p>`:''}
 ${r?reading(r):`<p>${esc(m.excerpt)}</p>`}
 <details><summary>${esc(tr('来源'))} · ${esc(m.source)}</summary><p>${esc(m.original)}</p>${(r?.refs||[]).map(([name,url])=>`<p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ↗</a></p>`).join('')}${m.evidence?`<p>${esc(tr('原文摘录'))} · ${esc(m.evidence)}</p>`:''}</details>
 <div class="sheet-actions"><button type="button" class="primary" data-ask="${esc(m.id)}">${esc(tr('回复消息'))}</button><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer" class="visit-site">${esc(tr('阅读原文'))} ↗</a>
 <button type="button" data-react="★" aria-pressed="${isSaved(m)}">${esc(isSaved(m)?tr('取消收藏'):'☆ '+tr('收藏报告'))}</button></div>`)
}
function members(){
 const names=[...new Set([...messages].reverse().map(m=>m.company))];
 panel(tr('群成员'),`<p class="note">${esc(tr('选择一位资讯 Agent 查看它的全部消息'))}</p><div class="member-list"><button type="button" data-home>${esc(tr('全部公司'))}</button>${names.map(n=>`<button type="button" data-company="${esc(n)}" aria-pressed="${company===n}">${avatar(n)}<span>${esc(n)}<small>${esc(fill('{n} 条',{n:messages.filter(m=>m.company===n).length}))}</small></span></button>`).join('')}</div>`)
}
function about(){
 panel(tr('消息从哪里来'),`<p>${esc(tr('Gemini 每 2 小时搜索一次，收录官方消息、论坛原帖和 IT之家报道。论坛和媒体消息须有其他平台的独立佐证。没有合适的消息就留空。消息按原文发布时间排列，时间按你的设备时区显示。点击头像可只看一家。'))}</p><h3>${esc(tr('上次内容更新'))}</h3><p>${esc(updated?new Date(updated).toLocaleString():tr('暂无记录'))}</p><p class="note">${esc(tr('社区热门表示同一链接的 Hacker News 帖子在发布后 48 小时内达到 300 分，保留首次达标时的快照。重点消息由编辑精选，或根据官方新品及主版本发布规则标记，不代表实时热度。登录后可同步收藏的报告。'))}</p><div class="sheet-actions"><button type="button" class="primary" data-refresh>${esc(tr('重新读取'))}</button></div>`)
}
function onClick(e){
 const b=e.target.closest('button');if(!b)return;
 const a=b.dataset;
 if('home'in a)home();
 if('refresh'in a){sheet.close();load(true)}
 if('reload'in a){failed=false;paint();load(true)}
 if(a.reading){
  mode=a.reading;save(modeKey,JSON.stringify(mode));
  sheet.querySelectorAll('[data-reading]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.reading===mode));
  sheet.querySelectorAll('[data-edition]').forEach(el=>el.hidden=el.dataset.edition!==mode);
 }
 if(a.report)report(a.report);
 if(a.company)home(a.company);
 if(a.react){
  const id=b.closest('article')?.dataset.id||activeId,k=id+'|'+a.react;
  const on=!reactions[k];
  try{
   if(!host.edit([['news:'+id,on]]))localStorage.setItem(key,JSON.stringify({...reactions,[k]:on}));
   reactions[k]=on;
  }catch{host.toast(tr('本地存储不可用，请检查浏览器设置。'));return}
  const m=messages.find(x=>x.id===id);
  if(topic===SAVED&&!isSaved(m))rerender();
  else{
   const bar=stage.querySelector('article[data-id="'+CSS.escape(id)+'"] .controls');
   if(bar)bar.innerHTML=controls(m);
   host.renderTopics();rooms();
  }
  if(sheet.open){b.textContent=isSaved(m)?tr('取消收藏'):'☆ '+tr('收藏报告');b.setAttribute('aria-pressed',isSaved(m))}
 }
}
function rerender(){const y=log.scrollTop;keepScroll=true;host.render();keepScroll=false;log.scrollTop=y}
// Messages are written by Gemini straight into the file, so one malformed entry must not take the page down.
const list=(v,n)=>Array.isArray(v)&&v.every(x=>n?Array.isArray(x)&&x.length===n:typeof x==='string');
function sound(m){
 const r=m?.report;
 return Boolean(m?.id&&m.company&&m.original&&m.source)&&(!r||Boolean(r.title&&r.lead)&&list(r.data,2)&&list(r.points)&&(!r.intro||list(r.intro))&&(!r.refs||list(r.refs,2)&&r.refs.every(v=>/^https:\/\//i.test(v[1])))&&(!r.compare||list(r.compare.cols)&&list(r.compare.rows,3)));
}
async function load(manual=false){
 if(loading||!manual&&stage.querySelector('.screen iframe'))return;
 loading=true;
 const base='assets/ai-hot-news.json';
 async function read(url){
  const r=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(9000)});
  if(!r.ok)throw Error();
  const j=await r.json();
  if(j.version!==2||!Array.isArray(j.messages)||!j.messages.length)throw Error();
  if(updated&&Date.parse(j.updatedAt)<=Date.parse(updated))return;
  const first=!messages.length,pinned=first||bottom(),anchor=active&&[...log.querySelectorAll('article')].find(e=>e.getBoundingClientRect().bottom>log.getBoundingClientRect().top);
  const y=anchor?anchor.getBoundingClientRect().top:0,previousId=visible.at(-1)?.id;
  messages=j.messages.filter(m=>sound(m)&&/^https:\/\//i.test(m.url)&&Number.isFinite(Date.parse(m.at))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  if(!messages.length)throw Error();
  if(!seen){
   if(!savedReads())save(readKey,JSON.stringify(baseline()));
   restoreReads();
   if(reader)queueReads();
  }
  updated=j.updatedAt;failed=false;
  if(!active){host.paintRail();return}
  if(first){host.enter();return}
  rerender();
  if(pinned){follow();return}
  if(visible.at(-1)?.id!==previousId)$('latest').textContent='↓ '+tr('有新消息');
  const node=anchor&&log.querySelector('[data-id="'+CSS.escape(anchor.dataset.id)+'"]');
  if(node)log.scrollTop+=node.getBoundingClientRect().top-y;
  $('latest').hidden=bottom();
 }
 try{
  const firstLoad=!messages.length;
  if(firstLoad)await read(base).catch(()=>{});
  if(location.hostname==='ryanwang688.github.io')await read('https://raw.githubusercontent.com/RyanWang688/shiju-prompt-toolbox/main/'+base);
  else if(!firstLoad||!messages.length)await read(base);
 }catch{
  if(!messages.length){failed=true;if(active)paint()}
  else if(manual)host.toast(tr('更新失败，仍显示上次的消息'));
 }finally{loading=false}
}
function init(options){
 host=options;stage=document.getElementById('newsStage');sheet=document.getElementById('newsSheet');log=$('log');
 chat=window.ShijuNewsChat({$,esc,get,save,avatar,agent,title,tr,fill,log,stage,sheet,follow,bottom,home,
  get messages(){return messages},get visible(){return visible},get company(){return company},get filtered(){return topic!==ALL||!!company||!!query}});
 stage.addEventListener('click',onClick);sheet.addEventListener('click',e=>{if(e.target===sheet)sheet.close();else onClick(e)});
 $('readAll').onclick=()=>markRead(...visible.map(m=>m.id));
 document.addEventListener('scroll',scheduleRead,true);
 document.addEventListener('close',scheduleRead,true);
 window.addEventListener('resize',scheduleRead);
 window.addEventListener('focus',scheduleRead);
 window.addEventListener('blur',()=>clearTimeout(readTimer));
 window.addEventListener('storage',e=>{
  if(!seen||e.key!==(reader?accountKey(reader):readKey))return;
  restoreReads();
  refreshBadges();
 });
 log.onscroll=()=>{$('latest').hidden=atNewest()};
 $('latest').onclick=follow;
 $('clear').onclick=()=>home();
 $('members').onclick=members;$('status').onclick=about;
 $('rooms').onclick=e=>{const b=e.target.closest('[data-room]');if(!b)return;const t=b.dataset.room,filtered=company||query;if(filtered)host.reset();if(t===(filtered?ALL:topic))home();else host.openTopic(t)};
 setInterval(()=>{if(!document.hidden)load()},600000);
 document.addEventListener('visibilitychange',()=>{scheduleRead();if(!document.hidden)load()});
}
return {init,show,hide,guestIds,applySaved,topics,count,unread,markRead,setReader,syncReads,total:()=>messages.length,preload:()=>{if(!messages.length)load()}};
})();
