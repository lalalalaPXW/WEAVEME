import type {Project} from '../contracts'
import type {Edge,XY} from './drafting'

// Match the original single-piece wrap and jacket landmarks. Old files
// predate the couture plan, so a label or a vertex count alone is unsafe.
export function coatEdges(ring:XY[]){
 if(ring.length!==27)return []
 const anchor:Record<number,XY>={0:[.398,.084],2:[.501,.232],4:[.601,.084],5:[.692,.122],6:[.742,.18],7:[.807,.34],10:[.684,.303],11:[.64,.263],20:[.352,.278],21:[.314,.331],24:[.19,.336],25:[.249,.175],26:[.306,.117]}
 const isMirror=ring[0][0]>.5
 const match=(step:number)=>Object.entries(anchor).every(([id,[x,y]])=>{
  const p=ring[(27+step*(+id))%27]
  return Math.abs(p[0]-(isMirror?1-x:x))<.00001&&Math.abs(p[1]-y)<.00001
 })
 const step=match(1)?1:match(-1)?-1:0
 if(!step)return []
 return [4,5,6,7,9,10,11,12,18,19,20,21,23,24,25,26].map(i=>step===1?i:26-i)
}
export function canWrap(t:Project['template']){
 return !!(t.traced&&t.sections?.length===1&&!t.backPanels&&!t.stitches?.length&&!t.bindings?.length&&!t.assembly)
}
export function withWrap(t:Project['template'],selection:number[]){
 if(!canWrap(t))throw Error('需要一片独立的自由轮廓')
 const n=t.sections![0].length
 if(selection.some(i=>!Number.isInteger(i)||i<0||i>=n))throw Error('缝边不在当前轮廓上')
 const ids=[...new Set(selection)].sort((a,b)=>a-b)
 if(ids.length===n)throw Error('请留出领口或其他开口')
 return {...t,wrapEdges:ids.map((i):Edge=>[0,i])}
}
