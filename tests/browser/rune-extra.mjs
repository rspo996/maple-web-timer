// 룬: 미니맵 자리를 드래그로 지정하면 그 안에서만 찾는다. 룬 쉬는 버프를 등록하면 그 버프가 켜져 있는 동안은 룬을 찾지 않고, 꺼지면 다시 찾는다
const ROOT = "file://__ROOT__/tests/browser/";
const { open, check, done, drag } = await import(ROOT + "prelude.mjs");
const { page, ev, wait } = await open(taskSpace, { connect: true });
const RUNE = await ev(() => PRESETS.rune.icons[0].url);
const act = k => ev(k => document.querySelector(`#card-rune [data-act=${k}]`).click(), k);
const st = () => ev(() => { const c = document.querySelector("#card-rune"), s = states.rune; return { status: c.querySelector("[data-s=status]").textContent, sub: c.querySelector("[data-s=sub]").textContent, p: store.targets.find(t => t.id === "rune").p, restOn: !!s.restOn, spoken: __fake.spoken.slice(),
  hidden: Object.fromEntries([...c.querySelectorAll("[data-act]")].map(b => [b.dataset.act, b.hidden])) }; });
await page.click("#card-rune [data-a=toggle]"); await wait(300);
await ev(u => __fake.image("rune", u, 300, 200, 11, 11), RUNE); await wait(2500);   // 기본 영역(왼쪽 위 35%·40%) 안이지만 미니맵 밖이라고 칠 자리
const a = await st();
check("지정 전: 넓은 기본 영역에서 룬을 찾음, 풀기 버튼은 숨김", a.status === "룬 있음!" && a.hidden.mapClear && a.hidden.restClear && !a.hidden.map, a);
await act("map"); await wait(700);
check("미니맵 지정 배너", (await ev(() => document.querySelector("#bannerText").textContent)) === "룬 미니맵 ① 게임의 미니맵 창 전체를 드래그하세요(룬은 이 안에서만 찾아요)");
await drag(page, 10, 40, 210, 160); await wait(3500);
const b = await st();
check("지정 뒤: 미니맵 밖의 룬 모양은 보지 않음", JSON.stringify(b.p.map) === JSON.stringify({ area: { x: 10, y: 40, w: 200, h: 120 }, frameW: 1280, frameH: 720 }) && b.status === "룬 없음" && b.sub === "지정한 미니맵 안에서만 찾아요" && !b.hidden.mapClear, b);
await wait(9000);   // 같은 문구는 8초 안에 다시 울리지 않는다
await ev(u => { __fake.reset(); __fake.image("rune", u, 100, 90, 11, 11); }, RUNE); await wait(2500);
const c = await st();
check("미니맵 안의 룬은 찾고 알림", c.status === "룬 있음!" && c.spoken.includes("룬이 나왔어요"), c);
// 룬을 쓰면: 룬이 사라지고 버프목록에 버프가 생긴다
await ev(() => { __fake.show("rune", false); __fake.pattern("restbuff", 1100, 40, 55, 32); }); await wait(800);
await act("rest"); await wait(700);
await drag(page, 1100, 40, 1132, 72); await wait(1500);
const d = await st();
check("쉬는 버프 등록 뒤: 룬 쉬는 중", !!d.p.rest && d.p.rest.w === 32 && d.restOn && d.status === "룬 쉬는 중" && !d.hidden.restClear, d);
await ev(u => { __fake.reset(); __fake.image("rune", u, 100, 90, 11, 11); __fake.show("rune", true); }, RUNE); await wait(3000);
const e = await st();
check("버프가 켜져 있는 동안은 룬 모양이 있어도 찾지 않음", e.status === "룬 쉬는 중" && e.spoken.length === 0, e);
await ev(() => __fake.pattern("restbuff", 1164, 40, 55, 32)); await wait(6000);
check("버프가 옆 칸으로 밀려도 쉬는 중", (await st()).status === "룬 쉬는 중");
await ev(() => __fake.show("restbuff", false)); await wait(8000);
const f = await st();
check("버프가 꺼지면 다시 찾아 알림", f.status === "룬 있음!" && f.spoken.includes("룬이 나왔어요"), f);
await act("restClear"); await act("mapClear"); await wait(400);
const g = await st();
check("지우기·풀기", !g.p.rest && !g.p.map && g.hidden.mapClear && g.hidden.restClear, g);
done();
