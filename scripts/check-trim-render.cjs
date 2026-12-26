const fitted=process.env.WEAVEME_FITTED==='1'
const creative=process.env.WEAVEME_CREATIVE==='1'
const linked=process.env.WEAVEME_PIVOT==='1'
const follow=process.env.WEAVEME_FOLLOW==='1'
const contact=process.env.WEAVEME_CONTACT==='1'
const fabric=process.env.WEAVEME_FABRIC==='1'
const folder=fabric?'织纹实测':contact?'动态防穿':follow?'随边改款':linked?'立体联动':creative?'联合创作':fitted?'随动叠搭':'动态细节'
require('./scene-browser.cjs')(async({p,click,download,rev,load,modal,out,fs,assert,unzipSync,strFromU8,errors})=>{
 async function render(tag,opts={}){
  await modal.waitFor()
  if(opts.hd)await click('1000 px',modal)
  if(opts.tilt)await modal.getByLabel('俯仰',{exact:true}).fill(String(opts.tilt))
  if(opts.turn)await modal.getByLabel('旋转',{exact:true}).fill(String(opts.turn))
  if(opts.detail)await modal.getByLabel('微纹强度').fill(String(opts.detail))
  if(opts.refine)await modal.getByLabel('细分衣身与叠片').check()
  if(opts.thickness)await modal.getByLabel('开放衣边加厚').check()
  if(opts.bevel)await modal.getByLabel('金属微倒角').check()
  if(opts.light)await click(opts.light,modal)
  if(opts.clear)await modal.getByLabel('透明底').check()
  const response=p.waitForResponse(r=>r.url().endsWith('/scene')&&r.request().method()==='POST',{timeout:184000})
  await click('渲染当前作品',modal)
  const r=await response
  console.log(tag,r.status())
  assert.equal(r.status(),200)
  await modal.locator('.scenePicture img').waitFor()
  const details=modal.locator('.sceneReport summary')
  await details.click()
  await download('保存网格统计',tag+'.json')
  await details.click()
  const report=JSON.parse(fs.readFileSync(out+tag+'.json','utf8'))
  console.log(JSON.stringify(report))
  await modal.locator('.scenePicture img').waitFor()
  await p.screenshot({path:out+tag+'-screen.png'})
  await download('保存 PNG',tag+'.png')
  await download('保存 .blend',tag+'.blend')
  await download('保存 GLB',tag+'.glb')
  const bytes=fs.readFileSync(out+tag+'.glb'),doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)))
  let faces=0
  for(const n of doc.nodes)if(n.mesh!==undefined)for(const prim of doc.meshes[n.mesh].primitives)faces+=doc.accessors[prim.indices??prim.attributes.POSITION].count/3
  assert.equal(report.triangles,faces)
  if(fabric){
   // glTF consumes COLOR_0 even when the original Three.js flag is off.
   const shells=doc.nodes.filter(n=>n.name?.startsWith('叠片-')).flatMap(n=>doc.meshes[n.mesh].primitives)
    .filter(prim=>doc.materials[prim.material]?.normalTexture)
   assert(shells.length>0)
   for(const shell of shells){
    assert.equal(shell.attributes.COLOR_0,undefined)
    assert(doc.materials[shell.material].pbrMetallicRoughness.baseColorTexture)
   }
   console.log('Shell textures without baked vertex tint',shells.length)
  }
  if(opts.expected){
   assert.equal(report.meshes,opts.expected+1)
   assert.equal(doc.nodes.filter(n=>/^(流苏|绒边|叠片|褶带)-/.test(n.name)).length,opts.expected)
  }
  if(opts.refine)assert(report.refined>0)
  if(opts.detail)assert(report.detailed>0)
  if(opts.thickness)assert(report.shells>0)
  if(opts.bevel)assert(report.bevels>0)
  if(opts.fabric)assert(report.packed>0)
  if(opts.thickness||opts.bevel||opts.refine){
   await download('保存修改后 GLB',tag+'-baked.glb')
   const cooked=fs.readFileSync(out+tag+'-baked.glb')
   const post=JSON.parse(cooked.subarray(20,20+cooked.readUInt32LE(12)))
   assert(!post.cameras&&!post.nodes.some(n=>n.name==='Seamless'))
   assert(!post.images?.some(i=>i.uri))
   let facesAfter=0
   for(const n of post.nodes)if(n.mesh!==undefined)for(const prim of post.meshes[n.mesh].primitives)facesAfter+=post.accessors[prim.indices??prim.attributes.POSITION].count/3
   assert.notEqual(facesAfter,faces)
   console.log('Evaluated GLB',tag,facesAfter,cooked.length)
  }
  if(opts.store)await click('写入立体 · 替换外部实体',modal)
  else await click('返回设计　×',modal)
 }
 if(contact||fabric){
  p.setDefaultTimeout(90000)
  if(!fabric&&!process.env.SKIP_RING){
   await load('动态防穿/同桥三坠')
   await click('首饰');await click('Blender 渲染')
   await render('三坠银环',{turn:8,tilt:2,hd:true,light:'深灰',detail:65})
  }
  if(!process.env.SKIP_COAT){
   await load(fabric?'织纹实测/织纹叠领':'动态防穿/同桥三坠')
   const before=await rev()
   await p.getByRole('button',{name:/立体$/}).first().click()
   await p.getByLabel('立体对象').selectOption('cloth')
   await click('缝合垂坠')
   await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:75000})
   await p.waitForTimeout(5500);await click('暂停解算')
   await click('Blender · 当前视角')
   await render(fabric?'织纹叠领':'叠领新稿',{turn:11,tilt:1,light:'暖白',hd:true,fabric:true,refine:true,detail:66,expected:19})
   assert.equal(await rev(),before)
  }
  return
 }
 if(follow){
  p.setDefaultTimeout(70000)
  const custom=process.env.WEAVEME_MOTIF==='1'
  if(!custom&&!process.env.SKIP_RING){
   await load('随边改款/逐节垂链')
   await click('首饰');await click('Blender 渲染')
   await render('活动垂链',{turn:10,tilt:3,hd:true,light:'深灰',detail:68})
  }
  if(!process.env.SKIP_COAT){
   await load(custom?'随边改款/自绘双尖':'随边改款/逐节垂链')
   const before=await rev()
   await p.getByRole('button',{name:/立体$/}).first().click()
   await p.getByLabel('立体对象').selectOption('cloth')
   await click('缝合垂坠')
   await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:70000})
   await p.waitForTimeout(3500);await click('暂停解算')
   await click('Blender · 当前视角')
   await render(custom?'双尖长衣':'移襟长衣',{turn:-8,tilt:1,light:'暖白',hd:true,fabric:true,refine:true,detail:66,expected:custom?18:19})
   assert.equal(await rev(),before)
  }
  return
 }
 if(linked){
  if(process.env.WEAVEME_PETALS){
   for(const tag of process.env.WEAVEME_PETALS.split(',')){
    assert(['尖羽长衣','花瓣长衣'].includes(tag))
    await load('立体联动/'+tag)
    const before=await rev()
    await p.getByRole('button',{name:/立体$/}).first().click()
    await p.getByLabel('立体对象').selectOption('cloth')
    await click('缝合垂坠')
    await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
    await p.waitForTimeout(3500)
    await click('暂停解算')
    await click('Blender · 当前视角')
    await render(tag,{turn:-8,tilt:1,light:'暖白',hd:true,fabric:true,refine:true,detail:66,expected:19})
    assert.equal(await rev(),before)
   }
   return
  }
  if(!process.env.SKIP_RING){
   await load('立体联动/浮光套装')
   await click('首饰')
   await click('Blender 渲染')
   await render('拉丝耳坠',{turn:10,tilt:3,hd:true,light:'深灰',detail:68})
  }
  if(!process.env.SKIP_COAT){
   await load('立体联动/浮光套装')
   const before=await rev()
   await p.getByRole('button',{name:/立体$/}).first().click()
   await p.getByLabel('立体对象').selectOption('cloth')
   await click('缝合垂坠')
   await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
   await p.waitForTimeout(3500)
   await click('暂停解算')
   for(const enabled of [false,true]){
    await click('Blender · 当前视角')
    await render(enabled?'经纬长衣':'素面长衣',{turn:9,tilt:2,light:'暖白',hd:true,fabric:true,refine:true,detail:enabled?78:0})
   }
   assert.equal(await rev(),before)
  }
  return
 }
 if(creative){
  if(process.env.WEAVEME_LOOK==='1'){
   await load('联合创作/雾林套装')
   const before=await rev()
   await p.getByRole('button',{name:/立体$/}).first().click()
   await p.getByLabel('立体对象').selectOption('cloth')
   await click('缝合垂坠')
   await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
   await p.waitForTimeout(3300)
   await click('暂停解算')
   await click('Blender · 当前视角')
   await render('雾林长衣',{turn:12,tilt:2,light:'暖白',hd:true,fabric:true,refine:true})
   assert.equal(await rev(),before)
   await load('联合创作/雾林套装')
   await click('首饰')
   await click('Blender 渲染')
   await render('雾林耳坠',{turn:-9,tilt:4,hd:true,light:'深灰'})
   return
  }
  if(!process.env.SKIP_RING){
   await load('联合创作/手工加桥')
   await click('首饰')
   await click('Blender 渲染')
   await render('银穗',{turn:8,tilt:4,hd:true,light:'深灰'})
  }
  if(!process.env.SKIP_COAT){
   await load('随动叠搭/双穗围合长衣')
   const before=await rev()
   await p.getByRole('button',{name:/立体$/}).first().click()
   await p.getByLabel('立体对象').selectOption('cloth')
   await click('缝合垂坠')
   await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
   await p.waitForTimeout(3000)
   await click('暂停解算')
   for(const refine of [false,true]){
    await click('Blender · 当前视角')
    await render(refine?'长衣细分':'长衣原网格',{turn:-16,tilt:3,light:'暖白',hd:true,fabric:true,expected:13,refine})
   }
   assert.equal(await rev(),before)
  }
  return
 }
 if(!process.env.SKIP_RING){
  await load(fitted?'随动叠搭/双链桥耳坠':'动态细节/圆角空心镯')
  await click('首饰')
  await click('Blender 渲染')
  if(fitted)await render('双链实稿',{turn:18,tilt:9,hd:true,light:'深灰'})
  else await render('手镯',{turn:-28,tilt:35,light:'深灰'})
 }
 if(!process.env.SKIP_COAT){
  for(const [name,tag,expected] of fitted?[['双穗围合长衣','双穗实稿',13],['沿摆卷穗长衣','沿摆实稿',15]]:[['金穗长衣','长衣',16],['冰蓝单袖','单袖实稿',13],['围合长衣','围合实稿',16]]){
  if(process.env.ONLY_HEM&&tag!=='沿摆实稿')continue
  if(process.env.ONLY_WRAP&&tag!=='围合实稿')continue
  await load(folder+'/'+name)
  const before=await rev()
  await p.getByRole('button',{name:/立体$/}).first().click()
  await click('缝合垂坠')
  await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
  if(fitted||tag==='围合实稿')await p.waitForTimeout(3400)
  await click('暂停解算')
  if(!fitted&&tag!=='围合实稿')await click('恢复初态')
  await click('Blender · 当前视角')
  await render(tag,{turn:tag==='沿摆实稿'?18:fitted?-21:tag==='长衣'?-12:tag==='围合实稿'?-24:14,tilt:3,light:'暖白',hd:true,fabric:true,expected})
  assert.equal(await rev(),before)
  }
 }
},'deliverables/'+folder+'/').catch(e=>{console.error(e);process.exitCode=1})
