// 미리보기 런타임에 들어가는 대체 모듈: lucide-react, clsx, tailwind-merge, shadcn/ui 기본 부품, @/lib/utils.
// 아이콘 전체를 번들하지 않는다. lucide-react 는 Proxy 모듈이고, 앱이 srcdoc 에 넣어 준 window.__KILN_ICONS(쓰인 이름 -> 안쪽 SVG)로 실제 모양을 그린다.
// 데이터에 없는 이름은 중립 자리표시 SVG(모양은 달라도 자리와 크기는 같다).
// shadcn 부품은 Tailwind 클래스만 쓰는 간단한 구현이다. 이 안의 코드는 점검 대상이 아니고 사용자 코드만 점검한다.
import * as React from 'react'
import { clsx, cn, twMerge } from './cn'

const h = React.createElement
// 대체 부품은 받은 props 를 그대로 흘려 보내므로 느슨하게 둔다
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Props = Record<string, any>

// ── lucide-react ──
const iconCache = new Map<string, React.ComponentType<Props>>()
function iconOf(name: string): React.ComponentType<Props> {
  let c = iconCache.get(name)
  if (!c) {
    const Icon = React.forwardRef<SVGSVGElement, Props>(({ size = 24, color = 'currentColor', strokeWidth = 2, absoluteStrokeWidth, className, children: _c, ...rest }, ref) => {
      const inner = (globalThis as unknown as { __KILN_ICONS?: Record<string, string> }).__KILN_ICONS?.[name]
      const base = { ref, xmlns: 'http://www.w3.org/2000/svg', width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: absoluteStrokeWidth ? (Number(strokeWidth) * 24) / Number(size) : strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }
      const label = name.replace(/^Lucide(?=[A-Z])/, '').replace(/(?<=.)Icon$/, '')
      if (inner) return h('svg', { ...base, 'data-icon': label, className: clsx('lucide', className), ...rest, dangerouslySetInnerHTML: { __html: inner } })
      return h('svg', { ...base, 'data-icon': label, className: clsx('lucide', className), ...rest }, h('rect', { x: 4, y: 4, width: 16, height: 16, rx: 4 }), h('circle', { cx: 12, cy: 12, r: 2 }))
    })
    Icon.displayName = name
    c = Icon as unknown as React.ComponentType<Props>
    iconCache.set(name, c)
  }
  return c
}
const lucide = new Proxy({ __esModule: true } as Record<string, unknown>, {
  get: (t, k) => (typeof k !== 'string' || k in t ? t[k as string] : k === 'default' || k === 'then' ? undefined : iconOf(k)),
  has: () => true,
})

// ── shadcn/ui ──
const mk = (tag: string, base: string, name: string) => {
  const C = React.forwardRef<HTMLElement, Props>(({ className, ...p }, ref) => h(tag, { ref, 'data-slot': name.toLowerCase(), className: cn(base, className), ...p }))
  C.displayName = name
  return C
}

const BTN_VARIANT: Record<string, string> = {
  default: 'bg-primary text-primary-foreground hover:bg-primary/90',
  destructive: 'bg-destructive text-white hover:bg-destructive/90',
  outline: 'border bg-background hover:bg-accent hover:text-accent-foreground',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
  ghost: 'hover:bg-accent hover:text-accent-foreground',
  link: 'text-primary underline-offset-4 hover:underline',
}
const BTN_SIZE: Record<string, string> = { default: 'h-9 px-4 py-2', sm: 'h-8 rounded-md px-3', lg: 'h-10 rounded-md px-6', icon: 'size-9' }
const buttonVariants = ({ variant = 'default', size = 'default', className }: { variant?: string; size?: string; className?: string } = {}) =>
  cn('inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 outline-none', BTN_VARIANT[variant] ?? BTN_VARIANT.default, BTN_SIZE[size] ?? BTN_SIZE.default, className)
const Button = React.forwardRef<HTMLElement, Props>(({ variant, size, className, asChild, children, ...p }, ref) => {
  const cls = buttonVariants({ variant: variant as string, size: size as string, className })
  if (asChild && React.isValidElement(children)) return React.cloneElement(children as React.ReactElement<Props>, { className: cn(cls, (children.props as Props).className), ...p })
  return h('button', { ref, 'data-slot': 'button', type: 'button', className: cls, ...p }, children)
})
Button.displayName = 'Button'

