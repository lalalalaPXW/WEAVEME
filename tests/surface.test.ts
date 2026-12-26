import {describe,it,expect} from 'vitest'
import {fresh,pattern,cuts} from '../src/modules/garments'
import {garmentMesh} from '../src/modules/surface'

describe('成衣环视',()=>{
 it.each(cuts.map((name,index)=>({name,index})))('$name 正背面贴图与穿着者方向一致',({index})=>{
  const {points,faces}=garmentMesh({...fresh(),template:pattern(index)})
  expect(points.every(v=>[v.x,v.y,v.z,v.u,v.v,v.light].every(Number.isFinite)&&v.u>=0&&v.u<=1&&v.v>=0&&v.v<=1)).toBe(true)
  const front=points.slice(0,points.length/2),back=points.slice(points.length/2)
  expect(faces.some(t=>t[3]===1)).toBe(true)
  expect(front.every((v,i)=>Math.abs(v.x+back[i].x)<1e-8&&v.u===back[i].u&&v.z>=0&&back[i].z<=0)).toBe(true)
 })
})

