import {expect,it} from 'vitest'
import {fittingControl} from '../src/studio/fittingControl'
const frame=(hand:'left'|'right'|'down'|'both')=>Array.from({length:33},(_,i)=>({visibility:1,y:i===15&&['left','both'].includes(hand)||i===16&&['right','both'].includes(hand)?.14:i<13?.32:.55}))
it('selects one look per deliberate hand raise and rearms after the hand drops',()=>{
 const sample=fittingControl()
 const up=frame('right')
 for(let t=0;t<1500;t+=150)expect(sample(up,t).select).toBeUndefined()
 expect(sample(up,1500).select).toBe('B')
 for(let t=1650;t<3350;t+=150)expect(sample(up,t).select).toBeUndefined()
 sample(frame('down'),3400)
 for(let t=3500;t<5000;t+=150)sample(frame('left'),t)
 expect(sample(frame('left'),5000).select).toBe('A')
})
it('rejects low-confidence wrists, both hands, long gaps and direction changes',()=>{
 const sample=fittingControl(),up=frame('right')
 sample(up,0)
 expect(sample([],150).progress).toBe(0)
 expect(sample(up,1800).select).toBeUndefined()
 expect(sample(frame('both'),1950).progress).toBe(0)
 sample(up,2100)
 expect(sample(frame('left'),2300).progress).toBe(0)
 up[16].visibility=.01
 expect(sample(up,2600).progress).toBe(0)
})
