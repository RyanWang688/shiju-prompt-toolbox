// Keep the guest stores intact. Account caches contain IDs only, never card text or news.
window.ShijuBookmarks=(()=>{
 function store(storage,owner,guest){
  const key='shiju-bookmarks-v1:'+owner;
  const read=()=>JSON.parse(storage.getItem(key)||'null');
  const write=s=>storage.setItem(key,JSON.stringify(s));
  const state=read()||{ids:[],pending:{},seq:0};
  function update(s,changes){
   const ids=new Set(s.ids);
   for(const [id,on] of changes){
    if(on)ids.add(id);else ids.delete(id);
    s.pending[id]={on,seq:++s.seq};
   }
   s.ids=[...ids];
   write(s);
  }
  // Only the first account on this browser inherits pre-login bookmarks.
  const claim='shiju-bookmark-import-owner';
  if(!storage.getItem(claim))storage.setItem(claim,owner);
  if(storage.getItem(claim)===owner){
   const previous=new Set(state.guest||[]);
   state.guest=guest;
   update(state,guest.filter(id=>!previous.has(id)).map(id=>[id,true]));
  }else if(!read())write(state);
  return {
   key,owner,ids:()=>new Set(read().ids),
   pending:()=>Object.keys(read().pending).length>0,
   edit:changes=>update(read(),changes),
   async sync(request){
    const sent=read().pending, additions=[],removals=[];
    for(const [id,op] of Object.entries(sent))(op.on?additions:removals).push(id);
    const remote=await request({owner_id:owner,additions,removals});
    if(!Array.isArray(remote))throw Error('Invalid response');
    const latest=read(),ids=new Set(remote);
    for(const [id,op] of Object.entries(latest.pending)){
     if(sent[id]?.seq===op.seq)delete latest.pending[id];
     else if(op.on)ids.add(id);else ids.delete(id);
    }
    latest.ids=[...ids];
    write(latest);
   }
  };
 }
 return {store};
})();
