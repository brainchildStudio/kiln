// 스타일 기준을 저장하면 그 프로젝트의 화면 작업 판을 새 기준으로 다시 점검한다(구운 판은 그 시점의 기록이라 그대로).
import { analyzeCode } from '../lint/client'
import { carryNumbers } from '../lint/numbering'
import { listVersions, listWorks, save, type Project, type Version } from '../store/db'
import { carryExceptions, scoreWith } from '../store/exceptions'
import { styleOf } from '../store/projects'

export async function restyleProject(project: Project): Promise<void> {
  const cfg = styleOf(project).lintConfig
  const works = (await listWorks()).filter((w) => w.projectId === project.id && w.bench === 'screen')
  for (const w of works) {
    const next: Version[] = []
    for (const v of await listVersions(w.id)) {
      if (v.source === 'fired') continue
      const a = await analyzeCode(v.lang, v.code, cfg)
      const violations = carryNumbers(v.violations, a.findings)
      const exceptions = carryExceptions(v, violations)
      next.push({ ...v, violations, exceptions, score: scoreWith({ violations, exceptions }) })
    }
    await save(w, next)
  }
}
