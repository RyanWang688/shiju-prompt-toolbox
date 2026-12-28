const labels=[t('点按不同位置','Tap anywhere'),t('按住再松开','Press and hold'),t('提醒','Alerts'),t('保存','Save'),t('收录','Save item'),t('验证','Verify')];
const button=document.createElement('button');
button.className='primary';button.style.cssText='position:relative;overflow:hidden;min-width:154px;height:50px;font-size:16px;touch-action:manipulation';
button.textContent=labels[i];area.append(button);caption.textContent=t('试着操作上方控件','Try the control above');
const animate=(el,keys,duration=400)=>{if(!reduce)el.animate(keys,{duration,easing:'ease-out'})};
if(i===0){
 button.onpointerdown=e=>{
   const r=button.getBoundingClientRect(),dot=document.createElement('span');
   dot.style.cssText='position:absolute;background:#ffffff70;border-radius:50%;width:360px;height:360px;left:'+(e.clientX-r.left-180)+'px;top:'+(e.clientY-r.top-180)+'px';
   button.append(dot);animate(dot,[{transform:'scale(0)'},{transform:'scale(1)',opacity:0}]);setTimeout(()=>dot.remove(),400)
 }
}else if(i===1){
 button.style.background='#395bdd';
 function press(){button.style.background='#253c9e';if(!reduce)button.style.transform='scale(.96)'}
 function release(){button.style.background='#395bdd';button.style.transform='';animate(button,[{transform:'scale(.96)'},{transform:'scale(1.025)'},{transform:'scale(1)'}],240)}
 button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);press()};button.onlostpointercapture=release;
 button.onkeydown=press;button.onkeyup=release;
}else if(i===2){
 button.setAttribute('role','switch');button.setAttribute('aria-checked','false');button.textContent+=' · OFF';
 button.onclick=()=>{const on=button.getAttribute('aria-checked')!=='true';button.setAttribute('aria-checked',String(on));button.textContent=labels[i]+(on?' · ON':' · OFF');button.style.background=on?'#175c42':'#151515';
 let ok=false;try{ok=navigator.vibrate?.(15)}catch{}
 caption.textContent=ok?t('已请求 15 ms 轻震','15 ms vibration requested'):t('此环境仅显示开关状态，不支持震动','Visual only · vibration unavailable');button.disabled=true;setTimeout(()=>button.disabled=false,400)}
}else if(i===3){
 button.onclick=()=>{button.disabled=true;button.innerHTML='<svg width="28" height="25" viewBox="0 0 28 25"><path d="M3 13l7 7L25 4" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-dasharray="40"/></svg>';
 animate(button.querySelector('path'),[{strokeDashoffset:40},{strokeDashoffset:0}],240);animate(button.firstChild,[{transform:'scale(.8)'},{transform:'scale(1.18)'},{transform:'scale(1)'}],350);
 setTimeout(()=>{button.textContent=labels[i];button.disabled=false},950)}
}else if(i===4){
 button.innerHTML+=' <span style="display:inline-block;height:23px;line-height:23px;overflow:hidden;vertical-align:bottom;font-variant-numeric:tabular-nums"><b style="display:block">20<br>21</b></span>';
 button.onclick=()=>{const digits=button.querySelector('b');digits.style.transform='translateY(-23px)';animate(digits,[{transform:'translateY(0)'},{transform:'translateY(-23px)'}],300);button.disabled=true}
}else{
 const form=document.createElement('section');form.className='panel';form.style.width='min(280px,92%)';
 form.innerHTML='<label>'+t('验证码','Code')+'<input value="4839" maxlength="4" style="display:block;width:100%;border:2px solid #bbb;border-radius:8px;font:22px monospace;letter-spacing:8px;padding:10px;margin:8px 0"></label><p role="status"></p>';
 const field=form.querySelector('input');form.append(button);area.append(form);caption.textContent=t('正确码为 1234，先试试错误码','Correct code 1234 · try the preset first');
 field.onkeydown=e=>{if(e.key==='Enter')button.click()};button.onclick=e=>{e.preventDefault();let ok=field.value==='1234';field.style.borderColor=ok?'green':'#cc3040';form.querySelector('p').textContent=ok?'✓':t('验证码错误，请重试','Invalid code. Try again.');if(!ok)animate(field,[0,-6,6,-5,5,0].map(x=>({transform:'translateX('+x+'px)'})),300)}
}
again.textContent=t('重置','Reset');
