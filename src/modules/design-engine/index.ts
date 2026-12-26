import {followEdges} from './edgeFollow'
export {followEdges,fastening,independent,releaseChildren} from './edgeFollow'
import {panels,paperSplice} from '../../contracts/panels'
import { batchSchema, readProject, type Batch, type Project } from '../../contracts'

type State = Project
type Result = {revision:number, changed:boolean}

export class DesignEngine {
  private current: Project
  private past: State[] = []
  private future: State[] = []
  private receipts = new Map<string,{key:string,result:Result}>()

  constructor(input:Project) { this.current = readProject(input); this.snapshots.set(this.current.revision,this.current) }
  getSnapshot(){ return structuredClone(this.current) }
  get canUndo(){ return this.past.length>0 }
  get canRedo(){ return this.future.length>0 }

  private apply(batch:Batch) {
    const {id,revision,parts} = this.current
    if(batch.projectId!==id || batch.baseRevision!==revision) throw Error('版本冲突，请重新预览')
    let model=this.current.model
    let drapes=this.current.drapes
    let textile=this.current.textile
    let costs=this.current.costs
    const updated = parts.slice()
    let template=this.current.template
    let brief=this.current.brief
    let series=this.current.series
    const assets=this.current.assets.slice()
    const protectedIds=new Set(parts.filter(t=>t.locked).map(t=>t.id))
    for(const op of batch.operations) {
      if(op.type==='brief'){brief=op.brief??undefined;continue}
      if(op.type==='series'){series=op.series;continue}
      if(op.type==='model'){
        if((model?.locked||this.current.model?.locked)&&(!op.model||op.model.locked||JSON.stringify({...op.model,locked:true})!==JSON.stringify(this.current.model)))throw Error('实体已锁定')
        if(op.asset){
          if(op.asset.id!==op.model?.assetId)throw Error('实体与素材编号不匹配')
          assets.push(op.asset)
        }
        model=op.model??undefined
        continue
      }
      if(op.type==='photoSources'){assets.push(...op.assets);continue}
      if(op.type==='usage'){
        const i=assets.findIndex(a=>a.id===op.target)
        if(i<0)throw Error('素材不存在')
        assets[i]={...assets[i],usage:op.usage}
        continue
      }
      if(op.type==='drapes'){
        if(updated.some(t=>t.kind==='fabric'&&(t.locked||protectedIds.has(t.id))))throw Error('衣片已锁定，无法修改立体叠搭')
        drapes=op.layers
        continue
      }
      if(op.type==='textile'){
        if(updated.some(t=>t.kind==='fabric'&&(t.locked||protectedIds.has(t.id))))throw Error('衣片已锁定，不能整件换料')
        textile=op.textile??undefined
        assets.push(...op.assets)
        continue
      }
      if(op.type==='costs'){
       if(((costs?.fabric??'待确认')!==op.costs.fabric||costs?.atelier!==op.costs.atelier)&&updated.some(t=>t.kind==='fabric'&&(t.locked||protectedIds.has(t.id))))throw Error('衣片已锁定，不能整件换料')
       costs=op.costs;continue
      }
      if(op.type==='template'){
        if(protectedIds.size||updated.some(t=>t.locked))throw Error('有锁定图层，无法更换版型')
        template=op.template
        continue
      }
      if(op.type==='add'){
        if(op.asset) assets.push(op.asset)
        updated.push(op.part)
        continue
      }
      const i = updated.findIndex(t=>t.id===op.target)
      if(i<0) throw Error('目标不存在')
      if(op.type==='lock') {
        updated[i]={...updated[i],locked:op.locked}
      } else {
        if(protectedIds.has(op.target) || updated[i].locked) throw Error('目标已锁定')
        if(op.type==='remove'){
          if(updated[i].kind==='fabric')throw Error('基础衣片不能删除')
          updated.splice(i,1)
        }else updated[i]={...updated[i],...op.patch}
      }
    }
    for(const t of updated){
      if(t.kind==='fabric'||(t.kind==='brooch'&&!t.visible))continue
      const old=parts.find(a=>a.id===t.id)
      if(old && old.visible===t.visible && template===this.current.template && old.anchorXY===t.anchorXY && old.sizeXY===t.sizeXY && old.rotationDeg===t.rotationDeg)continue
      const outline=template.regions.find(r=>r.id===t.regionId)?.outline
      const sections=t.regionId.startsWith('back')&&template.backPanels?template.backPanels.sections:template.sections
      if(sections&&!sections.some(r=>fitsPanel(t,t.regionId.startsWith('back')?r.map(([x,y])=>[1-x,y]):r)))throw Error('超出照片分片或跨越裁线')
      if(!sections&&outline && !fitsPanel(t,outline))throw Error('超出衣片接缝，请缩小或移回衣片内')
    }
    const seams=updated.find(t=>t.id==='zone0')?.seams
    if(seams?.length&&((template.traced&&!template.finishes)||template.id==='cut8'))throw Error('请先移除原来的横向分割线')
    if(seams!==parts.find(t=>t.id==='zone0')?.seams||template!==this.current.template||updated.some(t=>t.kind==='brooch'&&t.visible&&!parts.find(a=>a.id===t.id)?.visible)){
      for(const seam of seams??[]){
        const poly=template.regions.find(r=>r.id===seam.side+'0')!.outline
        const split=template.finishes?paperSplice(template,seam):panels(poly,seam.curve)
        if(!split)throw Error('横向分割线超出新衣身，请调整下摆或先解除分色')
        const path=split.seam
        for(const t of updated.filter(t=>t.kind!=='fabric'&&(t.kind!=='brooch'||t.visible)&&t.regionId===seam.side+'0')){
          for(const [x,y] of path){
            const [w,h]=t.sizeXY,r=t.rotationDeg*Math.PI/180
            const dx=x-t.anchorXY[0],dy=y-t.anchorXY[1]
            if(Math.abs(dx*Math.cos(r)+dy*Math.sin(r))<=w/2&&Math.abs(dy*Math.cos(r)-dx*Math.sin(r))<=h/2)
             throw Error('裁线经过'+t.label+'，请先移开图层')
          }
        }
      }
    }
    const used=new Set(updated.map(t=>t.assetId))
    for(const part of updated)if(part.sourceAsset)used.add(part.sourceAsset)
    if(model)used.add(model.assetId)
    if(textile)used.add(textile.assetId)
    if(textile?.maps){
      used.add(textile.maps.height);used.add(textile.maps.roughness);used.add(textile.maps.normal)
      if(textile.maps.specular)used.add(textile.maps.specular)
    }
    if(textile?.rearId)used.add(textile.rearId)
    // A replaced photo surface can retain large source/fragment trees. Only
    // retire its exclusive dependencies. Library assets and shared originals stay.
    const byId=new Map(assets.map(a=>[a.id,a]))
    const visit=(set:Set<string|null>)=>{
      for(const id of set){
        const a=id&&byId.get(id)
        if(!a)continue
        if(a.parent)set.add(a.parent)
        a.photoLayers?.forEach(l=>set.add(l.image))
      }
    }
    const retired=new Set<string|null>()
    for(const t of [...parts.map(part=>part.sourceAsset),this.current.textile?.assetId,this.current.textile?.rearId]){
      if(t&&byId.get(t)?.photoLayers&&!used.has(t))retired.add(t)
    }
    visit(retired)
    for(const a of assets)if(!retired.has(a.id)){
      if(a.parent)used.add(a.parent)
      a.photoLayers?.forEach(l=>used.add(l.image))
    }
    visit(used)
    if(drapes&&(template!==this.current.template||drapes!==this.current.drapes))drapes=followEdges(drapes,template)
    const removed=parts.filter(t=>!updated.some(u=>u.id===t.id)).map(t=>t.assetId)
    if(this.current.model)removed.push(this.current.model.assetId)
    return readProject({...this.current,...(drapes?{drapes}:{}),...(brief||this.current.brief?{brief}:{}),...(series?{series}:{}),...(model||this.current.model?{model}:{}),...(textile?{textile}:this.current.textile?{textile:undefined}:{}),parts:updated,template,...(costs?{costs}:{}),assets:assets.filter(a=>used.has(a.id)||(!retired.has(a.id)&&!a.pulls&&!removed.includes(a.id)))})
  }

