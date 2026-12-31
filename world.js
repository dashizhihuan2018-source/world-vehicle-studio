// Copyright © 2026 Nankong. 保留所有权利
'use strict';
const $=id=>document.getElementById(id);
function node(tag,content,kind){const el=document.createElement(tag);if(content!=null)el.textContent=content;if(kind)el.className=kind;return el}
function button(text,onclick){const b=node('button',text);b.type='button';b.onclick=onclick;return b}
function external(text,href){const a=node('a',text+' ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a}
const topic=document.body.dataset.topic||'';
const projects={JZ:'world-building-atlas',SM:'world-plant-atlas',CL:'world-vehicle-studio'};
function folder(id){const prefix=id.slice(0,2);return !topic&&Object.hasOwn(projects,prefix)?'/'+projects[prefix]+'/':'./'}
async function load(path){const r=await fetch(folder(path)+'data/'+path+'.json?v=2');if(!r.ok)throw Error(path);return r.json()}
const fmt=n=>n.toLocaleString('zh-CN'), categories={buildings:'建筑',people:'人物',vehicles:'车辆',trees:'植被',roads:'道路与地形',props:'配景',animals:'动物',water:'水体',weather:'天气'};
const dialog=$('detail'),hero=$('hero'),items=new Map(),cache=new Map();
let catalog=[],scenes={},aliases={},cases=[],paint={},list=[],pages=1,current=null,revision=0,slide=0,mode='',state={},timer;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let paused=reduced;

function toggleHero(){
 if(topic)return;
 if(screenName==='cases'&&!hero.getAttribute('src'))hero.src='./motion/12.mp4';
 if(screenName!=='cases'||paused||document.hidden||dialog.open||showroom.open)hero.pause();
 else hero.play().catch(()=>{if(!document.hidden&&!dialog.open){paused=true;$('pause').textContent='播放';$('pause').setAttribute('aria-label','播放预览')}});
 $('pause').textContent=paused?'播放':'暂停';
 $('pause').setAttribute('aria-label',paused?'播放预览':'暂停播放');
}
if(!topic)$('pause').onclick=()=>{paused=!paused;toggleHero()};
document.addEventListener('visibilitychange',toggleHero);
function syncURL(){
 const u=new URL(location.href);u.search='';u.hash=screenName==='top'&&!location.search?'':screenName;
 for(const [k,v] of Object.entries(state))if(v&&!(k==='page'&&v===1))u.searchParams.set(k,v);
 if(current){if(fromGrid&&showroom.open)u.searchParams.set('view','3d');if(mode==='movie')u.searchParams.set('case',current.id);else{u.searchParams.set('asset',current.number);if(mode==='car')u.searchParams.set('paint','1')}}
 history.replaceState(null,'',u);
}
function readURL(){
 const p=new URLSearchParams(location.search);
 state={sort:p.get('sort')==='number'?'number':'',collection:p.get('collection')||'',category:p.get('category')||'',source:p.get('source')||'',set:p.get('set')||'',place:p.get('place')||'',q:p.get('q')||'',page:Number(p.get('page'))||1};
 if(state.collection==='digital-twin')state.collection='seu';
 if(state.collection==='cities')state.collection='hangzhou';
 if(!Object.hasOwn(scenes,state.collection))state.collection='';
 if(topic||!Object.hasOwn(categories,state.category))state.category='';
 $('order').value=state.sort;$('q').value=state.q;$('special').value=state.source;state.source=$('special').value;
}
function reset(category=''){
 clearTimeout(timer);
 $('order').value='';state={sort:'',collection:'',category,source:'',place:'',set:'',q:'',page:1};
 $('q').value='';$('special').value='';update();
}
function options(id,label,keys){
 const el=$(id);el.hidden=!keys.length;
 if(!keys.includes(state[id]))state[id]='';
 el.replaceChildren(new Option(label,''),...keys.map(x=>new Option(x,x)));el.value=state[id];
}
function tabs(id,field,entries){
 $(id).replaceChildren(...Object.entries(entries).map(([key,label])=>{
  const b=button(label,()=>{state[field]=key;if(field==='collection'){state.set='';state.place=''}update();$(id).querySelector('[aria-pressed=true]')?.focus({preventScroll:true})});
  b.dataset.key=key;b.setAttribute('aria-pressed',String(state[field]===key));return b;
 }));
}
function update(resetPage=true,save=true){
 if(resetPage)state.page=1;
 const group=scenes[state.collection];
 tabs('collections','collection',{'':'全部场景',...Object.fromEntries(Object.entries(scenes).map(([k,v])=>[k,v.label]))});
 if(!topic)tabs('categories','category',{'':'全部类别',...categories});
 options('set','全部用途',Object.keys(group?.sets||{}));
 const members=group?new Set(state.set?group.sets[state.set]:group.numbers):null;
 const raw=state.q.trim().toUpperCase(),terms=(aliases[raw]||raw).split(/\s+/).filter(Boolean);
 list=catalog.filter(r=>(!members||members.has(r[0]))&&(!state.category||state.category===r[2])
  &&(!state.source||(state.source==='atlas'?!!r[3]:state.source==='people'?r[2]==='people':r[3]===state.source)));
 if(terms.length)list=findTags?findTags(list,state.q):list.filter(r=>terms.every(t=>r.search.includes(t)));
 const cities=[...new Set(list.filter(r=>r[3]==='3DBAG').map(r=>r[4]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
 options('place','全部城市',cities);
 if(state.sort==='number')list.sort((a,b)=>a[0].localeCompare(b[0]));
 if(state.place)list=list.filter(r=>r[4]===state.place);
 pages=Math.max(1,Math.ceil(list.length/pageSize));state.page=Math.max(1,Math.min(pages,Math.floor(state.page)||1));
 $('count').textContent=(list.length===catalog.length?'共 '+fmt(list.length)+' 件':fmt(list.length)+' / '+fmt(catalog.length)+' 件');
 $('notice').hidden=!!list.length&&!aliases[raw];
 $('notice').textContent=!list.length?'没有找到对应作品，请更换关键词或重置筛选。':aliases[raw]?'该树种已合并到 '+aliases[raw]+'。':'';
 const filtersCount=['source','set','collection','place','category'].filter(k=>state[k]).length;
 $('filter').lastElementChild.textContent=filtersCount?' · '+filtersCount:'';
 $('apply').textContent='查看 '+fmt(list.length)+' 件';
 renderPage(save);
}
function imagePath(r,i=0){return folder(r[0])+(r[3]?'views/'+r[0].slice(0,4)+'/'+r[0]+'-'+i+(r[2]==='people'?'.webp':'.avif'):'plates/'+r[0]+'.webp')}
function precision(n){return n>=10000?(n/10000).toLocaleString('zh-CN',{maximumFractionDigits:1})+' 万面':n?fmt(n)+' 面':'体积素材'}
function modelCard(r){
 const tag=Object.hasOwn(paint,r[0])?'试色':null;
 const b=card(r[1],categories[r[2]]+' · '+precision(r[8]),r[0],imagePath(r),()=>openItem(r[0],true),tag);
 b.dataset.faces=r[8];b.setAttribute('aria-label',r[1]+(free()?'，全屏查看 GLB':'，查看详情'));b.title=r[1]+(r[8]?' · 网格三角面 '+fmt(r[8]):'');
 return b;
}
function card(name,label,code,src,click,tag){
 const link=folder(code)!=='./',b=link?node('a'):button('',click);
 if(link)b.href=folder(code)+'?asset='+encodeURIComponent(code)+'&view=3d'+(code.startsWith('CL')?'&paint=1':'')+'#library';
 b.className='card';b.dataset.id=code;b.title=name;
 const still=node('span',null,'still'),img=new Image();img.alt=name;img.loading='lazy';img.decoding='async';img.src=src;
 still.append(img);const meta=node('small',label);meta.append(node('em',code));
 b.append(still,node('b',name),meta);if(tag)b.append(node('span',tag,'tag'));return b;
}
function renderPage(save=true){
 $('grid').replaceChildren(...list.slice((state.page-1)*pageSize,state.page*pageSize).map(modelCard));
 $('pager').hidden=pages===1;$('page').max=pages;$('page').value=state.page;$('total').textContent=' / '+pages;
 $('prev').disabled=$('first').disabled=state.page<=1;$('next').disabled=$('last').disabled=state.page>=pages;
 if(save)syncURL();
}
function go(n){
 const prev=state.page;state.page=Math.max(1,Math.min(pages,Math.floor(n)||1));renderPage();
 if(!reduced&&state.page!==prev)$('grid').animate([{transform:'translateY('+(state.page>prev?26:-26)+'px)',opacity:.4},{transform:'none',opacity:1}],{duration:320,easing:'ease-out'});
}
$('first').onclick=()=>go(1);$('last').onclick=()=>go(pages);$('next').onclick=()=>go(state.page+1);$('prev').onclick=()=>go(state.page-1);
$('page').onchange=()=>go($('page').valueAsNumber);$('page').onkeydown=e=>{if(e.key==='Enter')$('page').blur()};
$('q').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{state.q=$('q').value;state.place='';update()},120)};
for(const key of ['set','place','special'])$(key).onchange=e=>{state[key==='special'?'source':key]=e.target.value;if(key==='special')state.place='';update()};
$('order').onchange=()=>{state.sort=$('order').value;update()};
$('clear').onclick=()=>{reset();$('q').focus({preventScroll:true})};
for(const a of document.querySelectorAll('[data-pick]'))a.onclick=e=>{e.preventDefault();reset(a.dataset.pick);visit('library')};
const canvas=$('paint'),ctx=canvas.getContext('2d',{willReadFrequently:true});
let pixels,limits,selected='',compare=false;
function notice(text){$('busy').textContent=text;$('busy').hidden=!text}
function open(a,type){
 $('open3d').hidden=type==='movie'&&a.id!=='12';
 $('open3d').textContent=type==='movie'?'全屏拖动 ⛶':'全屏 GLB ⛶';
 ++revision;mode=type;current=a;slide=0;pixels=limits=null;compare=false;selected='';
 $('image').hidden=type!=='still';canvas.hidden=type!=='car';$('film').hidden=type!=='movie';
 $('colors').hidden=type!=='car';$('actions').hidden=type==='movie';
 $('angles').replaceChildren();$('angles').hidden=type==='movie'||(a.views===1&&type!=='car');
 $('number').textContent=type==='movie'?'Codevember 2026　/　'+a.id:a.number+'　/　'+categories[a.category];
 $('title').textContent=type==='movie'?a.title+' · '+a.name:a.name;
 $('description').textContent=a.description||'';$('facts').replaceChildren();$('credit').replaceChildren();
 $('copy').textContent='复制编号';notice('');if(!dialog.open)dialog.showModal();dialog.scrollTop=0;dialog.querySelector('.panel').scrollTop=0;
 toggleHero();syncURL();
}
dialog.addEventListener('close',()=>{
 ++revision;current=null;mode='';pixels=limits=null;
 $('film').pause();$('film').removeAttribute('src');$('film').load();$('image').removeAttribute('src');
 syncURL();toggleHero();
});
$('close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
function film(c){
 open(c,'movie');$('film').src='./motion/'+c.id+'.mp4';$('film').play().catch(()=>{});
 $('description').textContent='Codevember 2026 · Theo Tillberg';
 $('credit').append(node('p','© 2026 Theo Tillberg · MIT'),external('案例与署名','./cases/'));
}
function addNotes(line){
 const p=node('p');let last=0;
 for(const m of line.matchAll(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g)){
  p.append(line.slice(last,m.index),external(m[1],m[2]));last=m.index+m[0].length;
 }
 p.append(line.slice(last));$('credit').append(p);
}
function fact(label,value,unit=''){if(value!=null&&value!=='')$('facts').append(node('dt',label),node('dd',value+unit))}
async function openItem(id,direct=false){
 const n=aliases[id]||id,r=items.get(n);if(!r){$('notice').hidden=false;$('notice').textContent='此编号已停用或未收录。';visit('library');return}
 const k=n.slice(0,4),rev=++revision;
 try{
  if(!cache.has(k))cache.set(k,await load(k));
  if(rev!==revision)return;
  const a=cache.get(k)[n];
  const vehicle=Object.hasOwn(paint,n);
  open(a,vehicle?'car':'still');
  if(direct&&free()){exhibit(n,a.name,true);syncURL()}
  if(id!==n)$('number').textContent+='　原编号 '+id;
  if(vehicle){
   try{const color=localStorage.getItem('world.paint.'+n);if(/^#[0-9a-f]{6}$/i.test(color))selected=color}catch{}
   $('hint').textContent=selected?'已恢复此浏览器保存的配色。':'八个实渲视角可试色，配色仅保存在当前浏览器。';
   updateColor();setView(paint[n]);
  }else setView(0);
  fact('学名',a.taxon);fact('科名',a.family);fact('场景',a.scene);fact('登记年份',a.year);fact('高度',a.height,' m');fact('冠幅',a.crown,' m');fact('胸径',a.dbh,' cm');fact('占地',a.area,' m²');fact('实测记录',a.measurement);
  fact('网格三角面',r[8]?fmt(r[8]):null);if(a.triangles>r[8])fact('含实例面数',fmt(a.triangles));fact('细节',a.structure);fact('观察',a.viewNote);fact('作者',a.author);fact('许可',a.license);
  if(a.url)$('credit').append(external('原始出处',a.url));if(a.licenseUrl)$('credit').append(external('许可',a.licenseUrl));
  if(a.commonNameSource)$('credit').append(external('中文名来源',a.commonNameSource));
  if(a.attribution&&a.attribution!==a.author)addNotes(a.attribution);
  if(a.modifier)addNotes(String(a.modifier));
  for(const line of a.notes||[])addNotes(line);
  if(vehicle)addNotes('配色为浏览器中的实渲图试色效果，局部材质及反光可能存在色差。');
  addNotes(r[8]?'三维预览使用轻量 GLB，面数为原模型统计。':'三维预览为体积密度等值面，未包含原始体数据。');
  addNotes(free()?'在线查看限时免费 1 年，至 2027 年 12 月 28 日。原作许可与署名见上方。':'本期限免已结束，仍可浏览实渲图。');
  $('ask').href='mailto:archseuyang@163.com?subject='+encodeURIComponent('作品咨询 · '+n+' '+a.name)+'&body='+encodeURIComponent('南空你好，\n我想了解 '+n+' '+a.name+'。\n用途和范围：\n使用期限：\n');
 }catch(err){console.error(err);$('notice').hidden=false;$('notice').textContent='详情暂时不可用，请刷新重试。'}
}
$('copy').onclick=async()=>{const id=current?.number;if(!id)return;try{await navigator.clipboard.writeText(id);$('copy').textContent='已复制'}catch{$('copy').textContent=id}};
async function picture(url){const img=new Image();img.src=url;await img.decode();return img}
async function setView(v){
 if(!current||mode==='movie')return;
 const car=mode==='car',n=current.number,labels=car?['1','2','3','4','5','6','7','8']:current.views===5?['全身','侧面','背面','细节','另一侧']:current.views===1?['全图']:current.category==='buildings'?['街面','屋顶']:['正面','侧面'];
 slide=(v+labels.length)%labels.length;
 $('angles').replaceChildren(...labels.map((label,i)=>{const b=button(label,()=>setView(i));b.setAttribute('aria-pressed',String(i===slide));b.setAttribute('aria-label','视角 '+label);return b}));
 const rev=++revision;notice('正在读取预览…');
 try{
  if(!car){
   const src=imagePath(items.get(n),slide);$('image').alt=current.name+' · '+labels[slide];$('image').src=src;await $('image').decode();
  }else{
   const path=folder(n)+'paint/'+n+'/';pixels=limits=null;ctx.clearRect(0,0,768,518);
   const [shot,mask]=await Promise.all([picture(path+slide+'.webp'),picture(path+'m'+slide+'.webp')]);if(rev!==revision)return;
   const t=node('canvas');t.width=768;t.height=1036;const c=t.getContext('2d');c.drawImage(mask,0,0);limits=c.getImageData(0,0,768,1036).data;
   ctx.drawImage(shot,0,0);pixels=ctx.getImageData(0,0,768,518);draw();
  }
  if(rev===revision)notice('');
 }catch(e){if(rev===revision)notice('视角读取失败，请重试。')}
}
dialog.addEventListener('keydown',e=>{if(showroom.open||e.target.tagName==='INPUT'||mode==='movie')return;if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();setView(slide+(e.key==='ArrowRight'?1:-1))}});
let start=null;
const rail=$('reel');
if(!topic)$('backward').onclick=()=>rail.scrollBy({left:-rail.clientWidth*.8,behavior:reduced?'instant':'smooth'});
if(!topic)$('forward').onclick=()=>rail.scrollBy({left:rail.clientWidth*.8,behavior:reduced?'instant':'smooth'});
function arrows(){$('backward').disabled=rail.scrollLeft<2;$('forward').disabled=rail.scrollWidth-rail.clientWidth-rail.scrollLeft<2}
if(!topic){rail.onscroll=arrows;window.addEventListener('resize',arrows)}
$('visual').addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
$('visual').addEventListener('touchend',e=>{if(start){const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.5)setView(slide+(dx<0?1:-1))}start=null},{passive:true});
function draw(){
 if(!pixels)return;
 if(compare||!selected){ctx.putImageData(pixels,0,0);return}
 const c=[1,3,5].map(p=>parseInt(selected.slice(p,p+2),16)/255),image=new ImageData(new Uint8ClampedArray(pixels.data),768,518),dst=image.data;
 // Per-view shaded base and paint response, measured at the same camera and lighting.
 for(let i=0,l=dst.length;i<l;i+=4){
  const gain=limits[l+i];if(gain<6)continue;
  const bias=limits[i],weight=Math.min(1,(gain-6)/12);
  for(let k=0;k<3;k++)dst[i+k]+=(bias+c[k]*gain-dst[i+k])*weight;
 }
 ctx.putImageData(image,0,0);
}
function updateColor(){
 const v=selected||'#326a5f';$('color').value=v;$('hex').value=v.toUpperCase();
 $('compare').textContent=compare?'返回试色':'对比原车';$('compare').disabled=!selected;
 for(const e of $('palette').children)e.setAttribute('aria-pressed',String(e.dataset.color===selected.toLowerCase()));
 draw();
}
function apply(v){selected=v;compare=false;updateColor();$('hint').textContent='在不同视角查看配色，保存后可在此浏览器恢复。'}
for(const [name,v] of Object.entries({'瓷白':'#f7f6eb','石墨':'#292d30','银灰':'#a0a6aa','朱红':'#c23527','橙黄':'#f9a723','松绿':'#326a5f','靛蓝':'#245abb','丁香':'#a593cd'})){
 const b=button('',()=>apply(v));b.title=name;b.setAttribute('aria-label',name);b.dataset.color=v;b.style.backgroundColor=v;$('palette').append(b);
}
$('color').oninput=e=>apply(e.target.value);
$('hex').onchange=e=>{const v=e.target.value.replace(/^#/,'');if(/^[\da-f]{6}$/i.test(v))apply('#'+v);else{updateColor();$('hint').textContent='请使用六位十六进制色值。'}};
$('compare').onclick=()=>{compare=!compare;updateColor()};
$('original').onclick=()=>{apply('');$('hint').textContent='已恢复原色。点击保存配色可清除已存颜色。'};
$('save').onclick=()=>{try{const k='world.paint.'+current.number;if(selected)localStorage.setItem(k,selected);else localStorage.removeItem(k);$('hint').textContent=selected?'配色已保存在当前浏览器。':'已清除保存的配色。'}catch{$('hint').textContent='浏览器未允许保存，可继续试色。'}};
// The book keeps one section in view. Within the catalogue a turn advances one batch.
const book=$('book'),screens=[...book.children],filters=$('filters'),menu=$('menu');
let screenName='top',ready=false,pageSize=8;
history.scrollRestoration='manual';
function menuOpen(show){menu.setAttribute('aria-expanded',String(show))}
menu.onclick=()=>menuOpen(menu.getAttribute('aria-expanded')!=='true');
function fit(){
 const grid=$('grid'),w=grid.clientWidth,h=grid.clientHeight;
 const cols=w<560?2:w<870?3:w<1260?4:w<1820?5:6;
 const rows=Math.min(4,Math.max(1,Math.floor((h+12)/(cols===2?176:cols===3?192:218))));
 grid.style.setProperty('--columns',cols);grid.style.setProperty('--rows',rows);
 const size=rows*cols;if(size===pageSize)return;
 const anchor=(state.page-1)*pageSize;pageSize=size;
 if(ready){state.page=1+Math.floor(anchor/size);update(false)}
}
function visit(id,save=true,instant=false){
 const dest=$(id);if(!screens.includes(dest))return;
 menuOpen(false);
 screenName=id;document.body.dataset.screen=id;
 for(const a of $('nav').children){
  if(a.hash==='#'+id&&a.pathname===location.pathname)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
 }
 for(const s of screens)s.inert=s!==dest;
 book.scrollTo({top:dest.offsetTop,behavior:instant||reduced?'instant':'smooth'});
 if(save&&ready)syncURL();tour();
 toggleHero();
}
function step(delta){
 if(screenName==='library'&&((delta>0&&state.page<pages)||(delta<0&&state.page>1))){
  go(state.page+delta);return;
 }
 const dest=screens[screens.indexOf($(screenName))+delta];
 if(dest)visit(dest.id);
}
function blocked(){return showroom.open||dialog.open||filters.open||menu.getAttribute('aria-expanded')==='true'||!!document.fullscreenElement}
let lastEvent=-1e3,lastTurn=-1e3,sum=0,coasting=false;
window.addEventListener('wheel',e=>{
 if(blocked()||e.ctrlKey||e.metaKey||e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.target.matches('select:focus,input[type=number]:focus'))return;
 e.preventDefault();
 const now=performance.now(),quiet=now-lastEvent>235;
 lastEvent=now;
 if(coasting&&(!quiet||now-lastTurn<510||Math.abs(book.scrollTop-$(screenName).offsetTop)>1))return;
 if(quiet){sum=0;coasting=false}
 sum+=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?innerHeight:1);
 if(Math.abs(sum)>=26){step(Math.sign(sum));lastTurn=now;sum=0;coasting=true}
},{passive:false});
let drag;
window.addEventListener('touchstart',e=>{
 drag=(!blocked()&&e.touches.length===1&&!e.target.closest('input,select,video'))?e.touches[0]:null;
},{passive:true});
window.addEventListener('touchmove',e=>{
 if(e.touches.length!==1)drag=null;
 if(!drag||blocked())return;
 const p=e.touches[0];
 if(Math.abs(p.clientY-drag.clientY)>Math.abs(p.clientX-drag.clientX)&&e.cancelable)e.preventDefault();
},{passive:false});
window.addEventListener('touchcancel',()=>drag=null);
window.addEventListener('touchend',e=>{
 if(!drag||blocked())return;
 const p=e.changedTouches[0],dy=drag.clientY-p.clientY,dx=drag.clientX-p.clientX;drag=null;
 if(Math.abs(dy)>40&&Math.abs(dy)>Math.abs(dx)*1.25)step(Math.sign(dy));
},{passive:true});
window.addEventListener('keydown',e=>{
 if(e.key==='Escape')menuOpen(false);
 if(blocked()||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.target.closest('input,select,textarea,video,[contenteditable]'))return;
 const delta=e.key===" "&&!e.target.closest("a,button")?(e.shiftKey?-1:1):{PageDown:1,ArrowDown:1,PageUp:-1,ArrowUp:-1}[e.key];
 if(delta){e.preventDefault();if(!e.repeat)step(delta)}
 else if(e.key==='Home'||e.key==='End'){e.preventDefault();visit(e.key==='Home'?'top':'contact-info')}
});
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');
 if(!e.target.closest('header'))menuOpen(false);
 if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 const id=a.hash.slice(1);if(!screens.includes($(id)))return;
 e.preventDefault();visit(id);
});
window.addEventListener('hashchange',()=>visit(location.hash.slice(1)||'top'));
$('filter').onclick=()=>filters.showModal();
$('apply').onclick=$('cancel').onclick=()=>filters.close();
$('reset').onclick=()=>reset();
filters.addEventListener('close',toggleHero);filters.addEventListener('click',e=>{if(e.target===filters){const r=filters.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)filters.close()}});
new ResizeObserver(()=>{fit();book.scrollTo({top:$(screenName).offsetTop,behavior:'instant'})}).observe(book);
fit();
// Copyright © 2026 Nankong. 保留所有权利
const showroom=$('showroom'),port=$('port'),surface=$('viewport'),busy3d=$('loading3d');
const libraryPath='/code-generated-world/gallery-r4/';
const until=Date.parse('2027-12-29T00:00:00+08:00');
let generation=0,engine=null,entry3d=null,loop3d=false,fromGrid=false,lastTarget=null;
const free=()=>Date.now()<until;
function labelOffer(){
 for(const el of document.querySelectorAll('[data-offer]'))el.textContent=free()?'限时免费 1 年　·　至 2027.12.28':'本期限免已结束';
 $('open3d').disabled=!free();
 document.body.classList.toggle('ended',!free());if(!free()&&showroom.open)end3d();
}
function spin3d(v){
 loop3d=v;engine?.spin(v);$('spin').setAttribute('aria-pressed',String(v));$('spin').textContent=v?'停止旋转':'自动旋转';
}
function status3d(msg){busy3d.textContent=msg;busy3d.hidden=!msg}
function end3d(){
 if(document.fullscreenElement===surface)document.exitFullscreen()?.catch(()=>{});
 if(showroom.open)showroom.close();
}
showroom.addEventListener('close',()=>{
 ++generation;engine?.clear();$('birdFrame').removeAttribute('src');$('birdFrame').hidden=true;port.hidden=false;
 if(fromGrid&&dialog.open)dialog.close();
 fromGrid=false;if(dialog.open)syncURL();lastTarget?.focus({preventScroll:true});entry3d=null;
 toggleHero();tour();
});
showroom.oncancel=e=>{e.preventDefault();end3d()};
$('end3d').onclick=end3d;
$('about3d').onclick=()=>{fromGrid=false;end3d()};
$('fit').onclick=()=>{if(entry3d==='bird')$('birdFrame').src=libraryPath+'bird/index.html?procbranch';else{spin3d(false);engine?.fit()}};
$('spin').onclick=()=>spin3d(!loop3d);
$('expand').onclick=()=>{
 if(document.fullscreenElement===surface)document.exitFullscreen().catch(()=>{});
 else if(surface.requestFullscreen)surface.requestFullscreen().catch(()=>{$('expand').hidden=true});
};
document.addEventListener('fullscreenchange',()=>{$('expand').textContent=document.fullscreenElement===surface?'退出全屏':'全屏'});
function modelURL(id){return id==='tank'?libraryPath+'tank.glb':'/'+(projects[id.slice(0,2)]||'world-field-guide')+'/models-r4/'+id.slice(0,4)+'/'+id+'.glb'}
async function exhibit(id,name,direct=false,fullscreen=false){
 $('light').hidden=id==='bird';
 $('touchTips').textContent=id==='bird'?'拖动改变视角　·　蜂鸟羽冠实时场景':'拖动旋转　·　滚轮或双指缩放　·　右键或双指平移';
 const ticket=++generation;
 lastTarget=document.activeElement;entry3d=id;fromGrid=direct;
 $('caption3d').textContent=name;
 const isBird=id==='bird',isTank=id==='tank',iso=!isBird&&!isTank&&items.get(id)?.[8]===0;
 $('kind3d').textContent=isBird?'蜂鸟羽冠 · Theo Tillberg / MIT · 实时场景':isTank?'独立建模 · 外形示意 · 非原车文件':id+(iso?' · 体积密度等值面':' · 轻量 GLB');
 $('expand').hidden=!document.fullscreenEnabled;$('about3d').hidden=!dialog.open;
 $('about3d').textContent=id.startsWith('CL')?'详情与试色':'作品详情';
 $('spin').hidden=isBird;$('spin').disabled=true;$('fit').disabled=true;
 $('spin').setAttribute('aria-pressed','false');$('spin').textContent='自动旋转';loop3d=false;
 $('retry').hidden=true;$('birdFrame').hidden=!isBird;port.hidden=isBird;
 if(!showroom.open)showroom.showModal();toggleHero();tour();
 if(!free()){status3d('本期限免已结束，仍可浏览图鉴与实渲。');return}
 if(fullscreen&&document.fullscreenEnabled&&!document.fullscreenElement)surface.requestFullscreen().catch(()=>{});
 status3d('正在加载三维预览…');
 if(isBird){
  const b=$('birdFrame');
  b.onload=()=>{if(generation!==ticket)return;
   $('fit').disabled=false;status3d('');
   b.contentWindow.addEventListener('keydown',e=>{if(e.key==='Escape')end3d()});
   b.contentWindow.addEventListener('error',()=>status3d('请开启浏览器 WebGL 以查看实时场景。'));
  };
  b.src=libraryPath+'bird/index.html?procbranch';return;
 }
 try{
  engine=await import('/code-generated-world/gallery-r4/engine.js');
  if(ticket!==generation)return;
  const ok=await engine.show(port,modelURL(id),id,()=>spin3d(false));
  if(!ok||ticket!==generation)return;
  status3d('');$('spin').disabled=false;$('fit').disabled=false;
 }catch(err){
  if(ticket!==generation)return;
  console.warn('预览未就绪',id,err.message);
  status3d('三维加载失败。请检查网络和浏览器的 WebGL 支持。');
  $('retry').hidden=false;$('retry').onclick=()=>exhibit(id,name,direct);
 }
}
$('open3d').onclick=()=>{if(current)exhibit(mode==='movie'?'bird':current.number,mode==='movie'?'蜂鸟':current.name,false,true)};
const covers=[
 ['bird','蜂鸟','蜂鸟羽冠 · Theo Tillberg / MIT',''],
 ['JZ0191','新文科楼','新文科楼 · 东南大学 C17','JZ'],
 ['SM0059','法国梧桐','法国梧桐 · 南京','SM'],
 ['tank','坦克 400','坦克 400 · 原车实渲 / 知末 1172510585','CL']
];
const photo=$('cover'),bird=$('plume'),picker=$('scenes');
let pick=topic?covers.findIndex(r=>r[3]===topic):0,tourTimer=0,tourPaused=reduced;
function selectCover(n){
 pick=(n+4)%4;
 const [id,title,credit,code]=covers[pick];
 for(const [i,b] of [...picker.children].entries())b.setAttribute('aria-pressed',String(i===pick));
 $('sceneLabel').textContent=credit+'　↗';$('top').dataset.scene=id;
 if(code)photo.src=libraryPath+code+'.webp';
 photo.hidden=!code;bird.hidden=!!code;
 $('explore').textContent=id==='tank'?'全屏看示意模型　⛶':'全屏拖动　⛶';
 $('sceneLabel').href=id==='bird'?'/code-generated-world/?case=12#cases':id==='tank'?'https://3d.znzmo.com/3dmoxing/1172510585.html':'/'+projects[id.slice(0,2)]+'/?asset='+id+'#library';
 tour();
}
function tour(){
 clearTimeout(tourTimer);
 const active=screenName==='top'&&!showroom.open&&!dialog.open&&!document.hidden;
 if(active&&!pick&&!tourPaused)bird.play().catch(()=>{});else bird.pause();
 if(active&&!tourPaused)tourTimer=setTimeout(()=>selectCover(pick+1),8500);
 $('auto').textContent=tourPaused?'▶':'Ⅱ';$('auto').setAttribute('aria-label',tourPaused?'开始轮播':'暂停轮播');
}
$('auto').onclick=()=>{tourPaused=!tourPaused;tour()};
for(const [i,entry] of covers.entries()){
 const b=button(entry[1],()=>{tourPaused=true;selectCover(i)});
 picker.append(b)
}
$('explore').onclick=()=>exhibit(covers[pick][0],covers[pick][1],false,true);
document.addEventListener('visibilitychange',()=>{tour();labelOffer()});
selectCover(pick);labelOffer();setInterval(labelOffer,30000);
$('light').onclick=()=>{surface.dataset.light=surface.dataset.light==='night'?'day':'night';$('light').textContent=surface.dataset.light==='night'?'浅色背景':'深色背景'};

const entryParams=new URLSearchParams(location.search);
const entry=location.hash.slice(1);
visit(screens.includes($(entry))?entry:entryParams.has('case')&&!topic?'cases':location.search?'library':'top',false,true);
document.documentElement.classList.add('active');

let findTags;
async function startApp(){
 const tags=import('/code-generated-world/tag-search.js?v=2').then(m=>m.loadTags())
  .catch(error=>{console.warn('暂用原图鉴检索',error);return null});
 const [db,movies,views]=await Promise.all([load('index'),topic?[]:load('cases'),load('paint')]);
 catalog=db.items.sort((a,b)=>b[8]-a[8]||a[0].localeCompare(b[0]));scenes=db.scenes;aliases=db.aliases;
 for(const [k,label] of Object.entries({seu:'数字孪生 · 东南大学',hangzhou:'城市特辑 · 杭州',netherlands:'城市特辑 · 荷兰'}))if(scenes[k])scenes[k].label=label;
 const lookup=new Map(catalog.map(r=>[r[0],r]));
 for(const [k,sc] of Object.entries(scenes)){
  if(k==='netherlands')continue;
  for(const n of sc.numbers){const names=lookup.get(n);if(names)names.tags=(names.tags||'')+' '+sc.label+(k==='seu'?' 东大':'')}
 }cases=movies;paint=views;
 for(const r of catalog){r.search=(r.slice(0,8).join(' ')+' '+categories[r[2]]+' '+(r.tags||'')+(r[3]==='3DBAG'?' 荷兰':'')).toUpperCase();items.set(r[0],r)}
 if(!topic){
 $('reel').replaceChildren(...cases.map(c=>card(c.title,c.name,c.id,'./cases/plates/'+c.id+'.webp',()=>film(c))));
 arrows();
 $('feature').onclick=e=>{e.preventDefault();film(cases.find(c=>c.id==='12'))};
 }
 // 首屏不等待额外的标签请求。标签到达后按当前条件补查，保留筛选和页码。
 const attachTags=tags.then(build=>build?.(catalog,aliases))
  .catch(error=>{console.warn('暂用原图鉴检索',error);return null});
 if(new URLSearchParams(location.search).get('q')){
  findTags=await Promise.race([attachTags,new Promise(resolve=>setTimeout(resolve,1200))]);
 }
 if(!findTags)attachTags.then(find=>{
  if(!find)return;
  findTags=find;
  if(ready&&state.q.trim())update(false,false);
 });
 readURL();fit();ready=true;update(false,false);

 const p=new URLSearchParams(location.search),id=p.get('asset')||p.get('id')||p.get('number'),c=cases.find(x=>x.id===p.get('case'));
 if(c){visit('cases',false,true);film(c)}else if(id){visit('library',false,true);await openItem(id.toUpperCase(),p.get('view')==='3d')}
}
startApp().catch(err=>{console.error(err);$('count').textContent='图鉴加载失败，请刷新重试。'});
