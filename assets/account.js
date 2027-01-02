// Separate PKCE login from the anonymous session used by likes.
window.startBookmarkAccount=function({$,tr,client,guest,display,notify,reads}){
 const storageKey='shiju-bookmark-auth',ownerKey='shiju-bookmark-current';
 const modal=$('accountDialog'),button=$('accountBtn'),form=$('accountLogin');
 const url=new URL(location.href),code=url.searchParams.get('code');
 const expired=new URLSearchParams(url.hash.slice(1)).has('error_code');
 let db,account,email='',status='',timer,busy=false,connecting;
 const stored=k=>{try{return localStorage.getItem(k)}catch{return null}};
 function paint(){
  button.dataset.state=account?(status==='已同步'?'ready':'pending'):'guest';
  button.title=tr(account?'管理收藏同步':'登录并同步收藏');
  button.setAttribute('aria-label',button.title);
  form.hidden=!!account;
  $('accountUser').hidden=!account;
  $('accountEmail').textContent=email;
  $('accountStatus').textContent=tr(status);
  $('accountSend').disabled=busy;
  $('accountLogout').disabled=busy;
 }
 function message(text){status=text;paint()}
 function queue(){
  clearTimeout(timer);
  message('已保存在本机，等待同步');
  timer=setTimeout(sync,250);
 }
 async function sync(){
  const target=account;
  if(!target||!navigator.onLine||!db){
   if(target)message('暂时离线，联网后自动同步');
   return;
  }
  if(target.running){target.again=true;return}
  target.again=false;
  target.running=true;
  const run=async()=>{
   if(target!==account)return;
   const request=name=>async args=>{
    const {data,error}=await db.rpc(name,args).abortSignal(AbortSignal.timeout(15000));
    if(error)throw error;
    return data;
   };
   const [favorites,progress]=await Promise.allSettled([
    target.sync(request('sync_shiju_bookmarks')),
    reads.syncReads(target.owner,request('sync_shiju_news_reads'))
   ]);
   if(account!==target)return;
   if(favorites.status==='fulfilled')display(target.ids());
   if(favorites.status==='rejected'||progress.status==='rejected')throw Error('Sync failed');
   if(progress.value)target.again=true;
  };
  try{
   if(navigator.locks)await navigator.locks.request(target.key,run);else await run();
   if(account!==target)return;
   if(target.pending()||target.again)queue();else message('已同步');
  }catch{
   if(target===account)message('同步未完成，已保留本机更改，稍后自动重试');
  }finally{target.running=false}
 }
 function session(user){
  if(!user?.email||user.is_anonymous){
   if(account){clearTimeout(timer);account=null;email='';localStorage.removeItem(ownerKey);reads.setReader(null);display(null);message('')}
   return;
  }
  email=user.email;
  if(account?.owner!==user.id){
   account=window.ShijuBookmarks.store(localStorage,user.id,guest());
   localStorage.setItem(ownerKey,user.id);
   reads.setReader(user.id,queue);
   display(account.ids());
   message('正在同步…');
  }
  paint();
  sync();
 }
 function connect(){
  if(db)return Promise.resolve(db);
  return connecting??=client(storageKey).then(c=>{
   db=c;
   c.auth.onAuthStateChange((event,s)=>{
    if(event==='SIGNED_OUT'||event==='SIGNED_IN'||event==='TOKEN_REFRESHED')
     setTimeout(()=>session(s?.user),0);
   });
   return c;
  }).finally(()=>{connecting=null});
 }
 async function restore(){
  try{
   const c=await connect();
   const {data,error}=code&&!codeHandled?await exchange(c):await c.auth.getSession();
   if(error)throw error;
   session(data.session?.user);
   if(code&&account&&!modal.open)modal.showModal();
  }catch{
   message(code?'链接无效或已过期，请在申请链接的浏览器中重新登录。':'连接失败，请联网后重试。');
   if(code&&!modal.open)modal.showModal();
  }
 }
 let codeHandled=false;
 function exchange(c){codeHandled=true;return c.auth.exchangeCodeForSession(code)}
 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  busy=true;
  message('正在发送…');
  try{
   const c=await connect();
   const {error}=await c.auth.signInWithOtp({email:$('loginEmail').value.trim(),
    options:{emailRedirectTo:'https://ryanwang688.github.io/shiju-prompt-toolbox/'}});
   if(error)throw error;
   message('请查看邮箱，在这台设备的同一浏览器打开登录链接。');
  }catch(e){
   message(e.status===429?'发送过于频繁，请稍后再试。':'发送失败，请检查网络和邮箱。目前仅支持项目团队邮箱。');
  }finally{busy=false;paint()}
 };
 $('accountRefresh').onclick=async()=>{
  message('正在同步…');
  if(!db)await restore();else await sync();
 };
 $('accountLogout').onclick=async()=>{
  busy=true;paint();
  try{
   const c=await connect();
   const {error}=await c.auth.signOut({scope:'local'});
   if(error)throw error;
   session(null);
   $('loginEmail').value='';
   message('已退出，当前显示此浏览器的本地收藏。');
  }catch{message('退出失败，请检查网络后重试。')}
  finally{busy=false;paint()}
 };
 button.onclick=()=>{paint();modal.showModal();if(account)sync()};
 modal.onclick=e=>{if(e.target===modal&&e.clientX!==0){
  const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
 }};
 function resume(){if(account&&!db)restore();else if(account)sync()}
 window.addEventListener('focus',resume);
 window.addEventListener('online',resume);
 window.addEventListener('offline',()=>{if(account)message('暂时离线，联网后自动同步')});
 window.addEventListener('storage',e=>{
  if(e.key===storageKey&&!e.newValue)session(null);
  else if(e.key===storageKey&&e.newValue)restore();
  if(account&&e.key===account.key)display(account.ids());
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()});
 setInterval(()=>{if(!document.hidden&&navigator.onLine)resume()},60000);
 if(code||expired){
  url.searchParams.delete('code');
  if(expired)url.hash='';
  history.replaceState(history.state,'',url);
 }
 if(expired){message('链接无效或已过期，请在申请链接的浏览器中重新登录。');modal.showModal()}
 const last=stored(ownerKey);
 if(last&&stored(storageKey)&&!code){
  try{account=window.ShijuBookmarks.store(localStorage,last,guest());reads.setReader(last,queue);display(account.ids());message('正在同步…')}catch{notify(tr('本地存储不可用，请检查浏览器设置。'))}
 }
 if(code||stored(storageKey))restore();
 paint();
 return {paint,edit(changes){
  if(!account)return false;
  account.edit(changes);
  queue();
  return true;
 }};
};
