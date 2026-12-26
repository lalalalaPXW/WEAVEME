import type {Project} from '../contracts'
import {validateRings} from '../contracts/rings'
import type {XY} from './drafting'

// A drawing exchange, deliberately excluding inferred size and sewing.
// Output code contains only fixed names and bounded numeric coordinates.
export function cloContours(p:Project){
 const sections=p.template.sections
 if(sections?.length!==1||p.template.backPanels||p.template.assembly)throw Error('仅支持一句成衣的单片起稿。')
 const ring=sections[0]
 const rings:XY[][]=[ring,ring.map(([x,y])=>[1-x,y])]
 const same=(a:XY[],b:XY[])=>a.length===b.length&&a.every(([x,y],i)=>Math.hypot(x-b[i][0],y-b[i][1])<.00001)
 const names=['front-outline','back-outline']
 for(const layer of p.drapes??[]){
  if(!layer.visible||layer.kind!=='叠片')continue
  const r=layer.nodes.map(([x,y]):XY=>[x,y])
  if(same(r,rings[layer.side==='back'?1:0]))continue
  rings.push(r);names.push(layer.side+'-overlay-'+(names.length-1))
 }
 validateRings(rings)
 const pieces=rings.map((r,i)=>{
  const x0=Math.min(...r.map(v=>v[0])),y0=Math.min(...r.map(v=>v[1]))
  const points=r.map(([x,y])=>[+(x-x0+(i%3)*1.2).toFixed(7),+(y-y0+Math.floor(i/3)*1.2).toFixed(7)])
  return [names[i],points]
 })
 return [
  '# WEAVEME concept outlines for the CLO Python editor. Use an empty copy.',
  '# Uncalibrated study only. No sewing, grain, grading or seam allowances.',
  '# https://developer.clo3d.com/list.html',
  'import pattern_api',
  'board_mm = 1000.0  # drawing scale only, change before running if needed',
  'pieces = '+JSON.stringify(pieces),
  'for label, contour in pieces:',
  '    xy = [(float(x * board_mm), float(y * board_mm), 0) for x, y in contour]',
  '    index = pattern_api.CreatePatternWithPoints(xy)',
  '    if index < 0 or index >= 4294967295:',
  '        raise RuntimeError("CLO rejected " + label)',
  '    pattern_api.SetPatternPieceName(index, label)',
  ''
 ].join('\n')
}
