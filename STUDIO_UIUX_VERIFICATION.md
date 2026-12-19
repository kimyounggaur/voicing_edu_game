# 이음이 보이는 재즈 연습실 · UI·UX v1.0 개발 및 검증 기록
2026-12-19 · 기준 설계서: Voicing_Combo_UIUX_Design_KO_v1.0.md

## 기준 및 범위
- GitHub main 기준: 0144518b81eed0e8d6f933ca42673ea0854e344e
- 기준 트리: aa25367f5f48c2a42589d7ee60643b56690df9f8. Git 연결 인증서 오류로 GitHub 연결 API에서 79개 파일을 복원하고 개별 blob 해시 및 전체 Git 트리 해시를 원격 기준과 대조했다. 기능 변경은 이 정확한 트리 위에서 수행했다.
- 기존 music, grade, learn, round, clock, config, gameDriver, score, picker, stats, progress 모듈은 변경하지 않았다. 기존 11개 Salamander MP3와 라이선스를 보존했다. audio에는 준비 완료된 비교 재생 전용 경로만 추가했다.
- 기존 저장 키 voicing-game v2를 그대로 사용하고, 이어하기 및 별도 설정은 voicing-studio-ui-v1에만 쓴다.
- 자동 그래픽 경로에 Three.js 0.187.0과 해당 타입을 추가했다. 홈 외 실행 중 렌더 루프가 없으며 GLB 지연 로딩, 저사양·무가속·정지 설정의 포스터 경로를 지원한다. 3D 그래픽은 판정 및 입력 좌표와 연결하지 않는다.

## 단계별 결과
| 단계 | 구현 결과 | 범위와 검증 |
|---|---|---|
| 00 기준선 | main 트리와 음악 규칙 동결, 기준 기존 테스트 | 137개 PASS. 구버전 렌더링을 즉시 전환하는 내부 플래그는 만들지 않았고 Git 기준 트리를 복구 기준으로 사용 |
| 01 화면 | 재즈 스튜디오 컬러, LP 선반, 이어하기 우선 홈, 기록, 체험, 설정 | Home/Game 19개 화면 행렬 PASS |
| 02 건반 | 공용 29키, 입체 표면, 기본 및 선택 후 위치 탭, 삭제, 손가락 표시 분리 | 자동 입력·가상 회전 검증 PASS. 실기기 세 손가락 동시 드래그 미검증 |
| 03 해설 | 실제 판정 손 기반 voiceView·VoiceRibbon, 루트/유지/윗성부 거리, 첫 실패 후 해설과 수정 손 복귀 | 12조 기준 손·거리 및 공개 경계 단위 시험; 학습 19개 화면 행렬 PASS |
| 04 합주 | 기존 시계 상태 기반 4박, 미스, 정지, 재개, 미래 코드명 | 19개 행렬에서 가상 시계 G7 미스 및 손 유지; 실제 오디오 지연은 미측정 |
| 05 반복 학습 | 무채점 Dm7 체험, 도움 기록, v1 보조 키, 원본 오답/추천 A·B, 편집, 무힌트 재도전, 누적 새 연습 | 154 단위 시험, 학습 17 유효 + 2 경계, 복습 4 크기 및 3분 가상 라운드, 설정/이어하기/초기화 3 크기 PASS |
| 06 3D | Blender 13종 GLB·PNG·썸네일, 12조 재킷, 768 WebP, 제작 스크립트/목록 및 검증기 | A 6, B 5, C 2 모델 파일 PASS. 홈 턴테이블 GLB/포스터, 12조 LP, 롤북 밴드 이미지 연동. 기타 모델은 자산으로 보존, 개별 라이브 장면 전개/음악 동기 애니메이션 미탑재 |
| 07 교사/롤북 | 12조·2모양·3전환 공개 단계, 반복, 큰 글자/전체화면, 8장 롤북, 학습·결과 원래 손 복귀 | 19개 행렬 PASS. 기존 진행/설정/이어하기 값 불변 자동 검사 |
| 08 검증 | 정적 출력, TypeScript, lint, 자동 브라우저 검증, 복구 기록 | 자동 시험 PASS. 아래 실제 기기·수업 관찰 미검증을 남김 |

