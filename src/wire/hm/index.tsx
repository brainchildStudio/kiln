import type { ReactNode } from 'react'
import type { WireScreen } from '../registry'
import './hm.css'

export const HM_STATES = [
  { key: 'first', label: 'F1-1 처음 (작업 0, 예시 카드가 가장 큼)' },
  { key: 'works', label: 'F10-1 작업 있음 (예시는 작은 줄)' },
  { key: 'menu', label: 'F10-3 카드 더보기' },
  { key: 'im-empty', label: 'F2-2 가져오기 시트 빈 칸' },
  { key: 'im-react', label: 'F2-2·3 가져오기 React 감지' },
  { key: 'im-html', label: 'F2-2 가져오기 HTML 감지' },
  { key: 'del', label: 'F10-4 삭제 확인 시트' },
  { key: 'full', label: 'IA 4절 저장 공간 부족' },
]

type Stage = '가져오기' | '다듬기' | '굽기'
export interface Work {
  name: string
  score: number
  stage: Stage
  when: string
  kind: 'xfer' | 'form' | 'list' | 'detail' | 'html'
}

const WORKS: Work[] = [
  { name: '송금 확인 화면 (예시 복사)', score: 86, stage: '다듬기', when: '12분 전', kind: 'xfer' },
  { name: '로그인', score: 100, stage: '굽기', when: '3시간 전', kind: 'form' },
  { name: '상품 상세', score: 61, stage: '다듬기', when: '어제', kind: 'detail' },
  { name: '알림 목록', score: 47, stage: '가져오기', when: '12월 1일', kind: 'list' },
  { name: '요금제 안내 (HTML)', score: 72, stage: '다듬기', when: '11월 29일', kind: 'html' },
]

export function Mini({ kind }: { kind: Work['kind'] }) {
  switch (kind) {
    case 'form':
      return (
        <div className="mini">
          <i className="big" />
          <i />
          <i />
          <i className="acc" />
        </div>
      )
    case 'list':
      return (
        <div className="mini">
          <i className="m" />
          <i className="s" />
          <i className="m" />
          <i className="s" />
          <i className="m" />
        </div>
      )
    case 'detail':
      return (
        <div className="mini">
          <i style={{ height: 34, background: 'var(--line)' }} />
          <i className="big" />
          <i className="s" />
          <i className="btn" />
        </div>
      )
    case 'html':
      return (
        <div className="mini html">
          <i className="m" />
          <i style={{ height: 18 }} />
          <i className="m" />
          <i className="acc" />
        </div>
      )
    default:
      return (
        <div className="mini">
          <i className="s" />
          <i className="big" />
          <i />
          <i className="acc" />
        </div>
      )
  }
}

export function Xfer() {
  return (
    <div className="xfer">
      <div className="box">
        <p className="k">받는 분</p>
        <p className="v">이서아 · 새온은행 1002-***-4821</p>
        <p className="k">보낼 금액</p>
        <p className="amt">500,000원</p>
        <p className="fee">수수료 0원 · 오늘 안에 도착해요</p>
      </div>
      <div className="in" />
      <div className="bt">
        <i />
        <i />
      </div>
      <p className="note">송금 후에는 취소할 수 없습니다.</p>
      <span className="pin" style={{ left: 4, top: 2 }}>1</span>
      <span className="pin" style={{ right: 4, top: 38 }}>2</span>
      <span className="pin" style={{ left: 4, top: 74 }}>3</span>
      <span className="pin" style={{ right: 4, bottom: 36 }}>4</span>
      <span className="pin" style={{ right: 8, bottom: 6 }}>5</span>
    </div>
  )
}

function Bar() {
  return (
    <header className="hm-bar">
      <div className="hm-mark">
        <i aria-hidden />
        Kiln
      </div>
      <a href="/wire/st" className="hm-btn ghost" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>
        설정
      </a>
    </header>
  )
}

function Card({ w, menu, on }: { w: Work; menu?: boolean; on?: boolean }) {
  return (
    <li className={`hm-card${on ? ' on' : ''}`}>
      <div className="hm-thumb">
        <Mini kind={w.kind} />
      </div>
      <div className="hm-card-info">
        <strong>{w.name}</strong>
        <button type="button" className={`hm-more${menu ? ' on' : ''}`} aria-label={`${w.name} 더보기`} aria-haspopup="menu" aria-expanded={!!menu}>
          <span />
        </button>
        <div className="hm-meta">
          <span className={`score${w.score === 100 ? ' zero' : ''}`}>{w.score}점</span>
          <span>{w.stage}</span>
          <span>{w.when}</span>
        </div>
      </div>
      {menu && (
        <div className="hm-menu" role="menu">
          <button type="button" role="menuitem">이름 바꾸기</button>
          <button type="button" role="menuitem">복제</button>
          <hr />
          <button type="button" role="menuitem" className="del">삭제</button>
        </div>
      )}
    </li>
  )
}

