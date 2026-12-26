import link from './samples/chain.weaveme?url&inline'
import quilt from './samples/quilt.weaveme?url&inline'
import dress from './samples/dress.weaveme?url&inline'
import cut from './samples/cut.weaveme?url&inline'
import hood from './samples/hood.weaveme?url&inline'
import solid from './samples/solid.weaveme?url&inline'
import shirt from './samples/shirt.weaveme?url&inline'
import sewn from './samples/sewn.weaveme?url&inline'
import chainPhoto from './samples/chain.jpg?url&inline'
import quiltPhoto from './samples/quilt.jpg?url&inline'
import dressPhoto from './samples/dress.jpg?url&inline'
import cutPhoto from './samples/cut.jpg?url&inline'
import hoodPhoto from './samples/hood.jpg?url&inline'
import solidPhoto from './samples/solid.jpg?url&inline'
import shirtPhoto from './samples/shirt.jpg?url&inline'
import sewnPhoto from './samples/sewn.jpg?url&inline'

const items=[
 ['湖蓝长链','46 节 · 节点与挂坠',link,chainPhoto,true],
 ['拼料短袖','绗缝与牛仔斜纹',quilt,quiltPhoto,false],
 ['收腰连衣裙','六片 · 省道与腰线',dress,dressPhoto,false],
 ['弧线剪裁','布面重缝',cut,cutPhoto,false],
 ['连帽上衣','六片 · 帽片与肩点',hood,hoodPhoto,false],
 ['菱形切口','贯穿镂空与并集',solid,solidPhoto,true],
 ['基础上衣','八片 · 袖片与领口',shirt,shirtPhoto,false],
 ['双片缝合','对齐边与垂坠',sewn,sewnPhoto,false]
] as const

export function Examples({open}:{open:(name:string,file:string,jewel:boolean)=>void}){
 return <><p>选择一件作品，从独立副本开始。修改、撤销和导出都只影响副本。</p>
 <div className="sampleShelf">{items.map(([name,subtitle,file,image,jewel])=>
  <button key={name} onClick={()=>open(name,file,jewel)}>
   <span><img src={image} alt=""/></span><b>{name}</b><small>{subtitle}</small>
  </button>)}</div>
 <small>三份纸样来自 GarmentCode。立体垂坠、材料和缝合均为模拟，实际尺寸需核对。</small></>
}
