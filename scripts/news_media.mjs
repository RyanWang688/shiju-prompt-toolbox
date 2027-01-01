// Only inspect the publisher's HTML for explicit player embeds. Never download videos.
const trusted=new Set(['www.ithome.com','www.qbitai.com','www.microsoft.com','blog.google','blogs.nvidia.com','developer.nvidia.com','openai.com','deepmind.google','huggingface.co','www.therobotreport.com','blog.cloudflare.com','github.blog']);
export function players(html){
 const clips=[];
 for(const iframe of html.match(/<iframe\b[^>]*>/gi)||[]){
  const match=iframe.match(/\b(?:data-)?src\s*=\s*["']([^"']+)/i);
  if(!match)continue;
  try{
   const u=new URL(match[1].replaceAll('&amp;','&'),'https://example.invalid');
   if(u.protocol!=='https:')continue;
   const yt=u.pathname.match(/^\/embed\/([\w-]{11})\/?$/)?.[1];
   const bv=u.searchParams.get('bvid');
   if(/^(?:www\.)?youtube(?:-nocookie)?\.com$/.test(u.hostname)&&yt)
    clips.push({site:'youtube',id:yt});
   if(u.hostname==='player.bilibili.com'&&/^BV[A-Za-z0-9]{10}$/.test(bv))
    clips.push({site:'bilibili',id:bv});
  }catch{}
 }
 return [...new Map(clips.map(c=>[c.id,c])).values()].slice(0,3);
}
export async function discover(item){
 const url=new URL(item.url);
 if(url.protocol!=='https:'||!trusted.has(url.hostname)||url.port)return;
 try{
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))return;
  const clips=players((await r.text()).slice(0,2000000));
  if(clips.length)item.clips=clips;
 }catch{/* A missing preview never blocks the article. */}
}
