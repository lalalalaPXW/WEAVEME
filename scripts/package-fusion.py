"""Collect a private, reproducible workspace handoff. Never recursively archive the project root."""
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED, ZIP_DEFLATED
import hashlib
import os
import json
import sys
from sample_catalog import make_catalog

root=Path(__file__).resolve().parents[1]
out=root/'deliverables'
dest=out/'WEAVEME-雾织套装-统一交付.zip'
stage=dest.with_suffix('.'+str(os.getpid())+'.tmp')
names=['package.json','package-lock.json','README.md','eslint.config.js','index.html','validation.html','tsconfig.json',
       '打开织我.html','新对话交接.md','reconstruction/requirements.txt','reconstruction/requirements-pattern.txt','build-server/archive.mjs']
files={root/n for n in names}
for folder in ('src','vendor','server','public','scripts','tests','deliverables/开放互通','deliverables/裁片与连接','deliverables/立体叠搭','deliverables/一句成衣','deliverables/全局创作','deliverables/动态试衣','deliverables/试衣精修','deliverables/深度复用','deliverables/自由裙摆','deliverables/动态细节','deliverables/随动叠搭','deliverables/多项迁移','deliverables/联合创作','deliverables/立体联动','deliverables/随边改款','deliverables/动态防穿','deliverables/短片回看','deliverables/织纹实测','deliverables/上装试穿','deliverables/试穿对照','deliverables/改款与浮雕','deliverables/分侧流苏','deliverables/保留改稿','deliverables/雾织套装'):
    for p in (root/folder).rglob('*'):
        if not p.is_file() or p.suffix.lower() in ('.pyc','.pyo') or any(x.startswith('.') or x=='__pycache__' for x in p.relative_to(root).parts):
            continue
        files.add(p)
for pat in ('docs/*.md','reconstruction/*.py','deliverables/*-LICENSE.txt'):
    files.update(root.glob(pat))
for name in ['WEAVEME-免登录AI试玩-部署候选.zip','WEAVEME-网页工作室-内部验收.zip','WEAVEME-工作室-v5.html',
             '功能缺口与开源复用审计.md','功能缺口与开源复用审计.html','开源复用核对.md','多端与上游实测.md',
             '第三方软件说明.txt','Jewelry-3D-configurator-source.zip','WearAct实测与部署.md','免登录AI试玩.md',
             '启动织我工作室.cmd','启动WearAct试玩.cmd','启动云端试穿联调.cmd','自由切型验证/lap-design.weaveme','自由切型验证/lap-model.weaveme',
             '自由开孔与编织/空心截面.weaveme','竞品验证/试穿参考-红色长袖.png']:
    files.add(out/name)
# Additional historical projects have no embedded images or user assets.
for sample in json.loads((root/'scripts/archive-samples.json').read_text(encoding='utf8')):
    p=root/sample
    assert p.suffix=='.weaveme' and p.resolve().is_relative_to(out)
    with ZipFile(p) as sample_zip:
        assert set(sample_zip.namelist())=={'project.json','templates/template.json','manifest.json'}
        assert not json.loads(sample_zip.read('project.json'))['assets']
    files.add(p)
files.add(make_catalog(root,files))
if '--catalog-only' in sys.argv:
    print('Built catalog with',sum(p.suffix=='.weaveme' for p in files),'entries')
    sys.exit(0)
for path in files:
    if not path.is_file() or not path.resolve().is_relative_to(root) or path.suffix.lower() in ('.env','.sqlite','.db','.pem','.key','.safetensors','.pkl','.pyc'):
        raise ValueError(str(path))
    if path.suffix=='.zip':
        with ZipFile(path) as z:
            assert not z.testzip()
            if path.name.startswith('WEAVEME-'):
                assert not any('__pycache__' in n or n.endswith(('.env','.pem','.pyc','.db')) for n in z.namelist())
