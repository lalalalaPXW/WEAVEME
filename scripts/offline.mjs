import {readFileSync,writeFileSync,renameSync,readdirSync,mkdirSync} from 'node:fs'
const read=f=>readFileSync('dist-offline/'+f,'utf8')
let html=read('index.html').replace('</head>','<!--WEAVEME_END-->').replace(/<link rel="stylesheet" crossorigin href="\/(.*?)">/,(_,file)=>'<style>'+read(file)+'</style>').replace(/<script type="module" crossorigin src="\/(.*?)"><\/script>/,(_,file)=>'<script type="module">'+read(file).replace(/<\/script/gi,'<\\/script')+'</script>')
const gallery=['0','1','2','3','4','5','6','7','pet','life0','life1','life2','fix0','fix1','fix2','wear']
const images=Object.fromEntries(gallery.map(k=>[k,readFileSync('dist-offline/photos/'+k+'.png').toString('base64')]))
html=html.replace('<!--WEAVEME_END-->',()=>'<script>const photos='+JSON.stringify(images)+';window.studioPhoto=k=>{if(!photos[k].startsWith("blob:"))photos[k]=URL.createObjectURL(new Blob([Uint8Array.from(atob(photos[k]),c=>c.charCodeAt(0))],{type:"image/png"}));return photos[k]}</script><!--WEAVEME_END-->')
if(images.wear)html=html.replace('<!--WEAVEME_END-->','<script>window.studioHasWearSample=true</script><!--WEAVEME_END-->')
const depth=Object.fromEntries(readdirSync('dist-offline/depth').map(k=>[k,readFileSync('dist-offline/depth/'+k).toString('base64')]))
html=html.replace('<!--WEAVEME_END-->',()=>'<script>window.depthAssets='+JSON.stringify(depth)+'</script><!--WEAVEME_END-->')
const pose=Object.fromEntries(readdirSync('dist-offline/pose').map(k=>[k,readFileSync('dist-offline/pose/'+k).toString('base64')]))
html=html.replace('<!--WEAVEME_END-->',()=>'<script>window.studioHDR="'+readFileSync('dist-offline/studio.hdr').toString('base64')+'";window.poseAssets='+JSON.stringify(pose)+'</script><!--WEAVEME_END-->')
const study={plan:JSON.parse(readFileSync('deliverables/雾织套装/立裁参数.json','utf8')),src:'data:image/png;base64,'+readFileSync('deliverables/雾织套装/雾织披肩.png').toString('base64')}
html=html.replace('<!--WEAVEME_END-->',()=>'<script>window.weaveStudy='+JSON.stringify(study).replaceAll('<','\\u003c')+'</script><!--WEAVEME_END-->')
const sewingNotice=readFileSync('deliverables/FreeSewing-LICENSE.txt','utf8')
html=html.replace('<!--WEAVEME_END-->',()=>'<!-- FreeSewing 4.10.2\n'+sewingNotice+'-->\n<!--WEAVEME_END-->')
for(const name of ['DecartTryOn','ImHex-glTF','Trellis','CollidingScopes','ClothCraft','BlingTryon','PositionBasedDynamics','SimpleCloth','WebARRocks','ImageExpand','FashionCraft','QwenAgent','EXO','Clipper','WebARKit','SELVEDGEStudio','Atelier3d','lilivy','JewelCraft','Jewelry-3D-configurator']){
 const notice=readFileSync('deliverables/'+name+'-LICENSE.txt','utf8')
 html=html.replace('<!--WEAVEME_END-->',()=>'<script type="text/plain" data-license="'+name+'">'+notice+'</script>\n<!--WEAVEME_END-->')
}
html=html.replace('<!--WEAVEME_END-->','</head>')
mkdirSync('deliverables',{recursive:true})
const target='deliverables/WEAVEME-工作室-v5.html'
const staging=target+'.'+process.pid+'.tmp'
if(!html.includes('id="root"')||!html.includes('</html>'))throw Error('离线入口不完整')
writeFileSync(staging,html,{flag:'wx'})
// A local preview may briefly hold the previous HTML open on Windows.
for(let retry=0;;retry++){
 try{renameSync(staging,target);break}
 catch(error){
  if(process.platform!=='win32'||!['EBUSY','EPERM','EACCES'].includes(error.code)||retry>=60)throw error
  await new Promise(resolve=>setTimeout(resolve,500))
 }
}


