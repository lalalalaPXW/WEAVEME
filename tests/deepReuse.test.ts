import {it,expect} from 'vitest'
import {readMarks,shirtFromMarks} from '../src/studio/markedShirt'
import {panelNet} from '../src/modules/surface'
import {DesignEngine} from '../src/modules/design-engine'
import {fresh,uid} from '../src/modules/garments'
import {packProject,unpackProject} from '../src/modules/project-delivery'

const coords={ln:[196,102],rn:[314,103],mn:[252,149],lso:[128,130],lsi:[141,207],lpo:[39,189],lpi:[88,257],
 rso:[383,130],rsi:[370,207],rpo:[471,188],rpi:[426,255],lh:[121,422],rh:[393,423]}
function data(rear:boolean){
 return {imageWidth:512,imageHeight:512,shapes:Object.entries(coords).filter(([k])=>!rear||k!=='mn').map(([label,xy])=>({label,shape_type:'point',points:[xy]}))}
}
async function roundtrip(t:ReturnType<typeof shirtFromMarks>['template']){
 const p=fresh(),e=new DesignEngine(p)
 e.execute({id:uid(),projectId:p.id,baseRevision:0,operations:[{type:'template',template:t}]})
 const {project}=await unpackProject(await packProject(e.getSnapshot()))
 expect(project.template.stitches).toEqual(t.stitches)
 const net=panelNet(project.template)
 expect(net.seams.length).toBeGreaterThan(0)
 expect(net.placed?.every(v=>Number.isFinite(v.length()))).toBe(true)
}
it('sews the two marked images with a mirrored back, deeper front and editable shoulder pairs',async()=>{
 const {template:t,maps}=shirtFromMarks([readMarks(data(false),false),readMarks(data(true),true)])
 expect(t.stitches).toHaveLength(8)
 expect(t.assembly?.suggestedMm).toBeNull()
 expect(maps[0].a).toBeGreaterThan(0)
 expect(maps[1].a).toBeLessThan(0)
 expect(t.sections![0][1][1]).toBeGreaterThan(t.sections![1].at(-1)![1])
 await roundtrip(t)
})
it('rejects duplicate or misplaced marks, missing points and foreign coordinates',()=>{
 const a=data(false),b=data(true)
 expect(()=>readMarks({...a,shapes:a.shapes.concat(a.shapes[0])},false)).toThrow()
 expect(()=>readMarks(b,false)).toThrow()
 expect(()=>readMarks({...a,imageWidth:1024},false)).toThrow()
 expect(()=>shirtFromMarks([{...readMarks(a,false),rso:[40,40]},readMarks(b,true)])).toThrow()
})

import {readShirt} from '../src/studio/chatGarment'
import {importPattern} from '../src/studio/patternExchange'
const recipe=(upper:string,bottom:string)=>'design:\n'+Object.entries({
 meta:{upper,bottom},shirt:{width:1.07,length:.8,flare:.86,strapless:false,openfront:false},sleeve:{sleeveless:true},
 collar:{f_collar:'VNeckHalf',b_collar:'CircleNeckHalf'},pants:{width:1.03,flare:.8,rise:1,length:.8},
 'pencil-skirt':{length:.6,flare:.84,low_angle:19,left_slit:.5},
 skirt:{length:.4,flare:18},'flare-skirt':{suns:1.3,length:.85}
}).map(([group,fields])=>'  '+group+':\n'+Object.entries(fields).map(([k,v])=>'    '+k+':\n      v: '+v).join('\n')).join('\n')
it('turns separates, slit skirts and asymmetric sets into consistently oriented editable panels',async()=>{
 for(const bottom of ['Pants','PencilSkirt','SkirtCircle','Skirt2','AsymmSkirtCircle']){
  for(const upper of ['null','FittedShirt']){
   const t=readShirt(recipe(upper,bottom)+'\n    asymm:\n      front_length:\n        v: 0.32')
   expect(t.sections).toHaveLength(upper==='null'?2:4)
   expect(t.stitches).toHaveLength((upper==='null'?0:6)+(bottom==='Pants'?6:4))
   if(bottom==='AsymmSkirtCircle')expect(t.sections!.at(-2)).not.toHaveLength(4)
   await roundtrip(t)
  }
 }
 expect(()=>readShirt(recipe('Shirt','Pants')+'\ndesign:')).toThrow()
 expect(()=>readShirt(recipe('Shirt','Pants').replace('v: 1.07','v: 1e999'))).toThrow()
})
it('transforms absolute Costumy quadratic controls into the chord frame',()=>{
 const template=(absolute:boolean)=>importPattern({properties:{units_in_meter:100,curvature_coords:absolute?'absolute':'relative'},
  pattern:{panels:{front:{translation:[0,0,0],vertices:[[8,10],[48,10],[48,-30],[8,-30]],edges:[
   {endpoints:[0,1],curvature:absolute?[28,14]:[.5,.1]},{endpoints:[1,2]},{endpoints:[2,3]},{endpoints:[3,0]}]}}}})
 expect(template(true).sections).toEqual(template(false).sections)
})

