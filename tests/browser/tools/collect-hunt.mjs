// 재획 프레임 모으기(묶음 8 계획 Task 6). 먼저 `npm run dev:test`를 띄우고:
//   OUT=$SCRATCH/hunt-frames; sed "s|__ROOT__|$PWD|;s|__OUT__|$OUT|;s|__MIN__|33|;s|__FAKE__|0|" tests/browser/tools/collect-hunt.mjs | ego-browser nodejs
// ego lite 창에서 "게임 화면 연결"을 눌러 메이플 창을 고르면, 앱이 받는 프레임에서 버프창 쪽(오른쪽 45%·위 22%)을 1초마다 PNG로 저장한다.
// 파일 이름은 찍은 시각(ms)이라 여러 번 나눠 돌려도 이어 붙는다. 앱의 감지 틱과 겹쳐 프레임을 못 받은 초는 건너뛰고 센다.
// __FAKE__를 1로 주면 시험용 가짜 화면(tests/browser/fake-screen.js)을 넣고 스스로 연결한다(도구 자체 확인용)
import fs from "node:fs/promises";
const OUT = "__OUT__", MIN = +"__MIN__", FAKE = "__FAKE__" === "1", BASE = "http://127.0.0.1:8766/index.html";
await fs.mkdir(OUT, { recursive: true });
const task = await taskSpace("hunt-collect"), page = task.page("p1");
const here = await page.evaluate(() => location.href).catch(() => "");
if (FAKE || !here.startsWith(BASE)) await page.goto(BASE);
if (FAKE) {
  await page.evaluate(await fs.readFile("__ROOT__/tests/browser/fake-screen.js", "utf8"));
  await page.click("#btnConnect");
} else console.log("ego lite 창에서 '게임 화면 연결'을 눌러 메이플 창을 골라 주세요");
for (let i = 0; !(await page.evaluate(() => !!src && src.type === "stream")); i++) {
  if (i > 600) throw new Error("10분 동안 연결이 없어 멈춤");
  await page.waitForTimeout(1000);
}
const end = Date.now() + MIN * 60000; let n = 0, miss = 0;
while (Date.now() < end) {
  const t0 = Date.now();
  const r = await page.evaluate(async () => {
    try {
      const g = await grab(), s = g.frame && frameCopy(g.frame); if (!s) return null;
      const [w, h] = dims(s), x = Math.round(w * 0.55), cw = w - x, ch = Math.round(h * 0.22);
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
