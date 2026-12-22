import { GAME_T } from "@/lib/strings";
import type { StageView } from "@/lib/stage/stageView";

export interface StageLine {
  /** 같은 말이 이어지는 동안에는 같은 값. 바뀌면 다시 나타난다. */
  id: string;
  text: string;
  sub?: string;
  tone: "guide" | "plain" | "bad";
  /** 잠깐 보이고 사라지는 말 */
  brief: boolean;
}
const COUNT = ["하나", "둘", "셋", "넷"];
/** ♭은 글꼴마다 폭이 달라 벌어져 보인다. 폭을 정해 앞뒤 글자에 붙인다. */
const flat = (text: string) => text.split("♭").flatMap((part, i) => (i ? [<i key={i} className="studio-stage-flat">♭</i>, part] : [part]));

/** 3D일 때의 글자. 3D를 보지 않아도 지금과 다음을 알 수 있게 건반 바로 위에 둔다. */
export function StageText({ view, now, line }: { view: StageView; now: string | null; line: StageLine | null }) {
  const next = view.signs[0];
  return (
    <section className="studio-stage-text" aria-label="합주 안내">
      {now && !view.waiting && <p className="studio-stage-now">{GAME_T.current} <b>{flat(now)}</b></p>}
      <div role="status" className="studio-stage-line-box">
        {view.count > 0
          ? <p className="studio-stage-line is-count">{COUNT.map((word, i) => <span key={word} aria-current={i === view.count - 1 ? "step" : undefined}>{word}</span>)}</p>
          : line && <p key={line.id} className={`studio-stage-line is-${line.tone} ${line.brief ? "is-brief" : ""}`}>{flat(line.text)}{line.sub && <span>{line.sub}</span>}</p>}
      </div>
      {next && <p className="studio-stage-next">{next.opensKey && <u>{flat(next.key)}조</u>}{view.waiting ? "기다려요" : now ? GAME_T.upcoming : "첫 코드"} <b>{flat(next.name)}</b></p>}
    </section>
  );
}