const BADGE_VARIANT: Record<string, string> = {
  default: 'border-transparent bg-primary text-primary-foreground',
  secondary: 'border-transparent bg-secondary text-secondary-foreground',
  destructive: 'border-transparent bg-destructive text-white',
  outline: 'text-foreground',
}
const badgeVariants = ({ variant = 'default', className }: { variant?: string; className?: string } = {}) =>
  cn('inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium', BADGE_VARIANT[variant] ?? BADGE_VARIANT.default, className)
const Badge = React.forwardRef<HTMLElement, Props>(({ variant, className, ...p }, ref) => h('span', { ref, 'data-slot': 'badge', className: badgeVariants({ variant: variant as string, className }), ...p }))
Badge.displayName = 'Badge'

const Input = React.forwardRef<HTMLInputElement, Props>(({ className, type = 'text', ...p }, ref) =>
  h('input', { ref, type, 'data-slot': 'input', className: cn('flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base outline-none placeholder:text-muted-foreground disabled:opacity-50 md:text-sm', className), ...p }),
)
Input.displayName = 'Input'
const Textarea = mk('textarea', 'flex min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground disabled:opacity-50 md:text-sm', 'Textarea')
const Label = mk('label', 'flex select-none items-center gap-2 text-sm font-medium leading-none', 'Label')
const Separator = React.forwardRef<HTMLElement, Props>(({ className, orientation = 'horizontal', decorative: _d, ...p }, ref) =>
  h('div', { ref, role: 'separator', 'aria-orientation': orientation, 'data-slot': 'separator', className: cn('shrink-0 bg-border', orientation === 'vertical' ? 'h-full w-px' : 'h-px w-full', className), ...p }),
)
Separator.displayName = 'Separator'

// Card
const Card = mk('div', 'flex flex-col gap-6 rounded-xl border bg-card py-6 text-card-foreground shadow-sm', 'Card')
const CardHeader = mk('div', 'grid auto-rows-min items-start gap-1.5 px-6', 'CardHeader')
const CardTitle = mk('div', 'font-semibold leading-none', 'CardTitle')
const CardDescription = mk('div', 'text-sm text-muted-foreground', 'CardDescription')
const CardAction = mk('div', 'col-start-2 row-span-2 row-start-1 self-start justify-self-end', 'CardAction')
const CardContent = mk('div', 'px-6', 'CardContent')
const CardFooter = mk('div', 'flex items-center px-6', 'CardFooter')

// Switch, Checkbox: 눌러 바꾸는 단추. checked 를 안 주면 스스로 상태를 든다
function useChecked(p: Props): [boolean, (v: boolean) => void] {
  const [own, setOwn] = React.useState(!!p.defaultChecked)
  const on = p.checked === undefined ? own : !!p.checked
  return [on, (v) => (setOwn(v), (p.onCheckedChange as ((v: boolean) => void) | undefined)?.(v))]
}
const Switch = React.forwardRef<HTMLButtonElement, Props>(({ className, checked: _c, defaultChecked: _d, onCheckedChange: _o, ...p }, ref) => {
  const [on, set] = useChecked({ checked: _c, defaultChecked: _d, onCheckedChange: _o })
  return h('button', { ref, type: 'button', role: 'switch', 'aria-checked': on, 'data-state': on ? 'checked' : 'unchecked', 'data-slot': 'switch', onClick: () => set(!on), className: cn('inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent transition-all disabled:opacity-50', on ? 'bg-primary' : 'bg-input', className), ...p }, h('span', { className: cn('block size-4 rounded-full bg-background transition-transform', on ? 'translate-x-4' : 'translate-x-0') }))
})
Switch.displayName = 'Switch'
const Checkbox = React.forwardRef<HTMLButtonElement, Props>(({ className, checked: _c, defaultChecked: _d, onCheckedChange: _o, ...p }, ref) => {
  const [on, set] = useChecked({ checked: _c, defaultChecked: _d, onCheckedChange: _o })
  return h('button', { ref, type: 'button', role: 'checkbox', 'aria-checked': on, 'data-state': on ? 'checked' : 'unchecked', 'data-slot': 'checkbox', onClick: () => set(!on), className: cn('inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input text-xs shadow-xs disabled:opacity-50', on && 'border-primary bg-primary text-primary-foreground', className), ...p }, on ? '✓' : null)
})
Checkbox.displayName = 'Checkbox'

