import {it,expect,vi} from 'vitest'
import {drapeSolver} from '../src/modules/surface'
import single from '../deliverables/多项迁移/GarmentCode/detail5.json'
import {fresh} from '../src/modules/garments'
import {solverInput,trialObj} from '../src/studio/nedo'
import {gemReport} from '../src/studio/gemReport'
import {type Seat} from '../src/contracts/ringSeats'
import {coverEdges} from '../src/studio/clipFill'
import {importPattern} from '../src/studio/patternExchange'
import {engineRequest,exactSample,patternLibrary,generateFromText,params,readEngineChoice,sewingChoice} from '../src/studio/PatternMachine'

it('reuses the same solver topology, pin targets and physically positive mass',()=>{
 const input=solverInput(fresh()),m=input.mesh,pos=input.reference(3)
 expect(pos).toHaveLength(4*m.numVerts)
 expect(m.numStitches).toBeGreaterThan(0)
 expect(m.pinTargets.some((x,i)=>i%4===3&&x===1)).toBe(true)
 expect(m.vertexMass.every(n=>n>0)).toBe(true)
 expect(m.indexBuffer.every(i=>i<m.numVerts)).toBe(true)
 expect(m.stitchesU32.every(i=>i<m.numVerts)).toBe(true)
 expect(m.vertElemPtr[m.numVerts]).toBe(m.numFaces*3+4*m.numHinges+2*m.numStitches)
 expect(trialObj(pos,m.indexBuffer).split('\n')).toHaveLength(m.numFaces+m.numVerts+1)
})
it('compares every pair, flags touching girdles and counts only known cuts',()=>{
 const s:Seat={base:9,shift:0,i:0,angle:0,center:10,r:1,color:'#daefff',shape:'圆形',count:4,outer:1.3}
 const result=gemReport([s,{...s,i:1,shift:2.04},{...s,i:2,shift:6,color:'#333333'}])
 expect(result.checked).toBe(3)
 expect(result.alerts).toHaveLength(1)
 expect(result.alerts[0].mm).toBeCloseTo(.04)
 expect(result.gems.find(g=>g.qty===2)?.ct_sum).toBeGreaterThan(0)
 expect(result.gems.find(g=>g.qty===1)?.ct).toBeNull()
 expect(gemReport([{...s,shape:'菱形'}]).gems[0].ct).toBeNull()
})
it('fills exposed pixels only inside an explicit selection with usable fabric samples',()=>{
 const pixel=(n:number)=>new Uint8ClampedArray(Array(24).fill([n,n,n,255]).flat())
 const raw=pixel(30),look=pixel(210),mask=pixel(255)
 look.fill(30,0,3);look.fill(30,4,7);mask[4]=0
 coverEdges(raw,look,mask)
 expect([look[0],look[4],look[8]]).toEqual([210,30,210])
 const same=pixel(38)
 coverEdges(raw,same,mask)
 expect(same).toEqual(pixel(38))
})
it('fills isolated sleeve gaps using the projected cloth coverage and preserves opposite colours',()=>{
 const width=96,height=6
 const pixels=(pixel:(x:number)=>number[])=>new Uint8ClampedArray(Array.from({length:width*height},(_,i)=>pixel(i%width)).flat())
 const mask=pixels(x=>[x===0?0:255,0,0,255]),raw=pixels(()=>[36,36,36,255])
 const rgba=pixels(x=>x===1||x===94?[0,0,0,0]:x<48?[206,62,48,x===2?128:255]:[56,96,199,255])
 const look=pixels(x=>x===0?[4,4,4,255]:x===1||x===94?[67,64,65,255]:x===2?[121,49,42,255]:x<48?[206,62,48,255]:[56,96,199,255])
 coverEdges(raw,look,mask,{data:rgba,width})
 expect([...look.slice(0,12)]).toEqual([4,4,4,255,206,62,48,255,206,62,48,255])
 expect([...look.slice(94*4,95*4)]).toEqual([56,96,199,255])
})
it('normalizes GarmentCode right_wrong attachments while rejecting impossible orientation cycles',()=>{
 const part={translation:[0,0,0],vertices:[[0,0],[30,0],[30,30],[0,30]],edges:[0,1,2,3].map(i=>({endpoints:[i,(i+1)%4]}))}
 const stitch=(edge:number)=>[{panel:'body',edge},{panel:'lapel',edge}]
 const pattern={panels:{body:part,lapel:part},stitches:[[...stitch(0),'right_wrong']]}
 expect(importPattern({pattern}).stitches).toEqual([[[0,0],[1,3]]])
 pattern.stitches.push(stitch(1))
 expect(()=>importPattern({pattern})).toThrow('翻折缝向冲突')
})
it('supports a one-sleeved top by both shoulder seams instead of lifting the lapels',()=>{
 const template=importPattern(single)
 const sim=drapeSolver(template)
 const {owners,pins,placed,seams}=sim.net
 const names=template.assembly!.frames.map(f=>f.name)
 expect(names.filter(n=>n.includes('collar'))).toHaveLength(4)
 expect(names.filter(n=>n.includes('sleeve'))).toHaveLength(2)
 expect(pins.size).toBeGreaterThanOrEqual(8)
 const anchors=[...pins].map(i=>names[owners[i]])
 expect([...new Set(anchors)].sort()).toEqual(['left_btorso','left_ftorso','right_btorso','right_ftorso'])
 for(const [a,b] of seams)if(pins.has(a)&&pins.has(b))expect(placed![a].distanceTo(placed![b])).toBeLessThan(.00001)
 for(let i=0;i<40;i++)sim.advance(1/60,'中厚',0,true)
 expect(sim.position.every(Number.isFinite)).toBe(true)
})
it('previews all offline presets and never approximates a changed measurement',()=>{
 expect(patternLibrary).toHaveLength(47)
 for(const sample of patternLibrary){
  expect(exactSample(sample.form)?.id).toBe(sample.id)
  expect(importPattern(sample.raw).stitches!.length).toBeGreaterThan(0)
 }
 expect(exactSample(params('左侧无袖，V 领，翻领，衣宽 110%'))).toBeUndefined()
 expect(exactSample(params('左侧无袖，V 领，翻领｜改成高领'))?.id).toBe('detail7')
 expect(params('左无袖，右短袖｜左侧改成长袖，右侧七分袖')).toMatchObject({left:100,sleeve:70})
})
it('opens the exact single sleeve pattern when the local server is off and respects cancellation',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new TypeError('offline')))
 try{
  const ac=new AbortController(),q='用 GarmentCode 做一件酒红色 V 领上衣，左侧无袖，翻领'
  const preview=await generateFromText(q,ac.signal)
  expect(preview.changes.join(' ')).toMatch(/内置纸样.*10 片.*42 对缝段/)
  await expect(generateFromText(q+' 衣宽 120%',ac.signal)).rejects.toThrow('offline')
  ac.abort()
  await expect(generateFromText(q,ac.signal)).rejects.toMatchObject({name:'AbortError'})
 }finally{vi.unstubAllGlobals()}
})
it('matches only installed designs and keeps single-sleeve instructions separate',()=>{
 expect(sewingChoice('用 FreeSewing 做 Simon 衬衫')?.[0]).toBe('simon')
 expect(sewingChoice('FreeSewing 插肩卫衣')?.[0]).toBe('hugo')
 expect(engineRequest('怎么用开源制版？')).toBe(false)
 expect(params('右侧长袖，左侧无袖，翻领，衣宽 110%｜衣宽 120%')).toMatchObject({sleeve:100,left:0,width:120,trim:'lapel'})
 const args={pattern:'GarmentCode 宽松上衣',left:'短袖',right:'长袖',neck:'V领',trim:'连帽',color:'#ff4400'}
 const call=(a:object)=>readEngineChoice(JSON.stringify({name:'select_pattern',arguments:a}))
 expect(call(args)).toEqual(args)
 expect(()=>call({...args,pattern:'FreeSewing unknown'})).toThrow()
 expect(()=>call({...args,path:'file'})).toThrow()
})
