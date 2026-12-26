import {drapeSchema,type Drape,type Batch,type Project} from '../contracts'
import {pattern,uid} from '../modules/garments'
import {draftTemplate,type XY} from './drafting'

export type Knot=Drape['nodes'][number]
export type Draft={template:Project['template'],layers:Drape[],color:string}
export function startDraft(p:Project):Draft{
 return {template:p.template,layers:p.drapes??[],color:p.parts.find(t=>t.id==='zone0')!.color}
}
export function drapeOps(p:Project,d:Draft){
 const ops:Batch['operations']=[]
 if(d.template!==p.template){
  ops.push({type:'template',template:d.template})
  if(p.parts.find(a=>a.id==='zone0')?.seams?.length)ops.push({type:'edit',target:'zone0',patch:{seams:[]}})
 }
 if(d.color!==startDraft(p).color)ops.push({type:'edit',target:'zone0',patch:{color:d.color}})
 if(JSON.stringify(d.layers)!==JSON.stringify(p.drapes??[]))ops.push({type:'drapes',layers:d.layers})
 return ops
}
export function body(ring:XY[]){return draftTemplate(pattern(0),[ring])}
export function newLayer(kind:Drape['kind'],side:Drape['side'],nodes:Knot[],custom:Partial<Drape>={}):Drape{
 const [size,lift,density]=({'叠片':[.1,.017,9],'褶带':[.09,.033,14],'绒边':[.067,.022,53],'流苏':[.115,.013,64]})[kind]
 const l={kind,side,nodes,size,lift,density,seed:Math.floor(Math.random()*65536),angle:0,variation:.72,
  color:kind==='绒边'?'#e7dfce':'#5b7975',accent:'#d6b88b',visible:true,...custom,id:uid()}
 const parsed=drapeSchema.safeParse(l)
 if(!parsed.success)throw Error(parsed.error.issues[0].message)
 return parsed.data
}
// In-plane transform about the bounding-box centre. Never clamp individual
// nodes to the border, which would change a curved tip or collapse a seam.
export function transformLayer(l:Drape,factor:number,degrees:number){
 const mid=(k:number)=>{
  const values=l.nodes.map(p=>p[k])
  return (Math.min(...values)+Math.max(...values))/2
 }
 const cx=mid(0),cy=mid(1),angle=degrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
 const nodes=l.nodes.map(([x,y,w]):Knot=>[cx+factor*((x-cx)*c-(y-cy)*s),cy+factor*((y-cy)*c+(x-cx)*s),w])
 if(nodes.some(([x,y])=>x<0||y<0||x>1||y>1))throw Error('路径超出画板，请先移近中心或缩小。')
 return {nodes,size:Math.min(.32,Math.max(.005,l.size*factor))}
}
export function sampleDrape(coat:boolean):Draft{
 const layers:Drape[]=[]
 function put(kind:Drape['kind'],color:string,accent:string,points:[number,number,number?][],options:Partial<Drape>={}){
  layers.push(newLayer(kind,'front',points.map(([x,y,w])=>[x,y,w??1]),{color,accent,seed:513+layers.length*913,...(kind==='叠片'||kind==='褶带'?{fabric:coat?'粗花呢':'缎面'}:{}),...options}))
 }
 if(coat){
  const wool='#777c71',shadow='#3c4742',cream='#eee5d3',moss='#8aa896'
  const template=body([[.394,.062],[.47,.262],[.572,.064],[.677,.099],[.745,.132],[.808,.227],[.882,.398],[.85,.432],[.744,.47],[.701,.356],[.689,.447],[.729,.635],[.79,.943],[.711,.97],[.55,.957],[.469,.836],[.405,.548],[.338,.687],[.292,.956],[.196,.973],[.135,.942],[.219,.586],[.299,.38],[.279,.323],[.225,.483],[.113,.448],[.155,.256],[.206,.151],[.31,.086]])
  put('叠片','#666a5e','#c1c5af',[[.305,.362],[.67,.404],[.743,.64],[.781,.933],[.697,.963],[.55,.957],[.469,.836],[.404,.548],[.338,.687],[.289,.953],[.196,.97],[.137,.94],[.225,.59]],{angle:-6,density:12,lift:.026})
  put('叠片','#505950','#c2bfad',[[.212,.155],[.39,.064],[.515,.309],[.679,.437],[.67,.721],[.516,.812],[.411,.558],[.304,.462],[.273,.31],[.226,.484],[.111,.449]],{angle:26,density:11})
  put('叠片',wool,'#cbd4c7',[[.57,.064],[.722,.115],[.802,.207],[.889,.397],[.733,.456],[.676,.322],[.705,.531],[.625,.771],[.549,.893],[.393,.617],[.265,.532],[.368,.391],[.483,.265]],{angle:-19,density:12,lift:.032})
  put('褶带',shadow,moss,[[.64,.292,.48],[.551,.356],[.391,.42,1.3],[.265,.542,.6]],{size:.119,density:11})
  put('褶带','#a6a595',cream,[[.38,.071,.7],[.403,.186,1.12],[.448,.275,1.4],[.571,.398,.39]],{size:.099,density:8})
  put('褶带','#a8ac99',cream,[[.586,.05,.64],[.606,.163,1.35],[.549,.285,1.37],[.46,.393],[.28,.543,.44]],{size:.135,density:12})
  put('流苏',shadow,'#c9bba3',[[.205,.184,.53],[.283,.123,1.27],[.359,.12]],{angle:-13,size:.146,density:92})
  put('流苏',moss,cream,[[.616,.12],[.705,.155,1.21],[.769,.21,.76]],{angle:18,size:.113,density:95})
  put('绒边',cream,'#9c9e8b',[[.381,.066,.6],[.403,.184],[.438,.27,.88],[.482,.33,.5]],{density:84,size:.071})
  put('绒边','#efe8d7','#a1a79a',[[.558,.059,.65],[.575,.136,1.1],[.52,.28,1.4],[.438,.371,1.02],[.301,.478,.34]],{size:.084,density:89})
  put('褶带','#777766',cream,[[.693,.356,.44],[.572,.427,.78],[.403,.448,1.3],[.294,.51]],{size:.077,density:8})
  put('流苏','#aeb4a7','#414938',[[.279,.503,1.26],[.36,.455],[.439,.445,.55],[.569,.422,.33]],{size:.19,angle:-19,density:84,variation:.98})
  put('流苏','#71968b','#eee0cb',[[.293,.483],[.36,.443,.65],[.441,.426,.52]],{size:.132,angle:4,density:69})
  put('流苏',moss,cream,[[.116,.434,1.27],[.166,.455],[.231,.476,.59]],{size:.139,angle:-14,density:97})
  put('流苏',shadow,cream,[[.734,.46,.72],[.831,.415,1.31],[.884,.392]],{size:.114,angle:15,density:86})
  put('绒边','#cecebc',wool,[[.726,.445],[.822,.411],[.884,.385]],{size:.047})
  put('绒边',cream,wool,[[.363,.066,.68],[.485,.128],[.61,.068,.65]],{side:'back',size:.079})
  put('流苏',moss,cream,[[.256,.154,.76],[.426,.21,1.5],[.616,.184,.74],[.74,.143,.37]],{side:'back',size:.146})
  return {template,color:shadow,layers}
 }
 const wine='#611932',rose='#c45061',blush='#ffb298',sun='#eda967'
 const template=body([[.272,.077],[.4,.041],[.488,.211],[.664,.258],[.626,.411],[.749,.61],[.86,.697],[.64,.719],[.546,.858],[.257,.737],[.341,.456],[.345,.314]])
 put('叠片','#751a39',rose,[[.36,.389],[.628,.407],[.749,.602],[.882,.7],[.654,.727],[.533,.871],[.268,.725]],{density:14,lift:.033,angle:-18})
 put('叠片',rose,blush,[[.354,.42],[.591,.364],[.713,.554],[.777,.707],[.638,.69],[.511,.607],[.143,.807],[.216,.559]],{angle:41,lift:.036,variation:.96})
 put('叠片','#961d3f',blush,[[.394,.439],[.279,.358],[.189,.16],[.24,.145],[.117,.087],[.337,.126],[.443,.22],[.52,.287],[.641,.319],[.617,.407]],{density:11,angle:-38,lift:.051})
 put('褶带','#ac2a4a','#e97c74',[[.163,.095,.18],[.297,.173,1.22],[.405,.31,1.42],[.544,.363,.69],[.683,.252,.18]],{size:.156,density:15,lift:.053,variation:.96})
 put('褶带','#e6665f',blush,[[.346,.083,.22],[.38,.19,.97],[.529,.306,1.32],[.689,.29,.34]],{size:.083,density:11})
 put('褶带',wine,rose,[[.154,.781,.52],[.258,.57,1.54],[.48,.449],[.636,.394,.37]],{size:.085,density:18,lift:.039})
 put('褶带',sun,'#ffead2',[[.312,.356,.22],[.499,.448],[.61,.536,.8],[.673,.737,.15]],{size:.021,density:26,lift:.019})
 put('流苏',sun,blush,[[.561,.481,.56],[.645,.527,1.35],[.714,.57],[.812,.6,.52]],{size:.157,density:35,angle:31})
 put('褶带',rose,blush,[[.699,.127,.3],[.529,.27,1.2],[.337,.291,.21]],{size:.105,side:'back'})
 return {template,color:wine,layers}
}

