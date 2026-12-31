// The cut-open street of "How it reaches and leaves your home", drawn by our own code as flat SVG (no 3D library, no
// picture files). Fetched only when the street is opened (street-page.js). Words: street-words.js.
// drawStreet() gives three drawings of the same size to lay over each other: the street with its lit path, the small
// dashes that travel along the path (.flow, the only thing that moves), and the numbers.
// World: x right, y up, z away from the viewer, in metres. The front of the picture is the cut, at z = 0.
export const COLORS = { water:'#0b76c9', dirty:'#8a4b1f', rain:'#0a9396', power:'#e09a00', gas:'#e2571e', lights:'#c99700', trash:'#3f8f3a', net:'#7447c8', fire:'#d6001c', bus:'#1c3f94', names:'#c2257c', shelter:'#4a5d6e' };
const mix=(a,b,t)=>{const h=c=>(c=c.length<5?'#'+[...c.slice(1)].map(x=>x+x).join(''):c,[1,3,5]).map(i=>parseInt(c.slice(i,i+2),16)),A=h(a),B=h(b);return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')};
const dark=(c,t)=>mix(c,'#1d2433',t), light=(c,t)=>mix(c,'#ffffff',t);
let uid=0;

export function drawStreet({w=1040,h=836,s=40,cx=null,ground=null,service=null,label='',H=15,D=26}={}){
  const id='s'+(++uid), f=s*D, X0=cx??w/2+.5*s, GY=ground??h-6.1*s, hy=GY-s*H;
  const P=(x,y,z)=>{const k=f/(z+D);return[X0+x*k,hy+(H-y)*k]}, K=z=>f/(z+D);
  const gy=z=>z>16?-(z-16)*.045:0;
  const o=[], moves=[], pins=[], n=v=>Math.round(v*10)/10, pt=a=>a.map(p=>n(p[0])+','+n(p[1])).join(' ');
  const poly=(pts,fill,x='')=>o.push(`<polygon points="${pt(pts)}" fill="${fill}" ${x}/>`);
  const w3=(pts,fill,x)=>poly(pts.map(p=>P(...p)),fill,x);
  const line=(pts,c,wd,x='')=>o.push(`<polyline points="${pt(pts.map(p=>P(...p)))}" fill="none" stroke="${c}" stroke-width="${n(wd)}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`);
  // A small flat drawing (units: centimetres, up is minus) standing at a place in the world.
  const at=(x,y,z,art,flip=1)=>{const[p,q]=P(x,y,z),k=K(z)/100;o.push(`<g transform="translate(${n(p)} ${n(q)}) scale(${(k*flip).toFixed(4)} ${k.toFixed(4)})">${art}</g>`)};
  const S=v=>service===v;
  let seed=11;const R=()=>(seed=(seed*16807)%2147483647)/2147483647, pick=a=>a[Math.floor(R()*a.length)];

  o.push(`<defs>
  <linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0ee"/><stop offset="1" stop-color="#fdf3dc"/></linearGradient>
  <linearGradient id="${id}sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5db7d2"/><stop offset="1" stop-color="#1c93b8"/></linearGradient>
  <linearGradient id="${id}hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f9a55"/><stop offset="1" stop-color="#8dba6c"/></linearGradient>
  <linearGradient id="${id}land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc57a"/><stop offset="1" stop-color="#84b364"/></linearGradient>
  <linearGradient id="${id}soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b87a4b"/><stop offset=".45" stop-color="#9a6039"/><stop offset="1" stop-color="#6f4229"/></linearGradient>
  <linearGradient id="${id}road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#878c93"/><stop offset="1" stop-color="#5e646c"/></linearGradient>
  <linearGradient id="${id}room" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset=".5" stop-color="#000" stop-opacity="0"/></linearGradient>
  <radialGradient id="${id}glow"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
  <clipPath id="${id}clip"><rect width="${w}" height="${h}"/></clipPath></defs>`);
  o.push(`<g clip-path="url(#${id}clip)"><g class="scene">`);

  // ---- sky, far hills, sea
  o.push(`<rect width="${w}" height="${h}" fill="url(#${id}sky)"/>`);
  const cloud=(x,y,r)=>y>r*1.4&&o.push(`<g fill="#fff" opacity=".8"><ellipse cx="${x}" cy="${y}" rx="${r*2.1}" ry="${r*.5}"/><circle cx="${x-r*.7}" cy="${y-r*.3}" r="${r*.62}"/><circle cx="${x+r*.25}" cy="${y-r*.55}" r="${r*.8}"/></g>`);
  cloud(X0+6*s,hy-2.3*s,s*.62);cloud(X0-1.6*s,hy-3.2*s,s*.42);cloud(X0+13*s,hy-3.1*s,s*.5);
  w3([[-900,13,900],[-300,40,900],[-60,70,900],[60,34,900],[210,58,900],[420,30,900],[900,80,900],[900,13,900]],'#a9cfd4');
  const sh=132;
  o.push(`<rect x="0" y="${n(hy)}" width="${w}" height="${n(P(0,gy(sh),sh)[1]-hy+2)}" fill="url(#${id}sea)"/>`);
  for(const[a,b,z]of[[-8,6,190],[14,30,240],[-2,9,300],[24,44,175],[40,52,280]])line([[a,gy(sh),z],[b,gy(sh),z]],'#fff',s*.03,'opacity=".5"');
  // ship and boats
  const ship=(x,z,c)=>at(x,gy(sh),z,`<path d="M-900 0L-1000-190H1000L860 0Z" fill="${c}"/><rect x="560" y="-520" width="230" height="330" fill="#fff"/><rect x="600" y="-480" width="150" height="50" fill="#345"/>${S('gas')?'<circle cx="-560" cy="-200" r="170" fill="#fff"/><circle cx="-160" cy="-200" r="170" fill="#fff"/><circle cx="240" cy="-200" r="170" fill="#fff"/>':'<rect x="-800" y="-330" width="380" height="140" fill="#e2571e"/><rect x="-410" y="-400" width="380" height="210" fill="#0b76c9"/><rect x="-20" y="-330" width="380" height="140" fill="#e8b11a"/>'}<path d="M-900 0L-925-50H890L860 0Z" fill="#a51d2d"/>`);
  ship(-9,205,'#27415c');
  const sail=(x,z)=>at(x,gy(sh),z,`<path d="M-260 0Q0 90 260 0L300-60H-300Z" fill="#c8452e"/><path d="M10-70V-620L280-110Z" fill="#fff"/><path d="M-10-70V-560L-210-110Z" fill="#ffe6b8"/>`);
  sail(9,170);sail(25,215);

  // ---- land, then the green hill with small houses and the drinking water place
  w3([[-900,gy(sh),sh],[900,gy(sh),sh],[60,0,0],[-60,0,0]],`url(#${id}land)`);
  w3([[-90,gy(sh),sh],[90,gy(sh),sh],[90,gy(124),125],[-90,gy(124),125]],'#f0dfb0');
  const hz=118, hill=[[-190,-4.5],[-190,40],[-130,54],[-96,47],[-74,58],[-56,46],[-44,33],[-34,24],[-26,13],[-20,4],[-15,-4.6]];
  const curve=(pts,z)=>{const q=pts.map(p=>P(p[0],p[1],z));let d=`M${n(q[0][0])} ${n(q[0][1])}`;for(let i=1;i<q.length-1;i++){const m=[(q[i][0]+q[i+1][0])/2,(q[i][1]+q[i+1][1])/2];d+=`Q${n(q[i][0])} ${n(q[i][1])} ${n(m[0])} ${n(m[1])}`}const e=q.at(-1);return d+`L${n(e[0])} ${n(e[1])}Z`};
  o.push(`<path d="${curve(hill.map(([x,y])=>[x*1.18-6,y*1.12]),135)}" fill="#7fb08a"/>`);
  o.push(`<path d="${curve(hill,hz)}" fill="url(#${id}hill)"/>`);
  o.push(`<path d="${curve([[-190,-4.5],[-190,30],[-120,38],[-84,30],[-62,34],[-50,22],[-40,10],[-34,-4.6]],hz-6)}" fill="#4d8a4a" opacity=".45"/>`);
  const HC=['#f3a6a0','#f7d774','#8fd0c0','#f2f2ea','#a9c6ee','#f0b27a','#c9a7dc'];
  for(let i=0;i<120;i++){const x=-22-R()*62,top=x>-30?13+(-26-x)*1:x>-44?22+(-34-x):40,y=-3+R()*Math.max(3,top*.62);if(x>-37&&x<-28&&y>9)continue;const c=pick(HC),a=1.5+R()*1.1,b=1.5+R()*.8;w3([[x,y,hz],[x+a,y,hz],[x+a,y+b,hz],[x,y+b,hz]],c);w3([[x-.2,y+b,hz],[x+a+.2,y+b,hz],[x+a-.2,y+b+.7,hz],[x+.2,y+b+.7,hz]],pick(['#c9543c','#b9c0c6','#d98a5b']));w3([[x+.5,y+.2,hz],[x+.95,y+.2,hz],[x+.95,y+1,hz],[x+.5,y+1,hz]],'#4b5766')}
  // drinking water plant and reservoir on the hill
  const WP=[-33,19];
  w3([[-39,17,hz],[-27,13.5,hz],[-26,15,hz],[-39,19,hz]],'#d9cfae');
  const tank=(x,y,z,r,ht,c,water)=>{const[a,b]=P(x,y,z),k=K(z);o.push(`<path d="M${n(a-r*k)} ${n(b-ht*k)}V${n(b)}A${n(r*k)} ${n(r*.36*k)} 0 0 0 ${n(a+r*k)} ${n(b)}V${n(b-ht*k)}Z" fill="${c}"/><path d="M${n(a+r*.35*k)} ${n(b-ht*k)}V${n(b+r*.33*k)}A${n(r*k)} ${n(r*.36*k)} 0 0 0 ${n(a+r*k)} ${n(b)}V${n(b-ht*k)}Z" fill="#1d2433" opacity=".13"/><ellipse cx="${n(a)}" cy="${n(b-ht*k)}" rx="${n(r*k)}" ry="${n(r*.36*k)}" fill="${light(c,.45)}"/>${water?`<ellipse cx="${n(a)}" cy="${n(b-ht*k)}" rx="${n(r*.84*k)}" ry="${n(r*.29*k)}" fill="${water}"/>`:''}`)};
  tank(-35.5,17.5,hz,3.1,3.6,'#eef3f5','#39a7df');tank(-29.5,15.6,hz,2.5,3.2,'#eef3f5','#39a7df');
  // sun and wind on the far right
  const mill=(x,y,z,m)=>at(x,y,z,`<g transform="scale(${m})"><path d="M-22 0L-9-1000H9L22 0Z" fill="#fff"/><g fill="#fff" transform="translate(0 -1000)"><path d="M0 0Q50-250 0-560Q-30-250 0 0"/><path d="M0 0Q50-250 0-560Q-30-250 0 0" transform="rotate(120)"/><path d="M0 0Q50-250 0-560Q-30-250 0 0" transform="rotate(240)"/><circle r="30" fill="#dfe6ea"/></g></g>`);
  o.push(`<path d="${curve([[34,-4.6],[42,2],[56,9],[74,8],[92,15],[130,12],[190,24],[190,-4.6]],126)}" fill="#7fb274"/>`);
  mill(52,7,126,1.5);mill(66,8,126,1.7);mill(82,11,126,1.5);
  if(S('power'))mill(30,-3,122,1.25);

  // ---- helpers for things standing on the ground
  const box=(x0,x1,y0,y1,z0,z1,c,top)=>{ // seen from above, from x = 0
    w3([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],top??light(c,.25));
    if(x1<0)w3([[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0]],dark(c,.12));
    if(x0>0)w3([[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],dark(c,.12));
    w3([[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]],c)};
  const shade=(x,z,r)=>{const[a,b]=P(x+.25,gy(z),z),k=K(z);o.push(`<ellipse cx="${n(a)}" cy="${n(b)}" rx="${n(r*k)}" ry="${n(r*.38*k)}" fill="#24303a" opacity=".2"/>`)};
  const palm=(x,z,m=1,fl=1)=>{shade(x,z,1.2*m);let g=`<g transform="scale(${m})"><path d="M-16 0Q10-300 60-600L82-596Q40-300 18 0Z" fill="#a9825a"/><path d="M4 0Q28-300 70-598L82-596Q40-300 18 0Z" fill="#7d5c3e"/>`;
    const fr=[[-250,-560],[-215,-700],[-90,-800],[110,-815],[270,-745],[350,-610],[320,-480],[-180,-450]];
    fr.forEach(([a,b],i)=>{const mx=(70+a)/2,my=Math.min(b,-600)-70;g+=`<path d="M70-600Q${mx} ${my} ${a} ${b}Q${mx} ${my+70} 70-600" fill="${i%2?'#3f9148':'#2f7a3c'}" stroke="${i%2?'#3f9148':'#2f7a3c'}" stroke-width="14" stroke-linejoin="round"/><path d="M70-600Q${mx} ${my+18} ${a} ${b}" stroke="#7cc06a" stroke-width="5" fill="none"/>`});
    at(x,gy(z),z,g+`<circle cx="56" cy="-580" r="17" fill="#c08a3e"/><circle cx="84" cy="-574" r="17" fill="#a8742f"/></g>`,fl)};
  const tree=(x,z,m=1,c='#3f8a43',fr=null)=>{shade(x,z,2*m);const b=[[0,-430,190],[-150,-350,140],[150,-350,150],[-70,-500,130],[90,-510,130]];
    at(x,gy(z),z,`<g transform="scale(${m})"><path d="M-22 0Q-12-160-60-300H60Q14-160 24 0Z" fill="#7d5c3e"/><g fill="${dark(c,.2)}">${b.map(([p,q,r])=>`<circle cx="${p+12}" cy="${q+22}" r="${r}"/>`).join('')}</g><g fill="${c}">${b.map(([p,q,r])=>`<circle cx="${p-8}" cy="${q-6}" r="${r*.92}"/>`).join('')}</g><g fill="${light(c,.22)}">${b.map(([p,q,r])=>`<circle cx="${p-r*.3}" cy="${q-r*.35}" r="${r*.42}"/>`).join('')}</g>${fr?`<g fill="${fr}">${[[-190,-330],[-90,-420],[0,-330],[60,-470],[150,-330],[-40,-560],[120,-560],[220,-390],[-140,-480],[60,-380]].map(([p,q])=>`<circle cx="${p}" cy="${q}" r="21"/>`).join('')}</g>`:''}</g>`)};
  const person=(x,z,shirt,skirt,y=0,extra='',m=1)=>{if(!y)shade(x,z,.4);at(x,gy(z)+y,z,`<g transform="scale(${m})"><path d="M-14-70L-17 0H-4L0-60L5 0H18L15-70Z" fill="#6b4326"/><path d="${skirt?'M-17-92L-30-28H30L17-92Z':'M-18-92L-19-26H-2L0-66L3-26H20L18-92Z'}" fill="${skirt||'#33415c'}"/><path d="M-20-140Q0-152 20-140L17-84H-17Z" fill="${shirt}"/><path d="M-20-138L-31-92M20-138L31-92" stroke="#6b4326" stroke-width="9" stroke-linecap="round"/><circle cy="-164" r="15" fill="#6b4326"/><path d="M-16-166A16 16 0 0 1 16-166Q0-176-16-166" fill="#1f1714"/>${extra}</g>`)};
  const basin='<path d="M-34-200H34L24-180H-24Z" fill="#e8b11a"/><g fill="#e2571e"><circle cx="-14" cy="-204" r="11"/><circle cx="6" cy="-207" r="12"/><circle cx="20" cy="-203" r="9"/></g>';
  const pail='<path d="M-15-202H15L11-181H-11Z" fill="#0b76c9"/><ellipse cy="-202" rx="15" ry="4" fill="#9ad8f5"/>';

  // A house along the street. side -1: left of the road, 1: right. Its long face, with doors and balcony, looks at the road.
  const RED='#d0492f', TIN='#a8b4bb';
  function house(side,z0,z1,{d=6,fl=2,c='#f5cf6b',roof=RED,trim='#fff',door='#2c6e8f',balc=true,flat=false,solar=false,front=false,X=4.8,sign=null}={}){
    const b=gy((z0+z1)/2),xa=side*X,xb=side*(X+d),ht=fl*3+.2,t=b+ht,l=Math.min(xa,xb),r=Math.max(xa,xb);
    w3([[xb,b-.02,z0+.6],[xb+3,b-.02,z0+1.6],[xb+3,b-.02,z1+1],[xb,b-.02,z1]],'#24303a','opacity=".13"');
    if(side<0)w3([[xa,b,z0],[xa+1.6,b,z0+.9],[xa+1.6,b,z1+.7],[xa,b,z1]],'#24303a','opacity=".16"');
    // wall that looks at the street
    const wall=side<0?c:dark(c,.13), q=(za,zb,ya,yb,col,x='')=>w3([[xa,b+ya,za],[xa,b+ya,zb],[xa,b+yb,zb],[xa,b+yb,za]],col,x);
    w3([[xa,b-.3,z0],[xa,b-.5,z1],[xa,t,z1],[xa,t,z0]],wall);q(z0,z1,-.1,.35,dark(c,.3));
    const nb=Math.max(2,Math.round((z1-z0)/2.4)),step=(z1-z0)/nb;
    for(let k=0;k<fl;k++)for(let i=nb-1;i>=0;i--){const zc=z0+step*(i+.5),y=k*3+.25,op=k===0||balc;
      q(zc-.66,zc+.66,y+(op?.0:.8),y+2.45,trim);q(zc-.5,zc+.5,y+(op?0:.92),y+2.3,k===0&&i%2===0?dark(door,.35):door);
      q(zc-.03,zc+.03,y+(op?0:.92),y+2.3,trim);for(let j=1;j<4;j++)q(zc-.5,zc+.5,y+.55*j+(op?0:.4),y+.55*j+.05+(op?0:.4),light(door,.25),'opacity=".8"')}
    if(sign)q(z0+.3,z0+Math.min(4.6,z1-z0-.4),2.62,3.2,sign);
    if(balc&&fl>1){const out=xa-side*1.05,y=3.1;
      w3([[xa,b,z0],[out,b,z0],[out,b,z1],[xa,b,z1]],'#24303a','opacity=".14"');
      w3([[out,b+y,z0],[out,b+y,z1],[xa,b+y,z1],[xa,b+y,z0]],light(c,.55));q(z0,z1,y-.2,y,trim);
      w3([[out,b+y-.2,z0],[out,b+y-.2,z1],[out,b+y,z1],[out,b+y,z0]],trim);w3([[out,b+y-.2,z0],[xa,b+y-.2,z0],[xa,b+y,z0],[out,b+y,z0]],light(trim,.1));
      for(let i=0;i<=nb;i++)line([[out,b,z0+step*i],[out,b+y,z0+step*i]],trim,K(z0+step*i)*.11);
      const bars=Math.round((z1-z0)*2.2);for(let i=0;i<=bars;i++){const z=z0+(z1-z0)*i/bars;line([[out,b+y,z],[out,b+y+.95,z]],trim,K(z)*.05)}
      line([[xa,b+y+.95,z0],[out,b+y+.95,z0],[out,b+y+.95,z1]],trim,K(z0)*.09)}
    // the end wall turned to us
    w3([[l,b-.1,z0],[r,b-.1,z0],[r,t,z0],[l,t,z0]],front?c:light(c,.12));
    if(front)for(let k=0;k<fl;k++)for(const m of[.27,.73]){const x=l+(r-l)*m,y=b+k*3+1;w3([[x-.6,y-.1,z0],[x+.6,y-.1,z0],[x+.6,y+1.45,z0],[x-.6,y+1.45,z0]],trim);w3([[x-.48,y,z0],[x+.48,y,z0],[x+.48,y+1.35,z0],[x-.48,y+1.35,z0]],door)}
    const e=.45,m=(l+r)/2,rise=d*.24;
    if(flat){w3([[l,t,z0],[r,t,z0],[r,t,z1],[l,t,z1]],'#e9e4d8');w3([[l+.25,t-.0,z0+.25],[r-.25,t,z0+.25],[r-.25,t,z1-.25],[l+.25,t,z1-.25]],'#cfc8b8');}
    else{const rf=(x0,x1,col)=>{w3([[x0,t-.12,z0-e],[x1,t+rise,z0-e],[x1,t+rise,z1+e],[x0,t-.12,z1+e]],col);for(let i=1;i<9;i++){const z=z0-e+(z1-z0+2*e)*i/9;line([[x0,t-.12,z],[x1,t+rise,z]],dark(col,.18),K(z)*.04,'opacity=".6"')}};
      w3([[l,t,z0],[r,t,z0],[m,t+rise-.1,z0]],light(c,.12));
      if(m<0){rf(l-e,m,dark(roof,.14));rf(r+e,m,light(roof,.08))}else{rf(r+e,m,dark(roof,.14));rf(l-e,m,light(roof,.08))}
      line([[l-e,t-.12,z0-e],[m,t+rise,z0-e],[r+e,t-.12,z0-e]],trim,K(z0)*.16);}
    if(solar){const y=u=>flat?t+.3+u*.5:t+rise*(1-u)+.1,x=u=>flat?m+(u-.5)*3:m+(side<0?1:-1)*(d/2)*u;for(let i=0;i<3;i++){const za=z0+.8+i*1.5,zb=za+1.3;w3([[x(.2),y(.2),za],[x(.8),y(.8),za],[x(.8),y(.8),zb],[x(.2),y(.2),zb]],'#1d3f73','stroke="#bcd4ee" stroke-width="'+n(K(za)*.05)+'"')}}
  }
  const filler=(x,z,c,r)=>{const b=gy(z),a=4.2+R()*1.6,t=b+2.7,dz=5,sg=x<0?1:-1;w3([[x,b,z],[x+a,b,z],[x+a,t,z],[x,t,z]],light(c,.1));const xs=x<0?x+a:x;w3([[xs,b,z],[xs,b,z+dz],[xs,t,z+dz],[xs,t,z]],dark(c,.1));
    w3([[x+a*.2,b,z],[x+a*.42,b,z],[x+a*.42,b+2,z],[x+a*.2,b+2,z]],'#3c6478');w3([[x+a*.6,b+.9,z],[x+a*.82,b+.9,z],[x+a*.82,b+1.9,z],[x+a*.6,b+1.9,z]],'#3c6478');
    const m=x+a/2,e=.35,L=[[x-e,t-.1,z-e],[m,t+1.1,z-e],[m,t+1.1,z+dz],[x-e,t-.1,z+dz]],Q=[[x+a+e,t-.1,z-e],[m,t+1.1,z-e],[m,t+1.1,z+dz],[x+a+e,t-.1,z+dz]];w3([[x,t,z],[x+a,t,z],[m,t+1,z]],light(c,.1));w3(sg>0?L:Q,dark(r,.13));w3(sg>0?Q:L,light(r,.1))};

  // ---- the shore: gas store and small port (left), treatment plant (right), station and railway
  const port=()=>{const z=121,y=gy(z);box(-17.5,-5,y,y+.7,z,z+16,'#c9c6bd');for(const x of[-15,-10.6]){const[a,b]=P(x,y+2.6,z),k=K(z);o.push(`<circle cx="${n(a)}" cy="${n(b)}" r="${n(2*k)}" fill="#fdfdfb"/><path d="M${n(a)} ${n(b-2*k)}A${n(2*k)} ${n(2*k)} 0 0 1 ${n(a)} ${n(b+2*k)}A${n(3*k)} ${n(3*k)} 0 0 0 ${n(a)} ${n(b-2*k)}" fill="#1d2433" opacity=".14"/><path d="M${n(a-2*k)} ${n(b)}H${n(a+2*k)}" stroke="${COLORS.gas}" stroke-width="${n(.45*k)}"/>`)}};
  port();
  const plant=()=>{const z=58,b=gy(z),yd=[[6,gy(z),z],[24,gy(z),z],[26,gy(80),80],[6,gy(80),80]];w3(yd,'#a9d089');w3(yd,'none',`stroke="#fff" stroke-width="${n(K(z)*.16)}"`);
    box(8,13.5,gy(76),gy(76)+2.8,74,78,'#fbf3df','#d0492f');box(15.5,23,gy(76),gy(76)+.9,74,78,'#e6e3d8','#5b9a86');
    tank(9.6,gy(66),66,2.7,1,'#e6e3d8','#8a6b45');tank(15.4,gy(66),66,2.7,1,'#e6e3d8','#5b9a86');tank(21.1,gy(66),66,2.5,1,'#e6e3d8','#3fb0dc')};
  // railway across, with the station at the end of the street
  const rz=86,ry=gy(rz);w3([[-120,ry,rz-1],[120,ry,rz-1],[120,ry,rz+3.4],[-120,ry,rz+3.4]],'#c8bfae');line([[-120,ry+.1,rz],[120,ry+.1,rz]],'#6b7079',K(rz)*.16);line([[-120,ry+.1,rz+1.6],[120,ry+.1,rz+1.6]],'#6b7079',K(rz)*.16);
  const train=(x,k)=>{for(let i=0;i<k;i++){const a=x+i*12.4;box(a,a+12,ry+.3,ry+3.6,rz,rz+2.4,'#ffffff','#e9eef1');w3([[a,ry+.9,rz],[a+12,ry+.9,rz],[a+12,ry+1.4,rz],[a,ry+1.4,rz]],'#d6001c');w3([[a+.8,ry+1.9,rz],[a+11.2,ry+1.9,rz],[a+11.2,ry+2.9,rz],[a+.8,ry+2.9,rz]],'#26364a')}};
  train(8,3);
  const station=()=>{const a=-7.5,b=3.5,z=79,y=gy(z);box(a,b,y,y+3.4,z,z+5,'#fbf3df');for(let i=0;i<5;i++)w3([[a+.6+i*2.1,y,z],[a+2+i*2.1,y,z],[a+2+i*2.1,y+2.6,z],[a+.6+i*2.1,y+2.6,z]],'#4f7f99');
    w3([[a-1,y+3.3,z-1],[b+1,y+3.3,z-1],[b-2,y+6,z+2.5],[a+2,y+6,z+2.5]],'#d0492f');w3([[-3.6,y+3.3,z-1.1],[-.4,y+3.3,z-1.1],[-2,y+5.9,z-1.1]],'#f7efe0');w3([[-2.9,y+3.6,z-1.2],[-1.1,y+3.6,z-1.2],[-2,y+5.1,z-1.2]],'#4f7f99')};
  // sorting place and safe place for the rest
  const sort=()=>{const z=58,yd=[[26,gy(z),z],[37,gy(z),z],[40,gy(80),80],[28,gy(80),80]];w3(yd,'#c3cf9a');w3([[31,gy(74),74],[39,gy(74),74],[37.5,gy(77)+2.8,77],[33,gy(77)+2.8,77]],'#7fb05c');const y=gy(66);box(27,32.5,y,y+2.8,66,71,'#eef3ea','#3f8f3a');for(let i=0;i<3;i++)box(27+i*1.9,28.4+i*1.9,y,y+1.2,63.6,64.8,['#0b76c9','#e8b11a','#c9543c'][i])};

  // ---- road and sidewalks
  const strip=(a,b,c,z0=0,z1=79,y=0)=>{const pts=[];for(const z of[z0,16,z1])if(z>=z0)pts.push([a,gy(z)+y,z]);const back=[];for(const z of[z1,16,z0])if(z>=z0)back.push([b,gy(z)+y,z]);w3([...pts,...back],c)};
  strip(-4.8,4.8,'#dccfb4');strip(-3.2,3.2,`url(#${id}road)`);strip(-3.35,-3.15,'#f4ecd8');strip(3.15,3.35,'#f4ecd8');
  for(let z=1;z<76;z+=5)w3([[-.08,gy(z),z],[.08,gy(z),z],[.08,gy(z+2.4),z+2.4],[-.08,gy(z+2.4),z+2.4]],'#fff','opacity=".85"');
  for(let i=0;i<7;i++)w3([[-2.8+i*.85,0,10.2],[-2.3+i*.85,0,10.2],[-2.3+i*.85,0,12.6],[-2.8+i*.85,0,12.6]],'#fff','opacity=".92"');
  for(const z of[3,19,38])w3([[-3.1,gy(z)+.01,z],[-2.5,gy(z)+.01,z],[-2.5,gy(z+1.4)+.01,z+1.4],[-3.1,gy(z+1.4)+.01,z+1.4]],'#333b44');
  for(const z of[5.2,24]){const[a,b]=P(.5,gy(z)+.01,z),k=K(z);o.push(`<ellipse cx="${n(a)}" cy="${n(b)}" rx="${n(.45*k)}" ry="${n(.17*k)}" fill="#3b424b" stroke="#a8aeb5" stroke-width="${n(.05*k)}"/>`)}
  station();sort();plant();

  // ---- everything along the street, from far to near
  const items=[]; const add=(z,fn)=>items.push([z,fn]);
  const PC=['#f5cf6b','#f19a8a','#8fd0c0','#f7efe0','#a7c5ea','#f2b27c','#d7b2dd','#bfe0a4'];
  for(let z=66;z>=13;z-=7.5)for(const sg of[-1,1])for(let c=0;c<5;c++){const x=sg<0?-19-c*7.4-R()*1.5:13.4+c*7.4+R()*1.5;const zz=z+R()*2;if(sg>0&&zz>36)continue;if(sg>0&&zz<27&&x<24)continue;if(R()<.24){const k=R();add(zz,()=>k<.35?palm(x+2,zz,.8+k):tree(x+2,zz,.75+k*.3,pick(['#3f8a43','#4c9a48','#5da04b'])))}else{const co=pick(PC),r=pick([RED,TIN,'#c7663f',TIN]);add(zz,()=>filler(x,zz,co,r))}}
  add(52,()=>house(-1,52,62,{fl:1,c:'#f7efe0',balc:false,door:'#3c6478'}));add(41,()=>house(-1,41,50,{c:'#8fd0c0',door:'#c9543c'}));
  add(30,()=>house(-1,30,38.5,S('fire')?{c:'#f6e7dc',door:'#d6001c',balc:false,fl:1,sign:'#d6001c'}:{c:'#f7efe0',door:'#2c6e8f',roof:TIN,solar:true}));
  add(20,()=>house(-1,20,28,{c:'#f19a8a',door:'#2d6a5c',solar:true}));
  add(10,()=>house(-1,10,18,S('gas')?{c:'#f5cf6b',fl:1,door:'#e2571e',balc:false,sign:'#e2571e',front:true}:{c:'#f5cf6b',door:'#2c6e8f',front:true}));
  add(38,()=>house(1,38,45,{fl:1,c:'#f2b27c',balc:false,roof:TIN,door:'#2d6a5c'}));add(29,()=>house(1,29,37,{fl:1,c:'#bfe0a4',balc:false,roof:TIN,door:'#7a3b2e',solar:true}));
  // the school, a place used every day, that is also the storm shelter
  add(13,()=>{house(1,13,26,{d:9,fl:1,c:'#f7efe0',flat:true,balc:false,door:'#1c6aa8',trim:'#1c6aa8',solar:true,front:true});const y=3.2;w3([[7,y,13],[11.6,y,13],[11.6,y+.85,13],[7,y+.85,13]],'#1c6aa8');at(9.3,y+.18,13,`<text text-anchor="middle" font-family="Archivo,Arial" font-weight="700" font-size="62" fill="#fff">LEKÒL</text>`)});
  for(const[z,sd]of[[46,-1],[33,1],[19,-1]])add(z,()=>palm(sd*4.05,z,.78,sd));
  // poles and wires
  const poles=[2.2,17,33,50,68];
  const pole=z=>{const y=gy(z),x=4.05;line([[x,y,z],[x,y+7.2,z]],'#7a5a3f',K(z)*.17);line([[x-.8,y+6.8,z],[x+.8,y+6.8,z]],'#7a5a3f',K(z)*.12);if(z<20)box(x+.1,x+.55,y+5.2,y+6,z,z+.2,'#c4ccd2')};
  const wire=(a,b)=>{const p=P(...a),q=P(...b);o.push(`<path d="M${n(p[0])} ${n(p[1])}Q${n((p[0]+q[0])/2)} ${n((p[1]+q[1])/2+Math.abs(p[1]-q[1])*.1+s*.16)} ${n(q[0])} ${n(q[1])}" fill="none" stroke="#3a4048" stroke-width="${n(Math.max(.7,s*.03))}"/>`)};
  poles.forEach((z,i)=>add(z,()=>{pole(z);if(i<poles.length-1)for(const x of[3.3,4.8])wire([x,gy(z)+6.85,z],[x,gy(poles[i+1])+6.85,poles[i+1]])}));
  // solar street lights
  const lamp=z=>{const y=gy(z),x=-3.75;line([[x,y,z],[x,y+5.2,z],[x+1.3,y+5.4,z]],'#4a545e',K(z)*.11);w3([[x+.7,y+5.2,z],[x+1.7,y+5.35,z],[x+1.7,y+5.5,z],[x+.7,y+5.38,z]],'#f8f8f2');w3([[x-.75,y+5.55,z],[x+.55,y+5.75,z],[x+.55,y+6.2,z+1],[x-.75,y+6,z+1]],'#1d3f73',`stroke="#c9dcf0" stroke-width="${n(K(z)*.05)}"`)};
  for(const z of[12,28,44,60])add(z,()=>lamp(z));

  // vehicles: seen from the front (coming, left lane) or from behind (going, right lane)
  const veh=(x,z,{len=6,wd=2.1,ht=2.2,c='#d6001c',face='',top=null,y=.45})=>{const b=gy(z),l=x-wd/2,r=x+wd/2;w3([[l-.1,b,z-.1],[r+.5,b,z-.1],[r+.5,b,z+len],[l-.1,b,z+len]],'#24303a','opacity=".25"');for(const a of[l+.05,r-.4])w3([[a,b,z],[a+.35,b,z],[a+.35,b+.6,z],[a,b+.6,z]],'#20262d');box(l,r,b+y,b+y+ht,z,z+len,c,top??light(c,.3));at(x,b+y,z,face)};
  const glass='#23384c';
  const taptap=(x,z)=>veh(x,z,{len:5,ht:2.1,c:'#e0322f',top:'#f2b51d',face:`<rect x="-105" y="-210" width="210" height="34" fill="#1457a8"/><text y="-185" text-anchor="middle" font-family="Archivo,Arial" font-weight="800" font-size="25" fill="#fff">AYITI CHERI</text><rect x="-88" y="-168" width="176" height="66" rx="8" fill="${glass}"/><path d="M-60-168L-84-110V-168Z" fill="#fff" opacity=".25"/><path d="M-105-92H105V-70H-105Z" fill="#f2b51d"/><g fill="#2f9e58"><path d="M-105-70L-80-92L-55-70L-30-92L-5-70L20-92L45-70L70-92L95-70L105-80V-70H-105"/></g><rect x="-46" y="-56" width="92" height="30" rx="5" fill="#dfe5e9"/><circle cx="-78" cy="-42" r="15" fill="#fff6cf"/><circle cx="78" cy="-42" r="15" fill="#fff6cf"/><rect x="-105" y="-16" width="210" height="14" fill="#c8d0d6"/>`});
  const truck=(x,z,kind)=>{
    if(kind==='pump')veh(x,z,{len:6.4,ht:.5,c:'#4a545e',face:`<g transform="translate(0 -152)"><circle r="104" fill="#f7f7f2"/><circle r="104" fill="none" stroke="#8a4b1f" stroke-width="15"/><circle r="70" fill="#e9e6da"/><circle cy="54" r="17" fill="#8a4b1f"/></g><rect x="-100" y="-22" width="28" height="15" fill="#d6001c"/><rect x="72" y="-22" width="28" height="15" fill="#d6001c"/>`,top:'#e6e6de'});
    if(kind==='trash')veh(x,z,{len:6,ht:2.6,c:'#3f8f3a',face:`<rect x="-82" y="-205" width="164" height="150" rx="8" fill="#24572a"/><path d="M-82-80Q0-120 82-80V-55H-82Z" fill="#8d7a55"/><g><circle cx="-30" cy="-98" r="20" fill="#2a2f36"/><circle cx="14" cy="-104" r="24" fill="#3b424b"/><circle cx="48" cy="-92" r="16" fill="#e8b11a"/></g><rect x="-100" y="-30" width="200" height="14" fill="#f2b51d"/>`});
    if(kind==='gas')veh(x,z,{len:6,ht:.5,c:'#4a545e',top:'#d8dde0',face:`${[0,1].map(j=>[-72,-24,24,72].map(i=>`<g transform="translate(${i} ${-50-j*76})"><rect x="-19" y="-62" width="38" height="62" rx="12" fill="${j?'#e2571e':'#f07a3f'}"/><rect x="-8" y="-73" width="16" height="13" fill="#59626b"/></g>`).join('')).join('')}<path d="M-104-50V-215M104-50V-215M-104-90H104M-104-165H104" stroke="#e8ecef" stroke-width="8"/>`});
    if(kind==='fire')veh(x,z,{len:7,ht:2.5,c:'#d6001c',face:`<rect x="-105" y="-265" width="210" height="22" fill="#fff"/><rect x="-60" y="-285" width="36" height="22" fill="#1b8be0"/><rect x="24" y="-285" width="36" height="22" fill="#1b8be0"/><rect x="-86" y="-225" width="172" height="80" rx="8" fill="${glass}"/><rect x="-105" y="-122" width="210" height="20" fill="#fff"/><text y="-60" text-anchor="middle" font-family="Archivo,Arial" font-weight="800" font-size="40" fill="#fff">PONPYE</text><circle cx="-80" cy="-32" r="14" fill="#fff6cf"/><circle cx="80" cy="-32" r="14" fill="#fff6cf"/>`});
    if(kind==='bus')veh(x,z,{len:10,wd:2.4,ht:2.7,c:'#ffffff',top:'#eef2f5',face:`<rect x="-120" y="-270" width="240" height="38" fill="#d6001c"/><text y="-242" text-anchor="middle" font-family="Archivo,Arial" font-weight="800" font-size="27" fill="#fff">ESTASYON</text><rect x="-98" y="-222" width="196" height="100" rx="8" fill="${glass}"/><path d="M-120-92H120V-66H-120Z" fill="#1c3f94"/><circle cx="-90" cy="-30" r="14" fill="#d6001c"/><circle cx="90" cy="-30" r="14" fill="#d6001c"/>`})};
  if(!S('fire')&&!S('gas'))add(14,()=>taptap(-1.6,14.2));
  if(S('gas'))add(20,()=>truck(-1.6,19,'gas'));if(S('trash'))add(5.5,()=>truck(-1.55,5.6,'trash'));if(S('fire'))add(14.5,()=>truck(-1.5,14.5,'fire'));if(S('dirty'))add(3.4,()=>truck(2.0,3.4,'pump'));
  if(S('bus'))add(13.5,()=>truck(1.75,13.5,'bus'));else add(34,()=>truck(1.75,34,'bus'));
  add(23,()=>person(3.6,23,'#0b76c9',null));add(9.2,()=>person(-4.2,9.4,'#e8b11a','#c2257c',0,basin));add(12,()=>person(-1.6,11,'#fff','#1c6aa8',0,'',.72));add(12.1,()=>person(-.9,11.4,'#fff','#1c6aa8',0,'',.72));
  if(S('shelter'))for(const[x,z,c,k]of[[3.8,6.5,'#c2257c','#33415c'],[4.2,8.6,'#e8b11a',null],[3.7,10,'#fff','#1c6aa8']])add(z,()=>person(x,z,c,k));
  // public water point, for homes without a pipe
  const kiosk=()=>{box(3.55,4.7,0,2.1,6.6,7.6,'#0b76c9','#5fb3ea');at(4.12,0,6.6,`<text y="-160" text-anchor="middle" font-family="Archivo,Arial" font-weight="800" font-size="40" fill="#fff">DLO</text><path d="M-20-115H14V-96" stroke="#e8eef2" stroke-width="10" fill="none"/><path d="M14-92V-46" stroke="#9ad8f5" stroke-width="7"/><path d="M-6-44H34L28 0H0Z" fill="#e8b11a"/>`);person(3.1,6.1,'#e2571e','#33415c',0,pail)};if(S('water'))add(7,kiosk);
  // hydrant
  const hydrant=()=>at(3.72,0,4.6,`<g ${S('fire')?'transform="scale(1.6)"':''}><rect x="-13" y="-62" width="26" height="62" fill="#d6001c"/><rect x="-24" y="-46" width="48" height="16" rx="5" fill="#b20018"/><path d="M-17-62A17 17 0 0 1 17-62Z" fill="#d6001c"/><rect x="-18" y="-6" width="36" height="8" fill="#8f0013"/></g>`);add(4.6,hydrant);
  const stop=()=>at(3.75,0,11,`<path d="M0 0V-250" stroke="#4a545e" stroke-width="9"/><rect x="-46" y="-290" width="92" height="66" rx="10" fill="#1c3f94"/><text y="-246" text-anchor="middle" font-family="Archivo,Arial" font-weight="800" font-size="34" fill="#fff">BIS</text>`);if(S('bus'))add(11,stop);
  // street name
  const sign=()=>at(4.0,0,12.4,`<path d="M0 0V-300" stroke="#4a545e" stroke-width="9"/><g ${S('names')?'transform="translate(0 -270) scale(1.7) translate(0 270)"':''}><rect x="-92" y="-318" width="184" height="52" rx="7" fill="#0f4fa0" stroke="#fff" stroke-width="5"/><text y="-280" text-anchor="middle" font-family="Archivo,Arial" font-weight="700" font-size="32" fill="#fff">RI MANGO</text></g>`);add(12.4,sign);
  // gardens beside the two open homes, and neighbours on wide screens
  add(9,()=>tree(-14.2,8.5,1.05,'#3f8a43','#f2a51d'));add(4,()=>tree(-12.3,3.6,.42,'#d6458f'));
  add(3,()=>house(-1,2.5,9,{X:16.4,d:6.4,c:'#a7c5ea',front:true,balc:false,door:'#2d6a5c'}));
  add(6,()=>tree(12.6,6,.95,'#e4512b','#ffb03b'));add(3.2,()=>palm(11.2,2.6,.7));add(2.4,()=>house(1,2.5,9,{X:15.2,d:6.6,fl:1,c:'#f5cf6b',front:true,balc:false,roof:TIN,door:'#c9543c'}));
  add(1.6,()=>palm(-15.4,1.6,.72,-1));

  items.sort((a,b)=>b[0]-a[0]).forEach(i=>i[1]());

  // ---- the two open homes
  const room=(x0,x1,y0,y1,c,floor='#d9b98c',dz=1.7)=>{w3([[x0,y0,dz],[x1,y0,dz],[x1,y1,dz],[x0,y1,dz]],c);if(x0<0)w3([[x0,y0,0],[x0,y0,dz],[x0,y1,dz],[x0,y1,0]],dark(c,.1));if(x1>0)w3([[x1,y0,0],[x1,y0,dz],[x1,y1,dz],[x1,y1,0]],dark(c,.1));w3([[x0,y0,0],[x1,y0,0],[x1,y0,dz],[x0,y0,dz]],floor);w3([[x0,y0,0],[x1,y0,0],[x1,y1,0],[x0,y1,0]],`url(#${id}room)`)};
  const A=-10.6,B=-5,mL=(A+B)/2;
  house(-1,1.7,8,{X:5,d:5.6,c:'#f7d9c4',door:'#2c6e8f',roof:RED});
  room(A,-7.75,.15,3.1,'#d5ecf4','#b9d3da');room(-7.75,B,.15,3.1,'#fdf1d6');room(A,B,3.35,6.2,'#fbe7c0');
  // roof cut
  w3([[A-.45,6.2,0],[mL,7.75,0],[B+.45,6.2,0]],'#f0d2a8');w3([[A-.45,6.2,0],[mL,7.75,0],[mL,7.75,1.7],[A-.45,6.2,1.7]],dark(RED,.14));w3([[B+.45,6.2,0],[mL,7.75,0],[mL,7.75,1.7],[B+.45,6.2,1.7]],light(RED,.08));
  line([[A-.45,6.2,0],[mL,7.75,0],[B+.45,6.2,0]],'#fff',s*.17);
  const cut='#fffaf0',cutE=`stroke="#d6c6a8" stroke-width="${n(s*.025)}"`;
  const slab=(x0,x1,y0,y1)=>w3([[x0,y0,0],[x1,y0,0],[x1,y1,0],[x0,y1,0]],cut,cutE);
  slab(A-.12,B+.12,6.1,6.32);slab(A-.12,B+.12,3.05,3.35);slab(A-.12,A+.1,0,6.2);slab(B-.1,B+.12,0,6.2);slab(-7.84,-7.66,.1,3.1);slab(A-.12,B+.12,-.28,.15);
  // toilet and shower side
  at(-9.75,.15,.7,`<g><rect x="-30" y="-118" width="62" height="52" rx="7" fill="#fff" stroke="#c4d2da" stroke-width="3"/><path d="M-34-62H40Q42-26 14-18V0H-20V-18Q-34-30-34-62Z" fill="#fff" stroke="#c4d2da" stroke-width="3"/><rect x="-38" y="-68" width="80" height="11" rx="5" fill="#e4edf1"/></g>`);
  at(-8.45,.15,.8,`<path d="M-36-92H40Q36-62 6-60V0H-6V-60Q-34-62-36-92Z" fill="#fff" stroke="#c4d2da" stroke-width="3"/><path d="M-22-92V-118H4V-106" stroke="#8795a1" stroke-width="7" fill="none"/><rect x="-30" y="-200" width="60" height="58" rx="6" fill="#bfe3f2" stroke="#fff" stroke-width="5"/>`);
  // kitchen
  at(-6.95,.15,.8,`<rect x="-52" y="-88" width="150" height="88" fill="#3f8f86"/><rect x="-57" y="-96" width="160" height="11" fill="#f4ead2"/><path d="M22-88V0" stroke="#2c6b64" stroke-width="4"/><path d="M-32-96H16L10-78H-26Z" fill="#c9d6dc"/><path d="M-24-96V-126H-2V-114" stroke="#8795a1" stroke-width="7" fill="none"/><rect x="36" y="-112" width="58" height="17" fill="#39424c"/><path d="M42-112V-136H88V-112Z" fill="#c9543c"/><path d="M34-136H96" stroke="#7b2f20" stroke-width="6"/>`);
  at(-5.42,.15,.5,`<rect x="-20" y="-68" width="40" height="68" rx="13" fill="#e2571e"/><rect x="-9" y="-80" width="18" height="14" fill="#59626b"/><path d="M-6-76Q-34-104-24-112" stroke="#59626b" stroke-width="5" fill="none"/>`);
  at(-6.45,3.05,.3,`<path d="M0 0V34" stroke="#59626b" stroke-width="3"/><circle cy="44" r="13" fill="#ffd84d"/>`);
  // upstairs: bed, table, router, child reading
  at(-9.2,3.35,.8,`<rect x="-115" y="-42" width="215" height="26" fill="#0b76c9"/><rect x="-115" y="-58" width="215" height="20" rx="9" fill="#fff"/><rect x="-110" y="-74" width="52" height="24" rx="9" fill="#f7d774"/><path d="M-118-104V0M102-60V0" stroke="#7a4b2a" stroke-width="10"/>`);
  at(-6.2,3.35,.8,`<path d="M-62-74H78M-52-74V0M68-74V0" stroke="#7a4b2a" stroke-width="9"/><rect x="-6" y="-112" width="58" height="36" rx="4" fill="#33415c"/><rect x="-1" y="-107" width="48" height="26" fill="#9ad8f5"/><g transform="translate(-34 0)"><rect x="-17" y="-92" width="34" height="14" rx="4" fill="#fff" stroke="#8795a1" stroke-width="3"/><path d="M-10-92V-114M10-92V-114" stroke="#59626b" stroke-width="4"/></g>`);
  person(-7.35,.7,'#c2257c','#1c3f94',3.35,'',.8);
  at(-8.0,6.1,.3,`<path d="M0 0V34" stroke="#59626b" stroke-width="3"/><circle cy="44" r="13" fill="#ffd84d"/>`);
  // small home without a pipe, on the right
  const C=5,E=9.9,mR=(C+E)/2;
  house(1,1.7,7,{X:5,d:4.9,fl:1,c:'#8fd0c0',door:'#c9543c',roof:TIN,balc:false});
  room(C,8.05,.15,3,'#e4f3dc','#d9b98c');room(8.05,E,.15,3,'#f3ead8','#c9bda6');
  w3([[C-.45,3.05,0],[mR,4.45,0],[E+.45,3.05,0]],'#dbe8dd');w3([[E+.45,3.05,0],[mR,4.45,0],[mR,4.45,1.7],[E+.45,3.05,1.7]],dark(TIN,.14));w3([[C-.45,3.05,0],[mR,4.45,0],[mR,4.45,1.7],[C-.45,3.05,1.7]],light(TIN,.15));
  line([[C-.45,3.05,0],[mR,4.45,0],[E+.45,3.05,0]],'#fff',s*.15);
  slab(C-.12,E+.12,2.95,3.15);slab(C-.12,C+.1,0,3);slab(E-.1,E+.12,0,3);slab(7.96,8.14,.1,3);slab(C-.12,E+.12,-.28,.15);
  at(6.1,.15,.8,`<path d="M-62-72H62M-50-72V0M50-72V0" stroke="#7a4b2a" stroke-width="9"/><path d="M-44-98H0L-6-77H-38Z" fill="#0b76c9"/><path d="M16-110H48L44-77H20Z" fill="#e8b11a"/>`);person(7.3,.7,'#2f9e58',null,.15,'',.95);
  at(8.95,.15,.7,`<path d="M-34-52H38V0H-34Z" fill="#fff" stroke="#c4bba6" stroke-width="3"/><ellipse cx="2" cy="-53" rx="37" ry="9" fill="#e4edf1" stroke="#c4bba6" stroke-width="3"/><path d="M-60-150H-24M-54-150V-128H-30V-150" stroke="#8795a1" stroke-width="5" fill="none"/>`);
  // house numbers
  const plate=(x,y,t)=>at(x,y,0,`<g ${S('names')?'transform="scale(2.1)"':''}><rect x="-27" y="-34" width="54" height="34" rx="6" fill="#0f4fa0" stroke="#fff" stroke-width="4"/><text y="-8" text-anchor="middle" font-family="Archivo,Arial" font-weight="800" font-size="25" fill="#fff">${t}</text></g>`);
  plate(-5.05,S('names')?2.1:2.2,'12');plate(5.05,S('names')?1.9:2.1,'13');

  // ---- the cut ground
  const depth=(h-GY)/s+1;
  w3([[-60,0,0],[60,0,0],[60,-depth,0],[-60,-depth,0]],`url(#${id}soil)`);
  w3([[-60,0,0],[-5.1,0,0],[-5.1,-.32,0],[-60,-.32,0]],'#5c8f45');w3([[60,0,0],[5.1,0,0],[5.1,-.32,0],[60,-.32,0]],'#5c8f45');
  seed=77;for(let i=0;i<150;i++){const x=-22+R()*44,y=-.8-R()*(depth-1),a=.07+R()*.17;const[p,q]=P(x,y,0);o.push(`<ellipse cx="${n(p)}" cy="${n(q)}" rx="${n(a*s)}" ry="${n(a*.68*s)}" fill="${R()>.5?'#c79469':'#5e3823'}" opacity=".5"/>`)}
  for(const y of[-2.25,-4.35]){const pts=[];for(let x=-26;x<=26;x+=2)pts.push(P(x,y+Math.sin(x*.7+y)*.12,0));o.push(`<polyline points="${pt(pts)}" fill="none" stroke="#5e3823" stroke-width="${n(s*.04)}" opacity=".35"/>`)}
  w3([[-4.9,.0,0],[-3.2,0,0],[-3.2,-.3,0],[-4.9,-.3,0]],'#e9dfc8');w3([[4.9,0,0],[3.2,0,0],[3.2,-.3,0],[4.9,-.3,0]],'#e9dfc8');
  w3([[-3.2,0,0],[3.2,0,0],[3.2,-.22,0],[-3.2,-.22,0]],'#4b5159');w3([[-3.2,-.22,0],[3.2,-.22,0],[3.2,-.6,0],[-3.2,-.6,0]],'#b9aa92');
  // pipes in the ground
  const pipe=(pts,c,r,op=1)=>{line(pts,dark(c,.35),r*2*s+s*.05,`opacity="${op}"`);line(pts,c,r*2*s,`opacity="${op}"`);line(pts.map(([x,y,z])=>[x,y+r*.38,z]),light(c,.5),r*.42*s,`opacity="${op*.8}"`)};
  const end=(x,y,r,c,fill)=>{const[a,b]=P(x,y,0);o.push(`<circle cx="${n(a)}" cy="${n(b)}" r="${n(r*s)}" fill="${c}" stroke="${dark(c,.4)}" stroke-width="${n(s*.03)}"/><circle cx="${n(a)}" cy="${n(b)}" r="${n(r*.68*s)}" fill="${dark(c,.55)}"/><path d="M${n(a-r*.64*s)} ${n(b+r*.12*s)}A${n(r*.68*s)} ${n(r*.68*s)} 0 0 0 ${n(a+r*.64*s)} ${n(b+r*.12*s)}Z" fill="${fill}"/>`)};
  const SEW='#b0673a';
  pipe([[-9.75,-.1,0],[-9.75,-1.75,0],[-6.2,-2.25,0],[.45,-3.15,0]],SEW,.16);pipe([[-8.42,-.1,0],[-8.42,-1.93,0]],SEW,.12);pipe([[-7.1,-.1,0],[-7.1,-2.1,0]],SEW,.12);
  pipe([[-4.15,-1.05,0],[-6.75,-1.05,0],[-6.75,-.1,0]],'#2b8fda',.09);pipe([[-6.75,-1.05,0],[-8.75,-1.05,0],[-8.75,-.1,0]],'#2b8fda',.09);
  pipe([[-4.15,-.58,0],[-5.0,-.58,0],[-5.0,.1,0]],'#8b62d6',.055);
  // storm drain: a concrete channel under the edge of the road
  w3([[-3.35,-.32,0],[-2.05,-.32,0],[-2.05,-1.75,0],[-3.35,-1.75,0]],'#d5d2c8',`stroke="#8f8b7e" stroke-width="${n(s*.03)}"`);w3([[-3.14,-.5,0],[-2.26,-.5,0],[-2.26,-1.55,0],[-3.14,-1.55,0]],'#3d474c');w3([[-3.14,-1.22,0],[-2.26,-1.22,0],[-2.26,-1.55,0],[-3.14,-1.55,0]],S('rain')?'#35c3c4':'#5fa9ab');w3([[-2.9,0,0],[-2.5,0,0],[-2.5,-.5,0],[-2.9,-.5,0]],'#3d474c');
  end(-4.15,-1.05,.24,'#2b8fda','#8ed2f7');end(-4.15,-.58,.13,'#8b62d6','#d9c8f7');end(.45,-3.25,.55,SEW,'#7a5a2c');
  // closed tank under the home that has no sewer pipe
  w3([[6.4,-.55,0],[9.5,-.55,0],[9.5,-2.6,0],[6.4,-2.6,0]],'#cfcabd',`stroke="#8f8b7e" stroke-width="${n(s*.03)}"`);w3([[6.6,-.78,0],[9.3,-.78,0],[9.3,-2.4,0],[6.6,-2.4,0]],'#4a3d33');w3([[6.6,-1.35,0],[9.3,-1.35,0],[9.3,-2.4,0],[6.6,-2.4,0]],'#7d5a2f');w3([[6.6,-2.05,0],[9.3,-2.05,0],[9.3,-2.4,0],[6.6,-2.4,0]],'#583c1f');pipe([[8.97,-.1,0],[8.97,-.95,0]],SEW,.13);w3([[6.9,0,0],[7.5,0,0],[7.5,-.6,0],[6.9,-.6,0]],'#cfcabd');
  // tree roots
  for(const x of[-12.6,12])for(const k of[-1,0,1])line([[x,-.2,0],[x+k*.5,-.8,0],[x+k*1.1,-1.3,0]],'#5e3823',s*.06,'opacity=".7"');
  o.push('</g>');

  // ---- the chosen service: the street goes quiet, the path lights up
  if(service){const q=PATHS[service];
    if(q.night)o.push(`<rect width="${w}" height="${h}" fill="#0c1a3d" opacity=".66"/>`);
    else if(q.storm){o.push(`<rect width="${w}" height="${h}" fill="#31455c" opacity=".5"/>`)}
    else o.push(`<rect width="${w}" height="${h}" fill="#f6f3ec" opacity="${q.veil??.5}"/>`);
    if(q.storm||service==='rain'){let d='';seed=5;for(let i=0;i<150;i++){const x=R()*w,y=R()*(GY-s);d+=`M${n(x)} ${n(y)}l${n(-s*.12)} ${n(s*.42)}`}o.push(`<path d="${d}" stroke="${service==='rain'?COLORS.rain:'#dcebf5'}" stroke-width="${n(s*.045)}" stroke-linecap="round" opacity=".6"/>`)}
    if(q.night){for(const z of[60,44,28,12]){const y=gy(z),[a,b]=P(-2.5,y+5.2,z),k=K(z);o.push(`<path d="M${n(a-.4*k)} ${n(b)}L${n(a-2.6*k)} ${n(b+5.3*k)}H${n(a+3*k)}L${n(a+.4*k)} ${n(b)}Z" fill="#ffe38a" opacity=".3"/><ellipse cx="${n(a+.2*k)}" cy="${n(b+5.3*k)}" rx="${n(2.8*k)}" ry="${n(.95*k)}" fill="#ffe38a" opacity=".45"/><circle cx="${n(a)}" cy="${n(b)}" r="${n(1.5*k)}" fill="url(#${id}glow)"/><circle cx="${n(a)}" cy="${n(b)}" r="${n(.26*k)}" fill="#fff"/>`)}for(const[x,y]of[[-6.45,2.6],[-8,5.6]]){const[a,b]=P(x,y,.3);o.push(`<circle cx="${n(a)}" cy="${n(b)}" r="${n(1.7*s)}" fill="url(#${id}glow)" opacity=".8"/>`)}}
    ({water:()=>{tank(-35.5,17.5,hz,3.1,3.6,'#eef3f5','#39a7df');tank(-29.5,15.6,hz,2.5,3.2,'#eef3f5','#39a7df');kiosk()},dirty:()=>{plant();truck(2.0,3.4,'pump')},gas:()=>{port();truck(-1.6,19,'gas')},trash:()=>{sort();truck(-1.55,5.6,'trash')},fire:()=>{truck(-1.5,14.5,'fire');hydrant();plate(-5.05,2.2,'12')},bus:()=>{station();truck(1.75,13.5,'bus');stop()},names:()=>{sign();plate(-5.05,2.1,'12');plate(5.05,1.9,'13')}})[service]?.();
    const c=COLORS[service], dens=pts=>{const r=[];for(let i=0;i<pts.length-1;i++){const[a,b]=[pts[i],pts[i+1]],L=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),m=Math.max(1,Math.ceil(Math.abs(a[2]-b[2])/3));for(let j=0;j<m;j++)r.push(a.map((v,k)=>v+(b[k]-v)*j/m))}r.push(pts.at(-1));return r};
    const g=pts=>pts.map(([x,y,z])=>[x,y+(z>16&&z<130?gy(z):z>=130?gy(sh):0),z]), base=Math.max(.17*s,3.2), wd=z=>Math.max(3.4,Math.min(1,K(z)/s*1.7)*base*1.9);
    const draw=(raw,dash,c=COLORS[service])=>{const pts=dens(g(raw)),scr=pts.map(p=>P(...p));
      for(const[col,ex]of[['#fff',Math.max(4,s*.13)],[c,0]])for(let i=0;i<pts.length-1;i++){const W=wd((pts[i][2]+pts[i+1][2])/2);if(dash&&col===c)continue;o.push(`<path d="M${n(scr[i][0])} ${n(scr[i][1])}L${n(scr[i+1][0])} ${n(scr[i+1][1])}" stroke="${col}" stroke-width="${n(W+ex)}" stroke-linecap="round"/>`)}
      if(dash){o.push(`<polyline points="${pt(scr)}" fill="none" stroke="${c}" stroke-width="${n(wd(raw[0][2])*.8)}" stroke-dasharray="${n(s*.28)} ${n(s*.2)}" stroke-linejoin="round"/>`)}
      else{moves.push(`<polyline class="flow" points="${pt(scr)}" fill="none" stroke="#fff" stroke-width="${n(Math.max(1.3,s*.05))}" stroke-dasharray="${n(s*.12)} ${n(s*.42)}" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/>`)}};
    for(const p of q.alt??[])draw(p,true,q.altc);
    for(const p of q.lines??[])draw(p,false);for(const p of q.clean??[])draw(p,false,COLORS.water);
    const spot=(x,y,z,r)=>{const[a,b]=P(...g([[x,y,z]])[0]);o.push(`<circle cx="${n(a)}" cy="${n(b)}" r="${n(r)}" fill="${c}" opacity=".18"/>`)};
    const pin=([x,y,z,dx=0,dy=0,c=COLORS[service]],i)=>{const[a,b]=P(...g([[x,y,z]])[0]),r=Math.max(11,s*.42),A=Math.max(r+3,Math.min(w-r-3,a+dx*s)),B=b+dy*s;if(dx||dy)pins.push(`<path d="M${n(a)} ${n(b)}L${n(A)} ${n(B)}" stroke="#fff" stroke-width="${n(r*.38)}"/><path d="M${n(a)} ${n(b)}L${n(A)} ${n(B)}" stroke="${c}" stroke-width="${n(r*.16)}"/><circle cx="${n(a)}" cy="${n(b)}" r="${n(r*.3)}" fill="${c}" stroke="#fff" stroke-width="${n(r*.12)}"/>`);pins.push(`<circle cx="${n(A)}" cy="${n(B)}" r="${n(r)}" fill="${c}" stroke="#fff" stroke-width="${n(r*.2)}"/><text x="${n(A)}" y="${n(B+r*.42)}" text-anchor="middle" font-family="Archivo,Arial" font-weight="800" font-size="${n(r*1.18)}" fill="#fff">${i+1}</text>`)};
    (q.pins??[]).forEach(pin);
  }
  o.push('</g>');
  const svg=(a,x)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ${x}>${a.join('')}</svg>`;
  return svg(o,`role="img" aria-label="${label}"`)+(moves.length?svg(moves,'class="moves" aria-hidden="true"'):'')+(pins.length?svg(pins,'aria-hidden="true"'):'');
}

// Where each service goes, from its source to the home (or from the home to where it ends).
export const PATHS={
  water:{lines:[[[-33,16,118],[-22,4,100],[-4.2,0,72],[-4.2,0,16],[-4.15,-.9,0]],[[-4.15,-1.05,0],[-6.75,-1.05,0],[-6.75,1.1,0]],[[-6.75,-1.05,0],[-8.75,-1.05,0],[-8.75,1.1,0]]],pins:[[-33,18,118,0,-1.1],[-4.2,0,30,.0,0],[-6.75,1.3,0,.0,-.35],[4.1,1.6,6.6,.0,-.9]]},
  dirty:{lines:[[[-8.42,.9,0],[-8.42,-1.93,0]],[[-7.1,.7,0],[-7.1,-2.1,0]],[[-9.75,.4,0],[-9.75,-1.75,0],[-6.2,-2.25,0],[.45,-3.2,0]],[[.45,-3.2,0],[.5,-.1,5],[.5,0,16],[.5,0,62],[7,.6,66]]],clean:[[[23.5,.6,66],[27,0,82],[31,0,132],[34,0,150]]],alt:[[[8.0,-1.6,0],[7.2,-.3,0],[3.2,.7,3.4]]],pins:[[-9.75,.75,0,0,0],[.45,-3.2,0,0,0],[15.4,1.2,66,-.4,-1.3],[34,0,150,.35,-.7,COLORS.water],[8,-1.6,0,0,0]]},
  rain:{lines:[[[-5,6.1,1],[-4.9,.1,1],[-2.8,.05,3]],[[2.6,.05,4],[-2.8,.05,3]],[[-2.7,-1.1,0],[-2.8,0,5],[-2.8,0,16],[-2.8,0,80],[-2.4,0,124],[-2.4,0,145]]],pins:[[-5,5.4,1,.2,0],[-2.7,-1.1,0,0,0],[-2.4,0,145,-.3,-.7]]},
  power:{lines:[[[30,8,122],[24,5,90],[4.05,7,68],[4.05,6.9,50],[4.05,6.9,33],[4.05,6.9,17],[4.05,6.9,2.2]],[[4.05,6.9,2.2],[-5,5.6,.5],[-6.45,2.7,0]],[[4.05,6.9,2.2],[6.2,3.6,.3]]],pins:[[30,9,122,.2,-.6],[4.05,6.9,33,0,-.3],[4.05,6.9,2.2,0,0],[-6.45,2.8,0,0,-.2]]},
  gas:{lines:[[[-9,2,205],[-12,2,122],[-1.7,.1,84],[-1.7,.1,21]],[[-1.7,.1,19],[-3.9,.2,14],[-4.4,.2,9],[-5.45,.7,.5]]],pins:[[-9,3,205,-.1,-.5],[-12,3,122,-.6,.5],[-1.7,1.6,19,.6,-.5],[-4.8,1.7,12,0,-.5],[-5.42,.6,0,0,.1],[-6.4,2,0,-.7,-.3,COLORS.power]],alt:[[[4.05,6.9,33],[4.05,6.9,2.2],[-5,5.6,.5],[-6.4,2,0]]],altc:COLORS.power},
  lights:{night:true,lines:[],pins:[[-3.75,5.9,12,-1.1,-.4],[-3.75,2.6,12,-1.1,.2],[-2.3,.1,12,.5,.5]]},
  trash:{lines:[[[-4.3,.5,1],[-1.7,.6,5]],[[-1.2,.3,12],[-1.2,0,48],[6,0,55],[26,0,57],[29.5,1,66]],[[29.5,1,66],[35,1.6,75]]],pins:[[-4.3,.6,1,0,0],[-1.6,2.6,5.6,.2,-.2],[29.5,2.6,66,-.6,-1],[35,2.6,76,.5,-1]]},
  net:{lines:[[[-6,0,300],[-3.9,0,130],[-4.15,0,84],[-4.15,0,16],[-4.15,-.58,0]],[[-4.15,-.58,0],[-5,-.58,0],[-5,3.9,0],[-6.4,4.4,0]]],pins:[[-6,0,280,-.2,-.5],[-4.15,0,30,0,0],[-4.15,-.58,0,0,0],[-6.5,4.7,0,0,-.2]]},
  fire:{lines:[[[-4.4,.5,31],[-1.6,.3,27],[-1.6,.3,21]],[[3.7,.7,4.6],[.4,.1,8],[-1.2,1,14]]],pins:[[-5.05,2.3,0,0,-.4],[-4.6,2.2,32,-.3,-.7],[3.72,1.1,4.6,0,-.2]]},
  bus:{lines:[[[-4.9,.2,1],[-3.6,.1,10],[3.4,.1,11.4]],[[1.75,.2,24],[1.75,0,68],[-1,.4,78]]],pins:[[-4.7,.4,2,0,0],[3.75,2.9,11,.3,-.6],[1.75,0,40,0,0],[-2,5,79,-.9,-.8]]},
  names:{lines:[],pins:[[4,3.9,12.4,-.1,-.75],[-4.5,2.45,0,.85,0]]},
  shelter:{storm:true,lines:[[[5,.3,1],[4,.1,5],[4,.1,12],[5,1.2,15.500]]],pins:[[5.2,.6,1,0,0],[9.3,4,13,0,-.8]]}
};
