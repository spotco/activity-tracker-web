// A tiny, deterministic pixel landscape. Keep it out of the calendar's focus order.
export function paint(canvas) {
  const ctx=canvas.getContext('2d');
  let seed=57;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  function box(x,y,w,h,c) {
    ctx.fillStyle=c;
    ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  const sky=ctx.createLinearGradient(0,0,0,62);
  ['#292451','#524293','#9061c2','#f892a9','#ffbd92'].forEach((c,i)=>sky.addColorStop(i/4,c));
  box(0,0,440,72,sky);
  for(let i=0;i<108;i++){
    let x=rand()*440, y=rand()*35;
    box(x,y,1,1,'#fff8dc'+(i%3?'88':'dd'));
    if(i%10===0){box(x-1,y,3,1,'#fffbdba6');box(x,y-1,1,3,'#fffbdba6')}
  }
  const glow=ctx.createRadialGradient(322,24,8,322,24,46);
  glow.addColorStop(0,'#ffe4ac66'); glow.addColorStop(1,'#ffd29900');
  box(260,0,120,64,glow);
  for(let y=-10;y<=10;y++){
    const w=Math.round(Math.sqrt(108-y*y));
    box(322-w,y+24,w*2+1,1,y<6?'#fff5cf':'#ffdfb8');
  }
  for(let i=0;i<21;i++){
    let x=rand()*440, y=rand()*22+19;
    const c=y<30?'#c681d1aa':'#ffc0c094';
    box(x,y,8+rand()*37,1,c);box(x+7,y-1,9+rand()*12,1,c);box(x-8,y+2,12,1,c);
  }
  function ridge(points,c,light){
    for(let i=1;i<points.length;i++){
      const [a,h]=points[i-1], [b,k]=points[i];
      for(let x=a;x<b;x++){
        const y=h+(x-a)*(k-h)/(b-a)+rand()*1.5;
        box(x,y,1,72,c);
        if(k>h && light)box(x,y,1,1+rand()*3,light);
      }
    }
  }
  ridge([[0,32],[140,41],[190,29],[210,39],[248,22],[269,37],[281,31],[313,48],[362,25],[416,46],[440,30]],'#59478d','#bd81bd');
  ridge([[0,36],[157,30],[194,43],[226,31],[263,49],[290,42],[313,52],[352,40],[389,32],[440,45]],'#403472','#805a9b');
  box(0,53,440,19,'#8768bc');
  for(let i=0;i<120;i++)box(220+rand()*150,53+rand()*19,rand()*16,1,'#554998');
  for(let i=0;i<32;i++)box(309+rand()*19,53+rand()*19,rand()*12,1,'#ffc6ab');
  function pine(x,y,h,c){
    box(x,y-h,1,h,c);
    for(let j=2;j<h-1;j++){
      let w=Math.floor(j*.22*(.65+(j%5)/9)+rand());
      box(x-w,y-h+j,2*w+1,1,c);
    }
  }
  for(let i=0;i<135;i++){
    const x=Math.round(rand()*440);
    const h=55+Math.min(25,(x-315)*.21);
    if(x<282) pine(x,56,rand()*9+(282-x)*.1,'#2c2756');
    if(x>361) pine(x,55,rand()*13+(x-361)*.11,'#2d2258');
  }
  ridge([[0,36],[213,42],[259,52],[287,60],[318,74],[344,66],[370,54],[409,51],[440,38]],'#231d43');
  const ink='#151329';
  ridge([[0,50],[192,50],[237,57],[280,68],[295,75],[337,76],[358,63],[378,59],[408,60],[440,48]],ink);
  for(const [x,y,h] of [[219,63,40],[232,65,27],[243,66,19],[252,66,11],[405,65,31],[416,63,45],[432,62,56],[443,57,36]])pine(x,y,h,ink);
  // The little traveler and a windswept scarf.
  const sprite=['    kk  kk','   kkkkkkk','   kkkkkkk','   kykkkyk','   kkkkkkk','   rrrrrrr   rrr','    krrkkkkrr   rr','   kkkkkkk','  kkkkkkkkk','  kkakkkkak','    kkkkk','   kkk kkk'];
  sprite.forEach((row,y)=>[...row].forEach((ch,x)=>{
    if(ch!==' ')box(379+x,48+y,1,1,({k:ink,r:'#ff796f',y:'#ffe3a1',a:'#674882'})[ch]);
  }));
}
