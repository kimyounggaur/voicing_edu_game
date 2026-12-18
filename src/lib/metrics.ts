/**
 * 반응 측정 (설계서 13장): 어느 화면이 몇 번 열렸는지만 셈.
 * 통계 도구는 공개 전에 정하실 것 1번이라 아직 연결하지 않았습니다.
 * 도구를 정하면 이 함수 안에서 화면 이름만 보냅니다. 누구인지 알 수 있는 값은 보내지 않습니다.
 */
export type TrackedScreen = "intro" | "game" | "result" | "welcome-back" | "next-step-thanks";

export function trackScreen(screen: TrackedScreen): void {
  if (process.env.NODE_ENV !== "production") console.debug("[화면 조회]", screen);
}