function Hero() {
  return (
    <section className="hm-hero" aria-label="예시 작업">
      <div className="hm-hero-view">
        <Xfer />
      </div>
      <div className="hm-hero-body">
        <span className="hm-tag">예시</span>
        <h2>송금 확인 화면</h2>
        <p>규칙을 일부러 어긴 화면이에요. 키 없이도 가져오기부터 굽기까지 끝까지 해 볼 수 있어요.</p>
        <div className="hm-facts">
          <span>
            위반 <b>42</b>
          </span>
          <span>React + Tailwind</span>
        </div>
        <button type="button" className="hm-btn primary">예시로 해 보기</button>
        <ol className="hm-steps">
          <li>
            <b>가져오기</b>
            <span>AI 가 만든 코드를 붙여 넣으면 바로 점수가 나와요.</span>
          </li>
          <li>
            <b>다듬기</b>
            <span>안전한 것은 자동으로 고치고, 나머지는 AI 나 직접 고쳐요.</span>
          </li>
          <li>
            <b>굽기</b>
            <span>위반이 없으면 코드, 토큰, 보고서를 묶어 내려받아요.</span>
          </li>
        </ol>
      </div>
    </section>
  )
}

function ExampleRow() {
  return (
    <section className="hm-row" aria-label="예시 작업">
      <div className="hm-thumb">
        <Mini kind="xfer" />
      </div>
      <span className="hm-tag">예시</span>
      <strong>송금 확인 화면</strong>
      <span className="sub">
        위반 <b>42</b>
      </span>
      <button type="button" className="hm-btn">예시로 해 보기</button>
    </section>
  )
}

const CODE_REACT = [
  'export function Transfer() {',
  '  return (',
  '    <div className="bg-[#f4f4f4] p-[13px] w-[340px]">',
  '      <h1 className="text-[15px] font-semibold">송금 확인</h1>',
  '      <p className="text-[13px] text-[#999999]">받는 분</p>',
  '      <div className="text-[30px] font-bold">500,000원</div>',
  '      <input placeholder="받는 분께 남길 메모" />',
  '      <button className="h-9 bg-[#2b6cff] text-[#8fb2ff]">',
  '        송금하기',
  '      </button>',
  '    </div>',
  '  )',
  '}',
]
const CODE_HTML = [
  '<!doctype html>',
  '<html lang="ko">',
  '  <style>',
  '    .plan { padding: 13px; background: #f4f4f4; }',
  '    .price { font-size: 30px; color: #111; }',
  '  </style>',
  '<body>',
  '  <h1>요금제 안내</h1>',
  '  <div class="plan"><p class="price">9,900원</p></div>',
  '  <button style="height:32px">시작하기</button>',
  '</body>',
  '</html>',
]

function Detect({ kind }: { kind: 'none' | 'react' | 'html' }) {
  return (
    <div className="hm-detect">
      <span className={`hm-seg${kind === 'none' ? ' off' : ''}`} role="radiogroup" aria-label="코드 종류">
        <span className={kind === 'react' ? 'on' : ''} role="radio" aria-checked={kind === 'react'}>
          React + Tailwind
        </span>
        <span className={kind === 'html' ? 'on' : ''} role="radio" aria-checked={kind === 'html'}>
          HTML
        </span>
      </span>
      {kind === 'none' ? (
        <span>붙여 넣으면 자동으로 감지해요.</span>
      ) : (
        <span>
          <em>자동 감지</em> · 틀리면 눌러서 바꿀 수 있어요.
        </span>
      )}
    </div>
  )
}

