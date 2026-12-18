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
  quitNote: "그만두면 이번 판의 점수는 기록하지 않아요. 놓친 이음은 복습 목록에 남아요.",
  bestScore: "최고 점수",
  bestCombo: "최고 콤보",
  review: "복습할 이음",
  keysOpen: (n: number) => `열린 조 ${n} / 12`,
  learnNewKey: (k: string) => `${k}조가 열렸어요. 배우고 게임에 넣기`,
  muteHint: "소리가 안 나면 아이폰 옆의 무음 스위치를 확인해 주세요.",
  combo: "콤보",
  score: "점수",
  time: "남은 시간",
  correct: "정답",
  wrong: "아쉬워요",
  timeout: "시간 초과",
  accuracy: "제때 잡기 비율",
  wrongList: "놓친 이음",
  showAnswer: "이음 보고 듣기",
  newKeyOpened: (k: string) => `${k}조가 열렸어요`,
  goLearn: (k: string) => `${k}조 배우기`,
  needMore: (pct: number) => `제때 잡기 비율 ${pct}% 이상이면 다음 조가 열려요`,
  learnFirst: "새로 열린 조를 먼저 배우면 다음 조가 열려요",
  nextStep: "드롭2와 루트리스도 해 보고 싶어요",
  thanksTitle: "알려 주셔서 고마워요",
  thanksBody: "드롭2와 루트리스 보이싱은 다음 버전에서 준비하고 있어요. 관심을 보여 주신 분이 많을수록 더 빨리 만들게요.",
  welcomeBackTitle: "다시 오셨네요",
  welcomeBackBody: "어제 배운 모양을 손이 기억하는지 한 판으로 확인해 볼까요?",
  newBest: "새 기록",
  keysHint: "열린 조를 눌러 배우거나 다시 볼 수 있어요.",
  playExisting: "새 조를 배우기 전에도 이미 배운 조로 연습할 수 있어요.",
  recap: "다시 짚기 3단계",
  recapTitle: "손을 다시 짚는 연습",
  recapBody: "B♭조까지 배웠어요. 짧은 이동이 어려울 때 손을 다시 짚고 이어가는 방법을 연습해 볼까요?",
  skip: "건너뛰기",
  storageUnavailable: "저장할 수 없어요. 이번 방문에만 기록이 유지돼요.",
  sizeHint: "가로 560 × 세로 320 이상으로 화면을 넓혀 주세요.",
  allKeys: "12조를 모두 열었어요.",
  noMisses: "이번 판에서 놓친 코드가 없어요.",
  firstMiss: "첫 코드 놓침",
  shortest: "최단 이동",
  movement: "실제 / 최소 이동",
  beforeHand: "직전 유효 손",
  hintHand: "추천 손",
  attemptedHand: "놓쳤을 때 입력",

} as const;

export const INTRO_SLIDES = [
  {
    title: "쉘 보이싱이 뭐예요?",
    body: "코드의 뼈대가 되는 세 음, 곧 루트, 3음, 7음만 누르는 방법이에요. 재즈 피아노에서 왼손으로 가장 먼저 익히는 모양이에요.",
  },
  {
    title: "모양은 두 가지",
    body: "1-3-7은 아래부터 루트, 3음, 7음. 1-7-3은 아래부터 루트, 7음, 그 위의 3음이에요. 같은 코드도 두 모양으로 눌러요. 게임 화면에는 코드 이름만 나와요.",
  },
  {
    title: "이렇게 눌러요",
    body: "다음 코드가 보여도 손은 남아 있어요. 필요한 손가락만 옮겨 보세요. 마디 첫 박에 밴드와 함께 울려요.",
  },
] as const;

export const HOME_SCREEN_TIP =
  "기록은 이 폰의 브라우저에만 저장돼요. 아이폰은 사파리의 공유 버튼에서 \"홈 화면에 추가\", 안드로이드는 크롬 메뉴에서 \"홈 화면에 추가\"를 누르고 그 아이콘으로 열 수 있어요. iOS에서는 홈 화면 앱과 Safari의 기록이 다를 수 있고 보존 기간은 보장되지 않아요.";

