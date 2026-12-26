// ImageExpandNoiser outside mode (tuki0918, MIT). Keep dimensions fixed.
// Use a separate mask and neutral fill instead of randomizing missing pixels.
export type Edge='left'|'right'|'top'|'bottom'
export function expandFrame(width:number,height:number,edge:Edge,percent:number){
 const x=edge==='left'||edge==='right',n=Math.ceil((x?width:height)*percent/100)
 const dx=edge==='left'?n:edge==='right'?-n:0,dy=edge==='top'?n:edge==='bottom'?-n:0
 return {dx,dy,w:width-Math.abs(dx),h:height-Math.abs(dy),startX:Math.max(0,dx),startY:Math.max(0,dy)}
}
