// 작업대 위에 뜨는 시트(가져오기, 예외, 굽기, 판 지우기)의 열림과 닫힘
import { useState } from 'react'
import type { Finding } from '../../lint/analyze'
import type { Version } from '../../store/db'
import type { ImportSource } from '../benches'
import type { Prefill } from '../ImportSheet'

export function useSheets() {
  const [importOpen, setImportOpen] = useState(false)
  const [prefill, setPrefill] = useState<Prefill | undefined>()
  const [importSrc, setImportSrc] = useState<ImportSource['key']>('code')
  const [importing, setImporting] = useState(false)
  const [exTarget, setExTarget] = useState<Finding | null>(null)
  const [fireOpen, setFireOpen] = useState(false)
  const [delTarget, setDelTarget] = useState<Version | null>(null)

  const openImport = (src: ImportSource['key'], p?: Prefill) => {
    setPrefill(p)
    setImportSrc(src)
    setImportOpen(true)
  }
  const closeImport = () => {
    setImportOpen(false)
    setPrefill(undefined)
  }

  return {
    importOpen,
    prefill,
    importSrc,
    importing,
    setImporting,
    openImport,
    closeImport,
    exTarget,
    setExTarget,
    fireOpen,
    setFireOpen,
    delTarget,
    setDelTarget,
    /** 시트가 하나라도 떠 있으면 true(붙여넣기, 끌어 놓기를 받지 않는다) */
    anyOpen: importOpen || !!exTarget || fireOpen || !!delTarget,
  }
}

export type SheetState = ReturnType<typeof useSheets>
