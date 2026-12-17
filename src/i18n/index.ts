import { useSyncExternalStore } from 'react'
import type { ko } from './ko'

export type Lang = 'en' | 'ko'
export type Key = keyof typeof ko

const STORE = 'kiln:lang'
// 사전은 쓰는 언어 것만 받는다(웹은 main.tsx 가 loadLang, 시험과 Figma 패널은 i18n/all 이 둘 다 꽂는다)
const DICT: Partial<Record<Lang, Record<Key, string>>> = {}
const subs = new Set<() => void>()

/** 저장된 언어가 있으면 그것, 없으면 브라우저 언어 목록에서 처음 만나는 ko 또는 en, 그 밖은 en */
export function resolveLang(stored: string | null | undefined, browser: readonly string[] = []): Lang {
  if (stored === 'en' || stored === 'ko') return stored
  for (const b of browser) {
    const base = b.toLowerCase().split('-')[0]
    if (base === 'ko' || base === 'en') return base
  }
  return 'en'
}

function read(): Lang {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(STORE)
  } catch {
    /* 저장소 막힘: 브라우저 언어를 따른다 */
  }
  let browser: readonly string[] = []
  try {
    browser = navigator.languages?.length ? navigator.languages : navigator.language ? [navigator.language] : []
  } catch {
    /* navigator 없음(시험): 영어 */
  }
  return resolveLang(stored, browser)
}

// 저장소가 없거나(시험) 막힌 곳(Figma 플러그인 패널)에서는 typeof 만으로도 던지므로 read 의 try 에 맡긴다
let lang: Lang = read()
if (typeof document !== 'undefined') document.documentElement.lang = lang

export const getLang = () => lang

/** 사전을 직접 꽂는다. 번들을 나누지 않는 곳(시험, Figma 패널)에서 쓴다 */
export function addDict(l: Lang, dict: Record<Key, string>) {
  DICT[l] = dict
}

/** 언어 사전을 받아 둔다. 이미 있으면 바로 끝난다 */
export async function loadLang(l: Lang): Promise<void> {
  if (DICT[l]) return
  DICT[l] = l === 'en' ? (await import('./en')).en : (await import('./ko')).ko
}

let want: Lang = lang

export function setLang(next: Lang) {
  want = next
  if (next === lang) return
  // 사전이 아직 없으면 받은 뒤에 바꾼다(그 사이 다른 언어를 골랐으면 그쪽을 따른다)
  if (!DICT[next]) {
    void loadLang(next).then(() => want === next && setLang(next))
    return
  }
  lang = next
  try {
    localStorage.setItem(STORE, next)
  } catch {
    /* 저장소 막힘: 이번 방문만 */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = next
  subs.forEach((f) => f())
}

/** 현재 언어로 문구를 가져온다. {name} 자리는 vars 로 채운다 */
export function t(key: Key, vars?: Record<string, string | number>): string {
  const s = DICT[lang]?.[key] ?? DICT.ko?.[key] ?? DICT.en?.[key] ?? key
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s
}

/** 언어가 바뀌면 이 훅을 쓰는 컴포넌트가 다시 그려진다 */
export function useLang(): Lang {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => lang,
  )
}
