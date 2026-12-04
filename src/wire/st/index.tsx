import type { WireScreen } from '../registry'
import './st.css'

export const ST_STATES = [
  { key: 'none', label: 'F6-2 키 없음' },
  { key: 'checking', label: 'F6-3 확인 중' },
  { key: 'wrong', label: 'F6-3 키 틀림' },
  { key: 'ok', label: 'F6-3 키 됨' },
  { key: 'from-ai', label: 'F6-4 AI 탭에서 옴 (작업으로 돌아가기)' },
  { key: 'clear', label: 'F10-4 전체 지우기 확인 시트' },
]

type KeyState = 'none' | 'checking' | 'wrong' | 'ok'

function keyStateOf(state: string): KeyState {
  if (state === 'checking' || state === 'wrong') return state
  if (state === 'ok' || state === 'from-ai' || state === 'clear') return 'ok'
  return 'none'
}

function KeyRow({ name, hint, ks, value }: { name: string; hint: string; ks: KeyState; value: string }) {
  const saved = ks !== 'none'
  const id = `key-${name}`
  const stat =
    ks === 'ok'
      ? { c: 'ok', t: '연결됨' }
      : ks === 'checking'
        ? { c: 'busy', t: '연결 확인 중' }
        : ks === 'wrong'
          ? { c: 'bad', t: '키가 맞지 않아요. 다시 확인해 주세요.' }
          : { c: '', t: '키 없음' }
  return (
    <div className="st-key">
      <label htmlFor={id}>{name}</label>
      <input
        id={id}
        className={`st-input${ks === 'wrong' ? ' err' : saved ? ' saved' : ''}`}
        type="text"
        readOnly
        value={saved ? value : ''}
        placeholder={hint}
        aria-invalid={ks === 'wrong'}
        autoComplete="off"
      />
      <div className="st-acts">
        <button type="button" className="st-btn" disabled={saved}>넣기</button>
        <button type="button" className="st-btn" disabled={!saved}>지우기</button>
        <button type="button" className="st-btn" disabled={!saved || ks === 'checking'}>연결 확인</button>
      </div>
      <div className={`st-stat ${stat.c}`} role="status">
        <span className="dot" aria-hidden />
        {stat.t}
      </div>
    </div>
  )
}

const RAMP = ['#f3f1ff', '#dcd6ff', '#b9acff', '#9382f5', '#7357e6', '#5a3fc9', '#432f9b', '#2e2170']

