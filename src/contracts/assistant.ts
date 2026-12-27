import {z} from 'zod'

// Shared by the browser, local tool previews and the standalone Node gateway.
const hex=z.string().regex(/^#[0-9a-fA-F]{6}$/)
export const drapeWeaves=['粗花呢','缎面','羊毛呢','亚麻混纺','牛仔斜纹','运动网眼'] as const
export const garmentChoices=z.strictObject({
 shape:z.enum(['裹身长衣','单肩礼裙','披风','短外套']),
 lapel:z.enum(['绒领','翻领','荷叶边','净边']),fabric:z.enum(drapeWeaves),
 trim:z.enum(['流苏','褶裥','无']),direction:z.enum(['偏左','偏右','居中']),
 volume:z.enum(['收身','自然','大摆']),length:z.enum(['长','中','短']),
 base:hex,lining:hex,accent:hex
})
export const kinds=z.enum(['戒指','吊坠','胸针','项链','耳钉','耳坠'])
const jewel=z.strictObject({metal:hex,gem:hex,cut:z.enum(['圆形','菱形','水滴'])})
const layer=z.strictObject({color:hex,accent:hex,size:z.enum(['保持','加长','缩短']),density:z.enum(['保持','加密','稀疏'])})
export const parameters={
 build_garment:garmentChoices,
 design_jewel:jewel.extend({kind:kinds,weight:z.enum(['纤细','适中','厚实'])}),
 edit_jewel:jewel,
 style_layer:layer
}
export const contract=z.discriminatedUnion('name',[
 z.strictObject({name:z.literal('build_garment'),arguments:parameters.build_garment}),
 z.strictObject({name:z.literal('design_jewel'),arguments:parameters.design_jewel}),
 z.strictObject({name:z.literal('edit_jewel'),arguments:parameters.edit_jewel}),
 z.strictObject({name:z.literal('style_layer'),arguments:parameters.style_layer})
])
export const actions={design_jewel:'新建首饰',edit_jewel:'修改首饰',build_garment:'设计整件衣服',style_layer:'修改单层'}
const question=z.string().trim().min(1).max(800)
export const cloudInput=z.discriminatedUnion('name',[
 z.strictObject({name:z.enum(['advice','build_garment','design_jewel']),question,current:z.null()}),
 z.strictObject({name:z.literal('edit_jewel'),question,current:jewel}),
 z.strictObject({name:z.literal('style_layer'),question,current:layer.extend({size:z.literal('保持'),density:z.literal('保持')})})
])
export const cloudAnswer=z.strictObject({text:z.string().trim().min(1).max(3000)})

// Only accept a pinned HTTPS origin. No credentials, paths or literal IPs.
export function publicOrigin(value:unknown){
 if(typeof value!=='string')return
 try{
  const url=new URL(value)
  if(url.protocol==='https:'&&url.origin===value&&/\.[a-z]{2,}$/i.test(url.hostname)
    &&!/(?:^|\.)(localhost|local|internal|lan)$/i.test(url.hostname))return url.origin
 }catch{ /* Leave the optional service disabled. */ }
}
