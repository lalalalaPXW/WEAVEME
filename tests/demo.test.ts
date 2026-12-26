import {expect,it} from 'vitest'
import {design,styles,tones,recolor,shareHash,parseHash} from '../src/studio/playDesign'
import {packProject,unpackProject} from '../src/modules/project-delivery'

it('shares only a bounded style and three RGB values and applies sleeves atomically',async()=>{
 for(const style of styles){
  const e=design(style),base=e.getSnapshot()
  recolor(e,1,'#83776a')
  const p=e.getSnapshot(),colors=tones(p)
  expect(colors[1]).toBe('#83776a')
  expect(p.revision).toBe(1)
  if(style!=='ring')expect(p.parts[2].color).toEqual(p.parts[1].color)
  const link=shareHash(style,{...p,name:'secret'})
  expect(link).not.toContain('secret')
  expect(parseHash(link)).toEqual({style,colors})
  const copy=design(style,colors).getSnapshot()
  expect(tones(copy)).toEqual(colors)
  expect(copy.id).not.toBe(p.id)
  expect((await unpackProject(await packProject(p,{}))).project).toEqual(p)
  e.undo();expect(e.getSnapshot().parts).toEqual(base.parts)
 }
})
it('does not accept arbitrary payloads as designs',()=>{
 for(const s of ['#play/dress/123456-abcdef','#/agent','#play/other/123456-789abc-111111','#play/ring/aaaaaa-bbbbbb-cccccc?private'])expect(parseHash(s)).toBeUndefined()
})
