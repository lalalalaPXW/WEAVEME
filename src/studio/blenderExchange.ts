import {zipSync,strToU8} from 'fflate'
import type {Part} from '../modules/garments'
import type {Project} from '../contracts'
import {gemReport} from './gemReport'
import {drillPlan} from '../contracts/drill'
import {drapeSolver} from '../modules/surface'
import {download} from './media'
import {bandGeometry,bandScale} from './RingBand'
import {Mesh,Vector3} from 'three'
import {assemble} from './MaterialFactory'
import {layoutRing,stoneId} from '../contracts/ringSeats'
import program from '../../vendor/bridges/blender.py?raw'
import license from '../../deliverables/SeamsToSewing-LICENSE.txt?raw'
import target from '../../vendor/bridges/garment_target.py?raw'
import ethics from '../../vendor/bridges/ethics.txt?raw'

function pack(data:object,name:string,extra:Record<string,Uint8Array>={}){
 const bytes=zipSync({
  ...extra,
  ...(name==='裁片'?{'garment_target.py':strToU8(target),'目标网格.txt':strToU8('在解压目录运行 python garment_target.py 导出试挂快照 mounted.obj，Y 轴向上。独立分片含开口，不能当作生产网格。检查方向和单位后，可在可信 Garment3DGen 仓库使用新的解压副本，执行 python 路径/garment_target.py --base 对应的基础衣物.obj --run，读取仓库 example_config.yml 并在副本中写入目标路径。需要自行安装上游、模型与算力，未实测推理。')}:{}),
  'build.py':strToU8(program),'design.json':strToU8(JSON.stringify(data)),
  'GPL-license.txt':strToU8(license),'Sustainability-and-Ethics-notice.txt':strToU8(ethics),
  '使用说明.txt':strToU8('解压到新目录，在该目录单独运行 Blender 命令行。不要在当前编辑窗口执行。\nblender --background --factory-startup --python-exit-code 1 --python build.py\n生成 WEAVEME.blend 和 report.json。\n戒臂按毫米导出，展开修改器可逐孔关闭或移动对应刀具。独立镶位组与基体未合并。检查基体拓扑及不同宝石表面交叠，不覆盖材料强度、爪座过盈和加工公差。\n纸样保留分组、UV、边界、缝合弹簧与试挂形态键。双面在不同深度。未标定时使用相对比例。布料修改器默认暂停，请按实际情况校准。')
 },{level:5})
 download(new Blob([new Uint8Array(bytes)],{type:'application/zip'}),name+'-Blender.zip')
}
function triangles(indices:ArrayLike<number>){
 return Array.from({length:indices.length/3},(_,i)=>[indices[3*i],indices[3*i+1],indices[3*i+2]])
}
function seatMeshes(a:Part){
 const assembly=assemble({...a,pieces:undefined})
 const scale=bandScale(a.band!),seats=layoutRing(a).seats
 assembly.updateMatrixWorld(true)
 try{
  return assembly.children.filter(group=>group.name.startsWith('band-seat-')).map((holder,i)=>{
   const seat=seats[i]
   const objects=holder.children.flatMap(m=>{
    if(!(m instanceof Mesh))return []
    const g=m.geometry,position=g.attributes.position
    const vertices=Array.from({length:position.count},(_,j)=>new Vector3().fromBufferAttribute(position,j)
      .applyMatrix4(m.matrixWorld).divideScalar(scale).toArray().map(v=>+v.toFixed(6)))
    const faces=triangles(g.index?.array??Array.from({length:position.count},(_,i)=>i))
    return [{name:m.name||'rail',vertices,faces}]
   })
   return {id:stoneId(seat),color:seat.color,objects}
  })
 }finally{assembly.traverse(m=>{if(m instanceof Mesh){m.geometry.dispose();m.material.dispose()}})}
}
export function ringPackage(a:Part){
 const {holes,warning}=drillPlan(a)
 if(warning)throw Error(warning)
 const stock=bandGeometry(a.band!,true)
 try{
  const p=stock.attributes.position
  const vertices=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)])
  const report=gemReport(layoutRing(a).seats)
  pack({kind:'ring',unit:'mm',seats:seatMeshes(a),metal:a.color,holes,vertices,faces:triangles(stock.index!.array)},'戒臂',{'gem-report.json':strToU8(JSON.stringify(report,null,2))})
 }finally{stock.dispose()}
}
export function paperPackage(t:Project['template']){
 const sim=drapeSolver(t,!!(t.wrapEdges?.length||t.backPanels))
 const {front,owners,tri,uv,seams,factor}=sim.net
 const w=(t.referenceMm?.width??1000)/1000,h=(t.referenceMm?.height??1000)/1000
 const groups:Record<string,number[]>={}
 const vertices=uv.map(([x,y],i)=>{
  const rear=i>=front
  const group=(rear?'Back':'Front')+'-'+(owners[i]+1)
  ;(groups[group]??=[]).push(i)
  return [(x-.5)*w,rear?.01:-.01,(.5-y)*h]
 })
 for(let j=0;j<12;j++)sim.advance(1/60,'中厚',0,true)
 const mounted=uv.map((_,i)=>[sim.position[3*i]*w/factor,-sim.position[3*i+2]*w/factor,sim.position[3*i+1]*h/factor])
 const pairs=new Map(seams.filter(([a,b])=>a!==b).map(([a,b])=>[Math.min(a,b)+','+Math.max(a,b),[a,b]]))
 pack({kind:'paper',unit:t.referenceMm?'m':'relative',vertices,mounted,groups,
  uv:uv.map(([x,y])=>[x,1-y]),faces:triangles(tri),seams:[...pairs.values()]},'裁片')
}
