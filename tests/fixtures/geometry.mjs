// Only geometry is fixed. Build fresh, asset-free inputs for each archive round trip.
import {fresh,uid} from '../../src/modules/garments'
import {packProject,unpackProject} from '../../src/modules/project-delivery'
import geometry from './pattern-geometry.json'

export async function geometryArchive(kind){
 const project=fresh(),t=project.template
 const g=structuredClone(geometry)
 t.traced=true
 if(kind==='skirt')Object.assign(t,g.skirt)
 else {
  const bend=kind==='slit'||kind==='sewn'
  t.sections=[bend?g.bend:g.coat]
  if(kind!=='open')t.wrapEdges=kind==='slit'?g.slit:g.seams
  if(!bend)project.drapes=['back','front'].map((side,i)=>({
   id:uid(),side,kind:'叠片',fabric:'粗花呢',visible:true,color:'#91968f',accent:'#819c8b',
   nodes:g.coat.map(([x,y])=>[i?x:1-x,y,1]),size:.1,lift:i ? .019 : .015,angle:i?-2:2,
   variation:.34,density:8+i,seed:120+i
  }))
 }
 const ring=t.sections[0]
 t.regions[0].outline=ring
 t.regions[4].outline=ring.map(([x,y])=>[1-x,y])
 return unpackProject(await packProject(project,{}))
}
