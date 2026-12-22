// 무대를 세우고, 한 장면씩 그리고, 치운다. three를 부르는 곳은 이 폴더뿐이다.
import { Gfx } from "./gfx.js";
import { Kit } from "./parts.js";
import { G, Stage } from "./stage.js";
import { segments } from "./grooves.js";

const REST = { flow: -4, signs: [], beat: null, waiting: false, endAway: 240, totalBars: 60 };

/**
 * step(): 토막 사이에서 부른다. 화면과 소리에 차례를 넘기고, 판이 흐르는 동안에는 멈춰 있다가 돌아온다.
 * 조립이 끝나기 전에 떠나면 step이 던지고, 여기서 모두 치운다.
 */
export async function mountEnsemble(host, { model, box, totalBars, key, calm, flare, level, step, onLost }) {
  const canvas = document.createElement("canvas");
  let gfx = null,
    kit = null,
    stage = null,
    done = false;
  const lost = (e) => {
    e.preventDefault();
    onLost();
  };
  const dispose = () => {
    if (done) return;
    done = true;
    canvas.removeEventListener("webglcontextlost", lost);
    stage?.dispose();
    kit?.dispose();
    gfx?.dispose();
    canvas.remove();
  };
  try {
    gfx = new Gfx(canvas);
    canvas.addEventListener("webglcontextlost", lost);
    const text = await model;
    await step();
    kit = new Kit(JSON.parse(text));
    for (const name of kit.names) {
      await step();
      kit.unpack(name);
    }
    await step();
    stage = new Stage(kit, totalBars);
    await stage.build(step);
    stage.calm = calm;
    stage.flare = flare;
    stage.reset();
    stage.key(key);
    await step();
    await gfx.compile(stage.scene, stage.cam, stage.front);
    // 숨은 것까지 한 번씩 작게 그려 둔다. 판 도중에 처음 그리느라 멈칫하지 않게 하려는 것이다.
    await step();
    place(box);
    apply(level);
    const hidden = [];
    for (const root of [stage.scene, stage.front])
      root.traverse((o) => {
        if (!o.visible) {
          hidden.push(o);
          o.visible = true;
        }
      });
    stage.camera();
    gfx.size(96, 48);
    gfx.render(stage.scene, stage.cam, stage.front);
    for (const o of hidden) o.visible = false;
    await step();
    place(box);
    stage.features(level);
    stage.update(performance.now() / 1000, 0.016, {
      view: { ...REST, totalBars, endAway: totalBars * 4 },
      fingers: [],
      beatSec: 0.75,
      combo: 0,
      level: 0,
    });
    host.append(canvas);
  } catch (error) {
    dispose();
    throw error;
  }

  function place(next) {
    const { width, height, keysLeft, keysWidth, keys } = next;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    gfx.size(width, height);
    stage.pxr = gfx.dpr();
    stage.layout({ W: width, H: height, strip: height, kbLeft: keysLeft, kbWidth: keysWidth, keys });
    stage.camera();
  }
  function apply(next) {
    gfx.setLevel(next);
    stage.features(next);
    stage.pxr = gfx.dpr();
  }
  const at = (x, y, z) => {
    const p = stage.toScreen(x, y, z);
    return { x: p.x, y: p.y };
  };
  return {
    gpu: gfx.name,
    layout: place,
    setLevel: apply,
    setCalm: (value) => {
      stage.calm = value;
    },
    touch: (midi, now) => stage.touch(midi, now),
    /** 평면 글자를 놓을 자리: 점수가 뜨는 곳과 문의 왼쪽 */
    anchors: () => ({ pop: at(-1.95, 0.72, -G), gate: at(-2, 0.02, -G) }),
    frame(now, dt, { cues, view, fingers, beatSec, combo, level: grown, record }, paint) {
      for (const cue of cues) stage.cue(cue, now);
      stage.update(now, dt, {
        view,
        fingers,
        beatSec,
        combo,
        level: grown,
        segs: record && segments(record.catches, record.misses, view.totalBars),
      });
      if (!paint) return;
      const f = gfx.f;
      f.uTime.value = now % 100;
      f.uFade.value = 1;
      f.uDim.value = stage.dim;
      f.uFlash.value = stage.flash;
      f.uKick.value = Math.max(0, stage.kick);
      gfx.bloom.strength = 0.5 + 0.22 * stage.grow;
      gfx.render(stage.scene, stage.cam, stage.front);
    },
    /** 문의 줄 위에서 건반 하나의 가운데가 찍히는 곳. 맞물림을 잴 때 쓴다. */
    probe: (midi) => at(stage.keyX.get(midi), 0, 0),
    inner: { stage, gfx },
    info: () => ({ ...gfx.r.info.render, ...gfx.r.info.memory }),
    dispose,
  };
}
