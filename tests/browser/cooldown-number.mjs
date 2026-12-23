// 설치기 쿨타임: 쿨타임 숫자가 뜬 채로 등록 → 숫자로 쿨타임 중 → 숫자가 0이 되면 밝은 아이콘을 배움 → 다시 쓰면(숫자) 쿨타임 중·미리 알림
const ROOT = "file://__ROOT__/tests/browser/";
const { open, check, done, drag } = await import(ROOT + "prelude.mjs");
const { page, ev, wait } = await open(taskSpace, { connect: true });
await ev(() => { __fake.pattern("skill", 600, 650, 21, 32); __fake.shade("skill", 0.3); __fake.timer("skill", 9); }); await wait(600);
const st = () => ev(() => { const t = store.targets.find(x => x.kind === "cooldown"), c = document.querySelector(`#card-${t.id}`);
  return { status: c.querySelector("[data-s=status]").textContent, sub: c.querySelector("[data-s=sub]").textContent, score: c.querySelector("[data-s=score]").textContent, learn: t.p.learn, rect: t.p.rect, url: t.tpl && t.tpl.url.length,
    note: document.querySelector("#watchNote").textContent, spoken: __fake.spoken.slice() }; });
await page.click("#btnAdd"); await ev(() => [...document.querySelectorAll("#addMenu button")].find(b => b.textContent === "설치기 쿨타임").click()); await wait(800);
await drag(page, 600, 650, 632, 682); await wait(1800);
const a = await st();
check("쿨타임 중에 등록: 받아 주고 배우는 상태", a.learn === true && JSON.stringify(a.rect) === JSON.stringify({ x: 600, y: 650, w: 32, h: 32 }) && a.note.includes("쿨타임이 끝나면 밝은 아이콘을 스스로 배워요"), a);
check("숫자로 쿨타임 중", a.status === "쿨타임 중" && /쿨타임 숫자 \d/.test(a.score), a);
await ev(() => { const t = store.targets.find(x => x.kind === "cooldown"), c = document.querySelector(`#card-${t.id}`);
  const l = c.querySelector("[data-f=leadSec]"); l.value = "5"; l.dispatchEvent(new Event("change")); const d = c.querySelector("[data-f=durationSec]"); d.value = "0:12"; d.dispatchEvent(new Event("change")); });
await wait(7000); await ev(() => { __fake.shade("skill", 0); __fake.timer("skill", null); }); await wait(3000);   // 숫자가 0까지 간 뒤 사라지고 밝아짐
const b = await st();
check("쿨타임이 끝나면 밝은 아이콘을 배우고 쓸 수 있음", !b.learn && b.url !== a.url && b.status === "쓸 수 있음" && b.spoken.length === 0, b);
await ev(() => { __fake.reset(); __fake.timer("skill", 30); }); await wait(2500);   // 다시 씀: 밝기는 그대로, 숫자만 뜸
const c = await st();
check("다시 쓰면 숫자만으로 쿨타임 중 · 경과", /^쿨타임 중 · 00:0\d 경과$/.test(c.status) && c.sub.startsWith("사라지기까지"), c);
await ev(() => __fake.skew(6000)); await wait(2500);
const d = await st();
check("지속시간 12초 − 5초에 미리 알림 한 번", JSON.stringify(d.spoken) === JSON.stringify(["설치기 1 5초 뒤 사라져요"]), d);
await ev(() => { __fake.reset(); __fake.timer("skill", null); }); await wait(2500);
check("숫자가 사라지면 쓸 수 있음(알림 없음)", (await st()).status === "쓸 수 있음" && (await st()).spoken.length === 0, await st());
done();
