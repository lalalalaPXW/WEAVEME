export type PreviewViewportStore=Readonly<{
 view:'正面'|'背面'|'正背面'|'首饰微距'
 layout:'当前稿'|'双屏'|'卷帘'
 jewels:boolean
 clean:boolean
 hud:boolean
 zoom:number
 split:number
}>
export const initialViewport:PreviewViewportStore={
 view:'正面',layout:'当前稿',jewels:true,clean:false,hud:true,zoom:95,split:50
}
export function viewport(s:PreviewViewportStore,patch:Partial<PreviewViewportStore>):PreviewViewportStore{
 return {...s,...patch}
}
