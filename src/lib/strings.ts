/** 화면 문구를 한곳에 모음 (설계서 14장). 나중에 다른 언어를 더하기 쉽게. */
export const APP_NAME = "보이싱 콤보"; // 임시 이름 (정하실 것 3번)

export const T = {
  appName: APP_NAME,
  loading: "불러오는 중",
  rotateHint: "폰을 옆으로 돌려 쥐어 주세요",
  start: "시작",
  learn: "배우기",
  settings: "설정",
  home: "홈으로",
  oneMore: "한 판 더",
  pause: "일시정지",
  resume: "계속하기",
  quit: "그만두기",
  quitNote: "그만두면 이번 판의 점수는 기록하지 않아요. 틀린 보이싱은 복습 목록에 남아요.",
  bestScore: "최고 점수",
  bestCombo: "최고 콤보",
  review: "복습할 보이싱",
  keysOpen: (n: number) => `열린 조 ${n} / 12`,
  learnNewKey: (k: string) => `${k}조가 열렸어요. 배우고 게임에 넣기`,
  muteHint: "소리가 안 나면 아이폰 옆의 무음 스위치를 확인해 주세요.",
  combo: "콤보",
  score: "점수",
  time: "남은 시간",
  correct: "정답",
  wrong: "아쉬워요",
  timeout: "시간 초과",
  accuracy: "정답률",
  wrongList: "틀린 코드",
  showAnswer: "정답 보고 듣기",
  newKeyOpened: (k: string) => `${k}조가 열렸어요`,
  goLearn: (k: string) => `${k}조 배우기`,
  needMore: (pct: number) => `정답률 ${pct}% 이상이면 다음 조가 열려요`,
  learnFirst: "새로 열린 조를 먼저 배우면 다음 조가 열려요",
  nextStep: "드롭2와 루트리스도 해 보고 싶어요",
  thanksTitle: "알려 주셔서 고마워요",
  thanksBody: "드롭2와 루트리스 보이싱은 다음 버전에서 준비하고 있어요. 관심을 보여 주신 분이 많을수록 더 빨리 만들게요.",
  welcomeBackTitle: "다시 오셨네요",
  welcomeBackBody: "어제 배운 모양을 손이 기억하는지 한 판으로 확인해 볼까요?",
  newBest: "새 기록",
} as const;

export const INTRO_SLIDES = [
  {
    title: "쉘 보이싱이 뭐예요?",
    body: "코드의 뼈대가 되는 세 음, 곧 루트, 3음, 7음만 누르는 방법이에요. 재즈 피아노에서 왼손으로 가장 먼저 익히는 모양이에요.",
  },
  {
    title: "모양은 두 가지",
    body: "1-3-7은 아래부터 루트, 3음, 7음. 1-7-3은 아래부터 루트, 7음, 그 위의 3음이에요. 같은 코드도 두 모양으로 눌러요.",
  },
  {
    title: "이렇게 눌러요",
    body: "코드 이름과 모양이 뜨면 건반 세 개를 누르세요. 한 음씩 눌러도, 한꺼번에 눌러도 돼요. 잘못 누른 건반은 다시 누르면 꺼져요. 옥타브는 상관없어요.",
  },
] as const;

export const HOME_SCREEN_TIP =
  "기록은 이 폰의 브라우저에만 저장돼요. 아이폰은 사파리의 공유 버튼에서 \"홈 화면에 추가\", 안드로이드는 크롬 메뉴에서 \"홈 화면에 추가\"를 누르고 그 아이콘으로 열면 기록이 더 오래 남아요. 진도를 쌓기 전에 해 두시면 좋아요.";
