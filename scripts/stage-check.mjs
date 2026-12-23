#!/usr/bin/env node
/**
 * 단계 점검: 3D 합주 작업이 어디까지 들어왔고 제대로 섰는지 한 줄로 말한다.
 *   node scripts/stage-check.mjs           검사, 린트, 빌드, 형 검사, 모델 묶음까지 모두 본다 (2~3분)
 *   node scripts/stage-check.mjs --quick   빌드와 형 검사는 건너뛴다 (30초쯤)
 * 저장소의 파일을 고치지 않는다. 빌드가 만드는 .next와 out은 원래 깃이 모르는 폴더다.
 * 줄의 뜻과 단계마다 나와야 하는 줄은 프롬프트 가이드(재즈보이싱게임_3D합주_프롬프트가이드.md)에 있다.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (!import.meta.dirname) {
  console.log("단계 점검 · Node 20.11 이상이 필요하다");
  process.exit(2);
}
const ROOT = join(import.meta.dirname, "..");
const SELF = "scripts/stage-check.mjs";
/** 가이드의 끝에서 쓰는 검증 기록. 이 도구와 함께 지문에서 뺀다. */
const RECORD = "STAGE_3D_VERIFICATION.md";
const QUICK = process.argv.includes("--quick");

/** 이 작업에서 한 글자도 바뀌면 안 되는 음악 규칙 파일과, 기준 커밋 ddf703b에서의 깃 해시 */
const RULE_FILES = {
  "src/lib/round.ts": "64e184bcbcccc1a78a82e5fa0efd6b052c5d5795",
  "src/lib/score.ts": "cc7ba2789877133e15704350d1bd1f3d980113d0",
  "src/lib/picker.ts": "37296efb8d7cc525e1e38e1f06eb75f5d9912144",
  "src/lib/grade.ts": "a7ca0168c2c37fe7c8e47eeeedc9bd8350a8c651",
  "src/lib/gameDriver.ts": "863b255a47bae8fbd7d064760e28472b3f7b6a54",
  "src/lib/clock.ts": "1ab5fbe77c376721b633359e56c2efa42d0989b5",
  "src/lib/band.ts": "28f3b81dd0c318da30ed758fc67b69142b74f7fd",
  "src/lib/audio.ts": "79920bf7a9da7e97e67e675b9879d8852bf407c3",
  "src/lib/music.ts": "dd27cf9e57be02e4ff95ea90d86fe4c065bd52e5",
  "src/lib/config.ts": "59975bc011a02a735f045bf651194781cdc67998",
};

/** 가이드대로 넣었을 때의 지문. 열쇠의 n은 음 이름 고침이 있는가(0·1), s는 무대 단계(0~4)다. */
const KNOWN = {
  n0s0: "17713f13bba0",
  n0s1: "25c15c6e16cb",
  n0s2: "b6675d3c0897",
  n0s3: "e49ab36a646e",
  n0s4: "de75d5e50e4e",
  n1s0: "26a5a5f52669",
  n1s1: "78563e03f992",
  n1s2: "a2bba1523f5c",
  n1s3: "b2c226df3c14",
  n1s4: "eb05e60c5fec",
};
/** 폰 결과로 정하는 숫자(STAGE_AUTO, STAGE_FLARE)와 그 검사 파일을 빼고 잰 지문. 4단계 뒤에만 쓴다. */
const KNOWN_BUT_NUMBERS = {
  n0s4: "daa61d11b38c",
  n1s4: "05b5ed6d0659",
};
/** 그 상태에서 돌아야 하는 검사의 수. 이보다 적으면 검사가 지워진 것이다. */
const TESTS = { n0s0: 161, n0s1: 165, n0s2: 190, n0s3: 193, n0s4: 212, n1s0: 186, n1s1: 190, n1s2: 215, n1s3: 218, n1s4: 237 };
const GATE = "src/lib/stage/stageGate.ts";
const GATE_TEST = "tests/stageFrame.test.ts";
/** 숫자 자리를 비운 stageGate.ts. 숫자만 바꾼 파일은 이 꼴이 같다. */
const withoutNumbers = (text) =>
  text
    .replace(/\r\n/g, "\n")
    .replace(/(STAGE_AUTO[^=\n]*=\s*)\{[^}\n]*\}/, "$1{}")
    .replace(/(STAGE_FLARE\s*=\s*)[\d.]+/, "$1");

