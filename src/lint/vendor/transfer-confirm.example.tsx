// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// 일부러 규칙을 어긴 송금 확인 화면이에요. ds-lint 시연용이라 고치지 않아요.
// 호스트 태그만 써서 화면의 요소 순서가 JSX 순서와 같게 둬요 (하네스 탭이 핀을 붙일 때 써요).
export function TransferConfirmBefore() {
  return (
    <div style={{ background: "#f4f4f4", padding: "13px", width: 340, color: "#222222" }}>
      <div style={{ background: "#ffffff", borderRadius: 14, padding: 18 }}>
        <p style={{ fontSize: 13, color: "#999999", margin: 0 }}>받는 분</p>
        <p style={{ fontSize: 15, fontWeight: 600, margin: "5px 0 14px" }}>이서아 · 새온은행 1002-***-4821</p>
        <p style={{ fontSize: 13, color: "#999999", margin: 0 }}>보낼 금액</p>
        <div style={{ fontSize: 30, fontWeight: 700, color: "#111111" }}>{(500000).toLocaleString("ko-KR")}원</div>
        <p style={{ fontSize: 11, color: "#bbbbbb", background: "#ffffff", margin: "6px 0 0" }}>수수료 0원 · 오늘 안에 도착해요</p>
      </div>
      <input placeholder="받는 분께 남길 메모" style={{ display: "block", width: "100%", height: 44, margin: "10px 0", padding: "0 13px", boxSizing: "border-box" }} />
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" className="h-9" style={{ flex: 1, background: "#eeeeee", border: 0, borderRadius: 10, fontSize: 14 }}>다음으로</button>
        <button type="button" className="h-8" style={{ flex: 2, background: "#2b6cff", color: "#8fb2ff", border: 0, borderRadius: 10, fontSize: 14, fontWeight: 600 }}>송금하기</button>
      </div>
      <button type="button" style={{ marginTop: 10, width: 44, height: 44 }}>
        <svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 3l10 10M13 3L3 13" stroke="#333333" strokeWidth="2" /></svg>
      </button>
      <p style={{ fontSize: 11, color: "#777777", margin: "10px 0 0" }}>송금 후에는 취소할 수 없습니다.</p>
    </div>
  );
}
