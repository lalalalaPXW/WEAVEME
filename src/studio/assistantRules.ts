import type {Batch} from '../contracts'
import {bounds,type Part} from '../modules/garments'

export const guides=[
 ['分区联动','联动|单独改色|衣袖|袖子','在工作台关闭色板联动，再选择一个衣片改色。开启联动时衣身和两袖共同改色，领口独立。联动对象中有锁定层时整组修改会取消。'],
 ['图片提色','提色|取色|照片配色','在小梭中选择参考图，再点色块预览。参考图只参与本次取色。要把照片印在衣服上，请从工作台的素材栏添加。'],
 ['透明印花','抠图|裁剪|去背景','选择未锁定的图片层，打开「抠图与裁剪」，点选背景色并调整容差。保存会隐藏原图并新增处理图，可一次撤销。'],
 ['修改图层','移动|旋转|锁定|撤销','选中印花或首饰后，可输入「向右移5%，顺时针旋转15度」。左右按画布方向，位移按画布宽高计算。锁定层需要先在工作台解锁。'],
 ['保存与恢复','保存|备份|打开工程|恢复','本地保存后可在同一浏览器的「我的作品」打开。换设备前请另存 .weaveme 文件，在目标设备导入副本。'],
 ['制作与预算','导出|预算|询价|打样','在材料预算中应用参数后，从导出栏分别生成成衣和饰品询价清单。PNG 只包含当前面，正背面请分别导出。'],
 ['三维预览','三维|3d|试穿','打开「3D 环视」，拖动旋转、滚轮缩放。当前预览把正背面贴图映射到近似曲面，无法判断合身度或生产尺寸。']
]
export function lookup(q:string){
 const key=q.trim().toLowerCase()
 return guides.filter(([name,tags])=>key.includes(name)||tags.split('|').some(t=>key.includes(t)))
}

export function plan(input:string,a:Part,colorOps:(color:string)=>Batch['operations']):Batch['operations']{
 if(a.locked)throw Error('当前图层已锁定，请先解锁。')
 const ops:Batch['operations']=[]
 let [x,y]=a.anchorXY,rotation=a.rotationDeg
 let size:Part["sizeXY"]|undefined
 let moved=false,turned=false,colored=false
 for(const s of input.trim().replace(/[。]$/,'').split(/[,，、；;]|然后|并且|并/).map(t=>t.trim())){
  const color=s.match(/^(?:改成|改为|换成|颜色改为|改色)\s*(#[a-f\d]{6})$/i)
  const shift=s.match(/^向([左右上下])移(?:动)?\s*([1-9]\d?)[%％]$/)
  const turn=s.match(/^(顺时针|逆时针)?旋转\s*([1-9]\d{0,2})(?:°|度)$/)
  const resize=s.match(/^(缩小|放大)(?:([1-9]\d?)[%％]|([一二两三四五六七八九])成)$/)
  if(resize){
   if(a.kind==='fabric'||size)throw Error('请选择单个印花或首饰，指定一次缩放。')
   const pct=resize[2]?Number(resize[2]):'零一二三四五六七八九'.indexOf(resize[3].replace('两','二'))*10
   const factor=1+(resize[1]==='缩小'?-pct:pct)/100
   size=[a.sizeXY[0]*factor,a.sizeXY[1]*factor]
  }else if(color){
   if(a.assetId)throw Error('照片保留原色，请选择衣片、文字或首饰。')
   if(colored)throw Error('请只指定一种目标颜色。')
   colored=true
   ops.push(...colorOps(color[1]))
  }else if(/^移到(左|右)胸$/.test(s)){
   if(a.kind==='fabric'||!a.regionId.startsWith('front'))throw Error('请选中正面的印花或首饰')
   x=s==='移到左胸'?.645:.355
   y=.31
   moved=true
  }else if(shift||turn){
   if(a.kind==='fabric')throw Error('移动或旋转前请选中印花或首饰。')
   if(shift){
    moved=true
    const n=Number(shift[2])/100,d=shift[1]
    x+=d==='左'?-n:d==='右'?n:0
    y+=d==='上'?-n:d==='下'?n:0
   }else if(turn){
    turned=true
    rotation+=Number(turn[2])*(turn[1]==='逆时针'?-1:1)
   }
  }else throw Error('无法完整识别指令，未执行任何修改。请参考下方示例，或切换到查资料。')
 }
 if(moved&&bounds(size?{...a,sizeXY:size}:a,x,y).some((v,i)=>v!==[x,y][i]))throw Error('位置超出画布，请减小移动距离。')
 if(turned)rotation=((rotation+180)%360+360)%360-180
 if(moved||turned||size)ops.push({type:'edit',target:a.id,patch:{...(size?{sizeXY:size}:{}),...(moved?{anchorXY:[x,y] as [number,number]}:{}),...(turned?{rotationDeg:rotation}:{})}})
 return ops
}

export function compose(input:string,parts:Part[],target:string,linked?:(c:string)=>Batch['operations']){
 const commands=new Map<Part,string[]>(),keep=new Set<string>()
 let current=parts.find(t=>t.id===target),explicit=false
 for(const clause of input.trim().replace(/。$/,'').split(/[,，、；;]|然后|并且|并/)){
  const text=clause.trim()
  const names=parts.flatMap(t=>[t.id,t.label]).filter((n):n is string=>!!n).sort((a,b)=>b.length-a.length)
  const bare=text.replace(/^@/,'')
  const name=names.find(n=>bare.startsWith(n)&&/^(?:改|换|向|移|旋转|顺时针|逆时针|缩小|放大|颜色|别动|不变|保持|第)/.test(bare.slice(n.length).trim()))
  let body=text
  if(name){
   explicit=true
   const matches=parts.filter(t=>t.id===name||t.label===name)
   if(matches.length!==1)throw Error('名称重复，请在对象列表选定一层后单独操作。')
   current=matches[0];body=bare.slice(name.length).trim()
  }else if(text.startsWith('@'))throw Error('找不到指定对象或指令，请核对图层名称。')
  if(!current)throw Error('请先选择图层。')
  if(/^(颜色)?(别动|不变|保持不变)$/.test(body)){keep.add(current.id);continue}
  commands.set(current,[...(commands.get(current)??[]),body])
 }
 const ops:Batch['operations']=[]
 for(const [a,clauses] of commands){
  if(keep.has(a.id))throw Error('同一对象同时要求保留和修改，请澄清。')
  const body=clauses.join('，'),piece=body.match(/^第([1-9]\d?)块改成 *(#[a-f0-9]{6})$/i)
  if(piece){
   const index=Number(piece[1])-1
   if(!a.pieces?.[index]||a.locked)throw Error('材料不存在或首饰已锁定。')
   ops.push({type:'edit',target:a.id,patch:{pieces:a.pieces.map((b,i)=>i===index?{...b,color:piece[2]}:b)}})
  }else{
   ops.push(...plan(body,a,!explicit&&linked?linked:c=>[{type:'edit',target:a.id,patch:{color:c,...(a.pieces?.length?{pieces:a.pieces.map((b,i)=>i?b:{...b,color:c})}:{})}}]))
  }
 }
 if(!ops.length)throw Error('没有需要修改的内容。')
 return ops
}