function SheetIm({ kind }: { kind: 'none' | 'react' | 'html' }) {
  const lines = kind === 'react' ? CODE_REACT : kind === 'html' ? CODE_HTML : []
  const title = kind === 'react' ? '송금 확인' : kind === 'html' ? '요금제 안내' : ''
  return (
    <div className="hm-veil">
      <section className="hm-sheet" role="dialog" aria-modal="true" aria-label="가져오기">
        <header>
          <h2>가져오기</h2>
          <button type="button" className="hm-x" aria-label="닫기">×</button>
        </header>
        <div className="hm-sheet-body">
          <div>
            <div className="hm-lab">
              코드
              <small>{lines.length ? `${lines.length}줄` : 'React + Tailwind 또는 HTML'}</small>
            </div>
            {lines.length ? (
              <div className="hm-paste">
                <pre>
                  {lines.map((l, i) => (
                    <span key={i} data-n={i + 1}>
                      {l}
                    </span>
                  ))}
                </pre>
              </div>
            ) : (
              <div className="hm-paste empty">
                <div>
                  <b>AI 가 만든 코드를 붙여 넣기</b>
                  v0, Lovable, Stitch, Claude 어느 쪽이든 괜찮아요.
                </div>
              </div>
            )}
          </div>
          <Detect kind={kind} />
          <div className="hm-two">
            <div>
              <div className="hm-lab">파일</div>
              <div className="hm-file">
                <button type="button" className="hm-btn">파일 올리기</button>
                <small>.tsx .jsx .html 하나</small>
              </div>
            </div>
            <div>
              <div className="hm-lab">이름</div>
              <div className="hm-field">{title ? `비우면 「${title}」으로 정해져요` : '비우면 첫 제목에서 정해져요'}</div>
            </div>
          </div>
        </div>
        <footer>
          <button type="button" className="hm-btn">취소</button>
          <button type="button" className="hm-btn primary" disabled={!lines.length}>가져오기</button>
        </footer>
      </section>
    </div>
  )
}

function SheetDel() {
  return (
    <div className="hm-veil">
      <section className="hm-sheet sm" role="alertdialog" aria-modal="true" aria-label="작업 삭제">
        <header>
          <h2>작업 삭제</h2>
          <button type="button" className="hm-x" aria-label="닫기">×</button>
        </header>
        <div className="hm-sheet-body">
          <p className="msg">
            <b>상품 상세</b> 작업을 삭제해요.
            <br />
            이 기기에서 지워지고 되살릴 수 없어요.
          </p>
        </div>
        <footer>
          <button type="button" className="hm-btn">취소</button>
          <button type="button" className="hm-btn danger">삭제</button>
        </footer>
      </section>
    </div>
  )
}

function Page({ state }: { state: string }) {
  const first = state === 'first' || state === 'im-empty' || state === 'im-react' || state === 'im-html'
  const full = state === 'full'
  const under: ReactNode = first ? (
    <Hero />
  ) : (
    <>
      <ExampleRow />
      <div className="hm-head">
        <h1>
          최근 작업<span>{WORKS.length}</span>
        </h1>
      </div>
      <ul className="hm-grid">
        {WORKS.map((w, i) => (
          <Card key={w.name} w={w} menu={state === 'menu' && i === 2} on={(state === 'menu' && i === 2) || (state === 'del' && i === 2)} />
        ))}
      </ul>
    </>
  )
  return (
    <div className="hm">
      <Bar />
      <main className="hm-main">
        <div className="hm-head">
          <h1>{first ? '시작하기' : '작업'}</h1>
          <button type="button" className="hm-btn primary" disabled={full}>새 작업</button>
        </div>
        {full && (
          <div className="hm-notice" role="alert">
            <b>저장 공간 부족</b>
            <span>이 기기의 저장 공간이 가득 차서 새 작업을 저장할 수 없어요. 작업을 지우거나 내보내 주세요.</span>
            <button type="button" className="hm-btn">모든 작업 내보내기</button>
            <a href="/wire/st" className="hm-btn" style={{ textDecoration: 'none', display: 'grid', placeItems: 'center' }}>
              설정
            </a>
          </div>
        )}
        {under}
      </main>
      <footer className="hm-foot">작업은 이 기기에만 저장돼요</footer>
      {state === 'im-empty' && <SheetIm kind="none" />}
      {state === 'im-react' && <SheetIm kind="react" />}
      {state === 'im-html' && <SheetIm kind="html" />}
      {state === 'del' && <SheetDel />}
    </div>
  )
}

// del 상태는 작업 있음 위에 뜬다. first 판정에서 빠져 있어 그대로 격자를 그린다.
export const screen: WireScreen = { id: 'hm', title: 'HM 홈', states: HM_STATES, Page }
