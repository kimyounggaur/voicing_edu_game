// 미리보기용: 정적 내보내기(out/)의 "/_next/" 같은 절대 주소를 "./"로 바꿔
// 아무 주소 아래에 올려도 파일을 찾게 함. 결과는 preview/에 만듦.
import { cpSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const src = process.argv[2] ?? "out";
const dst = process.argv[3] ?? "preview";
rmSync(dst, { recursive: true, force: true });
cpSync(src, dst, { recursive: true });
// claude.ai는 "_"로 시작하는 경로를 받지 않아서 _next 폴더 이름을 바꾸고, 쓰지 않는 파일은 뺌
renameSync(join(dst, "_next"), join(dst, "assets"));
for (const f of readdirSync(dst)) if (f.startsWith("_") || f === "404.html") rmSync(join(dst, f), { recursive: true, force: true });
for (const d of readdirSync(join(dst, "assets/static")))
  if (d !== "chunks" && d !== "media") rmSync(join(dst, "assets/static", d), { recursive: true, force: true });

const ROOT_FILES = ["_next/", "manifest.webmanifest", "icon.png", "apple-icon.png", "icon-192.png", "icon-512.png"];
function fix(text) {
  let t = text;
  for (const f of ROOT_FILES) {
    t = t.split(`"/${f}`).join(`"./${f}`).split(`\\"/${f}`).join(`\\"./${f}`);
  }
  t = t.split('"./_next/').join('"./assets/').split('\\"./_next/').join('\\"./assets/');
  return t;
}
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(html|js|txt)$/.test(name)) writeFileSync(p, fix(readFileSync(p, "utf8")));
  }
}
walk(dst);

// claude.ai 미리보기 페이지 검색용 설명 (title 바로 뒤)
const SEARCH =
  "재즈 피아노 입문자를 위한 쉘 보이싱 연습 게임의 첫 버전 미리보기입니다. " +
  "가로 화면 피아노 건반에서 코드 이름과 1-3-7, 1-7-3 모양을 보고 세 음을 눌러 맞히며 3분 동안 콤보와 점수를 쌓습니다. " +
  "어두운 남색 바탕에 황동색 강조, 아래 절반은 흰·검은 건반입니다. 리듬 게임이나 음악 퀴즈 앱과 비슷한 아케이드 연습 도구입니다.";
const indexPath = join(dst, "index.html");
const html = readFileSync(indexPath, "utf8");
if (!html.includes('name="claude:search"'))
  writeFileSync(indexPath, html.replace("</title>", `</title><meta name="claude:search" content="${SEARCH}"/>`));
console.log(`preview ready in ${dst}/`);
