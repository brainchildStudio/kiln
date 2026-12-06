// 일부러 규칙을 어긴 다크 러닝 기록 요약 화면. 호스트 태그만 써서 핀이 JSX 순서를 따른다.
export function RunSummary() {
  return (
    <div style={{ background: "#050505", padding: "15px", width: 390, color: "#fafafa" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <p style={{ fontSize: 13, color: "#9d9d9d", margin: 0 }}>12월 6일 토 · 강변 순환 코스</p>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={{ width: 32, height: 32, border: 0, background: "#121212", borderRadius: 16 }}><svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 1v8M3 5l4-4 4 4M2 10v3h10v-3" stroke="currentColor" strokeWidth="1.5" fill="none" /></svg></button>
          <button type="button" style={{ width: 32, height: 32, border: 0, background: "#121212", borderRadius: 16 }}><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" /></svg></button>
        </div>
      </div>
      <div style={{ fontSize: 54, fontWeight: 700, margin: "16px 0" }}>{(5.42).toFixed(2)}<span style={{ fontSize: 16, color: "#c6ff3d" }}> km</span></div>
      <div style={{ display: "flex", gap: 8, background: "#121212", borderRadius: "var(--radius-4)", padding: "var(--space-3)" }}>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 11, opacity: 0.6, margin: 0 }}>시간</p>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>31:24</div>
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 11, opacity: 0.6, margin: 0 }}>페이스</p>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>5:48</div>
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 11, opacity: 0.6, margin: 0 }}>칼로리</p>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>312</div>
        </div>
      </div>
      <p style={{ fontSize: 14, margin: "24px 0 8px" }}>이번 주 · 18.6km</p>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 80 }}>
        <div style={{ flex: 1, height: 40, background: "var(--accent-600)", borderRadius: "var(--radius-2)" }} />
        <div style={{ flex: 1, height: 4, background: "#1f1f1f", borderRadius: 4 }} />
        <div style={{ flex: 1, height: 56, background: "var(--accent-400)", borderRadius: "var(--radius-2)" }} />
        <div style={{ flex: 1, height: 24, background: "var(--accent-600)", borderRadius: "var(--radius-2)" }} />
        <div style={{ flex: 1, height: 48, background: "var(--accent-400)", borderRadius: "var(--radius-2)" }} />
        <div style={{ flex: 1, height: 72, background: "var(--accent-400)", borderRadius: "var(--radius-2)" }} />
        <div style={{ flex: 1, height: 4, background: "#1f1f1f", borderRadius: 4 }} />
      </div>
      <div style={{ display: "flex", gap: 4, marginTop: 4, fontSize: 11 }}>
        <span style={{ flex: 1, textAlign: "center" }}>월</span>
        <span style={{ flex: 1, textAlign: "center" }}>화</span>
        <span style={{ flex: 1, textAlign: "center" }}>수</span>
        <span style={{ flex: 1, textAlign: "center" }}>목</span>
        <span style={{ flex: 1, textAlign: "center" }}>금</span>
        <span style={{ flex: 1, textAlign: "center" }}>토</span>
        <span style={{ flex: 1, textAlign: "center" }}>일</span>
      </div>
      <p style={{ fontSize: 14, margin: "24px 0 8px" }}>구간 기록</p>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", fontSize: 15 }}><span>1km</span><span>5:52</span></div>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", fontSize: 15 }}><span>2km</span><span>5:47</span></div>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 16 }}><span>3km</span><span>5:41</span></div>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 16 }}><span>4km</span><span>5:49</span></div>
      <button type="button" style={{ marginTop: 16, width: "100%", height: 38, background: "var(--accent-400)", color: "#7d9a2e", border: 0, borderRadius: "var(--radius-4)", fontSize: 14, fontWeight: 600 }}>저장하기</button>
      <p style={{ fontSize: 12, color: "#9d9d9d", margin: "8px 0 0" }}>기록은 몇 분 안에 주간 목표에 반영됩니다.</p>
    </div>
  );
}
