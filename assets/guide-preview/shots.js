caption.textContent='MOTION / 0'+(i+1);
movie(640,260,i===3?8:5,(c,w,h,u)=>{
 const clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>1-(1-clamp(x))**3;
 const spring=x=>1-Math.exp(-6*clamp(x))*Math.cos(10*clamp(x));
 const ink='#eceff6',accent='#cfff58',soft='#9daac3';
 function box(x,y,w,h,r,col){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
 function txt(str,x,y,size,col=ink){c.font='650 '+size+'px system-ui';c.fillStyle=col;c.fillText(str,x,y)}
 box(0,0,w,h,0,'#10141d');
 for(let x=0;x<w;x+=20)for(let y=0;y<h;y+=20)box(x,y,1.5,1.5,1,'#272d39');
 if(i===0){
   const v=ease((u-1.65)/.8);
   for(let n=-4;n<=4;n++){
     const a=(n+4*(1-spring(u/1.6)))*.36;
     c.save();c.translate(320+230*Math.sin(a)-(n?0:173*v),150+210*(1-Math.cos(a)));
     if(n){c.globalAlpha=1-v;c.filter='blur('+6*v+'px)'}
     txt(String(5-n),-20,0,65,n?soft:accent);c.restore()
   }
   c.globalAlpha=ease((u-2.1)/.8);txt(t('种新可能',' new ideas'),173+22*(1-c.globalAlpha),150,65);return;
 }
 if(i===1){
   const v=ease((u-.7)/2.1),done=u>3.2;
   c.translate(320,130);c.scale(2.55-1.55*v,2.55-1.55*v);c.translate(-320,-154+24*v);
   for(let j=0;j<4;j++){
     const y=22+j*56;box(100,y,440,48,9,'#222b39');txt('0'+(j+1),117,y+31,16,soft);
     txt(['Research','Design','Build','Review'][j],169,y+31,17);box(281,y+20,118,7,4,'#424c60');
     box(281,y+20,118*(j===2?.58+.42*ease((u-2.5)/.7):[1,1,0,.18][j]),7,4,accent);
     txt(j<2||j===2&&done?'✓ Done':j===2?'Running':'Queued',430,y+31,16,j===2?accent:soft)
   }return
 }
 if(i===2){
   const v=spring((u-1.35)/1.2),s=1-.24*ease((u-.8)/.5)+1.55*v,shift=ease((u-2.55)/.9);
   c.save();c.translate(320-156*shift,130);c.scale(s,s);c.rotate(-.16);
   box(-47,-32,94,64,14,accent);box(-29,-10,58,5,2,'#151a21');box(-29,3,34,5,2,'#151a21');c.restore();
   c.globalAlpha=1-clamp((u-1.4)*3);
   for(const x of [-1,1])for(const y of [-1,1]){c.save();c.translate(320,130);c.scale(x,y);box(63,60,18,2,0,ink);box(80,42,2,20,0,ink);c.restore()}
   c.globalAlpha=shift;txt('01 / FOCUS',340,105,16,accent);txt(t('捕捉关键瞬间','In focus.'),340,157,38);return
 }
 const points=[[200,78],[440,78],[440,182],[200,182],[320,130]];
 function at(time){let j=Math.floor(clamp(time/6)*4),q=points[j],v=ease((time-j*1.5)/.64);return q.map((x,n)=>x*v+(points[j-1]||points[4])[n]*(1-v))}
 let [x,y]=at(u-.28),[cx,cy]=at(u),z=1+1.12*(ease((u-.3)/.7)-ease((u-6.2)/1.1));
 c.translate(320,130);c.scale(z,z);c.translate(-x,-y);
 points.slice(0,4).forEach(([x,y],j)=>{const on=u>j*1.5+.93;box(x-111,y-46,222,92,9,on?'#34442c':'#293344');txt(['Inbox','Library','Studio','Release'][j],x-91,y-13,15);txt(on?'✓  Ready':'○  Open',x-91,y+20,16,on?accent:soft)});
 c.translate(cx,cy);c.fillStyle=ink;c.fill(new Path2D('M0 0L6 26L12 17L24 15Z'))
});
