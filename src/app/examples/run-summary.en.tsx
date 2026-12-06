// A deliberately rule-breaking dark run summary. Host tags only, so pins follow JSX order.
export function RunSummary() {
  return (
    <div style={{ background: "#050505", padding: "15px", width: 390, color: "#fafafa" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <p style={{ fontSize: 13, color: "#9d9d9d", margin: 0 }}>Sat, Dec 6 · Riverside loop</p>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={{ width: 32, height: 32, border: 0, background: "#121212", borderRadius: 16 }}><svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 1v8M3 5l4-4 4 4M2 10v3h10v-3" stroke="currentColor" strokeWidth="1.5" fill="none" /></svg></button>
          <button type="button" style={{ width: 32, height: 32, border: 0, background: "#121212", borderRadius: 16 }}><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" /></svg></button>
        </div>
      </div>
      <div style={{ fontSize: 54, fontWeight: 700, margin: "16px 0" }}>{(5.42).toFixed(2)}<span style={{ fontSize: 16, color: "#c6ff3d" }}> km</span></div>
      <div style={{ display: "flex", gap: 8, background: "#121212", borderRadius: "var(--radius-4)", padding: "var(--space-3)" }}>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 11, opacity: 0.6, margin: 0 }}>Time</p>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>31:24</div>
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 11, opacity: 0.6, margin: 0 }}>Pace</p>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>5:48</div>
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 11, opacity: 0.6, margin: 0 }}>Calories</p>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>312</div>
        </div>
      </div>
      <p style={{ fontSize: 14, margin: "24px 0 8px" }}>This week · 18.6 km</p>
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
        <span style={{ flex: 1, textAlign: "center" }}>M</span>
        <span style={{ flex: 1, textAlign: "center" }}>T</span>
        <span style={{ flex: 1, textAlign: "center" }}>W</span>
        <span style={{ flex: 1, textAlign: "center" }}>T</span>
        <span style={{ flex: 1, textAlign: "center" }}>F</span>
        <span style={{ flex: 1, textAlign: "center" }}>S</span>
        <span style={{ flex: 1, textAlign: "center" }}>S</span>
      </div>
      <p style={{ fontSize: 14, margin: "24px 0 8px" }}>Splits</p>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", fontSize: 15 }}><span>1 km</span><span>5:52</span></div>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", fontSize: 15 }}><span>2 km</span><span>5:47</span></div>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 16 }}><span>3 km</span><span>5:41</span></div>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 16 }}><span>4 km</span><span>5:49</span></div>
      <button type="button" style={{ marginTop: 16, width: "100%", height: 38, background: "var(--accent-400)", color: "#7d9a2e", border: 0, borderRadius: "var(--radius-4)", fontSize: 14, fontWeight: 600 }}>Save to log</button>
      <p style={{ fontSize: 12, color: "#9d9d9d", margin: "8px 0 0" }}>Runs sync to your weekly goal within a few minutes.</p>
    </div>
  );
}
