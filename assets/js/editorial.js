(()=>{
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],reduce=matchMedia('(prefers-reduced-motion: reduce)')
function move(el,keys,duration,delay=0){if(!reduce.matches)el.animate(keys,{duration,delay,easing:'cubic-bezier(.22,.65,.25,1)',fill:'backwards'})}
function draw(svg,count=2,play=true){
let code='<g opacity=".32" stroke="currentColor" fill="none">'
for(let r of [63,102,160,204,218])code+='<circle cx="320" cy="240" r="'+r+'"/>'
for(let i=0;i<144;i++)code+='<path transform="rotate('+i*2.5+' 320 240)" d="M320 22v'+(i%6?5:12)+'"/>'
code+='</g>'
for(let j=0;j<count;j++){
let x=count===1?320:j?346:294,y=count===1?240:j?265:215,c=j?'var(--track-warm)':'currentColor'
let inbound='',out=''
for(let k of [-1,1]){
for(let i=-15;i<=15;i++){
let a=(j?1:-.94)+i*.016,r=167+54*Math.sin(i*42+2*k)
inbound+='M'+(320+k*310)+' '+(240+i*2.2)+' C'+(320+k*155)+' '+(240+i*3)+' '+(x+k*76)+' '+y+' '+x+' '+y
out+='M'+x+' '+y+' Q'+(x+90*k*Math.cos(a))+' '+(y+90*k*Math.sin(a))+' '+(x+r*k*Math.cos(a+i*.012))+' '+(y+r*k*Math.sin(a+i*.012))
}}
code+='<g fill="none" stroke="'+c+'"><path class="in" opacity=".37" d="'+inbound+'"/><path class="out" opacity=".78" stroke-width="1.4" d="'+out+'"/><circle class="flash" cx="'+x+'" cy="'+y+'" r="6" fill="'+c+'" stroke="var(--page)" stroke-width="2"/></g>'
}
svg.innerHTML=code
if(!play||reduce.matches)return
svg.querySelectorAll('.in,.out').forEach(n=>{
let start=n.classList.contains('in')
move(n,[{clipPath:start?'polygon(0 0,0 0,0 100%,100% 100%,100% 0,100% 0,100% 100%,0 100%)':'inset(43% 45%)',opacity:0},{clipPath:start?'polygon(0 0,50% 0,50% 100%,50% 100%,50% 0,100% 0,100% 100%,0 100%)':'inset(0 0 0 0)',opacity:n.getAttribute('opacity')}],start?620:850,start?0:570)
})
svg.querySelectorAll('.flash').forEach(n=>{n.style.transformBox='fill-box';n.style.transformOrigin='center';move(n,[{transform:'scale(0)'},{transform:'scale(2.3)',offset:.32},{transform:'scale(1)'}],580,420)})
}
let count=2
function play(){draw($('#event'),count);$('#event').setAttribute('aria-label',(count===2?'Two parton scatterings':'One parton scattering')+' in one proton collision')}
all('.switch button').forEach((b,i)=>b.onclick=()=>{count=i+1;$('.switch').classList.toggle('single',!i);all('.switch button').forEach(x=>x.setAttribute('aria-pressed',x===b));play()})
$('#replay').onclick=play;play()
all('.hero>div>*').forEach((e,i)=>move(e,[{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],650,i*80))
all('.grid svg').forEach((s,i)=>{
if(!i)return draw(s,2,false)
if(i===2){
  let rings=''
  for(let r of [45,72,112,128,158,200,210])rings+='<circle cx="320" cy="240" r="'+r+'"/>'
  s.innerHTML='<g fill="none" stroke="currentColor" stroke-width="2">'+rings+
    '<path d="M320 240Q390 128 540 162 M320 240Q248 352 100 318 M320 240Q210 164 270 34 M320 240Q430 316 370 446"/></g>'
  return
}
let d=''
function branch(x,y,a,r,n){let X=x+Math.cos(a)*r,Y=y+Math.sin(a)*r;d+='M'+x+' '+y+'L'+X+' '+Y;if(n)for(let k of [-1,1])branch(X,Y,a*.52+k*(.45+.28*Math.sin(n*21+x)),r*.77,n-1)}
if(i===1)branch(61,240,0,152,6)
else for(let j=-16;j<=16;j++){let h=j*10;d+='M30 '+(240+h)+' C200 '+(h-70)+' 440 '+(550-h)+' 610 '+(240-h)+' M'+(320+h*1.6)+' 30 Q'+(320-h*2)+' 240 '+(320+h*1.6)+' 450'}
s.innerHTML='<path stroke="currentColor" stroke-width="2" fill="none" d="'+d+'"/>'
})
let observer=new IntersectionObserver(entries=>entries.forEach(({target:e,isIntersecting})=>{if(!isIntersecting)return;observer.unobserve(e);move(e,[{opacity:0,transform:'translateY(24px)'},{opacity:1,transform:'none'}],620);let svg=e.querySelector('svg');if(svg)move(svg,[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],1100)}),{threshold:.08})
all('main>section>h2,.grid article,.row,.physics-chapter').forEach(e=>observer.observe(e))
$('#theme').onclick=()=>{let root=document.documentElement;root.dataset.theme=root.dataset.theme==='light'?'dark':'light';try{localStorage.setItem('theme',root.dataset.theme)}catch{};move($('#theme'),[{transform:'rotate(-180deg)'},{transform:'none'}],440)}
function menu(open){$('#links').classList.toggle('open',open);$('#menu').setAttribute('aria-expanded',open)}
$('#menu').onclick=()=>menu(!$('#links').classList.contains('open'));$('#links').onclick=()=>menu(false)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#links').classList.contains('open')){menu(false);$('#menu').focus()}})
addEventListener('scroll',()=>{$('#progress').style.transform='scaleX('+scrollY/(document.documentElement.scrollHeight-innerHeight)+')';all('#links a').forEach(a=>{let r=$(a.hash).getBoundingClientRect();a.classList.toggle('active',r.top<=140&&r.bottom>140)})},{passive:true})
reduce.onchange=()=>{if(reduce.matches)document.getAnimations().forEach(a=>a.cancel());play()}

})();
