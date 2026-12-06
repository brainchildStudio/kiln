// 브랜드 잠금: 3D 감김 마크 + 워드마크(Chillax 비례를 참고해 새로 그린 글자, 시안 .omc/samples/brand-v6/wordmark-final-dark.svg)
// 비율: 마크 높이 = 대문자 높이 x 1.57, 간격 = x 0.57, 글자 밑선은 마크 밑변에서 x 0.11 위
const WM =
  'M0 0H17V100H0ZM47.25 0H68L8.5 84.95V55.32ZM8.5 37.77L72 100H47.71L8.5 61.57ZM81 30H98V100H81ZM81 1.1H98V18.1H81ZM118 -6H135V100H118ZM155 100V61A31 31 0 0 1 217 61V100H200V61A14 14 0 0 0 172 61V100Z'

export function BrandLogo() {
  return (
    <span className="k-logo">
      <img
        className="k-logo-mark"
        src="/brand/kiln-mark-44.png"
        srcSet="/brand/kiln-mark-44.png 2x, /brand/kiln-mark-66.png 3x"
        width={17}
        height={17}
        alt=""
      />
      <svg className="k-logo-wm" viewBox="0 -6 217 106" role="img" aria-label="Kiln">
        <path fill="#e6d2ba" d={WM} />
      </svg>
    </span>
  )
}
