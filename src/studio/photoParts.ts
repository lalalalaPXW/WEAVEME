// Select in the untransformed layer. A soft source edge belongs to exactly
// one part, so recomposition does not darken or double the alpha at a cut.
export function partition(alpha:Uint8ClampedArray,selection:Uint8ClampedArray){
 if(selection.length!==alpha.length)throw Error('选区尺寸不匹配')
 const outside=alpha.slice(),inside=new Uint8ClampedArray(alpha.length)
 let a=0,b=0
 for(let i=0;i<alpha.length;i++){
  if(selection[i]>=128){inside[i]=alpha[i];outside[i]=0}
  if(alpha[i]>=128){if(inside[i])a++;else b++}
 }
 if(Math.min(a,b)<16)throw Error('请只选取当前片的一部分。可加排除点或调整色差。')
 return [outside,inside]
}

function flood(w:number,labels:Int32Array,queue:Int32Array,start:number,id:number){
 let end=0
 function visit(i:number){
  if(labels[i]===0){labels[i]=id;queue[end++]=i}
 }
 visit(start)
 for(let j=0;j<end;j++){
  const i=queue[j]
  if(i%w)visit(i-1)
  if(i%w!==w-1)visit(i+1)
  if(i>=w)visit(i-w)
  if(i+w<labels.length)visit(i+w)
 }
 return end
}

export function similarRegion({width:w,height:h,data}:ImageData,x:number,y:number,tolerance:number){
 x=Math.floor(x);y=Math.floor(y)
 const start=y*w+x,k=start*4
 if(x<0||y<0||x>=w||y>=h||data[k+3]<128)throw Error('请点选当前片的不透明区域。')
 const labels=new Int32Array(w*h)
 for(let i=0;i<labels.length;i++){
  const j=i*4
  const d=(data[j]-data[k])**2+2*(data[j+1]-data[k+1])**2+(data[j+2]-data[k+2])**2
  if(!data[j+3]||d>4*tolerance*tolerance)labels[i]=-1
 }
 flood(w,labels,new Int32Array(labels.length),start,1)
 return Uint8ClampedArray.from(labels,v=>v===1?255:0)
}

// Keep tiny islands and overflow with the largest part. No pixels discarded.
export function islands(alpha:Uint8ClampedArray,w:number,capacity:number){
 const labels=Int32Array.from(alpha,v=>v?0:-1),queue=new Int32Array(labels.length)
 const parts:{id:number,count:number}[]=[]
 let id=0
 for(let i=0;i<labels.length;i++)if(!labels[i]){
  const length=flood(w,labels,queue,i,++id)
  let count=0
  for(let k=0;k<length;k++)if(alpha[queue[k]]>=128)count++
  if(count>=64)parts.push({id,count})
 }
 const keep=parts.sort((a,b)=>b.count-a.count).slice(0,capacity)
 if(keep.length<2)throw Error('没有可独立拆出的轮廓。可用选区拆件或先擦开连接处。')
 const slots=new Uint16Array(id+1)
 const result=keep.map(({id},j)=>{slots[id]=j;return new Uint8ClampedArray(alpha.length)})
 for(let i=0;i<labels.length;i++)if(alpha[i])result[slots[labels[i]]][i]=alpha[i]
 return result
}

// Frontal flat lays only. Estimate the torso from the central continuous
// run near the hem. Let the user move both armholes before accepting.
export function sleeves(alpha:Uint8ClampedArray,w:number,adjust=0){
 const h=alpha.length/w
 let left=w,right=-1,top=h,bottom=-1
 for(let i=0;i<alpha.length;i++)if(alpha[i]>=128){
  const x=i%w,y=Math.floor(i/w)
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 const height=bottom-top+1,width=right-left+1,mid=Math.floor((left+right)/2)
 const starts:number[]=[],ends:number[]=[]
 const error='未找到清晰的双袖轮廓。请检查底色与衣身宽度，或用手动剪开。'
 if(height<32||width<32)throw Error(error)
 for(let y=bottom-Math.floor(height*.35);y<bottom-height*.04;y++){
  if(alpha[y*w+mid]<128)continue
  function side(step:number){
   let x=mid,gap=0,last=mid
   while(x>=left&&x<=right){
    if(alpha[y*w+x]>=128){gap=0;last=x}
    else if(++gap>width*.012)break
    x+=step
   }
   return last
  }
  const a=side(-1),b=side(1)
  if(b-a>width*.23){starts.push(a);ends.push(b)}
 }
 if(starts.length<height*.08)throw Error(error)
 const median=(v:number[])=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)]
 const a=median(starts)-width*adjust/200,b=median(ends)+width*adjust/200
 if(a-left<width*.035||right-b<width*.035||b-a<width*.26)throw Error(error)
 const masks=[new Uint8ClampedArray(alpha.length),new Uint8ClampedArray(alpha.length),new Uint8ClampedArray(alpha.length)]
 const area=[0,0,0]
 for(let i=0;i<alpha.length;i++)if(alpha[i]){
  const x=i%w,t=(Math.floor(i/w)-top)/height
  const inset=Math.max(0,1-t/.43)**2*(b-a)*.065
  const part=t<.085?0:x<a+inset?1:x>b-inset?2:0
  masks[part][i]=alpha[i]
  if(alpha[i]>=128)area[part]++
 }
 if(Math.min(...area)<width*height*.022)throw Error(error)
 return masks
}

export function sleeveJoint(mask:Uint8ClampedArray,w:number){
 const top=Math.floor(mask.findIndex(a=>a>=128)/w)
 let last=mask.length-1
 while(last>=0&&mask[last]<128)last--
 if(last<0)throw Error('未找到袖口')
 const end=Math.floor(last/w)+1
 return {joint:Math.floor(top+(end-top)*.47),end,swing:0,length:100}
}

// Fill only a fully enclosed cut. Propagate the surrounding colour inwards
// level by level, then relax each filled pixel without changing the border.
export function fillUnderlay(frame:ImageData,cut:Uint8ClampedArray){
 const {width:w,height:h,data}=frame
 if(w*h!==cut.length)throw Error('底图尺寸不匹配')
 const mask=Int32Array.from(cut,a=>a?1:0)
 const order=new Int32Array(mask.length)
 const offsets=[-1,1,-w,w]
 let n=0,pixels=0
 for(let i=0;i<cut.length;i++)if(cut[i]){
  pixels++
  if(i<w||i>=w*(h-1)||i%w===0||i%w===w-1)throw Error('部件触及边界，无法估算底布。')
  let border=false
  for(const d of offsets)if(!cut[i+d]){
   if(data[4*(i+d)+3]<128)throw Error('只可补全被底布包围的部件。请检查选区或关闭补底。')
   border=true
  }
  if(border){mask[i]=2;order[n++]=i}
 }
 if(!pixels||!n)throw Error('没有可用底布')
 const out=data.slice()
 function average(i:number,level:number){
  let r=0,g=0,b=0,count=0
  for(const d of offsets){
   const j=i+d
   if(mask[j]===1){
    mask[j]=level+1;order[n++]=j
   }
   if(mask[j]>=level)continue
   r+=out[4*j];g+=out[4*j+1];b+=out[4*j+2];count++
  }
  out[4*i]=r/count;out[4*i+1]=g/count;out[4*i+2]=b/count;out[4*i+3]=255
 }
 for(let j=0;j<n;j++)average(order[j],mask[order[j]])
 for(let pass=0;pass<6;pass++)for(let j=n-1;j>=0;j--)average(order[j],Infinity)
 return out
}
