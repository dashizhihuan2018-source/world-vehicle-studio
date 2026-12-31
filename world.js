// Copyright © 2026 Nankong. 保留所有权利
'use strict';
const $=id=>document.getElementById(id);
function node(tag,content,kind){const el=document.createElement(tag);if(content!=null)el.textContent=content;if(kind)el.className=kind;return el}
function button(text,onclick){const b=node('button',text);b.type='button';b.onclick=onclick;return b}
function external(text,href){const a=node('a',text+' ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a}
const topic=document.body.dataset.topic||'';
const projects={JZ:'world-building-atlas',SM:'world-plant-atlas',CL:'world-vehicle-studio'};
function folder(id){const prefix=id.slice(0,2);return !topic&&Object.hasOwn(projects,prefix)?'/'+projects[prefix]+'/':'./'}
async function load(path){const r=await fetch(folder(path)+'data/'+path+'.json?v=hd6-273');if(!r.ok)throw Error(path);return r.json()}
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
 state={section:p.get('section')||'',sort:p.get('sort')==='number'?'number':'',collection:p.get('collection')||'',category:p.get('category')||'',source:p.get('source')||'',set:p.get('set')||'',place:p.get('place')||'',q:p.get('q')||'',page:Number(p.get('page'))||1};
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
 paintTaxonomy();
 options('set','全部用途',Object.keys(group?.sets||{}));
 const members=group?new Set(state.set?group.sets[state.set]:group.numbers):null;
 const raw=state.q.trim().toUpperCase(),terms=(aliases[raw]||raw).split(/\s+/).filter(Boolean);
 list=catalog.filter(r=>(!members||members.has(r[0]))&&(!state.category||state.category===r[2])
  &&(!state.source||(state.source==='atlas'?!!r[3]:state.source==='people'?r[2]==='people':r[3]===state.source)));
 if(state.section&&findTags)list=list.filter(r=>findTags.tree.paths.get(r[0])?.includes(state.section));
 if(terms.length)list=findTags?findTags(list,state.q):list.filter(r=>terms.every(t=>r.search.includes(t)));
 const cities=[...new Set(list.filter(r=>r[3]==='3DBAG').map(r=>r[4]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
 options('place','全部城市',cities);
 if(state.sort==='number')list.sort((a,b)=>a[0].localeCompare(b[0]));
 if(state.place)list=list.filter(r=>r[4]===state.place);
 pages=Math.max(1,Math.ceil(list.length/pageSize));state.page=Math.max(1,Math.min(pages,Math.floor(state.page)||1));
 $('count').textContent=(list.length===catalog.length?'共 '+fmt(list.length)+' 件':fmt(list.length)+' / '+fmt(catalog.length)+' 件');
 $('notice').hidden=!!list.length&&!aliases[raw];
 $('notice').textContent=!list.length?'没有找到对应作品，请更换关键词或重置筛选。':aliases[raw]?'该树种已合并到 '+aliases[raw]+'。':'';
 const filtersCount=['section','source','set','collection','place','category'].filter(k=>state[k]).length;
 $('filter').lastElementChild.textContent=state.section?' · '+state.section:filtersCount?' · '+filtersCount:'';
 $('apply').textContent='查看 '+fmt(list.length)+' 件';
 renderPage(save);
}
function originalImage(r,i=0){return folder(r[0])+(r[3]?'views/'+r[0].slice(0,4)+'/'+r[0]+'-'+i+(r[2]==='people'?'.webp':'.avif'):'plates/'+r[0]+'.webp')}
function imagePath(r,i=0){return originalImage(r,i)+(r[0].startsWith('JZ01')?'?v=seu273':'')}
function precision(n){return n>=10000?(n/10000).toLocaleString('zh-CN',{maximumFractionDigits:1})+' 万面':n?fmt(n)+' 面':'体积素材'}
function modelCard(r){
 const tag=Object.hasOwn(paint,r[0])?'试色':null;
 const b=card(r[1],categories[r[2]]+' · '+precision(r[8]),r[0],imagePath(r),()=>openItem(r[0],true),tag);
 if(!r[8])b.dataset.volume='true';b.dataset.faces=r[8];b.setAttribute('aria-label',r[1]+(free()&&r[8]?'，全屏查看 GLB':'，查看详情'));b.title=r[1]+(r[8]?' · 网格三角面 '+fmt(r[8]):'');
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
 shownPath='';$('detailPath').replaceChildren();$('detailLabels').textContent='';
 provide($('assetOffer'),type==='movie'?'':a.number);
 $('open3d').hidden=type==='movie'&&a.id!=='12';
 $('open3d').textContent=type==='movie'?'全屏拖动 ⛶':'全屏 GLB ⛶';
 ++revision;mode=type;current=a;slide=0;pixels=limits=null;compare=false;selected='';
 $('image').hidden=type!=='still';canvas.hidden=type!=='car';$('film').hidden=type!=='movie';
 $('colors').hidden=type!=='car';$('actions').hidden=type==='movie';
 $('angles').replaceChildren();$('angles').hidden=type==='movie'||(a.views===1&&type!=='car');
 $('number').textContent=type==='movie'?'Codevember 2026　/　'+a.id:a.number+'　/　'+categories[a.category];
 $('title').textContent=type==='movie'?a.title+' · '+a.name:a.name;
 $('description').textContent=a.description||'';$('facts').replaceChildren();$('credit').replaceChildren();
 paintTaxonomy();$('copy').textContent='复制编号';notice('');if(!dialog.open)dialog.showModal();dialog.scrollTop=0;dialog.querySelector('.panel').scrollTop=0;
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
  open(a,vehicle?'car':'still');$('open3d').hidden=!r[8];
  if(direct&&free()&&r[8]){exhibit(n,a.name,true);syncURL()}
  if(id!==n)$('number').textContent+='　原编号 '+id;
  if(vehicle){
   try{const color=localStorage.getItem('world.paint.'+n);if(/^#[0-9a-f]{6}$/i.test(color))selected=color}catch{}
   $('hint').textContent=selected?'已恢复此浏览器保存的配色。':'八个实渲视角可试色，配色仅保存在当前浏览器。';
   updateColor();setView(paint[n]);
  }else setView(0);
  fact('学名',a.taxon);fact('科名',a.family);fact('场景',a.scene);fact('登记年份',a.year);fact('高度',a.height,' m');fact('冠幅',a.crown,' m');fact('胸径',a.dbh,' cm');fact('占地',a.area,' m²');fact('实测记录',a.measurement);
  fact('网格三角面',r[8]?fmt(r[8]):null);if(a.triangles>r[8])fact('含实例面数',fmt(a.triangles));fact('细节',a.structure);fact('观察',a.viewNote);fact('作者',a.author);fact('许可',a.license?.includes('南空原创')?'南空原创部分保留版权，仅供个人非商用。第三方材料沿用原许可。':a.license);
  if(a.url)$('credit').append(external('原始出处',a.url));if(a.licenseUrl)$('credit').append(external('许可',a.licenseUrl));
  if(a.commonNameSource)$('credit').append(external('中文名来源',a.commonNameSource));
  if(a.attribution&&a.attribution!==a.author)addNotes(a.attribution);
  if(a.modifier)addNotes(String(a.modifier));
  for(const line of a.notes||[])addNotes(line);
  if(vehicle)addNotes('配色为浏览器中的实渲图试色效果，局部材质及反光可能存在色差。');
  addNotes(r[8]?'高精度成品保留场景网格。部分贴图经过转码。':'下载提供原始 OpenVDB 体积文件。');
  addNotes(free()?'本站下载限免至 2027 年 12 月 30 日。'+licence(n):'本期限免已结束。已下载作品的个人非商用使用不受影响。');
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
function blocked(){return directory.open||help.open||showroom.open||dialog.open||filters.open||menu.getAttribute('aria-expanded')==='true'||!!document.fullscreenElement}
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
window.addEventListener('hashchange',()=>{const dest=location.hash.slice(1)||'top';visit(dest);openAnchor(dest)});
$('filter').onclick=()=>filters.showModal();
$('apply').onclick=$('cancel').onclick=()=>filters.close();
$('reset').onclick=()=>reset();
filters.addEventListener('close',toggleHero);filters.addEventListener('click',e=>{if(e.target===filters){const r=filters.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)filters.close()}});
new ResizeObserver(()=>{fit();book.scrollTo({top:$(screenName).offsetTop,behavior:'instant'})}).observe(book);
fit();
// Copyright © 2026 Nankong. 保留所有权利
const showroom=$('showroom'),port=$('port'),surface=$('viewport'),busy3d=$('loading3d');
const libraryPath='/code-generated-world/gallery-r4/';
// 站内主导航与图鉴筛选共用一份分类清单。
const directory=$('directory'), help=$('help'), branch=$('branches');
let shownPath,focusBranch='';
const browseTaxonomy=()=>{
 menuOpen(false);visit('library',true,true);
 if(!directory.open)directory.showModal();
 renderTaxonomy(state.section||'');
};
function renderTaxonomy(name=''){
 const index=findTags?.tree;
 if(!index)return;
 const target=index.lookup.get(name)||index.root;
 focusBranch=target===index.root?'':target.label;
 const ancestors=[];
 for(let a=target;a;a=a.parent)ancestors.unshift(a);
 const crumbs=ancestors.map((a,i)=>{
  const b=button(a.label,()=>renderTaxonomy(a===index.root?'':a.label));
  if(i===ancestors.length-1)b.setAttribute('aria-current','true');
  return b;
 });
 $('crumbs').replaceChildren(...crumbs);
 $('branchAll').textContent=(focusBranch?'查看'+focusBranch:'查看全部')+' · '+fmt(target.count)+' 件';
 const groups=document.createDocumentFragment();
 const add=(parent,heading)=>{
  const group=node('div',null,'tax-group');
  if(heading){
   const h=button(parent.label,()=>renderTaxonomy(parent.label));
   h.className='tax-heading';h.append(node('small',fmt(parent.count)+'　›'));group.append(h);
  }
  const line=node('div',null,'row');
  for(const item of parent.children.values()){
   const deep=item.children.size>0;
   const b=button(item.label,()=>deep?renderTaxonomy(item.label):choose(item.label));
   b.dataset.path=item.label;
   b.append(node('small',fmt(item.count)+(deep?' ›':'')));
   line.append(b);
  }
  group.append(line);groups.append(group);
 };
 if(target===index.root){
  for(const name of ['建筑与空间','自然与环境','人物与生活','交通与工业']){
   const g=target.children.get(name);if(g)add(g,true);
  }
 }else if(target.children.size)add(target,false);
 else add(target.parent,false);
 branch.replaceChildren(groups);
 directory.scrollTop=0;
}
function choose(section){
 clearTimeout(timer);
 // 分类清单显示全库计数。进入分类时从一组干净的条件开始，之后可叠加任意搜索和场景。
 state={sort:state.sort,section,page:1,collection:'',category:'',source:'',place:'',set:'',q:''};
 $('special').value=$('q').value='';
 directory.close();filters.close();visit('library',false,true);update();
}
function paintTaxonomy(){
 const index=findTags?.tree;
 const name=index?.lookup.has(state.section)?state.section:'';
 const el=$('categoryChoice');
 el.textContent=name||'分类清单';$('uncategorize').setAttribute('aria-pressed',String(!name&&!state.category));el.setAttribute('aria-pressed',String(!!name));
 if(!index)return;
 if(state.section&&!name)state.section='';
 const path=index.paths.get(current?.number);
 if(path&&shownPath!==current.number){
  shownPath=current.number;
  $('detailPath').replaceChildren(...path.map(x=>button(x,()=>{dialog.close();choose(x)})));
  $('detailLabels').textContent=index.labels(current.number).filter(x=>x.length<=15).slice(0,12).join(' · ');
 }
}
$('branchAll').onclick=()=>choose(focusBranch);
$('categoryChoice').onclick=browseTaxonomy;
$('uncategorize').onclick=()=>{state.section='';state.category='';update()};
$('navCategories').onclick=e=>{e.preventDefault();browseTaxonomy()};
$('navHelp').onclick=e=>{e.preventDefault();menuOpen(false);help.showModal();tour()};
$('helpBrowse').onclick=()=>{help.close();browseTaxonomy()};
$('helpContact').onclick=()=>{help.close();visit('contact-info')};
for(const panel of [directory,help]){
 panel.addEventListener('close',tour);panel.querySelector('[data-close]').onclick=()=>panel.close();
 panel.addEventListener('click',e=>{
  if(e.target!==panel)return;
  const r=panel.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
 });
}
function openAnchor(anchor){
 if(anchor==='categories')browseTaxonomy();
 if(anchor==='usage'||anchor==='notes'){menuOpen(false);if(!help.open)help.showModal();tour()}
}

const until=Date.parse('2027-12-31T00:00:00+08:00');
let generation=0,engine=null,entry3d=null,loop3d=false,fromGrid=false,lastTarget=null;
const free=()=>Date.now()<until;
function labelOffer(){
 for(const el of document.querySelectorAll('[data-offer]'))el.textContent=free()?(el.closest('.vfoot')&&entry3d&&!ownWork.has(entry3d)?'第三方素材 · 按原许可使用':'原创限免一年 · 禁止商用'):'本期限免已结束';
 if(!free())for(const a of [$('assetOffer'),$('viewerOffer')]){a.hidden=true;a.removeAttribute('href')}
 $('open3d').disabled=!free();
 document.body.classList.toggle('ended',!free());if(!free()&&showroom.open&&entry3d!=='bird')end3d();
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
const volumesHD={"CL": [[113, "world-hd-motor-people"]], "RW": [[12, "world-hd-motor-people"]], "JZ": [[225, "world-hd-architecture"], [6859, "world-hd-city"]], "PJ": [[260, "world-hd-city"]], "SM": [[79, "world-hd-botany"], [1197, "world-hd-trees-1"], [2315, "world-hd-trees-2"], [3433, "world-hd-trees-3"]], "DW": [[113, "world-hd-wildlife"]], "TQ": [[16, "world-hd-wildlife"], [79, "world-hd-landscape"]], "DL": [[99, "world-hd-land"], [153, "world-hd-landscape"]], "ST": [[78, "world-hd-water"], [103, "world-hd-landscape"]]};
const ownWork=new Set(["PJ0110", "PJ0117", "PJ0118", "PJ0119", "PJ0120", "PJ0121", "PJ0122", "PJ0123", "PJ0124", "PJ0125", "PJ0126", "PJ0127", "PJ0128", "PJ0129", "PJ0130", "PJ0131", "PJ0132", "PJ0133", "PJ0134", "PJ0168", "PJ0169", "PJ0170", "PJ0171", "PJ0172", "PJ0173", "PJ0174", "PJ0175", "PJ0176", "PJ0177", "PJ0178", "PJ0179", "PJ0196", "PJ0197", "PJ0198", "PJ0199", "ST0100", "ST0101", "ST0102", "ST0103", "ST0001", "ST0002", "ST0003", "ST0004", "ST0005", "ST0006", "ST0007", "ST0008", "ST0009", "ST0010", "ST0011", "ST0012", "ST0013", "ST0014", "ST0015", "ST0016", "ST0017", "ST0018", "ST0019", "ST0020", "ST0021", "ST0022", "ST0023", "ST0024", "ST0025", "ST0026", "ST0027", "ST0028", "ST0029", "ST0030", "ST0031", "ST0032", "ST0033", "ST0034", "ST0035", "ST0036", "ST0037", "ST0038", "ST0039", "ST0040", "ST0041", "ST0042", "ST0043", "ST0044", "ST0045", "ST0046", "ST0047", "ST0048", "ST0049", "ST0050", "ST0051", "ST0052", "ST0053", "ST0054", "ST0055", "ST0056", "ST0057", "ST0058", "ST0059", "ST0060", "ST0061", "ST0062", "ST0063", "ST0064", "ST0065", "ST0066", "ST0067", "ST0068", "ST0072", "ST0073", "ST0074", "ST0075", "ST0076", "ST0077", "ST0079", "ST0080", "ST0081", "ST0082", "ST0083", "ST0084", "ST0085", "ST0086", "ST0087", "ST0088", "ST0089", "ST0090", "ST0091", "ST0092", "ST0093", "ST0094", "ST0095", "ST0096", "ST0097", "ST0098", "ST0099", "PJ0001", "PJ0002", "PJ0003", "PJ0004", "PJ0005", "PJ0006", "PJ0007", "PJ0008", "PJ0009", "PJ0010", "PJ0011", "PJ0025", "PJ0026", "PJ0027", "PJ0028", "PJ0029", "PJ0030", "PJ0031", "PJ0032", "PJ0033", "DL0001", "DL0002", "DL0003", "DL0004", "DL0005", "DL0006", "DL0007", "DL0008", "DL0009", "DL0010", "DL0038", "DL0039", "DL0040", "DL0041", "DL0042", "DL0043", "DL0044", "DL0045", "DL0055", "DL0056", "DL0057", "DL0058", "DL0075", "DL0076", "DL0077", "DL0078", "DL0079", "DL0082", "DL0083", "DL0084", "DL0085", "DL0086", "DL0087", "DL0088", "DL0089", "DL0090", "DL0091", "DL0092", "DL0093", "DL0094", "DL0095", "DL0096", "DL0097", "DL0098", "DL0099", "TQ0001", "TQ0002", "TQ0003", "TQ0004", "TQ0005", "TQ0006", "TQ0007", "TQ0008", "TQ0009", "TQ0010", "TQ0021", "TQ0022", "TQ0023", "TQ0024", "TQ0025", "TQ0026", "TQ0027", "TQ0028", "TQ0029", "TQ0030", "TQ0031", "TQ0032", "TQ0033", "TQ0034", "TQ0035", "TQ0036", "TQ0037", "TQ0041", "TQ0042", "TQ0043", "TQ0044", "TQ0045", "TQ0046", "TQ0052", "TQ0053", "TQ0054", "TQ0055", "TQ0056", "TQ0057", "TQ0058", "TQ0059", "TQ0060", "TQ0067", "TQ0068", "TQ0070", "TQ0073", "TQ0074", "TQ0075", "TQ0076", "TQ0077", "DL0100", "DL0101", "DL0102", "DL0103", "DL0104", "DL0105", "DL0106", "DL0107", "DL0108", "DL0109", "DL0110", "DL0111", "DL0112", "DL0113", "DL0114", "DL0115", "DL0116", "DL0117", "DL0118", "DL0119", "DL0120", "DL0121", "DL0122", "DL0123", "DL0124", "DL0125", "DL0126", "DL0127", "DL0128", "DL0129", "DL0130", "DL0131", "DL0132", "DL0133", "DL0134", "DL0135", "DL0136", "DL0137", "DL0138", "DL0139", "DL0140", "DL0141", "DL0142", "DL0143", "DL0144", "DL0145", "DL0146", "DL0147", "DL0148", "DL0149", "DL0150", "DL0151", "DL0152", "DL0153", "PJ0200", "PJ0201", "PJ0202", "PJ0203", "PJ0204", "PJ0205", "PJ0206", "PJ0207", "PJ0208", "PJ0209", "PJ0210", "PJ0211", "PJ0212", "PJ0213", "PJ0214", "PJ0215", "PJ0216", "PJ0217", "PJ0218", "PJ0219", "PJ0220", "PJ0221", "PJ0222", "PJ0223", "PJ0224", "PJ0225", "PJ0226", "PJ0227", "PJ0228", "PJ0253", "PJ0254", "PJ0255", "PJ0256", "PJ0257", "PJ0258", "PJ0259", "PJ0260", "DW0001", "DW0002", "DW0003", "DW0004", "DW0005", "DW0006", "DW0007", "DW0008", "DW0009", "DW0010", "DW0028", "DW0029", "DW0030", "DW0031", "DW0032", "JZ0200", "JZ0201", "JZ0202", "JZ0203", "JZ0204", "JZ0205", "JZ0206", "JZ0207", "JZ0208", "JZ0209", "JZ0210", "JZ0211", "JZ0212", "JZ0213", "JZ0214", "JZ0215", "JZ0216", "JZ0217", "JZ0218", "JZ0219", "JZ0220", "JZ0221", "JZ0222", "JZ0223", "JZ0224", "JZ0225", "JZ0100", "JZ0101", "JZ0102", "JZ0103", "JZ0104", "JZ0105", "JZ0106", "JZ0107", "JZ0108", "JZ0109", "JZ0110", "JZ0111", "JZ0112", "JZ0113", "JZ0114", "JZ0115", "JZ0116", "JZ0117", "JZ0118", "JZ0119", "JZ0120", "JZ0121", "JZ0122", "JZ0123", "JZ0124", "JZ0125", "JZ0126", "JZ0127", "JZ0128", "JZ0129", "JZ0130", "JZ0131", "JZ0132", "JZ0133", "JZ0134", "JZ0135", "JZ0136", "JZ0137", "JZ0138", "JZ0139", "JZ0140", "JZ0141", "JZ0142", "JZ0143", "JZ0144", "JZ0145", "JZ0146", "JZ0147", "JZ0148", "JZ0149", "JZ0150", "JZ0151", "JZ0152", "JZ0153", "JZ0154", "JZ0155", "JZ0156", "JZ0157", "JZ0158", "JZ0159", "JZ0160", "JZ0161", "JZ0162", "JZ0173", "JZ0174", "JZ0175", "JZ0176", "JZ0177", "JZ0178", "JZ0179", "JZ0180", "JZ0181", "JZ0182", "JZ0183", "JZ0184", "JZ0185", "JZ0186", "JZ0187", "JZ0188", "JZ0189", "JZ0190", "JZ0191", "JZ0192", "JZ0193", "JZ0194", "JZ0195", "JZ0196", "JZ0197", "JZ0198", "JZ0199", "JZ0001", "JZ0002", "JZ0003", "JZ0004", "JZ0005", "JZ0006", "JZ0007", "JZ0008", "JZ0009", "JZ0010", "JZ0028", "JZ0029", "JZ0030", "JZ0031", "JZ0032", "JZ0033", "JZ0034", "JZ0035", "JZ0036", "JZ0037", "JZ0042", "JZ0043", "JZ0044", "JZ0045", "JZ0046", "JZ0047", "JZ0048", "JZ0077", "JZ0078", "JZ0079", "JZ0080", "JZ0081", "JZ0082", "JZ0083", "JZ0084", "JZ0085", "JZ0086", "JZ0087", "JZ0088", "JZ0089", "JZ0090", "JZ0091", "JZ0092", "JZ0093", "JZ0094", "JZ0095", "JZ0096", "JZ0097", "JZ0098", "JZ0099", "CL0001", "CL0002", "CL0003", "CL0004", "CL0005", "CL0006", "CL0007", "CL0008", "CL0009", "CL0010", "CL0027", "CL0028", "CL0029", "CL0030", "CL0031", "CL0032", "CL0033", "CL0034", "CL0035", "CL0108", "CL0109", "CL0110", "CL0112", "SM0060", "SM0001", "SM0002", "SM0003", "SM0004", "SM0005", "SM0006", "SM0007", "SM0008", "SM0009", "SM0010", "SM0025", "SM0026", "SM0027", "SM0028", "SM0029", "SM0030", "SM0031", "SM0039", "SM0045", "SM0046", "SM0047", "SM0048", "SM0052", "SM0053", "SM0054", "SM0055", "SM0056", "SM0057", "SM0058", "SM0059", "SM0062", "SM0066", "SM0071", "SM0072"]);
const deliveries=new Set();
function modelURL(id){
 const book=volumesHD[id.slice(0,2)]?.find(([hi])=>Number(id.slice(2))<=hi);
 if(!book||!/^([A-Z]{2})\d{4}$/.test(id))throw Error('无对应模型');
 return '/'+book[1]+'/hd/'+id.slice(0,4)+'/'+id+'.glb'+(id.startsWith('JZ01')?'?v=seu273':'');
}
function licence(id){
 return ownWork.has(id)?'南空原创部分禁止商用，已下载模型可继续个人非商用使用。第三方材料按原许可。':'第三方素材按详情所列原许可使用。';
}
function provide(a,id){
 a.hidden=true;a.onclick=null;a.removeAttribute('href');a.removeAttribute('download');
 if(!free()||!id||id==='bird'||(!items.has(id)&&!['CL0013','JZ0191','SM0059'].includes(id))||items.get(id)?.[3]==='nvidia')return;
 const vdb=items.get(id)?.[8]===0;
 const label=vdb?'下载原始 VDB':'下载高精度 GLB';
 a.textContent=label;a.title=licence(id);a.hidden=false;
 a.href=vdb?'/world-field-guide/volume/'+id+'.vdb':modelURL(id);
 a.download=id+(vdb?'.vdb':'.glb');
 a.onclick=async e=>{
  if(!free()){e.preventDefault();a.hidden=true;return}
  if(vdb)return;
  e.preventDefault();
  if(deliveries.has(id))return;
  deliveries.add(id);
  const url=a.href;
  const say=s=>{if(a.href===url)a.textContent=s};
  try{
   say('准备下载…');
   const m=await import('/code-generated-world/download.js?v=hd6');
   const file=await m.standalone(url,say);
   if(!free())return;
   const link=document.createElement('a');
   link.href=URL.createObjectURL(file);link.download=id+'.glb';
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(link.href),60000);say(label);
  }catch(e){console.warn('下载失败',id,e.message);say('重试下载')}
  finally{deliveries.delete(id)}
 };
}

async function exhibit(id,name,direct=false,fullscreen=false){
 $('light').hidden=id==='bird';
 $('touchTips').textContent=id==='bird'?'拖动改变视角　·　蜂鸟羽冠实时场景':'拖动旋转　·　滚轮或双指缩放　·　右键或双指平移';
 const ticket=++generation;
 lastTarget=document.activeElement;entry3d=id;fromGrid=direct;
 $('caption3d').textContent=name;
 const isBird=id==='bird';
 provide($('viewerOffer'),id);
 $('kind3d').textContent=isBird?'蜂鸟羽冠 · Theo Tillberg / MIT · 实时场景':id+' · 高精度 GLB';
 const banner=document.querySelector('.vfoot [data-offer]');
 banner.hidden=isBird;banner.textContent=ownWork.has(id)?'原创限免一年 · 禁止商用':'第三方素材 · 按原许可使用';
 $('expand').hidden=!document.fullscreenEnabled;$('about3d').hidden=!dialog.open;
 $('about3d').textContent=id.startsWith('CL')?'详情与试色':'作品详情';
 $('spin').hidden=isBird;$('spin').disabled=true;$('fit').disabled=true;
 $('spin').setAttribute('aria-pressed','false');$('spin').textContent='自动旋转';loop3d=false;
 $('retry').hidden=true;$('birdFrame').hidden=!isBird;port.hidden=isBird;
 if(!showroom.open)showroom.showModal();toggleHero();tour();
 if(!free()&&!isBird){status3d('本期限免已结束，仍可浏览图鉴与实渲。');return}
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
  engine=await import('/code-generated-world/engine-hd.js?v=hd6');
  if(ticket!==generation)return;
  const ok=await engine.show(port,modelURL(id),id,()=>spin3d(false),note=>{if(ticket===generation)status3d(note)});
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
 ['CL0013','路虎卫士','路虎卫士 110 · meeww / CC BY 4.0','CL']
];
const photo=$('cover'),bird=$('plume'),picker=$('scenes');
let pick=topic?covers.findIndex(r=>r[3]===topic):0,tourTimer=0,tourPaused=reduced;
function selectCover(n){
 pick=(n+4)%4;
 const [id,title,credit,code]=covers[pick];
 for(const [i,b] of [...picker.children].entries())b.setAttribute('aria-pressed',String(i===pick));
 $('sceneLabel').textContent=credit+'　↗';$('top').dataset.scene=id;
 if(code)photo.src=libraryPath+code+'.webp?v=hd6';
 photo.hidden=!code;bird.hidden=!!code;
 $('explore').textContent='全屏拖动　⛶';
 $('sceneLabel').href=id==='bird'?'/code-generated-world/?case=12#cases':'/'+projects[id.slice(0,2)]+'/?asset='+id+'#library';
 tour();
}
function tour(){
 clearTimeout(tourTimer);
 const active=screenName==='top'&&!showroom.open&&!dialog.open&&!help.open&&!document.hidden;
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
 const tags=import('/code-generated-world/tag-search.js?v=hd6a').then(m=>m.loadTags())
  .catch(error=>{console.warn('暂用名称和编号检索',error);return null});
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
  .catch(error=>{console.warn('暂用名称和编号检索',error);return null});
 if(entryParams.get('q')||entryParams.has('section')){
  findTags=await Promise.race([attachTags,new Promise(resolve=>setTimeout(resolve,1200))]);
 }
 if(!findTags)attachTags.then(find=>{
  if(!find){$('branches').textContent='分类加载失败，请刷新重试。';return;}
  findTags=find;
  if(ready){if(state.q.trim()||state.section)update(false,false);else paintTaxonomy();if(directory.open)renderTaxonomy(state.section)}
 });
 readURL();fit();ready=true;update(false,false);if(!entryParams.has('asset')&&!entryParams.has('case'))openAnchor(entry);

 const p=new URLSearchParams(location.search),id=p.get('asset')||p.get('id')||p.get('number'),c=cases.find(x=>x.id===p.get('case'));
 if(c){visit('cases',false,true);film(c)}else if(id){visit('library',false,true);await openItem(id.toUpperCase(),p.get('view')==='3d')}
}
startApp().catch(err=>{console.error(err);$('count').textContent='图鉴加载失败，请刷新重试。'});
