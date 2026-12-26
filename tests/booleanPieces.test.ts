import {expect,it} from 'vitest'
import {booleanPiece} from '../src/studio/MaterialFactory'
import {fresh,object} from '../src/modules/garments'
import type {Part} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {Raycaster,Mesh,Vector3,DoubleSide,MeshBasicMaterial} from 'three'

type Piece=NonNullable<Part['pieces']>[number]
const base:Piece={id:'base',material:'金属',color:'#aa7722',depth:8,points:[[-27,-20],[27,-20],[27,20],[-27,20]],gloss:80,shadow:30}
const tool:Piece={...base,id:'tool',depth:5,points:[[-6,-6],[6,-6],[6,6],[-6,6]],combine:{target:'base',action:'贯穿镂空'}}
it('cuts through, carves a recess and adds a raised solid from the same outline',()=>{
 const cast=new Raycaster(new Vector3(.01,0,1),new Vector3(0,0,-1))
 const hits=(action:NonNullable<Piece['combine']>['action'])=>cast.intersectObject(new Mesh(booleanPiece(base,[{...tool,combine:{target:'base',action}}]),new MeshBasicMaterial({side:DoubleSide})))
 expect(hits('贯穿镂空')).toHaveLength(0)
 expect(hits('浅槽')[0].point.z).toBeLessThan(.08)
 expect(hits('并集')[0].point.z).toBeGreaterThan(.09)
 expect(()=>booleanPiece(base,[{...tool,points:[[40,40],[44,40],[40,46]]}])).toThrow(/接触/)
})
it('guards against missing and cyclic CSG targets in project history',()=>{
 const p=fresh(),a=object('brooch','自制首饰','front0',4)
 p.parts.push(a)
 const e=new DesignEngine(p)
 const cmd=(pieces:Piece[])=>({id:'bool',projectId:p.id,baseRevision:p.revision,operations:[{type:'edit' as const,target:a.id,patch:{pieces}}]})
 expect(()=>e.preview(cmd([tool]))).toThrow(/解除/)
 expect(()=>e.preview(cmd([{...base,combine:{target:'tool',action:'并集'}},tool]))).toThrow(/解除/)
 e.preview(cmd([base,tool]))
 e.execute(cmd([base,tool]),p.revision)
 e.undo()
 expect(e.getSnapshot().parts.at(-1)?.pieces).toBeUndefined()
})
