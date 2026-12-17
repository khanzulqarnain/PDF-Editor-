// PDF.js assigns private code points to glyphs in its browser fonts.
function face(f,style){
 const name=(f?.name||style?.fontFamily||'Arial').replace(/^[A-Z]{6}\+/,'')
 const bold=!!f?.bold||/bold|black|heavy|demi|extrafett|[-,]bd\b/i.test(name)
 const italic=!!f?.italic||/italic|oblique|slant|kursiv|[-,](?:bd)?it\b/i.test(name)
 const family=name.split(/[-,]/)[0].replace(/(PS)?MT$/,'').replace(/[^a-zA-Z0-9 ]/g,'')
 const fallback=/courier|mono/i.test(name)||f?.isMonospace?'monospace':/times|garamond|georgia/i.test(name)||f?.isSerifFont?'serif':'Arial, sans-serif'
 const glyphs=new Map(),embedded=!!f?.data&&!f.disableFontFace&&!!f.loadedName
 const unit=Math.abs(f?.fontMatrix?.[0]||.001)
 if(embedded){
  for(const [code,value] of Object.entries(f.toFontChar||{})){
   const key=f.toUnicode?._map?.[code]??(f.toUnicode?.firstChar!=null?String.fromCodePoint(+code):null)
   if(key&&Number.isInteger(value)&&value>0&&value<=0x10ffff)
    glyphs.set(key,{char:String.fromCodePoint(value),width:(f.widths?.[code]??f.defaultWidth)*unit})
  }
 }
 return {name,bold,italic,embedded,glyphs,unit,loaded:f?.loadedName,css:'"'+family+'", '+fallback}
}
export function collect(pg,tc,ops,OPS){
 const faces=new Map(),stack=[],streams=new Map()
 let st={color:'#000000',font:null,spacing:0,word:0,scale:1}
 for(const a of tc.items){
  if(!a.fontName||faces.has(a.fontName))continue
  let f=pg.commonObjs.has(a.fontName)?pg.commonObjs.get(a.fontName):null
  faces.set(a.fontName,face(f,tc.styles[a.fontName]))
  streams.set(a.fontName,{seq:'',styles:[],at:0})
 }
 for(let j=0;j<ops.fnArray.length;j++){
  let op=ops.fnArray[j],a=ops.argsArray[j]
  if(op===OPS.save||op===OPS.paintFormXObjectBegin)stack.push({...st})
  else if(op===OPS.restore||op===OPS.paintFormXObjectEnd)st=stack.pop()||st
  else if(op===OPS.setFont){st.font=a[0];st.size=Math.abs(a[1])}
  else if(op===OPS.setFillRGBColor)st.color='#'+Array.from(a,x=>x.toString(16).padStart(2,'0')).join('')
  else if(op===OPS.setCharSpacing)st.spacing=a[0]
  else if(op===OPS.setWordSpacing)st.word=a[0]
  else if(op===OPS.setHScale)st.scale=a[0]/100
  else if(op===OPS.showText&&faces.has(st.font)){
   let font=faces.get(st.font),stream=streams.get(st.font),style={...st}
   for(const g of a[0]){
    if(!g?.unicode)continue
    if(font.embedded&&g.fontChar&&g.isInFont!==false)font.glyphs.set(g.unicode,{char:g.fontChar,width:g.width*font.unit})
    let t=g.unicode.normalize('NFKC').replace(/\s/g,'')
    stream.seq+=t
    for(let n=0;n<t.length;n++)stream.styles.push(style)
   }
  }
 }
 return (a,horizontal)=>{
  let font=faces.get(a.fontName),stream=streams.get(a.fontName)
  let key=a.str.normalize('NFKC').replace(/\s/g,''),n=stream.seq.indexOf(key,stream.at)
  let style=stream.styles[n<0?stream.at:n]||{}
  if(n>=0)stream.at=n+key.length
  return {face:font,bold:font.bold,italic:font.italic,color:style.color||'#000000',stretch:Math.abs(horizontal*(style.scale||1)),tracking:(style.spacing||0)/(style.size||1),word:(style.word||0)/(style.size||1)}
 }
}
export function layout(g,o,paint=false){
 const f=o.face,exact=f?.embedded&&o.bold===f.bold&&o.italic===f.italic
 const fallback=(o.italic?'italic ':'')+(o.bold?'bold ':'')+o.s+'px '+(f?.css||'Arial')
 let x=0,missing=false
 g.save()
 g.translate(o.x,o.y+.84*o.s)
 g.scale(o.stretch||1,1)
 g.fillStyle=o.color
 for(let ch of o.t){
  let glyph=exact&&f.glyphs.get(ch)
  if(!glyph&&ch.trim())missing=true
  g.font=glyph?o.s+'px "'+f.loaded+'"':fallback
  let c=glyph?glyph.char:ch
  if(paint&&ch!==' ')g.fillText(c,x,0)
  x+=(glyph?.width*o.s||g.measureText(c).width)+((o.tracking||0)+(ch===' '?o.word||0:0))*o.s
 }
 g.restore()
 return {width:x*(o.stretch||1),missing}
}

// Sample the most frequent background colour instead of always erasing in white.
export function background(canvas,r,o){
 const x=Math.max(0,Math.floor(o.x*r)),y=Math.max(0,Math.floor(o.y*r))
 const w=Math.min(canvas.width-x,Math.ceil(o.w*r)),h=Math.min(canvas.height-y,Math.ceil(o.h*r))
 if(w<1||h<1)return '#ffffff'
 const g=canvas.getContext('2d'),counts=new Map()
 let best=0,color='#ffffff'
 for(let k=0;k<7;k++){
  let row=g.getImageData(x,y+Math.floor(h*(k+.5)/7),w,1).data
  for(let i=0;i<row.length;i+=4*Math.max(1,Math.floor(w/80))){
   const value=row[i]*65536+row[i+1]*256+row[i+2],n=(counts.get(value)||0)+1
   counts.set(value,n)
   if(n>best){best=n;color='#'+value.toString(16).padStart(6,'0')}
  }
 }
 return color
}
