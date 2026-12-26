import {it,expect} from 'vitest'
import {readFileSync,writeFileSync} from 'node:fs'
import {importPattern,exportPattern} from '../src/studio/patternExchange'
import {readMarks,shirtFromMarks} from '../src/studio/markedShirt'
import {readShirt} from '../src/studio/chatGarment'
import {panelNet} from '../src/modules/surface'
import {projectSchema} from '../src/contracts'
import {fresh} from '../src/modules/garments'

const root=process.env.WEAVEME_UPSTREAM
const read=(s)=>readFileSync(root+'/'+s,'utf8')
const json=(s)=>JSON.parse(read(s+'.json'))
function check(t,key){
 if(t.assembly?.suggestedMm)t.referenceMm={width:t.assembly.suggestedMm,height:t.assembly.suggestedMm,source:'用户确认源纸样单位换算'}
 projectSchema.parse({...fresh(),template:t})
 expect(panelNet(t).seams.length).toBeGreaterThan(0)
 if(t.referenceMm)writeFileSync(root+'/return-'+key+'.json',JSON.stringify(exportPattern(t)))
}
it.runIf(root)('uses native front/back annotations and original shirt example',()=>{
 check(shirtFromMarks([readMarks(json('ct1'),false),readMarks(json('ct2'),true)]).template,'marks')
 check(readShirt(read('cg0.yaml')),'shirt')
})
it.runIf(root)('imports both Costumy serializations and re-exports their equivalent samples',()=>{
 const a=importPattern(json('native0')),b=importPattern(json('native1'))
 check(a,'abs');check(b,'rel')
 expect(a.stitches).toEqual(b.stitches)
 const v=a.sections.flat(2),w=b.sections.flat(2)
 expect(v.length).toBe(w.length)
 expect(Math.max(...v.map((x,i)=>Math.abs(x-w[i])))).toBeLessThan(.0001)
})

import {readGaussians,splat} from '../src/studio/gaussianView'
it.runIf(root)('reads native TRELLIS Gaussian.save_ply and renders a nonempty rotated view',()=>{
 const buf=readFileSync(root+'/loop.ply')
 const cloud=readGaussians(new Uint8Array(buf).buffer)
 expect(cloud.size).toBe(2048)
 const a=splat(cloud,256,0,0,1),b=splat(cloud,256,1,0,1)
 expect(a.filter((v,i)=>i%4===3&&v>160).length).toBeGreaterThan(1200)
 expect(a.some((v,i)=>Math.abs(v-b[i])>100)).toBe(true)
 writeFileSync(root+'/loop.rgba',a)
})
