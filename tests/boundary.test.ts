import {ESLint} from 'eslint'
import {expect,it} from 'vitest'

it('rejects cross-module imports while allowing contracts and application wiring',async()=>{
  const lint=new ESLint()
  async function blocked(filePath:string,spec:string){
    const [result]=await lint.lintText("import '"+spec+"'",{filePath})
    return result.messages.some(m=>m.ruleId==='local/boundary')
  }
  expect(await blocked('src/modules/color/index.ts','../design-engine')).toBe(true)
  expect(await blocked('src/modules/color/index.ts','../../contracts')).toBe(false)
  expect(await blocked('src/main.tsx','./modules/color')).toBe(false)
  expect(await blocked('src/main.tsx','./modules/color/internal')).toBe(true)
})
