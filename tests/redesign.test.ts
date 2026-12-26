import {sampleFabric,mixFabric} from '../src/studio/garmentMix'
import {materials} from '../src/studio/redesign'
import {it,expect} from 'vitest'
import {describeRecipe,initialRecipe,redesignPayload} from '../src/studio/redesign'

it.each(['不要流苏','不要错落流苏','去掉 穗子','不想要流苏','取消流苏'])('removes the active trim for %s',line=>{
 expect(describeRecipe(line,initialRecipe)).toEqual({...initialRecipe,trim:'素面'})
})
it('matches longest terms once, resolves revisions and rejects a forbidden fallback',()=>{
 const current={...initialRecipe,material:'天鹅绒' as const}
 expect(describeRecipe('不用天鹅绒，改成墨绿',current)).toBeUndefined()
 expect(describeRecipe('不想要雾灰，改用针织',current)).toBeUndefined()
 expect(describeRecipe('不用天鹅绒，改成墨绿提花织锦，去掉流苏',current)).toEqual({...current,material:'提花织锦',color:'墨绿',trim:'素面'})
 expect(describeRecipe('金线刺绣，不要错落流苏',current)?.trim).toBe('金线刺绣')
 expect(describeRecipe('流苏，取消流苏，改为不对称褶裥',current)?.trim).toBe('不对称褶裥')
 expect(describeRecipe('不改颜色，无装饰',current)).toEqual({...current,color:'原色',trim:'素面'})
})

it('preserves holes and translucent trims across every instant fabric and brush weight',()=>{
 const pixels=new Uint8ClampedArray([0,0,0,0,220,188,71,101,16,175,211,255,170,63,15,255])
 for(const material of materials){
  const recolored=sampleFabric(pixels,2,{...initialRecipe,material})
  expect(recolored[3]).toBe(0)
  expect(recolored[7]).toBe(101)
  expect(recolored[11]).toBe(255)
  expect(recolored).not.toEqual(pixels)
  const result=pixels.slice(),mask=pixels.slice()
  mask.fill(255,0,8);mask.fill(0,8)
  mixFabric(pixels,recolored,mask,result)
  expect(result.slice(0,8)).toEqual(pixels.slice(0,8))
  expect(result.slice(8)).toEqual(recolored.slice(8))
 }
 expect(()=>sampleFabric(new Uint8ClampedArray(4),1,initialRecipe)).toThrow('没有')
 expect(()=>mixFabric(pixels,pixels,pixels.slice(4),pixels)).toThrow('尺寸')
})

it('keeps the original cutout separate from the photo, caption and generated options',()=>{
 const phrase='请用墨绿丝绒配金线刺绣'
 const recipe=describeRecipe(phrase,initialRecipe)!
 expect(recipe).toEqual({...initialRecipe,color:'墨绿',material:'天鹅绒',trim:'金线刺绣'})
 const local={...recipe,person:'private',phrase}
 expect(JSON.parse(redesignPayload('overall','cutout',local))).toEqual({...recipe,user_consent_upload:true,cloth:'cutout',kind:'overall'})
 expect(describeRecipe('未识别的款式',recipe)).toBeUndefined()
 expect(describeRecipe('保留颜色，素面，不加流苏',recipe)).toEqual({...recipe,color:'原色',trim:'素面'})
 expect(describeRecipe('换成雾灰色的粗花呢',recipe)).toEqual({...recipe,color:'雾灰',material:'粗花呢'})
})
