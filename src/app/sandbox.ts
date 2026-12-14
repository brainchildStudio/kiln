// 가져온 코드가 도는 iframe 의 sandbox 값. allow-same-origin 을 넣으면 부모 origin 에 닿으므로 넣지 않는다(sandbox.test.tsx 가 지킴)
/** 코드 미리보기(Frame, Thumb): 스크립트만 허용 */
export const PREVIEW_SANDBOX = 'allow-scripts'
/** 스타일 샘플(Sb): 스크립트 없음 */
export const SAMPLE_SANDBOX = ''
