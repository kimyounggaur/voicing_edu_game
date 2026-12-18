# 보이싱 콤보

재즈 피아노 입문자를 위한 무료 ii–V–I 쉘 보이싱 연습 게임입니다. 목표 코드의 루트·3음·7음을 자유롭게 놓고 옮겨 마디 첫 박에 밴드와 함께 연주합니다. C3~E5(29건반), 12조, 두 손 모양(1-3-7 / 1-7-3), 3분 한 판을 제공합니다.

## 로컬 실행

Node 24 / npm 11 환경에서 확인했습니다. 기존 lockfile과 Next.js 정적 export 설정을 유지합니다.

```sh
npm ci
npm test
npm run lint
npm run build
./node_modules/.bin/tsc --noEmit
python3 -m http.server 4173 --bind 127.0.0.1 --directory out
```

브라우저에서 http://127.0.0.1:4173/ 을 여세요. 개발 모드는 `npm run dev`입니다.

## 조작

- 터치·마우스로 세 손가락을 배치하고 끌어 이동합니다. 놓여 있는 건반을 탭하면 손가락을 뺍니다.
- 키보드: N 빈 손가락 배치, 1~3 선택, ←/→ 반음, ↑/↓ 옥타브, Delete/Backspace 제거, L 수업 듣기, Enter 확정/게임 멈춤·계속.
- 게임은 첫 유효 손에서 넷을 센 뒤 시작합니다. 첫 박의 -100~+150ms 창에 맞는 손을 잡습니다. 제때 100점, 최단 이음 +50점, 콤보에 따라 배수와 코드 길이가 바뀝니다.
- 설정에서 소리, 건반 이름, 로컬 진도 삭제를 제어합니다. v1의 진도·최고 기록·설정은 보존하며 이음별 기록을 새로 쌓습니다.

## 검증과 공개 여부

`REMASTER_VERIFICATION.md`의 단계별 검증 기록 및 남은 실기기 항목을 참고하세요.
`node scripts/check-audio.mjs`는 별도 로컬 오디오 검증 페이지를 제공합니다. 제품 경로에는 포함하지 않습니다.

이 버전은 로그인·서버·외부 분석 전송이 없는 정적 앱입니다. 음원은 기존 Salamander Grand Piano V3 (Alexander Holm, CC BY 3.0), 발췌 MP3 11개를 그대로 사용하며 채널 선택·RMS 정규화를 런타임에 적용합니다. 해당 라이선스 전문은 `public/samples/LICENSE-Salamander-CC-BY-3.0.txt`에 포함되어 있습니다.
