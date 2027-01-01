const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const log=$('log'),sheet=$('sheet'),root=document.documentElement;
const get=(key,def)=>{try{return JSON.parse(localStorage.getItem(key))||def}catch{return def}};
const save=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
const key='shiju-ai-hot-reactions-v1',reactions=get(key,{});
const domains={"Microsoft":"microsoft.com","NVIDIA":"nvidia.com","OpenAI":"openai.com","Cloudflare":"cloudflare.com","ComfyUI":"comfy.org","GitHub":"github.com","Ollama":"ollama.com","Dify":"dify.ai","vLLM":"vllm.ai","DeepMind":"deepmind.google","LangChain":"langchain.com","Google":"google.com","机器人观察":"therobotreport.com","Hugging Face":"huggingface.co","量子位":"qbitai.com","IT之家":"ithome.com","Tesla":"tesla.com","Anthropic":"anthropic.com","xAI":"x.ai","DeepSeek":"deepseek.com","阿里通义":"qwen.ai","字节跳动":"bytedance.com","宇树":"unitree.com","Boston Dynamics":"bostondynamics.com","Figure":"figure.ai","小米":"mi.com","腾讯":"tencent.com","百度":"baidu.com","华为":"huawei.com"};
const marks={'模型与研究':'∑','产业动态':'↗','产品应用':'◎','开源生态':'⌘','芯片与算力':'▦','机器人':'⚙','编程工具':'{ }','创意工具':'✳','安全与隐私':'◇'};
const avatar=name=>`<span class="avatar">${Object.hasOwn(domains,name)?`<img src="assets/news-logos/${domains[name]}.png" alt="" width="30" height="30">`:esc(name.slice(0,2))}</span>`;
const featured=m=>m.highlight||m.trend;
const agent=name=>esc(name)+(/AI$/i.test(name)?'':' AI');
const discussion=m=>{
 if(!m.discussion?.length)return '';
 return `<details class="discussion" ${featured(m)||m===visible.at(-1)?'open':''}>
 <summary>AI 模拟讨论 · ${m.discussion.length} 条回复 <small>非公司表态</small></summary>
 ${m.discussion.map(([who,words],i)=>`<div class="turn">${avatar(who)}<div><small><b>${agent(who)}</b> 回复 ${esc(i?m.discussion[i-1][0]:m.company)}</small><p>${esc(words)}</p></div></div>`).join('')}
 </details>`;
};
let messages=[],visible=[],updated='',channel='',company='',activeId='',loading=false;
const title=m=>m.report?.title||m.original;
const fmt=(m,options)=>new Date(m.at).toLocaleString('zh-CN',options);
const day=m=>fmt(m,{year:'numeric',month:'long',day:'numeric',weekday:'short'});
const time=m=>(new Date(m.at).toDateString()===new Date().toDateString()?'':fmt(m,{month:'numeric',day:'numeric'})+' ')+fmt(m,{hour:'2-digit',minute:'2-digit',hour12:false});
const reacts=['👀','🔥','👍'];
const isSaved=m=>Boolean(reactions[m.id+'|★']);
const bottom=()=>log.scrollHeight-log.scrollTop-log.clientHeight<68;
function follow(){log.scrollTop=log.scrollHeight;$('latest').hidden=true}
$('latest').onclick=()=>{follow();$('latest').textContent='↓ 回到最新'};
log.onscroll=()=>{$('latest').hidden=bottom()};
function row(value,name,caption,icon,selected=false,attr='room'){
 return `<button class="row" data-${attr}="${esc(value)}" aria-pressed="${selected}">${icon}<span><strong>${esc(name)}</strong><small>${esc(caption)}</small></span></button>`
}
function threads(){
 const domains=[...new Set([...messages].reverse().map(m=>m.domain))];
 const group=(k,label,symbol,list)=>row(k,label,list.length?title(list.at(-1)):'暂无消息',`<i class="symbol">${symbol}</i>`,k===channel&&!company);
 $('threads').innerHTML=group('','公司群聊','✦',messages)+group('视频','发布短片','▷',messages.filter(m=>m.clips?.length))+group('重点','重点消息','✧',messages.filter(featured))+group('★','收藏的报告','☆',messages.filter(isSaved))+'<h3>专题群</h3>'+domains.map(d=>group(d,d,marks[d]||'#',messages.filter(m=>m.domain===d))).join('');
}
function choose(value='',name=''){
 channel=value;company=name;$('search').value='';document.body.classList.remove('browse');sheet.close();render()
}
$('threads').onclick=e=>{const b=e.target.closest('[data-room]');if(b)choose(b.dataset.room)};
function closeMenu(){document.body.classList.remove('browse');if($('search').value.trim())follow()}
$('results').onclick=closeMenu;
$('menu').onclick=()=>document.body.classList.add('browse');
$('search').oninput=()=>{company=channel='';render()};
$('search').onkeydown=e=>{if(e.key==='Enter')closeMenu()};
function controls(m){
 return `<button data-ask="${esc(m.id)}">↩ 回复</button>`+[...reacts,'★'].map(emoji=>{
  const on=!!reactions[m.id+'|'+emoji],label=emoji==='★'?(on?'★ 已收藏':'☆ 收藏'):emoji;
  return `<button data-react="${emoji}" aria-label="${emoji==='★'?'收藏报告':emoji}" aria-pressed="${on}">${label}</button>`;
 }).join('')
}
function render(jump=true){
 threads();
 const q=$('search').value.trim().toLowerCase();
 visible=messages.filter(m=>(!company||company===m.company)&&(!channel||(channel==='★'?isSaved(m):channel==='视频'?m.clips?.length:channel==='重点'?featured(m):channel===m.domain))&&(!q||[m.original,m.company,m.domain,m.source,...Object.values(m.report||{})].join(' ').toLowerCase().includes(q)));
 $('results').hidden=!q;
 $('results').textContent='查看 '+visible.length+' 条结果 →';
 $('random').disabled=!visible.length;
 $('room').textContent=q?'搜索结果':company|| (channel==='★'?'收藏的报告':channel)||'AI 公司群';
 $('sub').textContent=new Set(visible.map(m=>m.company)).size+' 位 Agent · '+visible.length+' 条 · 非官方发言';
 let last='',prior=new Map();
 $('feed').innerHTML=visible.map(m=>{
   const d=day(m),divider=d===last?'':`<div class="day">${d}</div>`;last=d;
   const prev=prior.get(m.domain);prior.set(m.domain,m);
   const related=prev&&prev.company!==m.company&&new Date(m.at)-new Date(prev.at)<86400000&&['机器人','编程工具','安全与隐私','芯片与算力'].includes(m.domain);
   return divider+`<article data-id="${esc(m.id)}"><button data-company="${esc(m.company)}" aria-label="只看${esc(m.company)}">${avatar(m.company)}</button>
    <div class="post"><div class="meta"><b>${agent(m.company)}</b><small>${esc(m.sourceType||m.domain)} · ${time(m)}</small><small>${esc(m.source)}</small></div>
    ${related?`<button class="reply" data-report="${esc(prev.id)}">同话题 · ${esc(prev.company)}　${esc(title(prev))}</button>`:''}
    <button class="bubble${featured(m)?' spotlight':''}" data-report="${esc(m.id)}">
    ${m.trend?'<span class="flash">✦ 社区热门</span>':m.highlight?'<span class="flash">✦ 重点消息</span>':''}
    <span class="lead">${esc(m.report?.lead||'来源快讯 · '+m.original)}</span>
    <span class="source"><span class="doc">▤</span><span>${esc(m.report?title(m):m.source)}</span><b>${m.report?'读报告':'看快讯'}</b></span></button>
    ${NewsChat.media(m)}<div class="controls">${controls(m)}</div>${discussion(m)}</div></article>`
 }).join('')||'<div class="day">这里暂时没有消息<br><button class="primary" data-home>查看全部消息</button></div>';
 NewsChat.paint();
 if(jump)follow();
}
function panel(html){
 $('panel').innerHTML=html;
 if(!sheet.open)sheet.showModal();
 $('panel').scrollTop=0;
}
function report(id){
 const m=messages.find(x=>x.id===id);
 if(!m)return;
 activeId=id;
 const r=m.report;
 panel(`<div id="byline">${avatar(m.company)}<div><b>${esc(m.company)} · ${esc(m.domain)}</b><br><small>${day(m)} ${time(m)}</small></div></div>
 <h2>${esc(title(m))}</h2>
 <small>${esc(m.sourceType||'公开来源')} · ${esc(m.source)}</small>
 ${m.trend?`<p class="note">✦ 社区热门 · <a style="text-decoration:underline" target="_blank" rel="noopener noreferrer" href="https://news.ycombinator.com/item?id=${esc(m.trend.id)}">Hacker News · ${esc(m.trend.points)} 分</a> · ${esc(new Date(m.trend.at).toLocaleString())} 采集</p>`:''}
 ${m.highlight?`<p class="note">✦ 重点原因 · ${esc(m.highlight)}</p>`:''}
 ${r?['facts','impact','try','limit'].map((k,i)=>`<h3>${['发生了什么','跟谁有关','可以怎么验证','还有哪些未知'][i]}</h3><p>${esc(r[k])}</p>`).join(''):`<p>${esc(m.excerpt)}</p>`}
 <details><summary>来源 · ${esc(m.source)}</summary><p>${esc(m.original)}</p>${m.evidence?`<p>原文摘录 · ${esc(m.evidence)}</p>`:''}</details>
 <button class="primary" data-ask="${esc(m.id)}">回复消息</button><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer" class="primary">阅读原文 ↗</a>
 <button data-react="★" aria-pressed="${isSaved(m)}">${isSaved(m)?'取消收藏':'☆ 收藏报告'}</button>
 <p class="note">拾句根据公开资料整理，含 AI 解读。群内对话为 AI 模拟，未用作报道依据。公司名称用于归类，报道与判断请以原始资料为准。</p>`)
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const a=b.dataset;
 if('home'in a)choose();
 if(a.report)report(a.report);
 if(a.company)choose('',a.company);
 if(a.react){
  const id=b.closest('article')?.dataset.id||activeId,k=id+'|'+a.react;
  reactions[k]=!reactions[k];save(key,reactions);
  const m=messages.find(x=>x.id===id);
  if(channel==='★'&&!isSaved(m))render(false);
  else{
    const bar=document.querySelector('article[data-id="'+CSS.escape(id)+'"] .controls');
    if(bar)bar.innerHTML=controls(m);
    threads()
  }
  if(sheet.open){b.textContent=isSaved(m)?'取消收藏':'☆ 收藏报告';b.setAttribute('aria-pressed',isSaved(m))}
 }
});
$('members').onclick=()=>{
 const names=[...new Set([...messages].reverse().map(m=>m.company))];
 panel('<h2>群成员</h2><p class="note">选择一位资讯 Agent 查看它的全部消息</p><button class="primary" data-home>全部公司</button>'+names.map(n=>row(n,n,messages.filter(m=>m.company===n).length+' 条消息',avatar(n),company===n,'company')).join(''))
};
$('random').onclick=()=>{if(visible.length)report(visible[Math.floor(Math.random()*visible.length)].id)};
function theme(){
 $('theme').innerHTML=root.dataset.theme==='dark'?'☀':'<svg viewBox="0 0 24 24"><path d="M21 13A9 9 0 0 1 11 3 9 9 0 1 0 21 13Z"/></svg>';
}
theme();
$('theme').onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('shiju-theme-v1',root.dataset.theme)}catch{}theme()};
sheet.onclick=e=>{if(e.target===sheet)sheet.close()};
$('status').onclick=()=>panel('<h2>消息从哪里来</h2><p>每 3 小时检查一次。自动发布只选有原文依据的重要官方动态，媒体线索需另行核实。没有合适的消息就留空。消息按源站发布时间排列，时间按你的设备时区显示。点击头像可只看一家。</p><h3>上次内容更新</h3><p>'+esc(updated?new Date(updated).toLocaleString():'暂无记录')+'</p><p class="note">社区热门表示同一链接的 Hacker News 帖子在发布后 48 小时内达到 300 分，保留首次达标时的快照。重点消息由编辑精选，或根据官方新品及主版本发布规则标记，不代表实时热度。模拟讨论仅供交流。收藏与表情保存在当前浏览器。</p><button class="primary" id="refresh">重新读取</button>');
$('panel').addEventListener('click',e=>{if(e.target.id==='refresh'){sheet.close();load(true)}});
document.addEventListener('keydown',e=>{
 if(sheet.open||e.target.id==='question')return;
 if(e.key==='Escape')closeMenu();
 if(e.key==='/'&&document.activeElement!==$('search')){e.preventDefault();if(matchMedia('(max-width:800px)').matches)document.body.classList.add('browse');$('search').focus()}
});
async function load(manual=false){
 if(loading||!manual&&document.querySelector('.screen iframe'))return;
 loading=true;
 const base='assets/ai-hot-news.json';
 async function read(url){
  const r=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(9000)});
  if(!r.ok)throw Error();
  const j=await r.json();
  if(j.version!==2||!Array.isArray(j.messages)||!j.messages.length)throw Error();
  if(updated&&Date.parse(j.updatedAt)<=Date.parse(updated))return;
  const pinned=!messages.length||bottom(),anchor=[...log.querySelectorAll('article')].find(e=>e.getBoundingClientRect().bottom>log.getBoundingClientRect().top);
  const y=anchor?.getBoundingClientRect().top;
  messages=j.messages.filter(m=>/^https:\/\//i.test(m.url)&&Number.isFinite(Date.parse(m.at))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  const previousId=visible.at(-1)?.id;
  updated=j.updatedAt;render(pinned);
  if(!pinned&&visible.at(-1)?.id!==previousId)$('latest').textContent='↓ 有新消息';
  if(!pinned&&anchor){
    const node=log.querySelector('[data-id="'+CSS.escape(anchor.dataset.id)+'"]');
    if(node)log.scrollTop+=node.getBoundingClientRect().top-y;
    $('latest').hidden=bottom()
  }
 }
 try{
  if(!messages.length)await read(base).catch(()=>{});
  if(location.hostname==='ryanwang688.github.io')await read('https://raw.githubusercontent.com/RyanWang688/shiju-prompt-toolbox/main/'+base);
  else if(manual||!messages.length)await read(base);
 }catch{
  if(!messages.length)$('feed').innerHTML='<button class="primary" onclick="location.reload()">读取失败，点击重试</button>';
  else if(manual)$('sub').textContent='更新失败，仍显示上次的消息';
 }finally{loading=false}
}
NewsChat.init();
load();
setInterval(()=>{if(!document.hidden)load()},600000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
