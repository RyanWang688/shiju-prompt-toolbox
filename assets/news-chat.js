// UI for the private, browser-local conversation and publisher video players.
window.ShijuNewsChat=ctx=>{
 const {$,esc,get,save,avatar,agent,title,tr,fill,log,stage,sheet,follow,bottom,home}=ctx;
 const historyKey='shiju-personal-chat-v1';
 let history=[],replyId='',pending=false,abort,selected=-1;
 const clipOK=c=>c?.site==='youtube'?/^[\w-]{11}$/.test(c.id):c?.site==='bilibili'&&/^BV[A-Za-z0-9]{10}$/.test(c.id);
 function media(m){
  const clips=m.clips?.filter(clipOK)||[];
  if(!clips.length)return '';
  const poster=clips.find(c=>c.site==='youtube');
  return `<section class="media" aria-label="${esc(tr('相关视频'))}">
   <div class="screen"><button class="news-plain cover" data-play="0" aria-label="${esc(tr('播放相关视频'))}">
   ${poster?`<img src="https://i.ytimg.com/vi/${poster.id}/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}
   <span>▶</span><b>${esc(tr('播放演示'))}</b></button></div>
   <div class="sources">${clips.map((c,i)=>`<button data-play="${i}" aria-pressed="${!i}">${esc(c.label|| (c.site==='youtube'?'YouTube':'B 站 · '+(i+1)))}</button>`).join('')}</div>
   <small>${esc(tr('可拖动进度 · 优先开启 YouTube 中文字幕，实际字幕取决于片源'))}</small>
  </section>`
 }
 function play(btn){
  const box=btn.closest('.media'),m=ctx.messages.find(x=>x.id===btn.closest('article').dataset.id);
  const c=m.clips.filter(clipOK)[+btn.dataset.play];
  if(!c)return;
  const f=document.createElement('iframe');
  f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
  f.title=title(m);f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';
  f.src=c.site==='youtube'?
   'https://www.youtube-nocookie.com/embed/'+c.id+'?controls=1&playsinline=1&cc_load_policy=1&cc_lang_pref=zh-Hans&hl=zh-CN&rel=0&autoplay=1':
   'https://player.bilibili.com/player.html?bvid='+c.id+'&page=1&autoplay=1&danmaku=0';
  stage.querySelectorAll('[data-stop]').forEach(stop=>{if(!box.contains(stop))stop.click()});
  box.querySelector('.screen').replaceChildren(f);
  if(!box.querySelector('[data-stop]'))box.querySelector('.sources').insertAdjacentHTML('beforeend','<button type="button" data-stop>'+esc(tr('关闭视频'))+'</button>');
  box.querySelectorAll('button[data-play]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.play===btn.dataset.play)));
  box.scrollIntoView({block:'nearest'});
 }
 const names=()=>[...new Set(ctx.messages.map(m=>m.company))];
 const getMsg=id=>ctx.messages.find(m=>m.id===id);
 function showTarget(id){
  replyId=id;
  const m=getMsg(id);
  $('target').hidden=!m;
  $('target').innerHTML=m?`<span>${esc(tr('回复'))} ${esc(m.company)} · ${esc(title(m))}</span><button type="button" id="news-discard" class="news-plain" aria-label="${esc(tr('取消引用'))}">×</button>`:'';
  $('question').focus();
 }
 function picker(force=false){
  const input=$('question'),box=$('picks');
  const part=input.value.match(/^@([^@，,：:\n]{0,30})$/);
  const list=names().filter(n=>force||part&&n.toLowerCase().includes(part[1].toLowerCase()));
  box.hidden=!list.length;selected=-1;
  box.innerHTML=list.map(n=>`<button type="button" class="news-plain" data-who="${esc(n)}">${avatar(n)}${esc(n)}</button>`).join('');
 }
 function pick(n){
  const el=$('question');
  const current=names().sort((a,b)=>b.length-a.length).find(name=>el.value.toLowerCase().startsWith('@'+name.toLowerCase()));
  const draft=current?el.value.slice(current.length+1).trimStart():el.value.startsWith('@')?el.value.replace(/^@\S+\s*/,''):el.value;
  el.value='@'+n+' '+draft;
  $('picks').hidden=true;el.focus();
 }
 function paint(){
  const stream=$('personal');
  $('feed').querySelectorAll('.conversation').forEach(el=>el.remove());
  stream.innerHTML=history.filter(h=>!ctx.filtered||ctx.visible.some(m=>m.id===h.id||h.answer?.ids?.includes(m.id))).map(h=>{
    const answer=h.answer;
    const links=answer?.ids?.map(id=>getMsg(id)).filter(Boolean)||[];
    return `<div class="conversation" data-time="${Number(h.time)||0}">
    <div class="mine"><small>${esc(tr('我'))} · ${esc(h.at)}</small><p>${h.id&&getMsg(h.id)?`<button type="button" class="news-plain" data-report="${esc(h.id)}">↪ ${esc(title(getMsg(h.id)))}</button>`:''}${esc(h.raw)}</p></div>
    ${answer?[answer,answer.other].filter(Boolean).map((a,i)=>`<div class="response">${avatar(a.name)}<div><small><b>${agent(a.name)}</b> · ${esc(tr(i?'接话 · 模拟观点':'AI 回答 · 非官方'))}</small>
    <p>${esc(a.text)}</p>${!i?links.map(m=>`<button type="button" class="news-plain citation" data-report="${esc(m.id)}">↗ ${esc(m.source)} · ${esc(title(m))}</button>`).join(''):''}
    ${links[0]?`<button data-ask="${esc(links[0].id)}" data-speaker="${esc(a.name)}">${esc(fill('继续问 {c}',{c:a.name}))}</button>`:''}</div></div>`).join(''):
    `<small class="wait">${h.error?'':'<i class="typing" aria-hidden="true"><b></b><b></b><b></b></i>'}${esc(tr(h.error||'正在查找相关报道…'))}${h.error?` <button data-retry="${history.indexOf(h)}">${esc(tr('重试'))}</button>`:''}</small>`}
    </div>`
  }).join('');
  const posts=$('feed').querySelectorAll('article');
  for(const el of [...stream.children]){
   const next=ctx.visible.findIndex(m=>Date.parse(m.at)>Number(el.dataset.time));
   const post=posts[next];
   if(post)(post.previousElementSibling?.classList.contains('news-day')?post.previousElementSibling:post).before(el);
  }
 }
 const persist=()=>save(historyKey,JSON.stringify(history.filter(h=>h.answer||h.error)));
 async function send(raw){
  if(pending||!raw.trim())return;
  const mention=names().sort((a,b)=>b.length-a.length).find(n=>raw.toLowerCase().startsWith('@'+n.toLowerCase()));
  const question=raw.slice(mention?mention.length+1:0).replace(/^[\s,，:：]+/,'');
  if(raw.startsWith('@')&&!mention){picker(true);return}
  if(!question){$('question').focus();return}
  const id=replyId,who=mention||getMsg(id)?.company||ctx.company||'';
  const entry={raw,id,time:Date.now(),at:new Date().toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})};
  if(!id&&ctx.filtered)home();
  history.push(entry);history=history.slice(-40);
  pending=true;$('send').disabled=true;$('question').value='';$('question').style.height='auto';$('picks').hidden=true;
  replyId='';$('target').hidden=true;
  paint();follow();
  const controller=abort=new AbortController(),timer=setTimeout(()=>controller.abort(),22000);
  try{
   const r=await fetch('https://shiju-news-editor.shiju-prompt-toolbox.workers.dev/ask',{
    method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',referrerPolicy:'no-referrer',
    body:JSON.stringify({question,id,who}),signal:controller.signal});
   if(!r.ok){
     entry.error=({429:'免费额度或请求频率已达上限，请稍后再试。',410:'这篇报道已经归档，请换一条。',422:'当前资料不足以支持回答，请引用一条相关报道再问。'})[r.status]||'暂时无法连接资讯助手。';
   }else entry.answer=await r.json();
  }catch{entry.error='暂时无法获取有来源的回答，请稍后重试。'}
  finally{
   clearTimeout(timer);
   const stick=bottom();pending=false;$('send').disabled=false;
   persist();paint();if(stick)follow();else $('latest').hidden=false;
  }
 }
 function init(){
  const stored=get(historyKey,[]);
  history=Array.isArray(stored)?stored.slice(-40):[];
  $('composer').onsubmit=e=>{e.preventDefault();send($('question').value.trim())};
  const input=$('question');
  input.oninput=()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,100)+'px';picker()};
  input.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==='Escape'){$('picks').hidden=true;return}
   const opts=[...$('picks').children];
   if(!$('picks').hidden&&['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();selected=(selected+(e.key==='ArrowUp'?-1:1)+opts.length)%opts.length;
    opts.forEach((o,i)=>o.classList.toggle('selected',selected===i));
    opts[selected].scrollIntoView({block:'nearest'});return
   }
   if(e.key==='Enter'&&!e.shiftKey){
    e.preventDefault();
    if(!$('picks').hidden&&opts.length)pick(opts[Math.max(0,selected)].dataset.who);
    else $('composer').requestSubmit();
   }
  };
  $('mention').onclick=()=>{if($('picks').hidden)picker(true);else $('picks').hidden=true;input.focus()};
  $('erase').onclick=()=>{if(history.length&&confirm(tr('清空这个浏览器里的群聊问答？不会删除报道或收藏。'))){abort?.abort();history=[];persist();paint()}};
  document.addEventListener('click',e=>{
   if(!e.target.closest('#news-composer'))$('picks').hidden=true;
   if(!stage.contains(e.target)&&!sheet.contains(e.target))return;
   const b=e.target.closest('button');if(!b)return;
   const d=b.dataset;
   if('play'in d)play(b);
   if('stop'in d)b.closest('.media').outerHTML=media(getMsg(b.closest('article').dataset.id));
   if(d.ask){sheet.close();showTarget(d.ask);if(d.speaker)pick(d.speaker)}
   if(b.id==='news-discard')showTarget('');
   if(d.who)pick(d.who);
   if('retry'in d&&!pending){
    const h=history[+d.retry];history.splice(+d.retry,1);replyId=h.id;send(h.raw);
   }
  });
 }
 init();
 return {paint,media};
};