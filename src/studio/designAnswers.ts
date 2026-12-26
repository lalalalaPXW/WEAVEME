import type {Project} from '../contracts'
import {panelLayout} from '../modules/surface'

const cards:[string,RegExp,string][]=[
 ['戒圈 / 多排密镶',/密镶|多排配石|镶位编号/,'在戒圈联动镶嵌里试排三行密镶。展开图点单颗换色，留意戒臂边缘与最近间距。可下发「戒圈带宽6毫米，配石3排，配石直径1.3毫米」。'],
 ['版型 / 三码',/分码|放码|档差/,'自由剪裁先记入画板毫米基准，再展开分码放码。选节点可设单点档差。M 代表当前设计。可下发「横向档差20毫米，纵向档差15毫米」。'],
 ['版型 / 缝长',/缝长|逐边缝份|单边缝份/,'选择缝边起点，展开缝合，可固定一端调成等长。差量缝请保留有意的吃势。缝份与排料中可覆盖单条边的缝份。'],
 ['自由剪裁 / 曲线',/贝塞尔|曲线手柄|控制柄/,'选中边起点，点「贝塞尔曲线」，拖动两个控制柄后应用。选回起点可以重调，轮廓保存为 8 段。'],
 ['自由剪裁 / 排料',/缝份|排料|布幅/,'在「缝份与排料 · 毫米」填写画板对应的实际宽高，设布幅、统一缝份和片间距。核对分组后记入草稿并应用。只估算矩形占位，不含缩水、对花和损耗。'],
 ['自由结构 / 放样',/放样|变截面|渐变截面/,'在圆线或扁带的「自绘截面与扭转」中添加放样截面。可下发「路径1加放样截面，路径1放样1大小160%，路径1放样1转角45度」。闭环的 50% 已留给半程截面。'],
 ['照片迁移 / 薄纱',/绣线色|薄纱|透底/,'先取底色，再点「取绣线色」采样实色线，调整薄纱底色和透明程度。底色和绣线接近时请用笔刷复核。'],
 ['自由剪裁 / 差量缝',/差量缝|吃势|不同长度|缝边差/,'正背分开设计后，选择紫色边起点，展开「缝合」，点「改为差量缝」。插入中间点再拖动，两面可以保留不同长度。也可以选另一面的自由边并交换对位方向。'],
 ['自由结构 / 三视图',/侧视|俯视|圆滑度|镜像补全|三视图|联动节点/,'在自由结构切换正视、侧视和俯视，拖动节点或填写 XYZ。画半边后可镜像补全闭环。试试下发「路径1节点2Z设为8，路径1节点2圆滑度30%」，确认前核对预览。'],
 ['自由剪裁 / 正背分开',/正背分开|背片|后片|只剪正面|只改背面/,'先在版型 → 自由剪裁调好肩缝和侧缝。点「正背分开设计」，在正面或背面各自开孔、镶片和换料。紫色边拖点、弯曲或插点会联动两面。拆线后可单独调整。'],
 ['自由剪裁 / 开孔和镶片',/开洞|剪空|开孔|内轮廓|镶片|镂空衣/,'版型 → 自由剪裁，选中衣片，点「内轮廓」逐点画轮廓，或用「椭圆」点两个对角。「剪空内部」会去掉中间布料。「独立镶片」会保留中间片，可单独换料。只想改一面时先点「正背分开设计」。'],
 ['自由剪裁 / 省道',/省道|省口|省尖|收省/,'选取一条没有与其他边配对的边，点击「省道」，调省口位置和宽度，再点片内设置省尖。请复核缝边长度和试样。'],
 ['自由结构 / 几何检查',/几何检查|壁厚|穿插|自交|网格相交/,'在首饰工坊选中作品，点「几何检查与 STL」。按目标总宽测自绘空心截面的内外壁距离。可选填自定值并下载报告。相交可能是有意连接，需人工复核。'],
 ['自由结构 / 多边形截面',/空心|内孔|凹形|多边形截面/,'选择圆线或扁带，打开「自由多边形与内孔」。先画外轮廓再画内孔，各需 3 至 24 点。闭合后拖动节点。空心效果需从开放路径端部观察，制作前需校验壁厚。'],
 ['自由结构 / 编织',/编织|平编|绞线|多股/,'在圆线或扁带的「多股编织」中选绞线或三股平编，调周期、方向及股间距。循环配色可给不同股分色。急弯处请检查穿插。'],
 ['自由剪裁 / 分片',/分片|拼接|拼色|剪裁|分割线|接缝|裁片/,'版型 → 自由剪裁。先选节点，再点「分片」，点片内转折，最后点另一节点。新缝线两侧同步，改面料时选中目标片。'],
 ['自由剪裁 / 领口',/圆领|V领|领口|领型/i,'常规上装进入自由剪裁后可选圆领或 V 领起稿。拖动白点改变领深，选中边后用「弯曲边」调弧度。需要不同的前后领深时，点「正背分开设计」，分别拖动领口自由边。请另行复核领围。'],
 ['自由结构 / 截面',/截面|扭转|戒臂|分叉|开口戒/,'在首饰的自由结构里选择圆线或扁带，打开「自绘截面与扭转」。起点可与终点或半程不同。分叉可用开放分支，勾选末端接回上级路径。'],
 ['自由结构 / 链条',/链条|链节|耳坠|串珠|素环|不对称耳/,'选择素环，再加垂链。可以指定单侧，改链节轮廓和循环配色。沿曲线排布仅供预览，需要复核穿环间隙。'],
 ['交付 / 尺寸',/能生产|直接生产|实际尺寸|制作包|能打版|打样/,'请导出制作包，检查尺寸基准、裁片坐标和缝边配对。自由结构路径用画板相对值。未核实缝份、壁厚和工艺前仅作沟通稿。']
]
export function references(q:string,history:string[]){
 const direct=cards.filter(([,re])=>re.test(q))
 if(direct.length)return direct
 if(!/^(那|它|这个|继续|然后|怎么改|上一个|刚才)/.test(q.trim()))return []
 return cards.filter(([,re])=>re.test(history.at(-2)??''))
}
export function designFacts(p:Project,target:string){
 const a=p.parts.find(v=>v.id===target),rows=a?.rails
 if(rows)return [a!.label+' · 自由结构共 '+rows.length+' 条路径',...rows.map((r,i)=>[
  '路径'+(i+1),r.mode,r.closed?'闭合':'开放',r.nodes.length+' 点',r.finish,r.color??a!.color,
  r.mode==='链条'?r.count+' 节':r.mode==='串珠'?r.count+' 颗':'扭转 '+(r.turns??0)+' 圈',
  r.loft?.length&&(r.mode==='圆线'||r.mode==='扁带')?'放样位置 '+r.loft.map(s=>s.at+'%').join('、'):'',
  r.section&&(r.mode==='圆线'||r.mode==='扁带')?r.section.outer.length+' 点多边形'+(r.section.hole?' · 内孔 '+r.section.hole.length+' 点':''):'',
  r.braid&&(r.mode==='圆线'||r.mode==='扁带')?r.braid.strands+' 股'+r.braid.style+' · '+r.braid.cycles+' 周期':'',
  r.parent>=0?'接路径'+(r.parent+1)+' 的 '+Math.round(100*r.at)+'%':'独立',
  r.endAt!==undefined?'末端 '+(r.endParent===undefined?'':'接路径'+(r.endParent+1)+' 的 ')+Math.round(100*r.endAt)+'%':''
 ].filter(Boolean).join(' · ')),'尺寸为画板相对值，未校验生产条件。'].join('\n')
 const {rings,joins}=panelLayout(p.template)
 const b=p.template.backPanels
 return [b?'服装 · 正面 '+rings.length+' 片 · 背面 '+b.sections.length+' 片 · 正背连接 '+b.wrapEdges.length+' 对':'服装 · '+rings.length+' 片 · '+joins.length+' 对片间或片内缝段',
 ...(b?.sections.map((r,i)=>'背片 '+(i+1)+' · '+r.length+' 点 · '+(b.panelFabric?.[i]?.kind??p.costs?.fabric??'面料待确认'))??[]),
 ...rings.map((r,i)=>(b?'前片 '+(i+1):'第'+(i+1)+'片')+' · '+r.length+' 点 · '+(p.template.panelFabric?.[i]?.kind??p.costs?.fabric??'面料待确认')),
 ...(p.template.marker?['排料参数 · 布幅 '+p.template.marker.roll+' mm · 缝份 '+p.template.marker.allowance+' mm · 片间距 '+p.template.marker.gap+' mm']:[]),
 p.template.referenceMm?'已有参考尺寸，需复核':'未校准实际尺寸'].join('\n')
}
export function localDesignAnswer(p:Project,target:string,q:string,history:string[]){
 if(/价格|成本|多少钱|真伪|品牌|缩水率|今日|最新/.test(q))return ''
 const refs=references(q,history)
 const a=p.parts.find(v=>v.id===target)
 const facts=(!a||a.kind!=='brooch'||a.rails)&&/这件(?:的)?(?:结构|款式|参数)|当前(?:工程|结构|款式|参数)|本稿|有几|几股|多少股|多少条|多少片|几节|几条|哪个面料|什么面料/.test(q)
 return [facts?designFacts(p,target)+'\n依据 · 当前工程修订 '+p.revision:'',...refs.slice(0,2).map(([title,,body])=>body+'\n依据 · 操作手册 / '+title)].filter(Boolean).join('\n\n')
}
