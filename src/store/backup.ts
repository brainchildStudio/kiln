// 전체 내보내기, 가져오기(이 기기 저장). JSON 한 파일에 프로젝트, 작업, 판(예외 포함), 3D 장면, 3D 파일, 문서, 맡긴 일을 담는다. 키는 담지 않는다.
// 형식과 검사는 backup-parse.ts. 가져오기는 먼저 전부 검사하고, 한 트랜잭션으로 쓴다(같은 번호는 덮어쓰고 나머지는 그대로).
import { BACKUP_FORMAT, BACKUP_VERSION, bytesOf, parseBackup, type Backup, type ModelBackup } from './backup-parse'
import { readAll, writeAll, type ModelRec } from './db'

export { BACKUP_FORMAT, BACKUP_VERSION, BackupError, parseBackup, type Backup } from './backup-parse'

const toBase64 = async (blob: Blob): Promise<string> => {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
const packBlob = async (b: Blob) => ({ type: b.type, base64: await toBase64(b) })

export async function exportAll(): Promise<Backup> {
  const { projects, works, versions, scenes, models, docs, tasks } = await readAll()
  const packed: ModelBackup[] = await Promise.all(
    models.map(async (m) => ({ id: m.id, projectId: m.projectId, name: m.name, kind: m.kind, createdAt: m.createdAt, blob: await packBlob(m.blob), ...(m.thumb ? { thumb: await packBlob(m.thumb) } : {}) })),
  )
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), projects, works, versions, scenes, models: packed, docs, tasks }
}

export const backupText = (b: Backup) => JSON.stringify(b)

/** 오늘 날짜가 든 파일 이름 */
export const backupFileName = (at = new Date()) => `kiln-backup-${at.getFullYear()}${String(at.getMonth() + 1).padStart(2, '0')}${String(at.getDate()).padStart(2, '0')}.json`

export interface ImportCount {
  projects: number
  works: number
  versions: number
  models: number
  docs: number
  tasks: number
}

/** 검사를 통과한 백업을 쓴다. 쓴 개수를 돌려준다 */
export async function importAll(b: Backup): Promise<ImportCount> {
  const blob = (x: { type: string; base64: string }) => new Blob([bytesOf(x.base64) as BlobPart], { type: x.type })
  const models: ModelRec[] = b.models.map((m) => ({ id: m.id, projectId: m.projectId, name: m.name, kind: m.kind, createdAt: m.createdAt, blob: blob(m.blob), ...(m.thumb ? { thumb: blob(m.thumb) } : {}) }))
  await writeAll({ projects: b.projects, works: b.works, versions: b.versions, scenes: b.scenes, models, docs: b.docs, tasks: b.tasks })
  return { projects: b.projects.length, works: b.works.length, versions: b.versions.length, models: b.models.length, docs: b.docs.length, tasks: b.tasks.length }
}

/** 파일 글을 검사하고 쓴다. 검사에서 틀리면 BackupError 를 던지고 아무것도 쓰지 않는다 */
export const importText = (text: string) => importAll(parseBackup(text))