  preview(input:Batch) { return this.apply(batchSchema.parse(input)) }

  fork(){return new DesignEngine(this.current)}

  execute(input:Batch, revision=input.baseRevision):Result {
    if(revision!==input.baseRevision) throw Error("版本冲突，请重新预览")
    const batch=batchSchema.parse(input)
    const key=JSON.stringify(batch)
    const receipt=this.receipts.get(batch.id)
    if(receipt) {
      if(receipt.key!==key) throw Error('操作编号冲突')
      return {...receipt.result}
    }
    const next=this.preview(batch)
    const changed=JSON.stringify(next)!==JSON.stringify(this.current)
    if(changed) this.commit(next)
    const result={revision:this.current.revision,changed}
    this.receipts.set(batch.id,{key,result})
    return {...result}
  }

  private commit(parts:State){
    this.replace(parts,this.past)
    this.future=[]
  }
  private replace(parts:State,stack:State[]){
    const revision=this.current.revision+1
    if(!Number.isSafeInteger(revision)) throw Error('修订号超出范围')
    stack.push(this.current)
    this.snapshots.set(revision,parts)
    this.current={...parts,revision}
  }
  undo(){
    const parts=this.past.at(-1)
    if(parts){ this.replace(parts,this.future); this.past.pop() }
  }
  redo(){
    const parts=this.future.at(-1)
    if(parts){ this.replace(parts,this.past); this.future.pop() }
  }
  restore(revision:number){
    const snapshot=this.snapshots.get(revision)
    if(!snapshot) throw Error('修订不存在')
    this.commit(snapshot)
  }
  private snapshots=new Map<number,State>()
}


type Point=[number,number]
const cross=([x,y]:Point,b:Point,c:Point)=>(b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x)
export function fitsPanel(t:Project['parts'][number],poly:Point[]){
 const [x,y]=t.anchorXY,[w,h]=t.sizeXY,r=t.rotationDeg*Math.PI/180
 const corners:Point[]=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([u,v])=>[
  x+(u*Math.cos(r)-v*Math.sin(r))/2,y+(u*Math.sin(r)+v*Math.cos(r))/2])
 return corners.every((a,i)=>{
  const b=corners[(i+1)%4]
  let inside=false,boundary=false
  for(let j=0;j<poly.length;j++){
   const c=poly[j],d=poly[(j+1)%poly.length]
   const side=cross(c,d,a)
   if(Math.abs(side)<1e-10 && a.every((v,k)=>(v-c[k])*(v-d[k])<=1e-10))boundary=true
   if((c[1]>a[1])!==(d[1]>a[1]) && side/(d[1]-c[1])>0)inside=!inside
   if(side*cross(c,d,b)<0 && cross(a,b,c)*cross(a,b,d)<0)return false
  }
  return boundary||inside
 })
}
