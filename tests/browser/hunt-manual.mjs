// 재획(묶음 8) 직접 등록(내장 아이콘이 안 맞을 때의 대체): 추가 → 내장 아이콘으로는 무늬 아이콘을 못 찾음 → 카드의 "등록" → 영역·아이콘 드래그 → 켜짐 → 사라지면 10초 뒤 끝 알림
const ROOT = "file://__ROOT__/tests/browser/";
const { open, check, done, drag } = await import(ROOT + "prelude.mjs");
const { page, ev, wait } = await open(taskSpace, { connect: true });
await ev(() => __fake.pattern("potion", 1100, 40, 33, 32));
const banner = () => ev(() => document.querySelector("#banner").classList.contains("on") ? document.querySelector("#bannerText").textContent : null);
const st = () => ev(() => { const t = store.targets.find(x => x.kind === "hunt"), c = document.querySelector(`#card-${t.id}`);
  return { status: c.querySelector("[data-s=status]").textContent, sub: c.querySelector("[data-s=sub]").textContent, spoken: __fake.spoken.slice() }; });

// 1) 메뉴에 재획, 누르면 내장 아이콘(preset hunt)으로 대상 생성. 무늬 아이콘은 내장 아이콘이 아니라 못 찾는다 → 카드의 "등록"으로 직접 등록
await page.click("#btnAdd");
const menu = await ev(() => [...document.querySelectorAll("#addMenu button")].map(b => b.textContent));
check("메뉴: 다른 알림에 재획 (재획비·경쿠)", menu.includes("재획 (재획비·경쿠)"), menu);
await ev(() => [...document.querySelectorAll("#addMenu button")].find(b => b.textContent === "재획 (재획비·경쿠)").click());
await wait(2500);
const t0 = await ev(() => store.targets.filter(x => x.kind === "hunt").map(x => [x.name, x.preset]));
check("추가: 대상 재획 1개, 내장 아이콘", JSON.stringify(t0) === JSON.stringify([["재획", "hunt"]]), t0);
check("추가: 무늬 아이콘은 내장 아이콘으로 못 찾음", (await st()).status === "아직 못 찾음", await st());
await ev(() => { const t = store.targets.find(x => x.kind === "hunt"); document.querySelector(`#card-${t.id} [data-a=register]`).click(); });
await wait(500);
check("등록: 영역 등록 배너", (await banner()) === "재획 ① 버프창 영역을 넉넉하게 드래그하세요", await banner());

// 2) ① 영역 ② 아이콘 드래그
await drag(page, 1080, 20, 1160, 100); await wait(500);
await drag(page, 1100, 40, 1132, 72); await wait(600);
await wait(2500);
const r1 = await st();
check("등록 뒤: 켜짐, 숫자를 못 읽었다고 안내", r1.status === "켜짐" && r1.sub.includes("남은 시간 숫자를 아직 못 읽었어요"), r1);

// 3) 소리 설정: 재획 그룹의 두 줄
const rows = await ev(() => [...document.querySelectorAll("#soundRows .snd-group")].map(g => ({ g: g.querySelector(":scope > b").textContent, labels: g.textContent })).find(x => x.g === "재획") || null);
check("소리 설정: 재획 그룹에 미리 알림·끝났을 때", !!rows && rows.labels.includes("미리 알림") && rows.labels.includes("끝났을 때"), rows);

// 4) 아이콘이 사라지면: 3초 안에는 켜짐·무음, 12초쯤에 끝 알림 한 번
await ev(() => { __fake.reset(); __fake.show("potion", false); }); await wait(3000);
const g1 = await st();
check("사라진 직후: 켜짐 유지, 안 보여요, 무음", g1.status === "켜짐" && g1.sub.includes("안 보여요") && g1.spoken.length === 0, g1);
await wait(9500);
const g2 = await st();
check("12초 뒤: 재획 끝났어요 한 번, 꺼져 있음", g2.spoken.filter(s => s === "재획 끝났어요").length === 1 && g2.status === "꺼져 있음", g2);
done();
