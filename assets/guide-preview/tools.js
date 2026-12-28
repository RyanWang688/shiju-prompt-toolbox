const mode=qs.get('mode');
again.textContent=t('重置','Reset');
const card=document.createElement('section');card.className='panel';area.append(card);
if(mode==='color'){
 const colors=qs.get('colors').match(/[A-F0-9]{6}/gi).map(v=>'#'+v);
 card.style.cssText='width:72%;height:77%;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(125deg,'+colors+');box-shadow:0 12px 24px #18132621,inset 0 0 0 2px #ffffff88';
 card.innerHTML='<strong>'+colors[0]+'</strong><strong style="align-self:end">'+colors[1]+'</strong>';
 area.onpointermove=e=>{if(!reduce)card.style.transform='perspective(720px) rotateX('+(e.clientY/area.clientHeight-.5)*-20+'deg) rotateY('+(e.clientX/area.clientWidth-.5)*26+'deg)'};
 area.onpointerleave=()=>card.style.transform='';caption.textContent=t('移动指针查看色卡','Move to tilt')+' · 125°';
}else if(mode==='expand'){
 const detail=i===1;
 area.style.background='#e8ecf3';
 card.style.cssText='position:absolute;width:47%;height:65%;left:8%;top:18%;padding:0;overflow:hidden;cursor:pointer';
 card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-expanded','false');
 card.innerHTML='<div style="background:radial-gradient(circle at 67% 35%,#ffedac 0 12%,transparent 12.5%),linear-gradient(150deg,transparent 49%,#154353 49%),linear-gradient(35deg,#5b8894 43%,#edaa78 43%);height:66%"></div><strong style="position:absolute;left:8%;top:72%">01 · Kyoto</strong><span style="position:absolute;right:6%;bottom:10%;opacity:0">35° N</span>';
 const [art,label,info]=card.children;
 if(!reduce)for(const el of [card,art,label,info,area])el.style.transition='all 560ms cubic-bezier(.22,.8,.2,1)';
 let open=false;
 card.onclick=()=>{
   open=!open;card.setAttribute('aria-expanded',open);
   if(detail){
     Object.assign(card.style,open?{left:'3%',top:'5%',width:'94%',height:'90%',borderRadius:'5px'}:{left:'8%',top:'18%',width:'47%',height:'65%',borderRadius:'16px'});
     label.style.transform=open?'translateX(12px) scale(1.25)':'none';info.style.opacity=+open
   }else{
     card.style.transform=open?'translateX(40%) scale(1.43)':'none';art.style.transform=open?'scale(1.14)':'none';area.style.background=open?'#223344':'#e8ecf3'
   }
 };
 card.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();card.click()}};
 caption.textContent=t('点卡片展开，再点返回','Tap to expand or return');
}else{
 caption.textContent=t('原生网页演示 · 未载入第三方库','Native browser demo · no framework loaded');
 const btn=(name,click)=>{const b=document.createElement('button');b.textContent=name;b.onclick=click;card.append(b);return b};
 card.classList.add('row');
 if(i===0){
   let libs=['icons','motion','icons','layout','motion'];
   const list=document.createElement('div');list.style.width='100%';list.textContent=libs.join('  ·  ');card.append(list);
   btn(t('合并重复依赖','Deduplicate'),()=>list.textContent=[...new Set(libs)].join('  ·  '))
 }else if(i===1){
   card.innerHTML='<div style="flex:1"><strong>'+t('工作区','Workspace')+'</strong><br><small>'+t('私有项目','Private project')+'</small></div>';
   const b=btn(t('保存','Save'),()=>b.textContent='✓ '+t('已保存','Saved'));b.className='primary';
 }else if(i===2){
   for(const icon of ['bookmark','heart','layout-grid','globe']){
     const el=btn(icon,()=>{el.style.background='#ffd43b'});const image=new Image(24,24);image.alt=icon;image.src=embeddedIcons[icon];el.replaceChildren(image)
   }
 }else if(i===3){
   const track=document.createElement('div');track.style.cssText='width:100%;border-radius:32px;background:#eee;padding:6px';card.append(track);
   const dot=document.createElement('div');dot.style.cssText='height:38px;width:38px;border-radius:50%;background:#212121';track.append(dot);
   if(!reduce)dot.style.transition='transform 550ms cubic-bezier(.21,1.4,.28,1)';
   let side=false;btn(t('切换位置','Move'),()=>{side=!side;dot.style.transform='translateX('+(side?track.clientWidth-50:0)+'px)'})
 }else if(i===4){
   card.innerHTML='<div style="display:flex;width:100%;height:84px;gap:5px"><aside style="padding:10px;background:#ffda52;border-radius:9px;width:38%">A</aside><section style="padding:10px;background:#eee;border-radius:9px;flex:1">B</section></div><input aria-label="A / B" type="range" min="15" max="85" value="38">';
   card.lastChild.oninput=e=>card.querySelector('aside').style.width=e.target.value+'%'
 }else if(i===5){
   for(const x of ['01','02','03']){
     const b=btn('⠿ '+x,()=>card.prepend(b));b.draggable=true;b.ondragstart=e=>e.dataTransfer.setData('text/plain',x);b.ondragover=e=>e.preventDefault();
     b.ondrop=e=>{e.preventDefault();const el=[...card.children].find(el=>el.textContent==='⠿ '+e.dataTransfer.getData('text/plain'));if(el)card.insertBefore(el,b)}
   }
   card.append(Object.assign(document.createElement('small'),{textContent:t('拖动排序，点按置顶','Drag to reorder or tap to pin')}))
 }else{
   let n=0;card.innerHTML='<strong>A · 0</strong><strong>B · 0</strong>';btn('+ 1',()=>{n++;card.querySelectorAll('strong').forEach((el,k)=>el.textContent=(k?'B':'A')+' · '+n)})
 }
}
