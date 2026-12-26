import {it,expect} from 'vitest'
import {draft} from '../src/studio/sewingEngine'
import {sewingAssembly} from '../src/studio/sewingAssembly'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {drapeSolver} from '../src/modules/surface'
for(const design of ['jaeger','devon','carlton','sasha','charlie','simon','bibi','hannah','toni','tina'])it('imports all closed panels for '+design,()=>{
 const {pieces}=draft({design,base:'A34',measurements:{},options:{}})
 const parts=pieces.filter(v=>v.lines.length)
 const template=sewingAssembly(design,parts,false)
 const p=fresh(),engine=new DesignEngine(p)
 engine.preview({id:'fs',baseRevision:p.revision,projectId:p.id,operations:[{type:'template',template}]})
 expect(template.sections).toHaveLength(parts.length)
 expect(drapeSolver(template).position.every(Number.isFinite)).toBe(true)
})