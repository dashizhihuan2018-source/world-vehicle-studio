// Copyright © 2026 Nankong. 保留所有权利
(()=>{
 const selected=new Set(["RW0001","RW0003","JZ0001","CL0037","RW0011","RW0004","RW0006","RW0007","SM0002","RW0009","RW0010","RW0012","SM0003","SM0005","ST0005","TQ0006","TQ0007","TQ0011","CL0013","CL0016","CL0021","CL0025","CL0026","SM0023","ST0012","ST0013","ST0015","ST0022","DW0021","DW0022","DW0023","DW0025","PJ0012","PJ0013","PJ0015","PJ0017","PJ0018","PJ0019","TQ0012","TQ0013","TQ0014","TQ0015","TQ0016","TQ0017","TQ0018","TQ0019","TQ0020","DL0027","DL0028","DL0030","DL0031","DL0034","DL0035","DL0036","JZ0037","DL0043","PJ0038","PJ0040","PJ0042","PJ0044","PJ0055","PJ0056","PJ0066","PJ0070","CL0040","CL0041","CL0048","PJ0073","PJ0080","PJ0082","PJ0084","PJ0091","PJ0094","PJ0095","DW0034","DW0035","DW0041","DW0043","DW0045","DW0046","DW0048","DW0049","DW0051","DW0055","DW0057","DW0067","DW0068","DW0069","DW0070","DW0071","DW0073","DW0074","DW0076","DW0077","DW0078","DW0082","DW0083","DW0086","DW0087","DL0046","DL0047","DL0048","DL0049","DL0050","DL0051","DL0052","DL0053","DL0059","DL0060","DL0061","DL0063","DL0065","DL0066","DL0072","DL0073","CL0050","CL0051","CL0052","CL0057","CL0062","CL0065","CL0066","JZ0040","DL0074","DL0080","DL0081","DW0091","DW0095","DW0097","DW0099","DW0100","DW0102","DW0103","DW0104","DW0106","DW0108","PJ0105","CL0073","JZ0055","JZ0058","CL0081","CL0082","CL0088","CL0090","JZ0063","JZ0064","JZ0066","JZ0067","JZ0073","ST0059","ST0060","SM0033","SM0034","SM0035","CL0092","CL0094","CL0095","CL0097","CL0098","CL0103","TQ0041","TQ0042","TQ0046","TQ0048","TQ0056","SM0045","TQ0058","TQ0059","SM0049","ST0079","DL0096","TQ0065","ST0086","ST0087","DL0107","DL0113","SM0054","TQ0066","TQ0067","TQ0070","ST0089","ST0090","JZ0085","PJ0115","PJ0116","TQ0076","JZ0089"]),base='/world-detail-collection/',text='原面数精选 · 限免一年';
 const badge=document.getElementById('collectionLink'),extra=document.getElementById('assetOffer'),bar=document.getElementById('viewerOffer');
 const until=Date.parse('2027-12-29T00:00:00+08:00');
 let available=false,checking=false,lastCheck=0;
 function link(el,id){
  if(!el)return;
  const visible=available&&Date.now()<until&&(!id||selected.has(id));
  el.hidden=!visible;
  if(!visible){el.removeAttribute('href');return}
  el.href=base+(id?'?asset='+encodeURIComponent(id):'');
  el.textContent=id?'原面数成品 · 限免下载 ↗':text+' ↗';
 }
 function paint(){
  const number=document.getElementById('number')?.textContent.match(/^([A-Z]{2}\d{4})\b/);
  const active=document.getElementById('kind3d')?.textContent.match(/^([A-Z]{2}\d{4})\b/);
  link(badge,'');link(extra,number?.[1]||'-');link(bar,active?.[1]||'-');
 }
 async function probe(){
  if(checking||document.hidden||Date.now()-lastCheck<45000)return;
  lastCheck=Date.now();checking=true;
  try{
   if(Date.now()>=until){available=false;return}
   const r=await fetch(base+'ready.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error('pending');
   const data=await r.json();
   if(!data||typeof data!=='object'||Array.isArray(data)||!Object.keys(data).length||data.ready===false||data.ok===false||['pending','building','failed','error','disabled','draft'].includes(data.status))throw Error('pending');
   const home=await fetch(base,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!home.ok||!home.headers.get('content-type')?.includes('text/html'))throw Error('pending');
   const body=await home.text();available=/<(?:html|title|main)\b/i.test(body)&&!body.includes('<title>返回作品集');
  }catch{available=false}finally{checking=false;paint()}
 }
 for(const id of ['number','kind3d']){
  const target=document.getElementById(id);if(target)new MutationObserver(paint).observe(target,{childList:true,subtree:true,characterData:true})
 }
 paint();probe();document.addEventListener('visibilitychange',probe);
 setInterval(()=>{if(available&&Date.now()>=until){available=false;paint()}else if(!available)probe()},180000);
})();