import {readGaussians,splat} from '../src/studio/gaussianView'
import {mapFiles} from '../src/studio/swatchImport'
import {padRule} from '../src/studio/padFabric'
it('enforces named MatFuse sets and never silently mixes material samples',()=>{
 const f=(...names:string[])=>names.map(n=>({name:n+'.png',size:10} as File))
 expect(mapFiles(f('normal_2','roughness_2','diffuse_2','specular_2')).specular?.name).toBe('specular_2.png')
 expect(mapFiles(f('cloth_gen_1')).base.name).toBe('cloth_gen_1.png')
 expect(()=>mapFiles(f('diffuse_1','roughness_0','normal_1'))).toThrow()
 expect(()=>mapFiles(f('diffuse_1','roughness_1','normal_1','normal_1'))).toThrow()
})
it('separates the Comfy feather from the inclusive Diffusers mask',()=>{
 const a=padRule(128,128,'left',25),b=padRule(128,128,'bottom',25)
 expect(a.core(32,10)).toBe(255)
 expect(a.core(38,10)).toBe(63)
 expect(a.diffusers(38,10)).toBe(0)
 expect(b.core(62,127)).toBe(214)
 expect(b.diffusers(56,122)).toBe(0)
 expect(b.diffusers(56,123)).toBe(255)
})
it('reads unaligned little-endian Gaussian fields, honours rotation, rejects non-finite and truncated input',()=>{
 const props='x y z f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3'.split(' ')
 const h=new TextEncoder().encode('ply\r\nformat binary_little_endian 1.0\r\nelement vertex 2\r\n'+props.map(k=>'property float '+k+'\r\n').join('')+'end_header\r\n')
 const bytes=new Uint8Array(h.length+112);bytes.set(h)
 const view=new DataView(bytes.buffer,h.length)
 for(let k=0;k<2;k++)[k,0,0,1,0,-1,3,-2,-5,-5,1,0,0,0].forEach((v,j)=>view.setFloat32(k*56+j*4,v,true))
 const c=readGaussians(bytes.buffer)
 const a=splat(c,64,0,0,1)
 expect(a[4*(64*32+4)+3]).toBeGreaterThan(a[4*(64*28+8)+3])
 expect(()=>readGaussians(bytes.buffer.slice(0,-1))).toThrow()
 view.setFloat32(12,NaN,true)
 expect(()=>readGaussians(bytes.buffer)).toThrow()
})

import {meshGeometry} from '../src/studio/meshReturn'
it('preserves distinct UV indices and treats OBJ file references as inert metadata',()=>{
 const src='mtllib ignored.mtl\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\n'
 const geo=meshGeometry(src+'f 1/1 2/2 3/3\nf 1/2 3/3 -1/4')
 expect(geo.index?.count).toBe(6);expect(geo.attributes.position.count).toBe(5)
 expect(geo.attributes.uv.getX(3)).toBe(1)
 geo.dispose()
 for(const bad of ['f 0 1 2','f 4 2/2 1','f 1 2 99','call file.obj','v NaN 2 3'])expect(()=>meshGeometry(src+bad)).toThrow()
})
it('holds both shoulder seams without pulling the entire waist onto a single plane',()=>{
 const t=readShirt(recipe('Shirt','SkirtCircle'))
 const {pins,placed,seams,owners}=panelNet(t)
 expect(pins.size).toBeGreaterThanOrEqual(8)
 const waist=seams.filter(([i,j])=>owners[i]===0&&owners[j]===2)
 expect(waist.some(([i])=>placed![i].z>.01)).toBe(true)
 expect(waist.every(([i,j])=>placed![i].distanceTo(placed![j])<.00001)).toBe(true)
})

