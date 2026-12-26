// Approximate the colour of exposed original sleeves from the interior
// of the new garment. Preserve the source's folds, not the old colour.
export function coverEdges(raw:Uint8ClampedArray,look:Uint8ClampedArray,mask:Uint8ClampedArray,layer?:Pick<ImageData,'width'|'data'>){
 if(!raw.length||raw.length!==look.length||raw.length!==mask.length||raw.length%4)throw Error('画面尺寸不匹配')
 if(layer){
  const {width,data}=layer
  if(data.length!==raw.length||!Number.isInteger(width)||width<1||raw.length%(width*4))throw Error('衣物尺寸不匹配')
  return fillProjected(raw,look,mask,data,width)
 }
 const avg=[0,0,0]
 const light=(i:number)=>(raw[i]*.2126+raw[i+1]*.7152+raw[i+2]*.0722)
 const difference=(i:number)=>Math.abs(raw[i]-look[i])+Math.abs(raw[i+1]-look[i+1])+Math.abs(raw[i+2]-look[i+2])
 let count=0,total=0,n=0
 for(let i=0;i<mask.length;i+=4)if(mask[i]>191){
  total+=light(i);n++
  if(difference(i)>48){
   for(let k=0;k<3;k++)avg[k]+=look[i+k]
   count++
  }
 }
 if(count<Math.max(16,n*.04))return
 const level=total/n
 for(let i=0;i<mask.length;i+=4)if(mask[i]){
  const blend=Math.min(1,Math.max(0,(52-difference(i))/44))
  for(let k=0;k<3;k++)look[i+k]+=blend*(avg[k]/count+.85*(light(i)-level)-look[i+k])
 }
}

// A coarse grid keeps the colours of nearby fabric separate. Measure light
// on the original cloth, then composite the actual projected RGBA over it.
function fillProjected(raw:Uint8ClampedArray,look:Uint8ClampedArray,mask:Uint8ClampedArray,data:Uint8ClampedArray,width:number){
 const cols=Math.ceil(width/8),rows=Math.ceil(raw.length/4/width/8)
 const cells=new Float64Array(rows*cols*5),all=new Float64Array(5)
 const light=(i:number)=>raw[i]*.2126+raw[i+1]*.7152+raw[i+2]*.0722
 let region=0
 for(let i=0;i<mask.length;i+=4){
  if(mask[i]<192)continue
  region++
  if(data[i+3]<240)continue
  const cell=5*(Math.floor(i/(width*32))*cols+Math.floor((i/4%width)/8))
  for(let c=0;c<3;c++)cells[cell+c]+=data[i+c]
  cells[cell+3]+=light(i);cells[cell+4]++
 }
 for(let i=0;i<cells.length;i+=5)for(let c=0;c<5;c++)all[c]+=cells[i+c]
 if(all[4]<Math.max(16,region*.04))return
 const local=new Float64Array(5)
 for(let i=0;i<mask.length;i+=4){
  if(!mask[i]||data[i+3]===255)continue
  const x=(i/4%width+.5)/8-.5,y=(Math.floor(i/4/width)+.5)/8-.5
  local.fill(0)
  for(let row=Math.max(0,Math.ceil(y-3));row<=Math.min(rows-1,y+3);row++){
   for(let col=Math.max(0,Math.ceil(x-3));col<=Math.min(cols-1,x+3);col++){
    const cell=5*(row*cols+col)
    if(!cells[cell+4])continue
    const weight=(3-Math.abs(row-y))*(3-Math.abs(col-x))
    for(let c=0;c<5;c++)local[c]+=weight*cells[cell+c]
   }
  }
  const mean=local[4]>0?local:all
  const shadow=Math.max(-32,Math.min(25,(light(i)-mean[3]/mean[4])*.75))
  const alpha=data[i+3]/255
  for(let c=0;c<3;c++)look[i+c]=alpha*data[i+c]+(1-alpha)*(mean[c]/mean[4]+shadow)
 }
}
