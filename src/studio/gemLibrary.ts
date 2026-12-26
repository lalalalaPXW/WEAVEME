// SPDX-License-Identifier: GPL-3.0-or-later
// Port of JewelCraft gemlib.ct_calc, © 2015–2026 Mikhail Rachinskiy.
// Upstream blob 25903981c16e0375d150fa1e2b39a11476ea83f0.
// Local adaptations: Chinese display names, screen colors and input bounds.
import library from '../../vendor/jewelcraft/gems.json'
export const {STONES,CUTS}=library
export type Mineral=keyof typeof STONES
export type CutKey=keyof typeof CUTS
export const gemLabels:Record<Mineral,[string,string]>={
 SAPPHIRE:['蓝宝石','#2457bd'],RUBY:['红宝石','#bc153b'],EMERALD:['祖母绿','#008664'],
 AMETHYST:['紫晶','#9c55ca'],CITRINE:['黄晶','#efa630'],DIAMOND:['白钻','#daefff'],
 ALEXANDRITE:['变石','#8a436f'],AQUAMARINE:['海蓝宝','#66c6dc'],CUBIC_ZIRCONIA:['立方氧化锆','#ebedff'],
 GARNET:['石榴石','#81162a'],MORGANITE:['摩根石','#efac99'],PERIDOT:['橄榄石','#95b732'],
 QUARTZ:['粉晶','#e9adbf'],SPINEL:['尖晶石','#a32d65'],TANZANITE:['坦桑石','#5151b3'],
 TOPAZ:['托帕石','#218eb2'],TOURMALINE:['碧玺','#118476'],ZIRCON:['锆石','#72cada']
}
export const cutLabels:Record<CutKey,string>={
 ROUND:'圆形',OVAL:'椭圆',CUSHION:'枕形',PEAR:'水滴',MARQUISE:'马眼',PRINCESS:'公主方',
 BAGUETTE:'长方梯切',SQUARE:'正方',EMERALD:'祖母绿形',ASSCHER:'阿斯切',RADIANT:'雷迪恩',
 FLANDERS:'弗兰德斯',OCTAGON:'八角',HEART:'心形',TRILLION:'弧边三角',TRILLIANT:'三角明亮式',TRIANGLE:'三角'
}
export function carats(stone:Mineral,cut:CutKey,dimensions:number[]){
 if(dimensions.length!==3||dimensions.some(d=>!Number.isFinite(d)||d<=0||d>200))return
 const [x,y,z]=dimensions
 const {correction,volume}=CUTS[cut]
 const factor=[0,Math.PI/12,1/3,1/2,1/6][volume]
 return Math.round(x*y*z*factor*correction*STONES[stone].density*5)/1000
}