intro="""WEAVEME 织我 · 内部工程交付

完整解压至短路径，双击根目录的 打开织我.html，点击进入工作室 → 试做衣饰套装。
点击整套样片试穿，返回改稿后确认提交。首稿 Blender 图是预渲染。无需登录、相机或模型权重即可查看样片。
工程、图、场景和参数在 deliverables/雾织套装，复测步骤见 docs/雾织套装复测.md。
保留改稿对比见 deliverables/保留改稿/查看对比.html。
导入冰蓝双袖或花领斜摆继续编辑。手动立裁与小梭的复测步骤见 docs/保留改稿复测.md。
上一版入口为 deliverables/分侧流苏/查看实测.html。
导入同目录的卷穗长衣、分片圆领或原位耳坠。工作室入口为 deliverables/WEAVEME-工作室-v5.html。
在「手动立裁」分别选肩穗和袖穗。在「自由剪裁」调整跨片领深。在「首饰」选择路径 2 试用倒转与换端挂接。
分侧流苏附 Blender 场景、高清概念图和本机回归记录。复测步骤见 deliverables/分侧流苏/验收.md。
改款与试穿请打开 deliverables/改款与浮雕/查看实测.html。
在「我的作品」导入同目录的手绘原稿、斜襟长衣或珐琅吊坠，无需模型即可查看和继续编辑。
在「截图试穿 → 手绘衣物」加布、开孔或画缝，采用后可选「按轮廓改款」。即时织纹与手绘拼色无需模型。
本机 Kolors 可参考选项重绘衣物。上装的「姿态贴合」使用 IDM-VTON，定格只处理当前帧。
在「立体 → 导入三维资产 → 透明图做浮雕」可调底厚、起伏和弧度，预览后下载 GLB 或采用。
模型与安装环境另备。使用与限制见 deliverables/改款与浮雕/验收.md，原机可直接使用。
上轮对照见 deliverables/试穿对照/查看实测.html。
在原机运行 deliverables/启动织我工作室.cmd。使用「截图试穿 → 上装 → 衣物参考」或「动态试衣 → 试用样片 → 定格精修」。
生成衣物参考后，选择「局部重绘」并勾选「沿用衣物参考的版型」继续精修。单次局部重绘可独立使用。
「本地交换」允许一次导回四张同一构图的试穿结果。可与生成照对比。
如果原衣露出，点击「点选原衣残留」，选中遗漏的衣角再应用遮罩。重新生成后可以比较修改前后的结果。
模型权重与 Python 环境不随包携带。可选安装、实测步骤和限制见 deliverables/试穿对照/验收.md。
织纹、分袖与首饰见 deliverables/织纹实测/查看实测.html。
在「我的作品」导入织纹叠领、花章叠领或等距三坠。可直接编辑，重开无需推理。
「动态试衣 → 试用样片 → 分袖与领肩」可单独调左右袖、袖口、领口和肩宽。
在「首饰 → 编辑自由结构」选路径 8，同桥均排后可预演。也可以对小梭说「帮我把右侧的三个吊坠均匀排开」。
新建时对小梭说「设计一对银色水滴环双链耳坠，右侧加三条逐节摆动垂链，节间弯角16度，无流苏」。
可追加「把三个吊坠从20%到80%均匀排开」，预览后一次确认。
「素材 → 照片转面料」可手动校正或在原机使用本机织纹与印花模型。权重与运行环境单独保留在原机。
短片实测见 deliverables/短片回看/查看实测.html。
在动态试衣导入本机视频，收集 12 或 24 帧，选择「修正视频遮挡 → 试穿」。
可直接导出有时间标记的 PNG 帧或无声 WebM。短片结束时可保留已收集帧或从头重采。
同桥三坠、动态试戴和 Blender 造型见 deliverables/动态防穿/查看实测.html。
在「我的作品」导入 动态防穿/同桥三坠.weaveme，进入「首饰 → 编辑自由结构」预演摆动。
路径 8 至 10 共用一座桥。选末端垂链可复制、错开干涉或调整节间弯角。
动态试衣选择「试用样片 → 同款耳坠」，试开关头发遮挡。详见 动态防穿/验收.md。
前轮操作记录见 deliverables/随边改款/查看实测.html。
在「我的作品」导入 随边改款/逐节垂链.weaveme，进入「首饰 → 编辑自由结构」选择路径 8 预演逐节摆动。
进入「版型 → 立体叠搭」选正面第 3 层，移动斜襟可同时带动附着的五片花瓣。操作方法和口令见 随边改款/验收.md。
新增六个工程，包括旧稿重接、手画轮廓、手动分离和小梭改款，保留前轮交付。
打开 deliverables/样例目录.html 按工程名、套装、叠层、首饰或缝边查找 317 份可编辑存档。
目录涵盖包内全部 .weaveme 文件，同一设计可能有多次存档。原机另有 7 份带附件的历史样例未追加进包。
交接文档中的历史链接包含原电脑上的旧包与旧截图。最新一轮验收记录、样例目录和实测页可在解压后浏览。
从工作室的「我的作品」导入 立体联动/浮光套装.weaveme，可在自由结构中选择路径 8 预演摆动。
动态试衣中选择试用样片，启用「同款耳坠」并调耳距和大小。首饰按姿态估算位置。
在「版型 → 立体叠搭」中，叠片和自由裁片都可沿一段边添加花瓣或尖羽。详见 立体联动/验收.md。
立体联动一轮新增 3 份可编辑工程，附本机渲染与手动、指令两种操作的实测记录。
前一轮 73 款纸样和逐帧检查请打开 deliverables/联合创作/查看实测.html。
在原电脑双击 deliverables/启动织我工作室.cmd，进入小梭，试用整套起稿。
可在「我的作品」导入 联合创作/雾林套装.weaveme。正面看长衣，微距看独立配饰。
该轮新增 58 份工程，含 52 款试缝、1 款对折展开，以及 5 份工作室操作样例。
73 款分别为 17 款主体配缝、8 款主体试缝、44 款局部试缝和 4 款单片与展开。需要逐码复核。
本机 SAM 2.1 短视频、Blender 对照和追加指令复现方法见 联合创作/验收.md。
前轮制版与样衣库请打开 deliverables/多项迁移/查看实测.html。
页面包含 137 份可选纸样工程和 3 份改色工程。下载后在工作室的「我的作品」中导入。
在原机双击 deliverables/启动织我工作室.cmd，使用小梭、本机制版和视频跟踪。
可以输入“用开源制版帮我设计一件酒红色翻领上衣，右侧长袖，左侧无袖，V 领”。追加修改后再确认。
布料对照、逐帧遮罩、首饰镶位及 Blender 核对见 deliverables/多项迁移/验收.md。
FitDiT、FLUX.1 Fill 尚未取得权重。TRELLIS.2 仅接入网格算法，4B 生成未跑。可在交换包内运行 python local_models.py all --doctor 查看缺少的依赖。
前轮随动叠搭请打开 deliverables/随动叠搭/查看实测.html。
工作室中可从「我的作品」导入前轮的六个工程，试穿请点「动态试衣」和「试用样片」。
双穗围合长衣可以在「手动立裁」改摆量并保留两个不同袖口，也可在「小梭」输入“保留原稿细节，改成大摆；拆开左侧缝”。
双链桥耳坠在第 4 条路径上分别设置两端的挂接路径和位置。Blender 实稿、GLB、统计与可编辑工程单独提供。
前一轮围合、沿边折褶和空心手镯见 deliverables/动态细节/查看实测.html。
在「我的作品」导入金穗长衣。进入「立体 → 缝合垂坠」调节风力和流苏摆幅。停止后可导出 GLB。
「版型 → 立体叠搭」选择叠片，点「沿选中边加饰」。小梭可局部改袖口、下摆和指定的层号。
手镯支持对外轮廓和内孔生成截面圆角，实稿渲染和概念示意分开列出。
上一轮手绘裙摆请打开 deliverables/自由裙摆/查看实测.html。
从「开始创作 → 立体 → 自由裙摆与开衩」起稿。试画连衣裙或半裙，前后分别改，左右开衩独立调整。应用前只预演。
动态细节 5 份工程和自由裙摆 4 份工程均可从工作室的「我的作品」导入。原版样例和试穿见 deliverables/深度复用/查看实测.html。
前轮 7 个工程可从工作室的「我的作品」导入。立体 → 动态衣片，多选 深度复用/衣片序列 的八份 OBJ，可逐帧斜裁。
版型 → 双面照片制版。设计智能体可输入“给我设计纸样，深蓝缎面无袖 V 领连衣裙，前短后长，收腰大摆”。
本机大模型需原环境，离线预览另有本地规则。并非每一个外部模型都已安装，具体范围见 深度复用/验收.md。
上轮试衣精修见 deliverables/试衣精修/查看实测.html。
本机 AI 单帧精修请双击 deliverables/启动织我工作室.cmd，模型和 Python 环境留在原电脑。
进入工作室后点开始创作、动态试衣、试用样片。导入 GLB 前先选衣物类别。
本机试衣不向外部服务发送画面，可能露出原衣。相机仅在点击开启镜头后请求授权。
直接使用本机工具请打开 deliverables/WEAVEME-工作室-v5.html。
功能、开源复用与未完成的边界列在 deliverables/功能缺口与开源复用审计.html。
手动立裁、原稿 Blender 和模型操作在 deliverables/全局创作，另见 deliverables/一句成衣。
在原电脑请双击 deliverables/启动织我工作室.cmd。换机器需另备 Python、bpy 和本地模型环境，详见全局创作/验收.md。
版型 → 手动立裁，首饰 → Blender 渲染，设计智能体 → 模型操作。模型调用可预览和取消。
前轮叠搭工程在 deliverables/立体叠搭。工作室内点开始创作、版型、立体叠搭，或导入 .weaveme。
前轮保留在 deliverables/裁片与连接 和 deliverables/开放互通。
.blend 样例已生成，无需执行脚本即可打开。请查看同目录的验收.md 了解限制。

免登录试玩与网页工作室各有独立 ZIP。未部署，生成式 AI 模型权重与服务器密钥不随包提供。
内部工程含参考素材与授权说明，不应直接作为公开站点根目录。
包含前端、服务源代码和测试脚本。开发依赖需 npm ci 安装。离线版用 npm run offline，访客版用 npm run build:demo。
完整测试需要另行准备本机模型、浏览器、外部公开示例文件与验收环境。未收录 .studio3、个人数据库、模型安装目录和人物试穿交换包。
"""
index=[]
with ZipFile(stage,'x',compression=ZIP_DEFLATED,compresslevel=4) as z:
    z.writestr('请先阅读.txt',intro.encode('utf-8-sig'))
    for p in sorted(files):
        rel=p.relative_to(root).as_posix()
        with p.open('rb') as src:
            digest=hashlib.file_digest(src,'sha256').hexdigest()
        index.append(digest+'  '+rel+'\n')
        z.write(p,rel,compress_type=ZIP_STORED if p.suffix in ('.zip','.png','.jpg','.blend') else ZIP_DEFLATED)
    z.writestr('SHA256SUMS.txt',''.join(index))
