// 설치기 (버프목록): 메뉴로 추가 → 거의 덮인 퀵슬롯 아이콘은 거절 → 화면을 다시 찍고 어두운 채로 등록 → 오른쪽 위 버프목록에 같은 아이콘이 뜨면 남은 시간을 읽고 미리 알림
const ROOT = "file://__ROOT__/tests/browser/";
const { open, check, done, drag } = await import(ROOT + "prelude.mjs");
const { page, ev, wait } = await open(taskSpace, { connect: true });
await ev(() => { __fake.pattern("slot", 600, 650, 21, 32); __fake.shade("slot", 0.8); __fake.pattern("other", 1100, 40, 77, 32); });
const st = () => ev(() => { const t = store.targets.find(x => x.kind === "install"), c = document.querySelector(`#card-${t.id}`);
  return { status: c.querySelector("[data-s=status]").textContent, sub: c.querySelector("[data-s=sub]").textContent, spoken: __fake.spoken.slice(), pos: states[t.id].pos, score: states[t.id].score, ms: states[t.id].ms, area: t.area }; });
await page.click("#btnAdd");
await ev(() => [...document.querySelectorAll("#addMenu button")].find(b => b.textContent === "설치기 (버프목록)").click()); await wait(800);
check("추가: 한 단계 등록 배너", (await ev(() => document.querySelector("#bannerText").textContent)).startsWith("설치기 1 ① 버프 즐겨찾기 창·퀵슬롯·스킬창"));
await drag(page, 600, 650, 632, 682); await wait(500);
check("쿨타임 직후처럼 거의 덮인 그림은 거절", (await ev(() => document.querySelector("#bannerText").textContent)).startsWith("⚠ 아이콘 그림이 거의 안 보여요"));
await ev(() => __fake.shade("slot", 0.3)); await wait(400); await page.click("#btnRetake"); await wait(600);   // 쿨타임 중이지만 그림이 드러난 때
await drag(page, 600, 650, 632, 682); await wait(2500);
const a = await st();
check("등록: 찾는 곳은 버프목록, 퀵슬롯 아이콘은 버프로 세지 않음", JSON.stringify(a.area) === JSON.stringify({ x: 448, y: 0, w: 832, h: 252 }) && a.status === "아직 못 찾음", a);
await ev(() => { __fake.reset(); __fake.pattern("buff", 1140, 40, 21, 32); __fake.timer("buff", 16); }); await wait(3500);
const b = await st();
check("버프목록에 뜨면: 그 자리에서 남은 시간 읽음", /^남은 시간 00:1\d$/.test(b.status) && Math.abs(b.pos.x - 1140) <= 1 && Math.abs(b.pos.y - 40) <= 1, b);
await wait(5000);
const c = await st();
check("10초 전: 곧 꺼져요 한 번", c.spoken.filter(s => s === "설치기 1 곧 꺼져요").length === 1, c);
await ev(() => __fake.show("buff", false)); await wait(10500);
const d = await st();
check("사라지면: 꺼져 있음", d.status === "꺼져 있음", d);
console.log("감지 시간", d.ms);
done();
