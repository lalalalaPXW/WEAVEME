import {expect,it} from 'vitest'
import {fitRequest,fitStyles,poseBounds} from '../src/studio/TryDiffusion'

it('keeps the HD upper-body option strictly local and rejects unsupported garments',()=>{
 expect(fitStyles('upper',false)).toEqual(['detail','natural','ootd','magic','idm'])
 for(const kind of ['upper','lower','overall'] as const)expect(fitStyles(kind,true)).toEqual(['detail','natural'])
 for(const kind of ['lower','overall'] as const){
  expect(fitStyles(kind,false)).toEqual(['detail','natural'])
  expect(()=>fitRequest(kind,'idm','p','c','m','a')).toThrow('本机上装')
  expect(()=>fitRequest(kind,'magic','p','c','m','a')).toThrow('本机上装')
  expect(()=>fitRequest(kind,'ootd','p','c','m')).toThrow('本机上装')
 }
})

it('ignores stray mask pixels, keeps edge bounds inside the source and rejects empty people',()=>{
 const data=new Uint8ClampedArray(160*120*4)
 expect(()=>poseBounds(data,160,120)).toThrow('定位')
 for(let y=0;y<100;y++)for(let x=40;x<120;x++)data[(y*160+x)*4+3]=255
 data[3]=255;data[data.length-1]=255
 expect(poseBounds(data,160,120)).toEqual([38,0,122,103])
})

it('sends only the selected input fields to each inference route',()=>{
 const base={person:'p',cloth:'c',mask:'m',user_consent_upload:true}
 const box=[2,4,146,320]
 expect(()=>fitRequest('upper','idm','p','c','m','a')).toThrow('定位')
 expect(()=>fitRequest('upper','idm','p','c','m','a',undefined,[50,20,20,32])).toThrow('定位')
 const idm=fitRequest('upper','idm','p','c','m','a',undefined,box)
 expect(idm.path).toBe('idm')
 expect(JSON.parse(idm.body)).toEqual({...base,aligned:'a',bodyBox:box})
 expect(JSON.parse(fitRequest('upper','magic','p','c','m','a',undefined,box).body)).not.toHaveProperty('bodyBox')
 const magic=fitRequest('upper','magic','p','c','m','a')
 expect(magic.path).toBe('magic')
 expect(JSON.parse(fitRequest('upper','magic','p','c','m','a','hd').body)).toEqual({...base,aligned:'a',base:'hd'})
 expect(()=>fitRequest('upper','ootd','p','c','m','a','hd')).toThrow('仅局部重绘')
 expect(JSON.parse(magic.body)).toEqual({...base,aligned:'a'})
 expect(()=>fitRequest('upper','magic','p','c','m')).toThrow('投影')
 const hd=fitRequest('upper','ootd','p','c','m','a')
 expect(hd.path).toBe('ootd')
 expect(JSON.parse(hd.body)).toEqual({...base,aligned:'a'})
 expect(()=>fitRequest('upper','ootd','p','c','m')).toThrow('投影')
 for(const style of ['detail','natural'] as const){
  const old=fitRequest('upper',style,'p','c','m','a')
  expect(old.path).toBe('try-on')
  expect(JSON.parse(old.body)).toEqual({...base,style,...style==='detail'?{aligned:'a'}:{}})
 }
})
