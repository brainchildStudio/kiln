// 코드 판의 파일 이름. 검사 엔진 없이 쓸 수 있게 analyze 와 따로 둔다
export const fileOf = (lang: 'react' | 'html') => (lang === 'react' ? 'work.tsx' : 'work.html')
