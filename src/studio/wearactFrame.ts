// Wire sizes accepted by WearAct-480p. Choose the nearest H/W bucket.
const sizes=[[480,832],[544,736],[640,640],[736,544],[832,480]]
export function cameraFrame(sw:number,sh:number){
 if(!(sw>0&&sh>0&&Number.isFinite(sw+sh)))throw Error('相机尚无画面')
 const distance=([w,h]:number[])=>Math.abs(h/w-sh/sw)
 const [width,height]=sizes.reduce((a,b)=>distance(a)<=distance(b)?a:b)
 const scale=Math.min(sw/width,sh/height),w=width*scale,h=height*scale
 return {width,height,x:(sw-w)/2,y:(sh-h)/2,w,h}
}
