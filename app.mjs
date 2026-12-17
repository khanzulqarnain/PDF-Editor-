import {collect,layout,background} from './typography.mjs'
import * as pdf from './pdf.min.mjs'
pdf.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
const $=q=>document.querySelector(q),id=n=>$('#'+n),click=(n,f)=>id(n).onclick=f,cv=id('page'),box=$('dialog'),main=$('main'),file=id('file'),entry=id('entry'),sig=id('sig'),{PDFDocument,degrees}=PDFLib
const names=['Auswählen','Text','Markieren','Zeichnen','Radierer','Bild','Unterschrift','Seiten'],icons=['mouse-pointer-2','type','highlighter','pencil','eraser','image','signature','panels-top-left'],tips=['Text anklicken oder eingefügte Elemente verschieben','Auf Text oder eine freie Stelle klicken','Über den Text ziehen','Mit Finger oder Maus zeichnen','Bereich aufziehen und weiss entfernen','Bild einfügen und verschieben','Unterschrift zeichnen','']
let pages=[],i=0,tool=0,history=[],future=[],base,scale=1,ratio=2,items=[],timer,loading=false,adding=false,drag,ink='#202239',size=16,line=2,mark='#ffe14d',title='',rev=0
const current=()=>pages[i],nav=$('nav'),settings=id('settings')
nav.innerHTML=names.map((n,k)=>'<button><i data-lucide="'+icons[k]+'"></i>'+n+'</button>').join('')
lucide.createIcons()
function say(t){id('toast').textContent=t;id('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>id('toast').hidden=true,3800)}
function choose(k,act=true){
 tool=k;Array.from(nav.children).forEach((b,j)=>b.classList.toggle('on',k===j))
 id('sheet').className=k===0?'select':''
 if(!pages.length){if(act){adding=false;file.click()}return}
 settings.innerHTML='<span>'+tips[k]+'</span>'
 function btn(text,f){let b=document.createElement('button');b.textContent=text;b.onclick=f;settings.append(b)}
 function control(type,v,f){let b=document.createElement('input');b.type=type;b.value=v;b.min=1;b.max=200;b.oninput=()=>f(b.value);settings.append(b)}
 if([1,2,3].includes(k))control('color',k===2?mark:ink,v=>k===2?mark=v:ink=v)
 if(k===1||k===3)control('number',k===1?size:line,v=>k===1?size=limit(v):line=limit(v))
 if(k===5){btn('Bild wählen',()=>id('pic').click());if(act)id('pic').click()}
 if(k===6){btn('Signieren',signature);if(act)signature()}
 if(k===7){
 btn('← Verschieben',()=>move(-1));btn('Verschieben →',()=>move(1))
 btn('Drehen',()=>{record();current().rot=(current().rot+90)%360;show()})
 btn('Duplizieren',()=>{record();pages.splice(i,0,copy(current()));i++;show()})
 btn('+ PDF',()=>{adding=true;file.click()})
 btn('Seite löschen',()=>{if(pages.length===1)return say('Die letzte Seite bleibt erhalten.');record();pages.splice(i,1);i=Math.min(i,pages.length-1);show()})
 }}
function move(d){if(!pages[i+d])return;record();let p=pages.splice(i,1)[0];i+=d;pages.splice(i,0,p);show()}
Array.from(nav.children).forEach((b,k)=>b.onclick=()=>choose(k));choose(0,false)
const limit=v=>Math.max(1,Math.min(+v||1,200)),copy=p=>({...p,ops:p.ops.map(o=>({...o}))}),snapshot=()=>({pages:pages.map(copy),i})
function state(){id('undo').disabled=!history.length;id('redo').disabled=!future.length}
function record(){history.push(snapshot());if(history.length>60)history.shift();future=[];state()}
function back(a,b){if(!a.length||loading)return;b.push(snapshot());({pages,i}=a.pop());show()}
click('undo',()=>back(history,future));click('redo',()=>back(future,history))
document.onkeydown=e=>{if(!box.open&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();id(e.shiftKey?'redo':'undo').click()}}
function open(){adding=false;file.click()}
click('openFile',open);$('.drop').onclick=open
file.onchange=()=>{let f=file.files[0];if(f)load(f,adding);file.value=''}
document.ondragover=e=>{e.preventDefault();main.classList.add('over')};document.ondragleave=()=>main.classList.remove('over')
document.ondrop=e=>{e.preventDefault();main.classList.remove('over');let f=e.dataTransfer.files[0];if(f)load(f,false)}
click('sample',async()=>{
 let d=await PDFDocument.create(),p=d.addPage([595,842]),f=await d.embedFont('Helvetica-Bold')
 const draw=(t,x,y,size,b=false,c='#202239')=>p.drawText(t,{x,y,size,font:b?f:undefined,color:PDFLib.rgb(...c.slice(1).match(/../g).map(v=>parseInt(v,16)/255))})
 draw('Papier',50,770,22,true,'#6545eb');draw('BEISPIEL    /    01',445,774,11)
 draw('Mein erstes PDF',50,655,35,true);draw('Klicke auf diese Zeile, um den Text zu ändern.',50,600,17)
 draw('Probiere die Werkzeuge aus',50,510,20,true)
 ;['Markiere eine wichtige Stelle.','Ergänze deinen eigenen Text.','Unterschreibe unten auf der Linie.'].forEach((t,k)=>{draw('0'+(k+1),50,463-k*45,14,true,'#6545eb');draw(t,90,463-k*45,15)})
 p.drawLine({start:{x:50,y:165},end:{x:300,y:165},thickness:1});draw('Unterschrift',50,142,12)
 load(new File([await d.save()],'Beispiel.pdf'),false)
})
async function load(f,append){
 if(loading)return
 if(!append&&history.length&&!confirm('Dokument wechseln? Ungespeicherte Änderungen gehen verloren.'))return
 loading=true
 try{
 let bytes=new Uint8Array(await f.arrayBuffer()),doc=await pdf.getDocument({data:bytes.slice(),standardFontDataUrl:new URL('standard_fonts/',location.href).href,cMapUrl:new URL('cmaps/',location.href).href,cMapPacked:true,isEvalSupported:false,fontExtraProperties:true,useSystemFonts:false}).promise
 let list=Array.from({length:doc.numPages},(_,n)=>({doc,bytes,n,rot:0,ops:[]}))
 if(!list.length)throw Error()
 if(append){record();i=pages.length;pages.push(...list)}else{pages=list;i=0;history=[];future=[];title=f.name;id('filename').textContent=title}
 id('intro').hidden=true;settings.hidden=id('sheet').hidden=$('footer').hidden=false;choose(tool,false);await show()
 }catch(e){say('PDF konnte nicht geöffnet werden. Bitte eine ungeschützte PDF wählen.');console.error(e)}finally{loading=false}}
async function render(p){
 let pg=await p.doc.getPage(p.n+1),v=pg.getViewport({scale:1}),r=Math.min(2.5,Math.sqrt(12000000/(v.width*v.height)),7900/Math.max(v.width,v.height)),c=document.createElement('canvas')
 c.width=Math.ceil(v.width*r);c.height=Math.ceil(v.height*r)
 await pg.render({canvasContext:c.getContext('2d'),viewport:pg.getViewport({scale:r})}).promise
 return {c,r,pg,v}}
async function show(){
 const token=++rev,p=current();loading=true;id('save').disabled=true;drag=null;state()
 try{
 let {c,r,pg,v}=await render(p),tc=await pg.getTextContent(),style=collect(pg,tc,await pg.getOperatorList(),pdf.OPS)
 if(token!==rev)return
 base=c;ratio=r;items=tc.items.filter(a=>a.str?.trim()).map(a=>{
 let [a1,b,cc,d,x,y]=pdf.Util.transform(v.transform,a.transform),s=Math.hypot(cc,d)
 return {kind:'text',t:a.str,x,y:y-s*.84,w:a.width,h:s*1.06,s,original:true,...style(a,Math.hypot(a1,b)/s),skew:Math.abs(b)>.1||a1<0}
 }).filter(o=>!o.skew)
 cv.width=p.rot%180?c.height:c.width;cv.height=p.rot%180?c.width:c.height
 paint();fit();main.scrollTop=0;id('prev').disabled=!i;id('next').disabled=i===pages.length-1;id('num').textContent=(i+1)+' / '+pages.length
 }catch(e){say('Seite konnte nicht geladen werden.');console.error(e)}finally{if(token===rev){loading=false;id('save').disabled=false}}}
function resize(s){scale=Math.min(5,Math.max(.03,s));cv.style.width=cv.width/ratio*scale+'px';id('zoom').textContent=Math.round(scale*100)+' %'}
function fit(){resize(Math.min(1.3,(main.clientWidth-32)*ratio/cv.width))}
click('zoom',fit);click('minus',()=>resize(scale/1.2));click('plus',()=>resize(scale*1.2));click('prev',()=>{if(i){i--;show()}});click('next',()=>{if(i+1<pages.length){i++;show()}})
function draw(g,o){
 g.save();g.fillStyle=g.strokeStyle=o.color||'white'
 if(o.kind==='text'&&o.face)layout(g,o,true)
 else if(o.kind==='text'){g.font=(o.italic?'italic ':'')+(o.bold?'bold ':'')+o.s+'px Arial';g.fillText(o.t,o.x,o.y+.84*o.s)}
 else if(o.kind==='image')g.drawImage(o.img,o.x,o.y,o.w,o.h)
 else if(o.kind==='line'){g.lineWidth=o.line;g.lineJoin=g.lineCap='round';g.beginPath();o.points.forEach(a=>g.lineTo(...a));g.stroke()}
 else{if(o.kind==='mark'){g.globalAlpha=.48;g.globalCompositeOperation='multiply'}g.fillRect(o.x,o.y,o.w,o.h)}
 g.restore()}
function paint(temp){
 let g=cv.getContext('2d'),rot=current().rot
 g.save();g.translate(rot===90||rot===180?cv.width:0,rot>=180?cv.height:0);g.rotate(rot*Math.PI/180);g.drawImage(base,0,0);g.scale(ratio,ratio);current().ops.forEach(o=>draw(g,o));if(temp)draw(g,temp);g.restore()}
function pos(e){
 let b=cv.getBoundingClientRect(),x=(e.clientX-b.left)/scale,y=(e.clientY-b.top)/scale,W=base.width/ratio,H=base.height/ratio
 return [[x,y],[y,H-x],[W-x,H-y],[W-y,x]][current().rot/90]}
function hit(x,y){
 for(let o of [...items,...current().ops].reverse())if(['text','image','erase'].includes(o.kind)&&x>=o.x&&x<=o.x+o.w&&y>=o.y&&y<=o.y+o.h)return o.kind==='erase'?null:o}
function add(o){record();current().ops.push(o);paint()}
cv.onpointerdown=e=>{
 if(loading||drag||!e.isPrimary)return
 let [x,y]=pos(e),o=hit(x,y);cv.setPointerCapture(e.pointerId)
 if(tool<2){if(o&&!o.original){drag={x,y,o,ox:o.x,oy:o.y,snap:snapshot()};return}
 if(o||tool===1){drag={tap:true,x,y,target:o};return}else say('Wähle „Text“ zum Schreiben oder „Radierer“ für Scans.');return}
 if(tool>4)return
 drag={x,y,temp:tool===3?{kind:'line',points:[[x,y]],line,color:ink}:{kind:tool===2?'mark':'erase',x,y,w:0,h:0,color:tool===2?mark:'white'}}}
cv.onpointermove=e=>{
 if(loading||!base)return
 let [x,y]=pos(e)
 if(!drag){if(tool<2)cv.style.cursor=hit(x,y)?'pointer':tool?'text':'default';else cv.style.cursor='crosshair';return}
 if(drag.tap)return;let {o,temp:t}=drag
 if(o){o.x=drag.ox+x-drag.x;o.y=drag.oy+y-drag.y;paint();return}
 if(t.points)t.points.push([x,y]);else Object.assign(t,{x:Math.min(x,drag.x),y:Math.min(y,drag.y),w:Math.abs(x-drag.x),h:Math.abs(y-drag.y)})
 paint(t)}
cv.onpointerup=()=>{
 if(!drag)return
 if(drag.tap){let {target,x,y}=drag;drag=null;edit(target,x,y);return}let {o,temp:t,snap,ox,oy}=drag;drag=null
 if(o){if(Math.hypot(o.x-ox,o.y-oy)<3/scale){o.x=ox;o.y=oy;paint();edit(o)}else{history.push(snap);future=[];state()}}
 else if(t.points?.length>1||t.w*t.h>1)add(t)}
cv.onpointercancel=()=>{if(drag?.o)Object.assign(drag.o,{x:drag.ox,y:drag.oy});drag=null;paint()}
click('cancel',()=>box.close())
function edit(o,x,y){
 let img=o?.kind==='image'
 $('h2').textContent=img?'Bildgrösse':o?'Text bearbeiten':'Text hinzufügen'
 entry.hidden=img;sig.hidden=true;entry.value=o?.t||'';id('remove').hidden=!o
 id('opts').innerHTML=img?'Breite <input type="number" id="sz">':'Grösse <input type="number" id="sz"> <input type="color" id="color"> <label><input type="checkbox" id="bold"> Fett</label> <label><input type="checkbox" id="italic"> Kursiv</label><div id="fontinfo"></div>'
 const initial=img?Math.round(o.w):+(o?.s||size).toFixed(4)
 id('sz').step='any';id('sz').value=initial
 function candidate(){
  const s=+id('sz').value===initial&&o?.s?o.s:limit(id('sz').value)
  const result={...o,kind:'text',original:false,t:entry.value,x:o?.x??x,y:(o?o.y+.84*o.s:y)-s*.84,s,h:1.1*s,color:id('color').value,bold:id('bold').checked,italic:id('italic').checked}
  if(result.italic&&!result.face)result.face={css:'Arial',name:'Arial'}
  let metrics=layout(cv.getContext('2d'),result)
  result.w=metrics.width
  if(o?.face){
   id('fontinfo').textContent=o.face.name+(metrics.missing?' · Ersatzschrift für nicht verfügbare Zeichen':' · Originalschrift')+(result.x+result.w>base.width/ratio?' · Text reicht über den Seitenrand':'')
  }
  return result
 }
 if(!img){
  id('color').value=o?.color||ink;id('bold').checked=!!o?.bold;id('italic').checked=!!o?.italic
  entry.oninput=id('opts').oninput=candidate;candidate()
 }else id('opts').oninput=null
 function apply(del){
 if(!del&&o&&!img&&o.t===entry.value&&o.bold===id('bold').checked&&!!o.italic===id('italic').checked&&o.color===id('color').value&&+id('sz').value===initial){box.close();return}
 record();let ops=current().ops
 if(o?.original)ops.push({kind:'erase',color:background(base,ratio,o),x:o.x-.5,y:o.y-1,w:o.w+1,h:o.h+2})
 else if(o)ops.splice(ops.indexOf(o),1)
 if(!del){
 if(img){let w=Math.max(5,+id('sz').value);ops.push({...o,w,h:o.h*w/o.w})}
 else if(entry.value)ops.push(candidate())}
 box.close();paint()}
 click('remove',()=>apply(true));click('ok',()=>apply(false));entry.onkeydown=e=>{if(e.key==='Enter')apply(false)};box.showModal();if(!img)entry.select()}
function image(src){
 let img=new Image();img.onload=()=>{let W=base.width/ratio,H=base.height/ratio,w=Math.min(W*.42,H*.5*img.width/img.height),h=w*img.height/img.width
 add({kind:'image',img,x:(W-w)/2,y:(H-h)/2,w,h});choose(0);say('Zum Verschieben ziehen, zum Anpassen anklicken.')};img.onerror=()=>say('Bildformat nicht unterstützt.');img.src=src}
id('pic').onchange=e=>{let f=e.target.files[0];if(f)image(URL.createObjectURL(f));e.target.value=''}
function signature(){
 $('h2').textContent='Unterschrift zeichnen';entry.hidden=true;sig.hidden=false;id('opts').innerHTML='';id('remove').hidden=false
 let g=sig.getContext('2d'),down=false,clear=()=>g.clearRect(0,0,820,320);clear();click('remove',clear)
 sig.onpointerdown=e=>{sig.setPointerCapture(e.pointerId);down=true;g.beginPath();g.lineWidth=4;g.lineCap='round';g.strokeStyle='#152447';sig.onpointermove(e)}
 sig.onpointermove=e=>{if(down){g.lineTo(e.offsetX*820/sig.clientWidth,e.offsetY*320/sig.clientHeight);g.stroke()}}
 sig.onpointerup=()=>down=false;click('ok',()=>{box.close();image(sig.toDataURL())});box.showModal()}
click('save',async()=>{
 if(loading)return
 loading=true;id('save').disabled=true
 const list=pages.map(copy)
 try{
 let out=await PDFDocument.create(),docs=new Map(),fonts=[await out.embedFont('Helvetica'),await out.embedFont('Helvetica-Bold')]
 for(let p of list){
 let page
 if(!p.ops.length){
 if(!docs.has(p.doc))docs.set(p.doc,await PDFDocument.load(p.bytes))
 ;[page]=await out.copyPages(docs.get(p.doc),[p.n]);out.addPage(page)
 }else{
 let {c,r,v}=await render(p),g=c.getContext('2d'),text=[]
 g.scale(r,r)
 for(let o of p.ops){
 if(o.kind==='text'&&!o.face&&!o.italic&&!p.ops.slice(p.ops.indexOf(o)+1).some(a=>a.kind!=='text')){
 try{let font=fonts[+o.bold];font.encodeText(o.t);text.push({...o,font});continue}catch{}
 }
 draw(g,o)}
 page=out.addPage([v.width,v.height])
 let blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
 page.drawImage(await out.embedPng(await blob.arrayBuffer()),{x:0,y:0,width:v.width,height:v.height})
 for(let o of text)page.drawText(o.t,{x:o.x,y:v.height-o.y-.84*o.s,size:o.s,font:o.font,color:PDFLib.rgb(...o.color.slice(1).match(/../g).map(v=>parseInt(v,16)/255))})
 c.width=c.height=1
 }
 page.setRotation(degrees((page.getRotation().angle+p.rot)%360))
 }
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([await out.save()],{type:'application/pdf'}));a.download=title.replace(/\.pdf$/i,'')+'-bearbeitet.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch(e){console.error(e);say('Export fehlgeschlagen. Bitte prüfe die PDF.')}finally{loading=false;id('save').disabled=false}})
