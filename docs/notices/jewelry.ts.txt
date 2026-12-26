// SPDX-FileCopyrightText: 2015-2026 Mikhail Rachinskiy
// SPDX-License-Identifier: GPL-3.0-or-later
// JewelCraft e61184882e21ba60c6b4716c442960db1334488f
// Port of source/operators/add_prongs/prongs_mesh.py and source/lib/unit.py.
// WEAVEME uses a closed revolved section, Three.js Z-up and the local
// girdle radius for non-circular stones. No Blender dependency.
import {LatheGeometry,Vector2} from 'three'
import precious from './assets/weighting/Precious.json'
import base from './assets/weighting/Base.json'

export const alloys=[...precious,...base]
export const defaultProng={diameter:26,taper:18,dome:85,overlap:55,rotation:0}
export function prongGeometry(r:number,style=defaultProng){
 const radius=r*style.diameter/200
 const points=[new Vector2(0,-r*.48),new Vector2(radius*(1+style.taper/100),-r*.48)]
 const steps=8
 for(let i=steps;i>=0;i--){
  const a=i*Math.PI/(2*steps)
  points.push(new Vector2(radius*Math.sin(a),r*.19+Math.cos(a)*radius*style.dome/100))
 }
 return new LatheGeometry(points,32).rotateX(Math.PI/2)
}
export function prongOffset(radius:number,localRadius:number,style=defaultProng){
 const diameter=radius*style.diameter/100
 return localRadius+diameter*(.5-style.overlap/100)
}
export function estimateMass(volumeMm3:number,alloy:string){
 const metal=alloys.find(m=>m.name===alloy)
 if(!metal||!Number.isFinite(volumeMm3)||volumeMm3<=0)throw Error('请检查材料和截面')
 return volumeMm3/1000*metal.density
}
