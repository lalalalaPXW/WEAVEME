// Studio swatches are screen suggestions, not measured textile or alloy colors.
const named:Record<string,string>={
 '墨绿':'#174737','象牙白':'#fff7df','古铜色':'#995c38','黄铜色':'#bd9955','红铜色':'#b76246','铜色':'#b87345',
 '玫瑰金':'#bf887c','金色':'#c7a362','银色':'#b8c0c7','香槟金':'#d8bc8d','藏青':'#182944','雾蓝':'#87a4b5',
 '奶油白':'#fff2d5','米白':'#f1ead9','纯白':'#ffffff','纯黑':'#000000','白色':'#ffffff','黑色':'#141414',
 '酒红':'#702634','宝蓝':'#244388','红色':'#b42635','绿色':'#287255','蓝色':'#365593','粉色':'#eab1ba',
 '紫色':'#74568a','黄色':'#e9bf4b','灰色':'#85898b','橙色':'#df803f','棕色':'#76503b','卡其':'#b7a583'
}
const colors=new RegExp('#[a-f0-9]{6}(?![a-f0-9])|'+Object.keys(named).sort((a,b)=>b.length-a.length).join('|'),'gi')
export function paletteIntent(text:string,labels:string[]){
 if(/不|避免|去掉|排除|除外|原来|取消|保留|替换|改为|改成|换成|改掉|除了|不要/.test(text))return
 const lookup=(s:string)=>s.match(colors)?.map(c=>named[c]??c.toLowerCase())??[]
 const all=lookup(text)
 if(all.length!==3)return
 if(labels.some(t=>text.includes(t))){
  const list=labels.map(t=>lookup(text.split(t)[1]?.split(/[，、。；,;]|和|与|以及/)[0]??''))
  if(list.some(l=>l.length!==1))return
  return list.map(l=>l[0])
 }
 return all
}
export function localPalette(text:string,labels:string[]){
 const explicit=paletteIntent(text,labels)
 if(explicit)return {colors:explicit,source:'按输入的三个色号或工作室色样试配'}
 const [name,colors]=/日落|暖色|复古|秋/.test(text)?['落日',['#8f4139','#e5b978','#f5e2b8']]:
 /冷色|清凉|海洋|蓝/.test(text)?['海岸',['#234759','#a3c6c8','#e9e6d8']]:
 /森林|绿|植物/.test(text)?['林间',['#254b43','#e3dfcd','#af8648']]:
 ['黑白灰',['#272728','#eeeae4','#767575']]
 return {colors,source:'本机预设 · '+name+'。未解析为三个指定颜色，可逐项修改'}
}
