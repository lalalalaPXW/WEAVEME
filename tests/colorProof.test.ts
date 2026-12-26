import {expect,it} from 'vitest'
import {resolveTrial} from '../src/studio/ColorProof'
it('accepts six hex digits and rejects incomplete input',()=>{
 expect(resolveTrial({value:' 3344aa '})?.hex).toBe('#3344AA')
 for(const value of ['#FFF','11223344','##334455',''])expect(resolveTrial({value})).toBeUndefined()
})
it('keeps requested channels separate from the displayable candidate',()=>{
 const channels={l:.6,c:.4,h:250}
 const result=resolveTrial({value:'#111111',channels})
 expect(result?.warning).toBe('chroma-reduced')
 expect(result?.hex).toMatch(/^#[A-F0-9]{6}$/)
 expect(channels.c).toBe(.4)
})