import {makePaper,paperExample,paperRequest,planPaper,readPaper} from '../src/studio/paperAgent'
import {planGarment} from '../src/studio/garmentAgent'
import {fitFrame} from '../src/studio/fitFrame'
import {graphs} from '../src/studio/fabricExchange'
it('keeps paper drafts local and accepts only a bounded design proposal',()=>{
 const proposal={name:'draft_pattern',arguments:{kind:'连衣裙',neck:'圆领',sleeve:'长袖',hem:'前短后长',length:'长',volume:'自然',fabric:'牛仔斜纹'}}
 const plan=readPaper('<tool_call>'+JSON.stringify(proposal)+'</tool_call>',paperExample)
 expect(plan.cut).toMatchObject({sleeve:'无袖',neck:'V领',fit:true})
 expect(plan.style.fabric).toBe('缎面')
 expect(()=>readPaper(JSON.stringify({...proposal,ops:[]}),paperExample)).toThrow()
 expect(paperRequest(paperExample)).toBe(true)
 expect(paperRequest('怎么给连衣裙打版？')).toBe(false)
 const p=fresh(),e=new DesignEngine(p),b={id:uid(),projectId:p.id,baseRevision:0,operations:makePaper(p,plan).ops}
 expect(e.preview(b).template.stitches).toHaveLength(10)
 const next=planPaper('方领和短袖',planGarment('方领和短袖',undefined,plan.style),plan)
 expect(e.getSnapshot().revision).toBe(0)
 e.execute({...b,operations:makePaper(p,next).ops})
 expect(e.getSnapshot().template.stitches).toHaveLength(14)
 expect(e.getSnapshot().revision).toBe(1)
 expect(()=>e.execute(b)).toThrow()
 p.parts[0].locked=true
 expect(()=>makePaper(p,next)).toThrow()
})
it('reverses odd padding and keeps both Flux image dimensions aligned to 16',()=>{
 expect(fitFrame(429,531)).toEqual({x:0,y:37,width:768,height:951})
 for(const edge of ['left','right','top','bottom'] as const){
  const {left,right,top,bottom}=graphs(edge,23,473,455).flux[2].inputs
  const r=padRule(473,455,edge,23,{left,right,top,bottom})
  expect(r.width).toBe(473+left+right)
  expect(r.height).toBe(455+top+bottom)
  expect(r.core(left+50,top+50)).toBe(0)
  expect(r.core(left+472,top+454)).toBeGreaterThan(0)
  expect(r.core(0,0)).toBe(left||top?255:0)
  expect((473+left+right)%16).toBe(0)
  expect((455+top+bottom)%16).toBe(0)
 }
})

import {measureMath} from '../src/studio/measureMath'
import {measureXML} from '../src/studio/MeasureExchange'
it('evaluates bounded Tape arithmetic with references, skips cycles and rejects calls',()=>{
 const value=measureMath([['bust_circ','(@half + 1)*2'],['@half','50'],['a','b+1'],['b','a/2'],['bad','cos(0)'],['c','10/0']])
 expect(value('bust_circ')).toBe(102)
 for(const k of ['a','b','c','bad','missing'])expect(()=>value(k)).toThrow()
 expect(measureXML({chest:1020},'vit',true)).toContain('<customer/>')
 expect(measureXML({chest:1020},'vit')).toContain('<family-name/>')
})

import {garmentFrames,garmentPreview} from '../src/studio/garmentSequence'
it('orders clothing frames numerically, filters body frames and rejects ambiguity',()=>{
 const files=['100_garment.obj','0000_body.obj','8_garment.obj'].map(name=>({name,size:120}))
 expect(garmentFrames(files)).toEqual([files[2],files[0]])
 expect(()=>garmentFrames([...files,{name:'0008_garment.obj',size:1}])).toThrow()
 expect(()=>garmentFrames([files[1]])).toThrow()
 expect(()=>garmentFrames([{name:'1_garment.obj',size:9*1024**2}])).toThrow()
})
it('rasterizes garment frames without WebGL and retains the scale across frames',()=>{
 const src='v 0 0 0\nv 1 0 0\nv 1 1 0\nf 1 2 3'
 const front=garmentPreview(src,0,80)
 expect(front.pixels[4*(56*80+62)+3]).toBe(255)
 expect(front.pixels[4*(25*80+18)+3]).toBe(0)
 expect(garmentPreview(src,Math.PI,80,front.zoom).pixels[4*(56*80+62)+3]).toBe(0)
 expect(garmentPreview(src,0,80,12).zoom).toBe(12)
})

import {trimHem,originalHem} from '../src/studio/meshHem'
it('splits shared hem edges once and interpolates the same UV and vertex colors on each side',()=>{
 const g=meshGeometry('v 1 0 0 0 0 0\nv 5 0 0 0 0 0\nv 5 4 0 1 1 1\nv 1 4 0 1 1 1\nvt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\nf 1/1 2/2 3/3 4/4')
 trimHem(g,{...originalHem,left:50,right:50,normalize:true})
 expect(g.attributes.position.count).toBe(5)
 expect(g.index!.count).toBe(9)
 expect(g.boundingBox!.min.toArray()).toEqual([-1,0,0])
 expect(g.boundingBox!.max.toArray()).toEqual([1,1,0])
 for(let j=0;j<5;j++){
  const y=(g.attributes.position.getY(j)+1)/2
  expect(g.attributes.uv.getY(j)).toBeCloseTo(y)
  expect(g.attributes.color.getX(j)).toBeCloseTo(y)
 }
 expect(()=>trimHem(g,{...originalHem,left:70,front:60})).toThrow()
 g.dispose()
})