// Tabs
const TabsCtx = React.createContext<{ value: string; set: (v: string) => void }>({ value: '', set: () => {} })
function Tabs({ value, defaultValue = '', onValueChange, className, ...p }: Props) {
  const [own, setOwn] = React.useState(String(defaultValue))
  const cur = value === undefined ? own : String(value)
  return h(TabsCtx.Provider, { value: { value: cur, set: (v) => (setOwn(v), (onValueChange as ((v: string) => void) | undefined)?.(v)) } }, h('div', { 'data-slot': 'tabs', className: cn('flex flex-col gap-2', className), ...p }))
}
const TabsList = mk('div', 'inline-flex h-9 w-fit items-center justify-center rounded-lg bg-muted p-[3px] text-muted-foreground', 'TabsList')
function TabsTrigger({ value, className, ...p }: Props) {
  const c = React.useContext(TabsCtx)
  const on = c.value === value
  return h('button', { type: 'button', role: 'tab', 'aria-selected': on, 'data-state': on ? 'active' : 'inactive', onClick: () => c.set(String(value)), className: cn('inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-sm font-medium', on && 'bg-background text-foreground shadow-sm', className), ...p })
}
function TabsContent({ value, className, ...p }: Props) {
  const c = React.useContext(TabsCtx)
  return c.value === value ? h('div', { role: 'tabpanel', 'data-slot': 'tabs-content', className: cn('flex-1 outline-none', className), ...p }) : null
}

// Avatar: 그림이 없거나 못 불러오면 이니셜(Fallback)을 보인다
const AvatarCtx = React.createContext<{ failed: boolean; setFailed: (v: boolean) => void }>({ failed: false, setFailed: () => {} })
function Avatar({ className, ...p }: Props) {
  const [failed, setFailed] = React.useState(true)
  return h(AvatarCtx.Provider, { value: { failed, setFailed } }, h('span', { 'data-slot': 'avatar', className: cn('relative flex size-8 shrink-0 overflow-hidden rounded-full', className), ...p }))
}
function AvatarImage({ className, ...p }: Props) {
  const c = React.useContext(AvatarCtx)
  return h('img', { className: cn('aspect-square size-full', className, c.failed && 'hidden'), onLoad: () => c.setFailed(false), onError: () => c.setFailed(true), alt: '', ...p })
}
function AvatarFallback({ className, ...p }: Props) {
  const c = React.useContext(AvatarCtx)
  return c.failed ? h('span', { className: cn('flex size-full items-center justify-center rounded-full bg-muted text-xs', className), ...p }) : null
}

const mod = (o: Record<string, unknown>) => ({ __esModule: true, ...o })

/** require(이름) 이 돌려주는 모듈. 이름은 src/preview/allow.ts 의 목록과 같다 */
export const shimModules: Record<string, unknown> = {
  'lucide-react': lucide,
  clsx: mod({ clsx, default: clsx }),
  'tailwind-merge': mod({ twMerge, twJoin: clsx, default: twMerge }),
  '@/lib/utils': mod({ cn }),
  '@/components/ui/button': mod({ Button, buttonVariants }),
  '@/components/ui/badge': mod({ Badge, badgeVariants }),
  '@/components/ui/input': mod({ Input }),
  '@/components/ui/textarea': mod({ Textarea }),
  '@/components/ui/label': mod({ Label }),
  '@/components/ui/separator': mod({ Separator }),
  '@/components/ui/card': mod({ Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter }),
  '@/components/ui/switch': mod({ Switch }),
  '@/components/ui/checkbox': mod({ Checkbox }),
  '@/components/ui/tabs': mod({ Tabs, TabsList, TabsTrigger, TabsContent }),
  '@/components/ui/avatar': mod({ Avatar, AvatarImage, AvatarFallback }),
}
