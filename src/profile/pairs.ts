// 색 짝. 프로젝트 프로필의 강조색은 미리 정한 짝에서만 고른다. 팀 스튜디오(d13e689)의 색 짝을 옮겼고, 맨 앞에 앱 기본(초록)을 더했다.
// accent 가 빈 글이면 앱에 들어 있는 기본 스타일 기준 그대로를 뜻한다.

export const COLOR_PAIRS = [
  { id: 'default', label: '기본', accent: '', secondary: '' },
  { id: 'red', label: '레드', accent: '#ff1715', secondary: '#ff7b54' },
  { id: 'orange', label: '오렌지', accent: '#ff6a00', secondary: '#ffc233' },
  { id: 'amber', label: '앰버', accent: '#f5b800', secondary: '#ff8a3d' },
  { id: 'green', label: '그린', accent: '#12a150', secondary: '#8ad65b' },
  { id: 'teal', label: '틸', accent: '#0d9488', secondary: '#5cc8d7' },
  { id: 'blue', label: '블루', accent: '#2563eb', secondary: '#38bdf8' },
  { id: 'violet', label: '바이올렛', accent: '#6d28d9', secondary: '#c084fc' },
  { id: 'ink', label: '잉크', accent: '#18181b', secondary: '#71717a' },
] as const

/** 강조색이 색 짝 중 하나면 그 짝(대소문자 무시). 아니면 undefined */
export const colorPairOf = (accent: string) => COLOR_PAIRS.find((c) => c.accent === accent.toLowerCase())
export const ACCENT_CHOICES: readonly string[] = COLOR_PAIRS.map((c) => c.accent)
