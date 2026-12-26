// A4 raster pages keep Chinese typesetting independent of installed PDF viewer fonts.
export function writePdf(images:Uint8Array[]){
 const blocks:BlobPart[]=[],offset=[0]
 let length=0
 function append(d:string|Uint8Array){
  const b=typeof d==='string'?new TextEncoder().encode(d):new Uint8Array(d)
  blocks.push(b);length+=b.byteLength
 }
 function obj(id:number,body:string,data?:Uint8Array){
  offset[id]=length;append(id+' 0 obj\n'+body)
  if(data){append('\nstream\n');append(data);append('\nendstream')}
  append('\nendobj\n')
 }
 append('%PDF-1.4\n%âãÏÓ\n')
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>')
 obj(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>3+i*3+' 0 R').join(' ')+'] >>')
 images.forEach((img,i)=>{
  const n=3+i*3
  obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Pic '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>')
  obj(n+1,'<< /Type /XObject /Subtype /Image /Width 1488 /Height 2105 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.length+' >>',img)
  const paint='q 595 0 0 842 0 0 cm /Pic Do Q'
  obj(n+2,'<< /Length '+paint.length+' >>',new TextEncoder().encode(paint))
 })
 const start=length
 append('xref\n0 '+offset.length+'\n0000000000 65535 f \n')
 offset.slice(1).forEach(n=>append(String(n).padStart(10,'0')+' 00000 n \n'))
 append('trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n')
 return new Blob(blocks,{type:'application/pdf'})
}

export async function specPdf(info:string[],rows:string[][],files:[string,string][],checks:string[]){
 const canvas=document.createElement('canvas')
 canvas.width=1488;canvas.height=2105
 const ctx=canvas.getContext('2d')!,pages:Uint8Array[]=[]
 const ink='#292522',accent='#845638'
 let y=0
 function text(s:string,x:number,top:number,size=32,color=ink,width=1280){
  ctx.fillStyle=color;ctx.font=size+'px "Microsoft YaHei",sans-serif';ctx.fillText(s,x,top,width)
 }
 function line(top:number){
  ctx.fillStyle='#d3cbc1';ctx.fillRect(96,top,1296,2)
 }
 function open(section:string){
  ctx.fillStyle='#fffefa';ctx.fillRect(0,0,1488,2105)
  text('WEAVEME',96,115,46);text(info[0],800,110,30,accent,590)
  line(153);text(section,96,247,53);line(1955)
  text('仅供沟通    /    屏幕参考色    /    请勿按图量取尺寸',96,2024,26,accent)
  text(String(pages.length+1).padStart(2,'0'),1310,2024,29)
  y=335
 }
 function flush(){
  const data=atob(canvas.toDataURL('image/jpeg',.94).split(',')[1])
  pages.push(Uint8Array.from(data,ch=>ch.charCodeAt(0)))
 }
 function paragraph(s:string,color=ink,size=32){
  const words=s.match(/[a-zA-Z0-9¥#°.%+-]+|./gu)??[]
  let row=''
  while(words.length||row){
   if(y>1880){flush();open('规格续页')}
   ctx.font=size+'px "Microsoft YaHei",sans-serif'
   if(words.length&&(!row||ctx.measureText(row+words[0]).width<=1275)){
    row+=words.shift()!
    continue
   }
   text(row,100,y,size,color)
   row='';y+=size+19
  }
 }
 for(let i=0;i<files.length;i+=2){
  open(info[1])
  for(let k=i;k<Math.min(i+2,files.length);k++){
   const [name,svg]=files[k],img=new Image()
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
   await img.decode()
   const x=i+1===files.length?428:98+660*(k-i)
   ctx.fillStyle='#f4f1ed';ctx.fillRect(x,340,632,660)
   ctx.drawImage(img,x+8,355,616,616)
   text(name.replace('.svg',''),x,1057,30,accent)
  }
  y=1190
  for(const s of info.slice(2))paragraph(s)
  flush()
 }
 open('图层与材料规格')
 paragraph('坐标按对应视图的宽高比例记录。正面穿戴者左侧在画布右侧。',accent,28)
 for(const [i,[label,view,color,xy,rotation,width,pieces]] of rows.entries()){
  if(y>1620){flush();open('图层与材料规格 · 续')}
  line(y);y+=64
  ctx.fillStyle=color;ctx.fillRect(100,y-32,37,37)
  text((i+1)+'    '+label+'    /    '+view+'    /    '+color,161,y,35,ink,1210);y+=62
  paragraph('中心位置    '+(xy||'按版型')+'      旋转    '+rotation,ink,29)
  paragraph('宽度    '+width,ink,29)
  if(pieces)paragraph('部件    '+pieces,accent,29)
  y+=32
 }
 if(y>1460){flush();open('打样核对')}else{y+=50;paragraph('打样核对',accent,40)}
 for(const item of checks)paragraph('□  '+item)
 flush()
 return writePdf(pages)
}