## 실행 기록
- npm ci: 기준 의존성 설치 성공. 신규 3D 표시용 의존성 설치 후 package-lock.json 갱신.
- npm test: Vitest 19 test files, **154 tests passed**.
- npm run lint: exit 0.
- npm run build: Next.js 16.5.3 Turbopack 정적 export, exit 0.
- npx tsc --noEmit: exit 0 (Next 타입 생성 뒤).
- python scripts/verify-studio-assets.py --all: PASS. 13 GLB + 13 고해상도 PNG, 12 커버 쌍. 전체 4,458,908 bytes GLB / 107,080 triangles, A 1,170,988 bytes / 30,424 triangles, A 개별 모델 각각 1.5MB/20k 삼각형 이하.
- 최종 정적 index SHA256: d0b0bd7c26a753fffe9baff8a8c7a35fc97527991cf70adf451bc55f4169e5f1

## Chromium UI 검증
Python Playwright와 임시 Chromium 158.0.8127.0으로 정적 out을 로컬 HTTP 서버에서 실행했다. 세로 가상 터치는 실제 핸드폰 하드웨어가 아니다. 559×320, 560×319는 차단·복귀를 시험하며 나머지 17개 화면은 유효 화면이다.
- scripts/studio-layout-smoke.json: 19/19, 홈·선반·세 음 입력·네 박·카운트·가상 시계 미스·정지/복귀·경계.
- scripts/studio-learning-smoke.json: 17개 유효 화면 PASS + 2 경계 BLOCKED/recover. 입력·채점·해설 은닉·원본 복귀·롤북·새로고침 이어하기.
- scripts/studio-presentation-smoke.json: 19/19, 교사 12조 공개·재생 정지·큰 글자, 롤북 8장·교정·무힌트 재도전, 진행/설정/이어하기 불변.
- scripts/studio-review-smoke.txt: 1366×768, 560×320, 844×390, 390×844 누적 복습; 3분 가상 시계 합주 후 실제 G7 미스 원본과 추천 비교, 교정, 재도전, 기록 불변.
- scripts/studio-settings-smoke.txt: 1366×768, 560×320, 390×844 비채점 체험·교사 시범 왕복·선택 후 이동·저장 설정·취소 포커스·기록 초기화 및 별도 앱 데이터 보존.
- WebGL2를 제공하지 않는 테스트 Chromium에서 자동 그래픽의 PNG 대체 표시를 관찰했으며 오류로 학습 진행이 차단되지 않았다. 정상 GPU에서 GLB 렌더 품질·성능은 미검증이다.

## 남은 실제 검증 (출시 전)
1. 실제 iOS Safari 및 Android Chrome의 3손가락 동시 포인터 입력, 검은건반 오터치, 회전/오디오 세션, 화면 잠금/복귀, 무음, 저장 거부 인지.
2. 3D 기기별 성능·프레임·GPU 메모리·컨텍스트 손실/복원, 발열 및 오디오와 실제 시각 재생의 체감 지연. 이 항목들은 합주 판정 단위 검증을 대체하지 않는다.
3. 교실 프로젝터 가독성, 입문자가 두 공통음 역할을 설명하는 실제 교육 효과 및 재도전 전이 효과.
4. 결과/복습 19개 크기 전체 교차 시험(현재 복습 4개 크기, 결과 실제 흐름 1개 크기).
5. GLB 실시간 회전·외장 등 선택적 3D 애니메이션은 제작 클립으로 납품했지만 현재 게임의 반복 렌더/음악 동기화는 탑재하지 않았다. 실제 장치 기준을 충족한 뒤 단계적으로 활성화할 수 있다.

## 재현 방법
```bash
npm ci
npm test
npm run lint
npm run build
npx tsc --noEmit
python scripts/verify-studio-assets.py --all
python -m http.server 8000 --directory out
```
별도 터미널에서 Chromium 위치를 CHROMIUM_PATH로 지정하고 Python Playwright 설치 후:
```bash
python scripts/smoke-studio-layout.py http://127.0.0.1:8000
STUDIO_URL=http://127.0.0.1:8000/ python scripts/smoke-studio-learning.py
python scripts/smoke-studio-presentations.py http://127.0.0.1:8000
python scripts/smoke-studio-review.py http://127.0.0.1:8000
python scripts/smoke-studio-settings.py http://127.0.0.1:8000
```
운영 반영은 검증된 개발 브랜치를 기준으로 별도의 병합 및 배포 작업에서 수행한다. 기본 브랜치와 운영 배포를 직접 수정하지 않는 것이 현 개발 단계의 경계다.
