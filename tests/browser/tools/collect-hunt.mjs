// 재획 프레임 모으기(묶음 8 계획 Task 6). 먼저 `npm run dev:test`를 띄운다. 두 단계로 돌린다:
//   1) 열기:  sed "s|__ROOT__|$PWD|;s|__OUT__|$OUT|;s|__MIN__|0|;s|__MODE__|open|" tests/browser/tools/collect-hunt.mjs | ego-browser nodejs
//      `hunt-collect` 작업 공간에 앱을 열고 제어권을 사용자에게 넘긴다(handOff). 사용자가 그 창에서 "게임 화면 연결" → 메이플 창을 고른다.
//      창 안을 클릭하면 제어권이 사용자에게 가므로(ego lite), 연결은 사용자 제어 중에 하고 끝나면 "계속"이라고 말해 달라고 한다.
//   2) 모으기: 사용자가 "계속"이라고 한 뒤에만 sed "…;s|__MIN__|33|;s|__MODE__|collect|" … | ego-browser nodejs
//      그 공간을 넘겨받아(takeOverTaskSpace) 이미 연결된 화면 공유에서 버프창 쪽(오른쪽 45%·위 32%)을 1초마다 PNG로 __OUT__에 저장한다.
//      파일 이름은 찍은 시각(ms)이라 여러 번 나눠 돌려도 이어 붙는다. 앱의 감지 틱과 겹쳐 프레임을 못 받은 초는 건너뛰고 센다.
//      모으는 동안 사용자가 그 창을 클릭하면 제어권이 넘어가 멈춘다(다시 "계속"을 받은 뒤 collect로 이어 간다).
//   __MODE__를 fake로 주면 시험용 가짜 화면(tests/browser/fake-screen.js)을 넣고 스스로 연결해 __MIN__분 모은다(도구 자체 확인용)
import fs from "node:fs/promises";
const OUT = "__OUT__", MIN = +"__MIN__", MODE = "__MODE__", NAME = "hunt-collect", BASE = "http://127.0.0.1:8766/index.html";
const entry = (await listTaskSpaces()).find(s => s.name === NAME);
let task;
if (MODE === "collect") {
  if (!entry) throw new Error(`${NAME} 작업 공간이 없어요. 먼저 open으로 열어 주세요`);
  task = entry.ownership === "agent" ? await taskSpace(entry.id) : await takeOverTaskSpace(entry.id);   // 사용자가 "계속"이라고 한 뒤에만 이 모드로 부른다
} else task = entry && entry.ownership === "agent" ? await taskSpace(entry.id) : await taskSpace(NAME);
const tabs = await task.tabs(), app = tabs.find(x => (x.url || "").startsWith(BASE)) || tabs.find(x => x.active) || tabs[0];
const page = app && app.label ? task.page(app.label) : app ? await task.adopt(app.page) : task.page("p1");
console.log({ taskSpaceId: task.spaceId, page: page.label });
if (MODE === "open") {
  if (!((await page.url()) || "").startsWith(BASE)) await page.goto(BASE);
  await task.handOff();
  console.log(`RESULT 열었어요(작업 공간 ${task.spaceId}). "게임 화면 연결" → 메이플 창을 고른 뒤 "계속"이라고 말해 주세요`);
} else {
  await fs.mkdir(OUT, { recursive: true });
  if (MODE === "fake") {
    await page.goto(BASE);
    await page.evaluate(await fs.readFile("__ROOT__/tests/browser/fake-screen.js", "utf8"));
    await page.click("#btnConnect");
    for (let i = 0; !(await page.evaluate(() => !!src && src.type === "stream")); i++) { if (i > 20) throw new Error("가짜 화면 연결 실패"); await page.waitForTimeout(500); }
  }
  if (!(await page.evaluate(() => !!src && src.type === "stream"))) throw new Error("게임 화면이 연결돼 있지 않아요. 그 창에서 \"게임 화면 연결\"을 눌러 주세요");
  const end = Date.now() + MIN * 60000; let n = 0, miss = 0;
  while (Date.now() < end) {
    const t0 = Date.now();
    const r = await page.evaluate(async () => {
      try {
        const g = await grab(), s = g.frame && frameCopy(g.frame); if (!s) return null;
        const [w, h] = dims(s), x = Math.round(w * 0.55), cw = w - x, ch = Math.round(h * 0.32);
        const c = document.createElement("canvas"); c.width = cw; c.height = ch; c.getContext("2d").drawImage(s, x, 0, cw, ch, 0, 0, cw, ch);
        return { t: Date.now(), w, h, x, hidden: document.hidden, png: c.toDataURL("image/png").split(",")[1] };
      } catch (e) { return null; }
    });
    if (r) {
      await fs.writeFile(`${OUT}/${r.t}.png`, Buffer.from(r.png, "base64"));
      await fs.appendFile(`${OUT}/log.jsonl`, JSON.stringify({ t: r.t, w: r.w, h: r.h, x: r.x, hidden: r.hidden }) + "\n"); n++;
    } else miss++;
    await page.waitForTimeout(Math.max(0, 1000 - (Date.now() - t0)));
  }
  console.log(`RESULT ${n}장 저장, 못 받은 초 ${miss}`);
}
