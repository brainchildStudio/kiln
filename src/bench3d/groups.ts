// 3D 작업대에서 한 묶음으로 쌓을 연속 값.
const GROUPABLE = new Set(["rotation", "distance", "fov", "pan", "background", "shadow"]);

/** 변경 조각의 묶음 이름. 연속으로 바뀌는 값만 묶고, 나머지(선택, 프리셋 버튼 등)는 매번 한 단계. */
export function groupKeyOf(patch: object): string | null {
  const keys = Object.keys(patch);
  return keys.length > 0 && keys.every((k) => GROUPABLE.has(k)) ? keys.sort().join(",") : null;
}
