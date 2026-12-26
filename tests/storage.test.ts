import 'fake-indexeddb/auto'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { createProject, type Project } from '../src/contracts'
import { loadLocal, packProject, saveLocal, unpackProject } from '../src/modules/project-delivery'

const asset: Project['assets'][number] = {
  id: 'leaf',
  sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  source: '银杏叶照片',
  usage: 'personal',
}

it('bundles the full template and referenced assets only', async () => {
  const project = { ...createProject(), assets: [asset] }
  const leaf = strToU8('abc')
  const bytes = await packProject(project, { leaf, unrelated: new Uint8Array(1) })
  const zip = unzipSync(bytes)
  expect(Object.keys(zip).sort()).toEqual([
    'assets/leaf', 'manifest.json', 'project.json', 'templates/template.json',
  ])
  expect(await unpackProject(bytes)).toEqual({ project, files: { leaf } })
  await expect(packProject(project)).rejects.toThrow('缺少素材')
  await expect(packProject(project, { leaf: strToU8('123') })).rejects.toThrow('摘要')
})

it('rejects altered payloads, incomplete backups and unsafe paths', async () => {
  const entries = unzipSync(await packProject(createProject()))
  await expect(unpackProject(zipSync({ ...entries, 'project.json': strToU8('{}') })))
    .rejects.toThrow('摘要')
  await expect(unpackProject(zipSync({ ...entries, '../other': strToU8('x') })))
    .rejects.toThrow('未知工程文件')
  delete entries['templates/template.json']
  await expect(unpackProject(zipSync(entries))).rejects.toThrow('不完整')
})

it('restores the last successful save after later validation failure', async () => {
  const project = createProject()
  expect(await loadLocal(project.id)).toBeUndefined()
  const next = { ...project, revision: project.revision + 1 }
  await Promise.all([saveLocal(project), saveLocal(next)])
  await expect(saveLocal({ ...next, assets: [asset] })).rejects.toThrow('缺少素材')
  expect((await loadLocal(project.id))?.project).toEqual(next)
})