const read = (file) => readFileSync(join(ROOT, file), "utf8");
const has = (file) => existsSync(join(ROOT, file));
const run = (command, args, env = process.env) => {
  const done = spawnSync(command, args, { cwd: ROOT, env, encoding: "utf8", maxBuffer: 1 << 28 });
  const stdout = done.stdout ?? "";
  return { code: done.status ?? 1, stdout, out: stdout + (done.stderr ?? "") };
};
const node = (script, args = [], env) => run(process.execPath, [join(ROOT, script), ...args], env);
const git = (...args) => run("git", args);
/** 깃이 파일 내용에 붙이는 해시. 줄 끝을 LF로 맞춘 뒤에 센다. */
const blobHash = (file) => {
  const body = Buffer.from(read(file).replace(/\r\n/g, "\n"), "utf8");
  return createHash("sha1").update(`blob ${body.length}\0`).update(body).digest("hex");
};
const walk = (dir, keep, found = []) => {
  if (!has(dir)) return found;
  for (const name of readdirSync(join(ROOT, dir))) {
    const file = `${dir}/${name}`;
    if (statSync(join(ROOT, file)).isDirectory()) walk(file, keep, found);
    else if (keep.test(name)) found.push(file);
  }
  return found;
};

/** 값을 가져오는 import의 모듈 이름들. 형만 가져오는 것(import type, { type X })은 뺀다. */
const valueImports = (text) => {
  const found = [];
  for (const [, kind, names, from] of text.matchAll(/import\s+(type\s+)?([^"';]*?)\s*from\s*["']([^"']+)["']/g)) {
    if (kind) continue;
    const braces = /\{([^}]*)\}/.exec(names);
    const outside = names.replace(/\{[^}]*\}/, "").replace(/,/g, "").trim();
    const values = braces ? braces[1].split(",").map((name) => name.trim()).filter((name) => name && !name.startsWith("type ")) : [];
    if (outside || values.length) found.push(from);
  }
  for (const [, from] of text.matchAll(/import\s*["']([^"']+)["']/g)) found.push(from);
  return found;
};

if (!has("node_modules/vitest/vitest.mjs")) {
  console.log("단계 점검 · 먼저 npm ci로 의존성을 설치한다");
  process.exit(2);
}

const parts = [];
const failures = [];
const fail = (what, detail) => failures.push(detail ? `${what}: ${detail}` : what);

// 1. 무엇이 들어왔는가
const named = has("src/lib/keyNames.ts");
const marks = ["src/lib/voiceTrail.ts", "src/lib/stage/stageCues.ts", "public/studio-assets/stage/ensemble.json", "src/components/stage/stageRunner.ts"];
let stage = 0;
while (stage < marks.length && has(marks[stage])) stage++;
const beyond = marks.slice(stage).filter(has);
parts.push(`음 이름 ${named ? "있음" : "없음"}`, `무대 ${stage}단계`);
if (beyond.length) fail("단계의 차례", `${stage + 1}단계가 없는데 뒤 단계의 파일이 있다 (${beyond.join(", ")})`);

// 2. 검사
{
  const dir = mkdtempSync(join(tmpdir(), "stage-check-"));
  const file = join(dir, "vitest.json");
  const done = node("node_modules/vitest/vitest.mjs", ["run", "--reporter=json", `--outputFile=${file}`]);
  let report = null;
  try { report = JSON.parse(readFileSync(file, "utf8")); } catch { /* 검사가 돌지 못했다 */ }
  rmSync(dir, { recursive: true, force: true });
  if (!report) {
    parts.push("검사 못 돌림");
    fail("검사", done.out.trim().split("\n").slice(-3).join(" | "));
  } else {
    parts.push(`검사 ${report.numPassedTests}/${report.numTotalTests}(${report.testResults.length}파일)`);
    const least = TESTS[`n${Number(named)}s${stage}`];
    if (report.numTotalTests < least) fail("검사", `검사가 ${report.numTotalTests}개뿐이다. 이 단계에는 적어도 ${least}개가 있어야 한다`);
    if (!report.success || report.numPassedTests !== report.numTotalTests) {
      const broken = report.testResults.flatMap((f) => f.assertionResults.filter((a) => a.status === "failed").map((a) => a.fullName));
      fail("검사", broken.slice(0, 5).join(" | ") || "파일을 읽다가 멈춤");
    }
  }
}