/** 판정 이유와 이음 안내 문구. */
export const GRADE_TEXT = {
  first: (name:string)=>name+" 맞아요.",
  far: (name:string,cost:number,par:number)=>name+" 맞아요. 위 두 손가락이 "+cost+"칸 움직였어요. "+par+"칸이면 돼요.",
  smooth: "매끄러워요.",
  shortest: "여기서는 가장 짧은 길이에요.",
  count: (count:number)=>"손가락을 셋 놓아 주세요. (지금 "+count+"개)",
  stay: (name:string)=>"앞 코드의 손이 그대로 있어요. "+name+" 자리로 옮겨 보세요.",
  rootMissing: (root:string)=>root+" 건반을 루트로 놓아 주세요.",
  rootNotLow: (root:string)=>root+" 건반이 맨 아래에 있어야 해요.",
  fifth: (note:string)=>note+" 건반은 5음이에요. 쉘에서는 5음을 빼요.",
  rootAgain: (note:string)=>"루트 "+note+" 건반은 맨 아래 하나만 놓아요.",
  other: (note:string,distance:number)=>note+" 건반은 3음이나 7음이 아니에요. "+distance+"칸 옮겨 보세요.",
  duplicate: (note:string,role:string,distance:number)=>note+" 건반의 역할이 겹쳐요. 빠진 "+role+"음까지 "+distance+"칸이에요.",
  wide: "음은 맞아요. 1-3-7 또는 1-7-3으로 가까이 놓아 보세요.",
} as const;

export const FINGER_TEXT = {
  fourth: "손가락은 셋까지 놓을 수 있어요. 놓인 손가락을 옮겨 보세요.",
  occupied: "이미 놓인 건반이에요.",
  range: "건반 범위 밖이에요.",
  locked: "현재는 손가락을 옮길 수 없어요.",
  keyboard: "피아노 건반",
} as const;

export const LEARN_TEXT = {
  locked: "바른 자리로 옮겨 두었어요. 확정을 눌러 주세요.",
  correctLocked: "확정을 눌러 다음 단계로 이동하세요.",
  moveC: "다음 연습을 위해 D4·F4·C5 자리로 옮겼어요.",
  moveI: (name: string) => `같은 ${name}의 다른 모양으로 옮겼어요.`,
  returnDm7: "원래 Dm7 자리로 돌아왔어요. 다른 모양으로 다시 짚어 보세요.",
  revoiced: "같은 Dm7의 다른 자리로 다시 짚었어요.",
  shellSuccess: (chord: string) => `잘했어요. ${chord} 쉘 보이싱이에요.`,
  revoiceError: "같은 자리예요. Dm7의 다른 모양으로 다시 짚어 보세요.",
  shellPrompt: "루트·3음·7음으로 쉘 보이싱을 만들어 보세요.",
  revoicePrompt: "같은 코드의 다른 자리로 다시 짚어 보세요.",
  parPrompt: "앞 손에서 위 두 음을 가장 적게 옮겨 보세요.",
  recap: "다시 짚기",
  confirm: "확정",
  listen: "듣기",
  done: "배우기 마치기",
  next: "다음 단계",
  from: "앞 손",
  handCount: (n: number) => `손가락 ${n}/3`,
  role: (name: string, role: string) => `${name} (${role}음)`,
  progress: (n: number, mark: string) => `${n}단계: ${mark === "●" ? "첫 정답" : mark === "◐" ? "재시도 후 정답" : "미완료"}`,
  keyboardHelp: "N 새 손 · 1/2/3 선택 · 방향키 이동 · Delete 해제 · Enter 확정 · L 듣기",
} as const;

export const GAME_T = {
  ready: "첫 코드를 세 손가락으로 잡아 보세요.",
  countdown: "넷을 세고 밴드와 함께 연주해요.",
  next: "다음 코드를 미리 준비하세요.",
  hold: "잡은 손을 유지해요. 다음 코드에 맞는 손을 준비해 보세요.",
  waiting: "놓쳤어요. 고리를 참고해 다음 마디 첫 박을 잡아 보세요.",
  open: "첫 박에 세 음을 잡아요.",
  late: "다시 잡았어요. 이 마디부터 연주를 이어가요.",
  preparing: "소리를 준비하고 있어요.",
  back: "직전", current: "현재", upcoming: "다음",
  bar: "마디", noKeys: "먼저 배운 조가 있어야 게임을 시작할 수 있어요.",
  voices: "지나온 3개 성부의 이동",
  shortened: "최단 이동",
  pauseNote: "계속하면 넷을 세고 멈춘 마디 처음에서 이어가요.",
  quitNote: "그만두면 점수는 저장하지 않으며, 이번 판에서 놓친 이음만 복습에 남겨요.",
} as const;