function Page({ state }: { state: string }) {
  const ks = keyStateOf(state)
  const fromAi = state === 'from-ai'
  // 키가 둘 다 있는 상태는 그리지 않는다. 첫 칸만 상태를 따르고 둘째는 없음
  return (
    <div className="st">
      <header className="st-bar">
        <div className="st-bar-l">
          <a href="/wire/hm">
            <i aria-hidden />
            Kiln
          </a>
          <span className="sep">/</span>
          <span className="cur">설정</span>
        </div>
        {fromAi && <button type="button" className="st-btn primary">작업으로 돌아가기</button>}
      </header>
      <div className="st-wrap">
        <nav className="st-nav" aria-label="설정 구역">
          <h1>설정</h1>
          <a href="#keys" className="on">키</a>
          <a href="#tokens">기준 토큰</a>
          <a href="#storage">저장</a>
        </nav>
        <div className="st-body">
          {fromAi && (
            <div className="st-hint" role="note">
              <b>AI 탭에서 왔어요.</b>
              키를 넣고 연결을 확인하면 작업으로 돌아가 AI 레인을 쓸 수 있어요.
            </div>
          )}
          <section className={`st-sec${fromAi ? ' focus' : ''}`} id="keys" aria-labelledby="h-keys">
            <header>
              <h2 id="h-keys">키</h2>
              <span>AI 레인에 쓰는 내 키</span>
            </header>
            <KeyRow name="Anthropic" hint="sk-ant-..." ks={ks} value="sk-ant-••••••••••••a3f9" />
            <KeyRow name="OpenAI" hint="sk-..." ks="none" value="" />
            <p className="st-note">키는 이 브라우저에만 저장돼요. 킬른 서버로 보내지 않아요.</p>
          </section>

          <section className="st-sec" id="tokens" aria-labelledby="h-tok">
            <header>
              <h2 id="h-tok">기준 토큰</h2>
              <span>모든 작업에 같은 기준을 써요</span>
            </header>
            <div className="st-pad">
              <div className="st-tok-top">
                <span className="st-radio">
                  <i aria-hidden />
                  하네스 기본
                </span>
                <span className="sp" />
                <button type="button" className="st-btn">다이얼 JSON 가져오기</button>
              </div>
              <div className="st-ramp" aria-label="브랜드 색 램프 미리보기">
                {RAMP.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </div>
              <div className="st-prev">
                <dl>
                  <div>
                    <dt>색상각</dt>
                    <dd>
                      <span className="st-sw" style={{ background: '#7357e6' }} />
                      262
                    </dd>
                  </div>
                  <div>
                    <dt>중성색</dt>
                    <dd>cool</dd>
                  </div>
                  <div>
                    <dt>바탕</dt>
                    <dd>tint</dd>
                  </div>
                  <div>
                    <dt>글꼴</dt>
                    <dd>Pretendard</dd>
                  </div>
                  <div>
                    <dt>등락색</dt>
                    <dd>kr</dd>
                  </div>
                </dl>
                <dl>
                  <div>
                    <dt>모서리</dt>
                    <dd>12</dd>
                  </div>
                  <div>
                    <dt>크기</dt>
                    <dd>100%</dd>
                  </div>
                  <div>
                    <dt>밀도</dt>
                    <dd>regular</dd>
                  </div>
                  <div>
                    <dt>움직임</dt>
                    <dd>calm</dd>
                  </div>
                  <div>
                    <dt>테마</dt>
                    <dd>light</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          <section className="st-sec" id="storage" aria-labelledby="h-store">
            <header>
              <h2 id="h-store">저장</h2>
              <span>이 기기에만 있어요</span>
            </header>
            <div className="st-pad st-store">
              <div className="st-fig">
                <small>작업 수</small>
                <b>5개</b>
              </div>
              <div className="st-fig">
                <small>쓴 용량</small>
                <b>1.8MB</b>
              </div>
              <div className="st-bar2" aria-hidden>
                <i style={{ width: '9%' }} />
              </div>
            </div>
            <div className="st-store-acts">
              <button type="button" className="st-btn">모든 작업 내보내기(JSON)</button>
              <span className="sp" />
              <button type="button" className="st-btn danger-line">전체 지우기</button>
            </div>
          </section>

          <div className="st-app">
            <span className="tag">앱</span>
            <span className="t">로컬 Claude Code · Codex 를 쓰려면 앱</span>
            <button type="button" className="st-btn">앱에서 열기</button>
          </div>
        </div>
      </div>
      <footer className="st-foot">작업은 이 기기에만 저장돼요</footer>
      {state === 'clear' && (
        <div className="st-veil">
          <section className="st-sheet" role="alertdialog" aria-modal="true" aria-label="전체 지우기">
            <header>
              <h2>전체 지우기</h2>
              <button type="button" className="st-x" aria-label="닫기">×</button>
            </header>
            <div className="st-sheet-body">
              <p>
                <b>작업 5개</b>를 모두 지워요.
                <br />
                이 기기에서 지워지고 되살릴 수 없어요.
              </p>
              <ul>
                <li>
                  <span>송금 확인 화면 (예시 복사)</span>
                  <span>86점</span>
                </li>
                <li>
                  <span>로그인</span>
                  <span>100점</span>
                </li>
                <li>
                  <span>그 밖의 작업 3개</span>
                  <span />
                </li>
              </ul>
            </div>
            <footer>
              <button type="button" className="st-btn">먼저 내보내기</button>
              <button type="button" className="st-btn">취소</button>
              <button type="button" className="st-btn danger">전체 지우기</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}

export const screen: WireScreen = { id: 'st', title: 'ST 설정', states: ST_STATES, Page }