// 3. 린트
{
  const done = node("node_modules/eslint/bin/eslint.js", ["--format", "json"]);
  let report = null;
  try { report = JSON.parse(done.stdout.slice(done.stdout.indexOf("["))); } catch { /* 린트가 돌지 못했다 */ }
  if (!report) {
    parts.push("린트 못 돌림");
    fail("린트", done.out.trim().split("\n").slice(-2).join(" | "));
  } else {
    const count = report.reduce((sum, f) => sum + f.errorCount + f.warningCount, 0);
    parts.push(`린트 ${count}`);
    if (count) fail("린트", report.filter((f) => f.messages.length).slice(0, 3).map((f) => `${f.filePath.replace(ROOT, "").slice(1)} ${f.messages[0].message}`).join(" | "));
  }
}

// 4. 빌드와 형 검사. 형 검사는 빌드가 만든 형 파일이 있어야 돈다.
if (QUICK) parts.push("빌드 건너뜀", "형 건너뜀");
else {
  const env = { ...process.env };
  delete env.NEXT_PUBLIC_STAGE_QA; // 점검용 손잡이가 없는 보통 빌드를 본다
  const build = node("node_modules/next/dist/bin/next", ["build"], env);
  const built = build.code === 0 && has("out/index.html");
  parts.push(`빌드 ${built ? "통과" : "실패"}`);
  if (!built) fail("빌드", build.out.trim().split("\n").filter((line) => /rror/.test(line)).slice(0, 3).join(" | "));
  else if (walk("out/_next", /\.js$/).some((file) => read(file).includes("__feed"))) fail("빌드", "점검용 손잡이(__feed)가 보통 빌드에 들어 있다");
  const types = node("node_modules/typescript/bin/tsc", ["--noEmit"]);
  const errors = types.out.split("\n").filter((line) => /error TS\d+/.test(line));
  parts.push(`형 ${types.code === 0 ? 0 : errors.length || "실패"}`);
  if (types.code !== 0) fail("형 검사", errors.slice(0, 3).join(" | "));
}

// 5. 모델 묶음
if (!has("public/studio-assets/stage/ensemble.json")) parts.push("묶음 없음");
else {
  const sha = createHash("sha256").update(readFileSync(join(ROOT, "public/studio-assets/stage/ensemble.json"))).digest("hex").slice(0, 12);
  const check = node("scripts/pack-stage-models.mjs", ["--check"]);
  parts.push(`묶음 ${check.code === 0 ? "통과" : "실패"} ${sha}`);
  if (check.code !== 0) fail("모델 묶음", check.out.trim().split("\n").slice(-2).join(" | "));
}

// 6. 규칙 파일
{
  const changed = Object.entries(RULE_FILES).filter(([file, hash]) => !has(file) || blobHash(file) !== hash).map(([file]) => file);
  parts.push(`규칙 파일 ${Object.keys(RULE_FILES).length - changed.length}/${Object.keys(RULE_FILES).length}`);
  if (changed.length) fail("규칙 파일이 바뀜", changed.join(", "));
}

// 7. 짜임: 설계가 정한 벽을 소스에서 본다
{
  const source = walk("src", /\.(ts|tsx|js)$/);
  const engine = source.filter((file) => file.startsWith("src/lib/stage/"));
  const theater = source.filter((file) => file.startsWith("src/components/stage/") || file.startsWith("src/lib/stage/"));
  const imports = (file) => valueImports(read(file));
  const three = (file) => imports(file).some((from) => from === "three" || from.startsWith("three/"));
  const walls = [
    ["연출 엔진은 화면을 모른다", engine.filter((file) => three(file) || imports(file).some((from) => /^(react|react-dom|next)(\/|$)/.test(from)) || /\bdocument\.|\bwindow\./.test(read(file)))],
    ["three는 무대의 draw와 홈의 턴테이블에서만 부른다", source.filter((file) => three(file) && !file.startsWith("src/components/stage/draw/") && file !== "src/components/studio/studioModel.ts")],
    ["무대는 소리를 내지 않는다", theater.filter((file) => imports(file).some((from) => /lib\/audio$/.test(from)))],
    ["무대는 판을 움직이지 않는다(round·gameDriver·picker·grade에서는 형만 가져온다)", theater.filter((file) => imports(file).some((from) => /lib\/(round|gameDriver|picker|grade)$/.test(from)))],
    ["건반은 늘 샵인 이름을 직접 쓰지 않는다", named && /midiName/.test(read("src/components/Keyboard.tsx")) ? ["src/components/Keyboard.tsx"] : []],
  ];
  const broken = walls.filter(([, files]) => files.length);
  parts.push(`짜임 ${walls.length - broken.length}/${walls.length}`);
  for (const [wall, files] of broken) fail(`짜임 「${wall}」`, files.join(", "));
}

