import {z} from 'zod'

const offset=z.number().int().min(-25).max(25)
const scale=z.number().int().min(50).max(150)
export const groupForm=z.strictObject({
 x:offset,y:offset,z:offset,width:scale,height:scale,depth:scale,
 spin:z.number().int().min(-180).max(180),hidden:z.boolean()
})
export type GroupForm=z.infer<typeof groupForm>
export const originForm:GroupForm={x:0,y:0,z:0,width:100,height:100,depth:100,spin:0,hidden:false}
export const groupCounts={earing:3,pendalt:5,ring1:4,ring2:3,ring3:4,ring4:4}
export function describeForm(f?:GroupForm|null){
 if(!f)return ''
 if(f.hidden)return '（已移除）'
 return '（局部宽高厚 '+[f.width,f.height,f.depth].join('% / ')+'% · 正面旋转 '+f.spin+'° · 右上前位移 '+[f.x,f.y,f.z].join(' / ')+'，原模型基准为 100）'
}
