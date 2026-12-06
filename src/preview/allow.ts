// 미리보기에서 가져올 수 있는 것의 목록. 검사(worker), 미리보기 문서(srcdoc), 런타임이 같은 목록을 본다.
// 외부 CDN 을 부르지 않으므로 여기 없는 패키지는 가져올 수 없다. lucide-react 와 shadcn/ui 부품은 런타임이 가벼운 대체 구현을 주고, 아이콘 모양은 앱이 srcdoc 에 쓰인 것만 넣는다(src/preview/lucide.ts).

/** shadcn/ui 기본 부품(@/components/ui/<이름>) */
export const UI_PARTS = ['button', 'card', 'input', 'label', 'badge', 'separator', 'textarea', 'switch', 'checkbox', 'tabs', 'avatar'] as const

export const ALLOWED_IMPORTS: readonly string[] = ['react', 'react/jsx-runtime', 'lucide-react', 'clsx', 'tailwind-merge', '@/lib/utils', ...UI_PARTS.map((n) => `@/components/ui/${n}`)]

export const isAllowedImport = (source: string): boolean => ALLOWED_IMPORTS.includes(source)

/** 오류 안내에 보이는 목록 */
export const ALLOWED_TEXT = `react, lucide-react, clsx, tailwind-merge, @/lib/utils, @/components/ui/{${UI_PARTS.join(', ')}}`