// 8. 폰 결과로 정하는 숫자 (D3, D5)
if (!has("src/lib/stage/stageGate.ts")) parts.push("자동 없음", "번쩍임 없음");
else {
  const gate = read("src/lib/stage/stageGate.ts");
  const auto = /STAGE_AUTO[^=]*=\s*\{\s*enabled:\s*(true|false),\s*level:\s*(\d),\s*minMemoryGB:\s*([\d.]+),\s*minLongSide:\s*([\d.]+)\s*\}/.exec(gate);
  const flare = /STAGE_FLARE\s*=\s*([\d.]+)/.exec(gate);
  parts.push(auto ? `자동 ${auto[1] === "true" ? "켜짐" : "꺼짐"}·화질 ${auto[2]}·메모리 ${auto[3]}·긴 변 ${auto[4]}` : "자동 못 읽음", flare ? `번쩍임 ${flare[1]}` : "번쩍임 못 읽음");
  if (!auto || !flare) fail("숫자", "stageGate.ts의 STAGE_AUTO나 STAGE_FLARE를 읽지 못했다");
}

// 9. 지문: 이 도구와 검증 기록을 뺀 모든 파일의 내용으로 만든다. 같은 지문이면 한 글자도 다르지 않다.
{
  const tree = git("ls-tree", "-r", "-z", "HEAD");
  if (tree.code !== 0) parts.push("지문 없음(깃 저장소가 아니다)");
  else {
    // 한 줄은 "내용의 해시<탭>경로". 실행 권한 같은 파일 모드는 넣지 않는다.
    const lines = tree.stdout.split("\0").filter((line) => line && !line.endsWith(`\t${SELF}`) && !line.endsWith(`\t${RECORD}`)).map((line) => line.slice(line.indexOf(" blob ") + 6));
    const digest = (rows) => createHash("sha256").update(rows.join("\n")).digest("hex").slice(0, 12);
    const print = digest(lines);
    const key = `n${Number(named)}s${stage}`;
    let verdict = KNOWN[key] === print ? "가이드와 같음" : "가이드에 없는 상태";
    if (verdict !== "가이드와 같음" && stage === 4) {
      const gate = git("show", `HEAD:${GATE}`);
      const shape = createHash("sha1").update(withoutNumbers(gate.stdout)).digest("hex");
      const rest = lines.filter((line) => !line.endsWith(`\t${GATE_TEST}`)).map((line) => (line.endsWith(`\t${GATE}`) ? `${shape}\t${GATE}` : line));
      if (gate.code === 0 && KNOWN_BUT_NUMBERS[key] === digest(rest)) verdict = "숫자 말고는 가이드와 같음";
    }
    // 깃이 아는 파일의 변경과, 코드 폴더에 새로 생긴 파일만 센다. 저장소 폴더에 둔 가이드 문서나 묶음은 세지 않는다.
    const changed = (...args) => git("status", "--porcelain", ...args).stdout.split("\n").filter(Boolean);
    const dirty = new Set([...changed("--untracked-files=no"), ...changed("--untracked-files=all", "--", "src", "tests", "public", "scripts")]).size;
    parts.push(`지문 ${print} ${verdict}${dirty ? ` · 커밋 안 한 파일 ${dirty}(지문은 마지막 커밋의 것)` : ""}`);
  }
}

console.log(`단계 점검(도구 ${blobHash(SELF).slice(0, 7)}) · ${parts.join(" · ")}`);
for (const line of failures) console.log(`  걸린 것 · ${line}`);
process.exit(failures.length ? 1 : 0);
