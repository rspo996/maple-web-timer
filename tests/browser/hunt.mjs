// 재획(묶음 8): 메뉴로 추가 → 내장 아이콘 자동 검색 → 노란 숫자로 미리 알림 → 사라지면 끝 알림 한 번. 사용: sh tests/browser/run.sh hunt
const ROOT = "file://__ROOT__/tests/browser/";
const { open, check, done } = await import(ROOT + "prelude.mjs");
const { ev, wait, page } = await open(taskSpace, { connect: true });

// 1) 추가: 다른 알림 → 재획 (재획비·경쿠). 내장 아이콘이 있으니 등록 배너 없이 카드가 생긴다
await page.click("#btnAdd");
const menu = await ev(() => [...document.querySelectorAll("#addMenu button")].map(b => b.textContent));
check("메뉴: 다른 알림에 재획", menu.includes("재획 (재획비·경쿠)"), menu);
await ev(() => [...document.querySelectorAll("#addMenu button")].find(b => b.textContent === "재획 (재획비·경쿠)").click());
await wait(500);
const t = await ev(() => { const t = store.targets.find(x => x.kind === "hunt"), b = document.querySelector("#banner");
  return t && { id: t.id, name: t.name, preset: t.preset, threshold: t.threshold, banner: b.classList.contains("on") ? document.querySelector("#bannerText").textContent : null }; });
check("추가: 이름 재획, 내장 아이콘, 기준값 0.81, 등록 배너 없음", t && t.name === "재획" && t.preset === "hunt" && t.threshold === 0.81 && !t.banner, t);

// 2) 재획비 아이콘(내장 그림 그대로 32×32)을 버프창 자리에 두고 15초 타이머(노란 숫자)
await ev(() => { __fake.reset(); const u = PRESET_ICONS.huntPotion, i = new Image(); i.src = u;
  return new Promise(r => { i.onload = () => { __fake.image("potion", u, 1100, 40, i.width, i.height); __fake.timer("potion", 15); r(); }; }); });
let n = 0; while (!(await ev(id => states[id].present, t.id)) && n < 30) { await wait(500); n++; }
const on = await ev(id => ({ present: states[id].present, icon: states[id].icon }), t.id);
check("켜짐: 재획비를 찾음", on.present && on.icon === "재획비", on);
// 3) 미리 알림(10초 전)
n = 0; while (!(await ev(() => __fake.spoken.includes("재획 곧 끝나요"))) && n < 20) { await wait(500); n++; }
check("미리 알림: 재획 곧 끝나요", await ev(() => __fake.spoken.includes("재획 곧 끝나요")), await ev(() => __fake.spoken.slice()));
// 4) 끝: 타이머가 끝나면 아이콘을 지운다 → 읽어 둔 끝 시각 + 2초 뒤 끝 알림 한 번
await wait(6000); await ev(() => __fake.show("potion", false));
n = 0; while (!(await ev(() => __fake.spoken.includes("재획 끝났어요"))) && n < 20) { await wait(500); n++; }
await wait(3000);
const sp = await ev(() => __fake.spoken.slice());
check("끝 알림: 재획 끝났어요 한 번", sp.filter(s => s === "재획 끝났어요").length === 1, sp);
const card = await ev(id => document.querySelector(`#card-${id} [data-s=status]`).textContent, t.id);
check("카드: 꺼져 있음", card === "꺼져 있음", card);
done();
