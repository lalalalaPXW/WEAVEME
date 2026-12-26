import { strToU8, unzipSync, zipSync } from 'fflate'
import { openDB } from 'idb'
import { z } from 'zod'
import { projectSchema, readProject, type Project } from '../../contracts'

type Files = Record<string, Uint8Array>
const limit = 32 * 1024 * 1024
const archiveLimit = limit + 1024 * 1024
const templatePath = 'templates/template.json'
const manifestSchema = z.strictObject({
  format: z.literal(1),
  hashes: z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)),
})

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function json(value: unknown) {
  return strToU8(JSON.stringify(value))
}

function readJson(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
}

async function sha256(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
}

// Only declared assets travel with the project, never arbitrary cache entries.
export async function packProject(project: Project, files: Files = {}) {
  const { template, ...data } = projectSchema.parse(project)
  const entries: Files = { 'project.json': json(data), [templatePath]: json(template) }
  let total = entries['project.json']!.length + entries[templatePath]!.length
  check(total <= limit, '工程超过 32 MiB')
  check(data.assets.length <= 128, '素材数量超过 128')
  check(new Set(data.assets.map(asset => asset.id)).size === data.assets.length, '素材编号重复')
  for (const { id } of data.assets) {
    const bytes = files[id]
    check(Object.hasOwn(files, id) && bytes instanceof Uint8Array, '缺少素材 ' + id)
    total += bytes.length
    check(total <= limit, '工程超过 32 MiB')
    entries['assets/' + id] = new Uint8Array(bytes)
  }
  const hashes: Record<string, string> = {}
  for (const [name, bytes] of Object.entries(entries)) hashes[name] = await sha256(bytes)
  for (const { id, sha256 } of data.assets) {
    check(hashes['assets/' + id] === sha256, '素材摘要不一致 ' + id)
  }
  const manifest = json({ format: 1, hashes })
  check(total + manifest.length <= limit, '工程超过 32 MiB')
  return zipSync({ ...entries, 'manifest.json': manifest }, { level: 1, mtime: new Date(2000, 0, 1) })
}

export async function unpackProject(bytes: Uint8Array) {
  check(bytes.length <= archiveLimit, '工程压缩包过大')
  const names = new Set<string>()
  let total = 0
  const entries = unzipSync(bytes, {
    filter({ name, originalSize }) {
      check(['project.json', templatePath, 'manifest.json'].includes(name)
        || /^assets\/[a-zA-Z0-9_-]{1,80}$/.test(name), '未知工程文件')
      check(!names.has(name) && names.size < 131, '工程文件重复或过多')
      names.add(name)
      total += originalSize
      check(total <= limit, '工程超过 32 MiB')
      return true
    },
  })
  const manifest = entries['manifest.json']
  check(manifest && entries['project.json'] && entries[templatePath], '工程文件不完整')
  const { hashes } = manifestSchema.parse(readJson(manifest))
  check(Object.keys(hashes).length === names.size - 1, '文件清单不一致')
  for (const [name, content] of Object.entries(entries)) {
    if (name !== 'manifest.json') check(await sha256(content) === hashes[name], '摘要校验失败 ' + name)
  }
  const data = z.looseObject({}).parse(readJson(entries['project.json']))
  const project = readProject({ ...data, template: readJson(entries[templatePath]) })
  check(project.assets.length + 3 === names.size, '素材清单不一致')
  check(new Set(project.assets.map(asset => asset.id)).size === project.assets.length, '素材编号重复')
  const files: Files = Object.create(null)
  for (const { id, sha256 } of project.assets) {
    const name = 'assets/' + id
    check(entries[name] && hashes[name] === sha256, '素材缺失或损坏 ' + id)
    files[id] = entries[name]
  }
  return { project, files }
}

function database() {
  return openDB('weaveme', 1, {
    upgrade(db) { db.createObjectStore('projects') },
  })
}

// String keys remain compatible with v5. Compound keys hold metadata and snapshots.
type Metadata = { savedAt: number, history: number[] }
let pending = Promise.resolve()
export async function saveLocal(project: Project, files: Files = {}, expected?: number | null) {
  const id = project.id
  const previous = pending
  const write = Promise.all([previous, packProject(project, files)]).then(async ([, bytes]) => {
    const db = await database()
    try {
      const tx = db.transaction('projects', 'readwrite')
      const store = tx.store
      const old: Uint8Array | undefined = await store.get(id)
      const meta: Metadata = await store.get(['meta', id]) ?? { savedAt: 0, history: [] }
      check(!await store.getKey('trash:' + id), '作品已在回收站，请还原或另存为')
      check(expected === undefined || expected === (old ? meta.savedAt : null),
        '本机版本已改变，请另存为或重新打开')
      if (old && old.length === bytes.length && old.every((v,i) => v === bytes[i])) {
        // A manual save after autosave should not consume a history slot.
        if (meta.savedAt) return meta.savedAt
      } else if (old) {
        meta.history.unshift(meta.savedAt)
      }
      const savedAt = Math.max(Date.now(), meta.savedAt + 1)
      const writes = [
        store.put(bytes, id),
        store.put({ savedAt, history: meta.history.slice(0, 10) }, ['meta', id]),
        tx.done,
      ]
      if (old && meta.history[0] === meta.savedAt) writes.push(store.put(old, ['history', id, meta.savedAt]))
      for (const stamp of meta.history.slice(10)) writes.push(store.delete(['history', id, stamp]))
      await Promise.all(writes)
      return savedAt
    } finally { db.close() }
  })
  pending = write.then(() => {}, () => previous)
  return write
}

export async function loadLocal(id: string, stamp?: number) {
  await pending
  const db = await database()
  try {
    const store = db.transaction('projects').store
    const base = id.replace(/^trash:/, '')
    const meta: Metadata = await store.get(['meta', base]) ?? { savedAt: 0, history: [] }
    if (stamp !== undefined && (!meta.history.includes(stamp) || !await store.getKey(id))) return
    const bytes: Uint8Array | undefined = await store.get(stamp === undefined ? id : ['history', base, stamp])
    if (!bytes) return
    const data = await unpackProject(bytes)
    check(data.project.id === base, '工程编号不一致')
    return { ...data, ...meta, savedAt: stamp ?? meta.savedAt }
  } finally { db.close() }
}

export async function savedIds(trash=false){
  await pending
  const db=await database()
  try{return (await db.getAllKeys("projects")).filter((id):id is string=>typeof id==='string'&&id.startsWith("trash:")===trash)}finally{db.close()}
}


export async function moveSaved(id:string,restore=false){
 await pending
 const db=await database()
 try{
  const from=restore?'trash:'+id:id,to=restore?id:'trash:'+id
  const tx=db.transaction('projects','readwrite')
  const bytes=await tx.store.get(from)
  if(!bytes||await tx.store.getKey(to)!==undefined)throw Error('原件不存在或目标已有同编号作品。请先复制作品。')
  await tx.store.put(bytes,to)
  await tx.store.delete(from)
  await tx.done
 }finally{db.close()}
}