with ZipFile(stage) as z:
    assert len(z.namelist())==len(files)+2
    for line in index:
        digest,name=line.rstrip().split('  ',1)
        with z.open(name) as f:
            assert hashlib.file_digest(f,'sha256').hexdigest()==digest
    assert z.read('请先阅读.txt') and z.read('SHA256SUMS.txt')
    # Keep the acceptance page and both audit formats usable after extraction.
    import posixpath, json, re
    entries=set(z.namelist())
    audit=z.read('deliverables/功能缺口与开源复用审计.html').decode('utf8')
    rows=json.loads(audit.split('const data=')[1].splitlines()[0].rstrip(';'))
    markdown=z.read('deliverables/功能缺口与开源复用审计.md').decode('utf8')
    for row in rows:
        assert row[0] in markdown and row[3] in markdown and row[4] in markdown
        for href in [row[5],row[7]]:
            if href and not href.startswith('http'):
                assert posixpath.normpath(posixpath.join('deliverables',href)) in entries,href
    from io import BytesIO
    from urllib.parse import unquote
    cards=re.findall(r'<a class="card" href="([^"]+)"',z.read('deliverables/样例目录.html').decode('utf8'))
    assert len(cards)==317
    assert {posixpath.normpath(posixpath.join('deliverables',unquote(u))) for u in cards}=={n for n in entries if n.endswith('.weaveme')}
    for name,count,lapel in [('冰蓝双袖',15,'绒领'),('花领斜摆',10,'荷叶边')]:
        with ZipFile(BytesIO(z.read('deliverables/保留改稿/'+name+'.weaveme'))) as sample:
            project=json.loads(sample.read('project.json'))
            template=json.loads(sample.read('templates/template.json'))
            assert not project['assets'] and len(project['drapes'])==count
            assert len(template['wrapEdges'])==16 and template['couture']['lapel']==lapel
            assert [l['color'] for l in project['drapes'] if l['color']=='#a5c6d6']==['#a5c6d6']
    loom='deliverables/雾织套装/'
    tools=json.loads(z.read(loom+'模型调用记录.json'))
    assert [row['call']['name'] for row in tools]==['design_jewel','edit_jewel','style_layer']
    assert all(row['req']['provider']=='builtin' for row in tools)
    with ZipFile(BytesIO(z.read('deliverables/全局创作/model.weaveme'))) as sample:
        ring=json.loads(sample.read('project.json'))['parts'][-1]
        assert ring['jewel']['shape']=='菱形' and ring['jewel']['accent']=='#162d6b' and ring['band']['diameter']==17
    assert len(z.read(loom+'雾织披肩.blend'))>50000
    assert z.read(loom+'雾织披肩.png')[16:24]==bytes.fromhex('000003e8000004e2')
    for name,side,count,radius in [('雾织披肩','双',18,.65),('绛穗右披','右',16,.85)]:
        with ZipFile(BytesIO(z.read(loom+name+'.weaveme'))) as sample:
            project=json.loads(sample.read('project.json'))
            template=json.loads(sample.read('templates/template.json'))
            plan=template['couture']
            assert not project['assets'] and len(project['drapes'])==count
            assert len(template['wrapEdges'])==16 and plan['shawlSide']==side
            rails=project['parts'][-1]['rails']
            assert len(rails)==9 and rails[3]['joinRadius']==radius and sum(r.get('bendLimit')==16 for r in rails)==2
            edges=[layer for layer in project['drapes'] if layer.get('shawlEdge')]
            if side=='双':
                assert plan==json.loads(z.read(loom+'立裁参数.json')) and len(edges)==2
            else:
                assert plan['shawlDrop']==.215 and len(edges)==1 and edges[0]['color']=='#721e37'
    fringe='deliverables/分侧流苏/'
    assert len(z.read(fringe+'卷穗长衣.blend'))>50000
    assert z.read(fringe+'卷穗长衣-高清.png')[16:24]==bytes.fromhex('000003e8000004e2')
    for item in ['卷穗长衣','分片圆领','原位耳坠']:
        with ZipFile(BytesIO(z.read(fringe+item+'.weaveme'))) as sample:
            project=json.loads(sample.read('project.json'))
            template=json.loads(sample.read('templates/template.json'))
            assert not project['assets']
            if item=='卷穗长衣':
                plan=template['couture']
                assert plan['cuffSide']=='左' and plan['shoulderSide']=='右' and len(template['wrapEdges'])==16
                assert len(project['drapes'])==13 and sum(l['kind']=='流苏' for l in project['drapes'])==2
            elif item=='原位耳坠':
                assert project['parts'][-1]['rails'][1]['pinEnd']
            else:
                for side,depth in [(template,.227),(template['backPanels'],.115)]:
                    assert len(side['finishes']['trim'])==16 and len(side['sections'])==4
                    assert sum(x==.5 and abs(y-depth)<1e-7 for ring in side['sections'] for x,y in ring)==2
    latest='deliverables/改款与浮雕/'
    assert latest+'验收.md' in entries
    results=json.loads(z.read(latest+'metrics.json'))
    assert all(results[k]['outside']==0 and results[k]['inside']>0 for k in ['姿态贴合','改款试穿','定格贴合'])
    assert all(results[k]['alphaChanged']==0 and results[k]['inside']>0 for k in ['即时织纹','斜向拼色','斜襟长衣','金线改款','花呢改款'])
    assert results['浮雕']['triangles']>9000 and z.read(latest+'珐琅吊坠.glb')[:4]==b'glTF'
    for name in ['手绘原稿','斜襟长衣','珐琅吊坠']:
        with ZipFile(BytesIO(z.read(latest+name+'.weaveme'))) as sample:
            assert not sample.testzip()
            project=json.loads(sample.read('project.json'))
            if name=='珐琅吊坠':
                assert project['model'] and any(sample.read(k)==z.read(latest+'珐琅吊坠.glb') for k in sample.namelist())
            else:
                assert project['textile']['rearId']
                assert json.loads(sample.read('templates/template.json'))['photoFit']=='overall'
    comparison='deliverables/试穿对照/'
    assert comparison+'验收.md' in entries
    stats=json.loads(z.read(comparison+'metrics.json'))
    for item in ('cat','ootd','magic','refine','frozen','magic-frozen','refine-frozen'):
        assert stats[item]['outside']==0 and stats[item]['inside']>0
    pngs=[n for n in entries if n.startswith(comparison) and n.endswith('.png')]
    assert len(pngs)==13
    assert all(z.read(n)[:8]==bytes.fromhex('89504e470d0a1a0a') for n in pngs)
    upper='deliverables/上装试穿/'
    assert upper+'验收.md' in entries
    for label in ['定格原图','定格精修','定格上衣','人物原图','参考上衣','自然重绘','衣物参考','修正前','修正遮罩','点选领带']:
        assert z.read(upper+label+'.png').startswith(bytes.fromhex('89504e470d0a1a0a'))
    for left,right in [('定格原图','定格精修'),('人物原图','衣物参考'),('自然重绘','衣物参考'),('修正前','自然重绘')]:
        a,b=(z.read(upper+s+'.png') for s in (left,right))
        assert a[16:24]==b[16:24] and a!=b
    fabric='deliverables/织纹实测/'
    for link in re.findall(r'(?:href|src)="([^"]+)"',z.read(fabric+'查看实测.html').decode('utf8')):
        if not link.startswith('#'):
            assert posixpath.normpath(posixpath.join(fabric,unquote(link))) in entries,link
    for task in ('texture','print'):
        raw=z.read(fabric+task+'-input.png')
        result=z.read(fabric+task+'.png')
        assert raw!=result and result[:4]==bytes.fromhex('89504e47')
        assert result[16:24]==(256).to_bytes(4,'big')*2
        assert result[25]==(6 if task=='print' else 2)
    for label,total in [('等距三坠',0),('织纹叠领',2),('花章叠领',3)]:
        with ZipFile(BytesIO(z.read(fabric+label+'.weaveme'))) as item:
            data=json.loads(item.read('project.json'))
            assert len(data['drapes'])==19 and len(data['assets'])==total
            rails=next(part['rails'] for part in data['parts'] if part.get('rails'))
            assert len(rails)==10
            if not total: assert sorted(r['at'] for r in rails[-3:])==[.18,.5,.82]
            else: assert data['textile'] and all(a['usage']=='personal' for a in data['assets'])
    assert json.loads(z.read(fabric+'织纹叠领.json'))['meshes']==20
    assert z.read(fabric+'织纹叠领.glb')[:4]==b'glTF' and z.getinfo(fabric+'织纹叠领.blend').file_size>50000
    clips='deliverables/短片回看/'
    for screen,count in [('桌面',12),('窄屏',24)]:
        with ZipFile(BytesIO(z.read(clips+screen+'试穿.zip'))) as frames:
            names=frames.namelist()
            assert len(names)==count and not frames.testzip()
            times=[int(re.fullmatch(r'试穿/\d+-(\d+)ms.png',n)[1]) for n in names]
            assert times==sorted(set(times))
            assert len({hashlib.sha256(frames.read(n)).digest() for n in names})==count
        assert z.read(clips+screen+'试穿.webm')[:4]==bytes.fromhex('1a45dfa3')
    for link in re.findall(r'(?:href|src|poster)="([^"]+)"',z.read(clips+'查看实测.html').decode('utf8')):
        if not link.startswith('#'):
            assert posixpath.normpath(posixpath.join(clips,unquote(link))) in entries,link
    contact='deliverables/动态防穿/'
    results=json.loads(z.read(contact+'接触实测.json'))
    for name in ['同桥双坠','同桥三坠','rigid']:
        proof=results[name]
        assert proof['frames']==180 and proof['movingFrames']>90 and not proof['overlaps']
    assert results['cloth']['finite'] and results['crossing']['corrected']==.012
    for screen in ['桌面','窄屏']:
        assert len({z.read(contact+screen+t+'.png') for t in ('发丝','原位','跟随','定格')})==4
    for image in re.findall('data-file="([^"]+)"',z.read(contact+'查看实测.html').decode('utf8')):
        assert z.read(contact+image+'.png')[:4]==bytes([137,80,78,71])
    for tag,n in [('同桥双坠',9),('同桥三坠',10)]:
        with ZipFile(BytesIO(z.read(contact+tag+'.weaveme'))) as saved:
            project=json.loads(saved.read('project.json'))
            assert len(project['drapes'])==19 and sum('follow' in l for l in project['drapes'])==5
            rows=project['parts'][-1]['rails']
            assert len(rows)==n and all(r['parent']==6 and r['bendLimit'] and r['side']=='右侧' for r in rows[7:])
            assert len({r['at'] for r in rows[7:]})==n-7
    for target in ['三坠银环','叠领新稿']:
        assert z.read(contact+target+'.glb')[:4]==b'glTF'
        assert z.getinfo(contact+target+'.blend').file_size>50000
    for link in re.findall(r'(?:href|src)="([^"]+)"',z.read(contact+'查看实测.html').decode('utf8')):
        if not link.startswith('#'):
            assert posixpath.normpath(posixpath.join(contact,unquote(link))) in entries,link
    follow='deliverables/随边改款/'
    for tag,layers,follows,rails in [('自绘双尖',18,4,9),('随襟花瓣',19,5,9),('独立末片',19,4,9),('重接尖羽',19,5,9),('逐节垂链',19,5,8),('垂链调线',19,5,8)]:
        with ZipFile(BytesIO(z.read(follow+tag+'.weaveme'))) as saved:
            project=json.loads(saved.read('project.json'))
            assert len(project['drapes'])==layers
            attached=[l['follow'] for l in project['drapes'] if 'follow' in l]
            assert len(attached)==follows and len({f['index'] for f in attached})==follows
            assert all(f['source']['layer'] in {d['id'] for d in project['drapes']} for f in attached)
            rows=project['parts'][-1]['rails']
            assert len(rows)==rails
            if rails==8:
                assert rows[-1]['bendLimit']==20 and rows[-1]['swingLimit']==35 and rows[-1]['count']==10
                if tag=='垂链调线':assert rows[-1]['radius']<6
    for tag,meshes in [('双尖长衣',19),('移襟长衣',20),('活动垂链',77)]:
        stats=json.loads(z.read(follow+tag+'.json'))
        assert stats['meshes']==meshes and stats['detailed']>0
        assert z.read(follow+tag+'.png')[:4]==bytes([137,80,78,71])
        assert z.read(follow+tag+'.glb')[:4]==b'glTF'
        assert z.getinfo(follow+tag+'.blend').file_size>50000
    for prefix in ['桌面','窄屏']:
        assert len({z.read(follow+prefix+kind+'.png') for kind in ['原衣','同色','象牙白','衣饰']})==4
    live='deliverables/立体联动/'
    for tag,layers in [('浮光套装',14),('花瓣长衣',19),('尖羽长衣',19)]:
        with ZipFile(BytesIO(z.read(live+tag+'.weaveme'))) as saved:
            assert not saved.testzip()
            project=json.loads(saved.read('project.json'))
            assert len(project['drapes'])==layers
            rows=project['parts'][-1]['rails']
            assert len(rows)==9 and rows[7]['swingLimit']==42 and rows[3]['joinRadius']==.65
    for tag,meshes,detail in [('素面长衣',15,False),('经纬长衣',15,True),('拉丝耳坠',75,True),('花瓣长衣',20,True),('尖羽长衣',20,True)]:
        stats=json.loads(z.read(live+tag+'.json'))
        assert stats['meshes']==meshes and bool(stats['detailed'])==detail
        assert z.read(live+tag+'.png')[:4]==bytes([137,80,78,71])
        assert z.read(live+tag+'.glb')[:4]==b'glTF'
        assert z.getinfo(live+tag+'.blend').file_size>50000
    for tag in ['整套试戴','只穿长衣','试戴降级']:
        image=z.read(live+tag+'.png')
        assert image[16:24]==(768).to_bytes(4,'big')+(960).to_bytes(4,'big')
    for before,after in zip(json.loads(z.read(live+'原始层序.json')),json.loads(z.read(live+'修正层序.json')),strict=True):
        assert before['overlap']==after['overlap'] and before['below']>after['below']==0
    latest='deliverables/联合创作/'
    assert sum(n.startswith(latest) and n.endswith('.weaveme') for n in entries)==58
    styles=json.loads(z.read(latest+'款式核对.json'))
    assert len(set(x['design'] for x in styles))==len(styles)==73
    assert [sum(x['scope']==key for x in styles) for key in ['主体配缝','主体试缝','局部试缝','单片与展开']]==[17,8,44,4]
    for x in styles:
        assert posixpath.normpath(latest+x['file']) in entries,x['file']
    for sample in ('雾林套装','手工加桥','银色双链','铅笔裙减缝','墨绿长袍'):
        with ZipFile(BytesIO(z.read(latest+sample+'.weaveme'))) as pack:
            project=json.loads(pack.read('project.json'))
            if sample=='雾林套装':
                paths=[p['rails'] for p in project['parts'] if p.get('rails')]
                assert len(paths)==1 and len(paths[0])==9 and paths[0][3]['joinRadius']==.65
                assert len(project['drapes'])>=3
    for sample,meshes in [('银穗',78),('长衣原网格',14),('长衣细分',14),('雾林长衣',15),('雾林耳坠',73)]:
        name=latest+sample
        assert z.read(name+'.glb')[:4]==b'glTF'
        assert z.getinfo(name+'.blend').file_size>50000
        assert z.read(name+'.png')[:4]==bytes([137,80,78,71])
        stats=json.loads(z.read(name+'.json'))
        assert stats['meshes']==meshes and stats['refined']==(5 if sample in ('长衣细分','雾林长衣') else 0)
    for tag in ['长衣细分','雾林长衣']:
        assert z.read(latest+tag+'-baked.glb')[:4]==b'glTF'
    tab=z.read(latest+'查看实测.html').decode('utf8')
    assert json.loads(tab.split('const catalog=')[1].splitlines()[0])==styles
    assert z.read(latest+'试穿修正.webm')[:4]==bytes.fromhex('1a45dfa3')
    frames=json.loads(z.read(latest+'样片检查.json'))['frames']
    assert [f['frame'] for f in frames]==list(range(1,25))
    assert all(f['filled']<f['selected']*.005 for f in frames)
    for name,tag in [('视频校正','试穿'),('视频补边','补边')]:
        with ZipFile(BytesIO(z.read(latest+name+'.zip'))) as clip:
            assert len(clip.namelist())==48
            for group,label in [('修正',tag),('遮罩','蒙版')]:
                images=sorted(s for s in clip.namelist() if s.startswith(group+'/'))
                assert len(images)==24
                for i,frame in enumerate(images,1):
                    assert clip.read(frame)==z.read(latest+'逐帧/'+label+str(i)+'.png')
    current='deliverables/多项迁移/'
    for folder,ext,count in [('', '.weaveme',140),('FreeSewing/','.weaveme',90),('FreeSewing/','.svg',73),
                             ('GarmentCode/','.weaveme',47),('GarmentCode/','.json',47),('逐帧/','.png',36)]:
        assert sum(n.startswith(current+folder) and n.endswith(ext) for n in entries)==count,(folder,ext)
    library=json.loads(z.read(current+'查看实测.html').decode('utf8').split('const library=')[1].splitlines()[0])
    types={id for _,items in library for id,title in items}
    assert len(types)==137
    for id in types:
        assert current+id+'.weaveme' in entries
        assert current+id.removesuffix('-主体缝合')+('.svg' if id.startswith('FreeSewing/') else '.json') in entries
    embedded=json.loads(z.read('vendor/garmentcode/samples.json'))
    assert len(embedded)==47
    for sample,data in embedded.items():
        assert data==json.loads(z.read(current+'GarmentCode/'+sample+'.json'))
    sources=z.read(current+'上游文件.tsv').decode('utf-8-sig').splitlines()[1:]
    assert len(sources)==60
    for line in sources:
        repo,rev,origin,oid,filename,expected,kind=line.split('\t')
        data=z.read(filename)
        assert hashlib.sha256(data).hexdigest()==expected,filename
        if kind=='原文件':
            assert hashlib.sha1(b'blob '+str(len(data)).encode()+bytes([0])+data).hexdigest()==oid,filename
    for which in ['NeDO','XPBD']:
        obj=z.read(current+which+'.obj').splitlines()
        assert sum(s.startswith(b'v ') for s in obj)==1608
        assert sum(s.startswith(b'f ') for s in obj)==2860
    for name,tag in [('视频校正','试穿'),('视频补边','补边')]:
        with ZipFile(BytesIO(z.read(current+name+'.zip'))) as clip:
            assert len(clip.namelist())==24
            for group,label in [('修正',tag),('遮罩','蒙版')]:
                files_in_group=sorted(s for s in clip.namelist() if s.startswith(group+'/'))
                assert len(files_in_group)==12
                for i,frame in enumerate(files_in_group,1):
                    assert clip.read(frame)==z.read(current+'逐帧/'+label+str(i)+'.png')
    scores=json.loads(z.read(current+'样片检查.json'))['frames']
    assert [s['frame'] for s in scores]==list(range(1,13))
    assert all(s['filled']<s['selected']*.005<s['before'] for s in scores)
    report=json.loads(z.read(current+'分石.json'))
    assert len(report['gems'])==5 and report['checked']==36 and sum(g['qty'] for g in report['gems'])==9
    assert z.getinfo(current+'镶位.blend').file_size>50000
    result=json.loads(z.read(current+'实体交叠.json'))
    assert result['stones']==9 and result['topology_ok'] and not result['stone_surface_overlaps']
    proof='deliverables/随动叠搭/'
    assert {n[len(proof):-8] for n in entries if n.startswith(proof) and n.endswith('.weaveme')}=={'双穗围合长衣','单侧开衩','双链桥耳坠','酒红收身长衣','酒红开衩长衣','沿摆卷穗长衣'}
    for tag,count in [('双链实稿',66),('双穗实稿',14),('沿摆实稿',16)]:
        name=proof+tag
        assert z.read(name+'.glb')[:4]==b'glTF'
        assert z.getinfo(name+'.blend').file_size>50000
        assert z.read(name+'.png')[:4]==bytes([137,80,78,71])
        assert json.loads(z.read(name+'.json'))['meshes']==count
    for path in ['围合长衣','金穗长衣','冰蓝单袖','圆角空心镯','沿边折褶']:
        assert 'deliverables/动态细节/'+path+'.weaveme' in entries
    for name in ['deliverables/织纹实测/验收.md','deliverables/短片回看/验收.md','deliverables/动态防穿/验收.md','deliverables/随边改款/验收.md','deliverables/立体联动/验收.md','deliverables/联合创作/验收.md','deliverables/多项迁移/验收.md','deliverables/随动叠搭/验收.md','deliverables/动态细节/验收.md','deliverables/自由裙摆/验收.md','deliverables/深度复用/验收.md','deliverables/功能缺口与开源复用审计.md']:
        for url in re.findall(r'\]\(([^)]+)\)',z.read(name).decode('utf8')):
            if not url.startswith(('https:','http:')):
                assert posixpath.normpath(posixpath.join(posixpath.dirname(name),url)) in entries,url
    assert len([n for n in entries if n.startswith('deliverables/动态细节/') and n.endswith('.weaveme')])==5
    for item in ['长衣', '单袖实稿', '手镯','围合实稿']:
        name='deliverables/动态细节/'+item
        assert z.read(name+'.glb')[:4]==b'glTF'
        assert z.getinfo(name+'.blend').file_size>50000
        assert z.read(name+'.png')[:4]==bytes([137,80,78,71])
        assert json.loads(z.read(name+'.json'))['meshes']=={'长衣':17,'单袖实稿':14,'手镯':1,'围合实稿':17}[item]
    assert len([n for n in entries if n.startswith('deliverables/自由裙摆/') and n.endswith('.weaveme')])==4
    assert len([n for n in entries if n.startswith('deliverables/深度复用/') and n.endswith('.weaveme')])==7
    assert len([n for n in entries if n.startswith('deliverables/深度复用/衣片序列/') and n.endswith('.obj')])==8
os.replace(stage,dest)
with dest.open('rb') as f:
    digest=hashlib.file_digest(f,'sha256').hexdigest()
dest.with_suffix('.sha256').write_text(digest+'  '+dest.name+'\n',encoding='utf8')
print('Verified',len(files),'files and source digests,',dest.stat().st_size,'bytes',digest)
