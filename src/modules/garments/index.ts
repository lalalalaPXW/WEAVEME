import {type Project} from '../../contracts'
export type Part=Project['parts'][number]
export const cuts=['圆领短袖','宽松长袖','无袖背心','短款上衣','落肩短卫衣','七分袖上衣','A 字连衣裙','喇叭袖上衣','直筒裤','半身裙','西装外套','绗缝羽绒服']
export const accessories=['胸针','耳钉','项链','发箍','手链','脚链','戒指','耳坠','手镯','吊坠']
export const uid=()=>crypto.randomUUID()
export function pattern(n:number):Project['template']{
 if(!Number.isInteger(n)||!cuts[n])throw Error('未知版型')
 const wide=n===1||n>=10,tank=n===2||n===8||n===9
 const [shoulder,h,hem]=[
  [.225,.925,.243],[.18,.925,.205],[.3,.925,.243],[.225,.69,.243],
  [.165,.63,.19],[.21,.82,.255],[.235,.975,.105],[.2,.76,.26],[.29,.94,.24],[.29,.81,.13],[.202,.9,.22],[.17,.89,.17]
 ][n]
 const left=[[shoulder,.15],[tank?.34:.375,.075],[.5,.07],[tank?.66:.625,.075],[1-shoulder,.15],[.752,.39],[1-hem,h],[hem,h],[.248,.39]]
 if(n===8||n===9){
  left.splice(0,left.length,[.29,.105],[.38,.105],[.5,.105],[.62,.105],[.71,.105],[.75,.32],[1-hem,h],[hem,h],[.25,.32])
  if(n===8)left.splice(7,0,[.535,h],[.50,.355],[.465,h])
 }
 const extra=[
  [[.165,.15],[.094,.23],[.034,.775],[.139,.8],[.248,.39]],
  [[.21,.15],[.126,.21],[.026,.607],[.165,.65],[.248,.39]],
  [[.235,.15],[.167,.19],[.102,.305],[.223,.36],[.248,.39]],
  [[.2,.15],[.127,.225],[.007,.79],[.227,.83],[.248,.39]]
 ]
 const sleeve=n===8||n===9?[[.5,.13],[.5,.14],[.51,.14]]:n>=4&&n<8?extra[n-4]:tank?[[.3,.15],[.248,.39],[.249,.39]]:wide?[[.18,.15],[.12,.23],[.012,.842],[.119,.86],[.248,.39]]:[[.225,.15],[.155,.20],[.025,.422],[.188,.5],[.248,.39]]
 const zones=[left,sleeve,sleeve.map(([x,y])=>[1-x,y]),[[.375,.075],[.625,.075],[.5,.17]]]
 return {id:'cut'+n,version:'1',referenceMm:null,landmarks:{neck:[.5,.175]},regions:(['front','back'] as const).flatMap(side=>zones.map((points,i)=>({
  side,id:side+i,mesh:side+i,material:'fabric'+i,uvSet:0,uvTransform:[1,0,0,1,0,0] as [number,number,number,number,number,number],outline:points as [number,number][]
 })))}
}
export function object(kind:Part['kind'],label:string,regionId:string,zIndex:number):Part{
 const pin=kind==='brooch'
 return {kind,id:uid(),label,regionId,zIndex,assetId:null,visible:true,locked:false,rotationDeg:0,widthMm:null,
 color:pin?'#ceb48c':'#24242a',anchorXY:pin?[.645,.31]:[.5,.4],sizeXY:pin?[.082,.082]:[.32,.115]}
}
export function fresh():Project{
 return {name:'未命名工程',id:uid(),schemaVersion:1,revision:0,assets:[],template:pattern(0),
 parts:['衣身','右袖','左袖','领口'].map((label,i)=>({...object('fabric',label,'front'+i,i),id:'zone'+i,color:i===3?'#c8c4be':'#ebe8e2'}))}
}
export function bounds(part:Part,x:number,y:number):Part['anchorXY']{
 return [x,y].map((v,i)=>Math.min(1-part.sizeXY[i]/2,Math.max(part.sizeXY[i]/2,v))) as Part['anchorXY']
}
