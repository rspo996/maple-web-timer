// 실제 사냥 영상으로 앱 전체를 돌려 보는 도구(run.sh에는 넣지 않는다). 영상은 저장소에 넣지 않는다.
//   sed "s#__ROOT__#$PWD#g;s#__VIDEO__#/영상.mp4#;s#__FROM__#30#;s#__SEC__#60#;s#__ICONS__#[[1711,1000]]#;s#__FAV__#null#" tests/browser/tools/video-run.mjs | ego-browser nodejs
// 영상을 1920×1080 가짜 화면 공유로 틀고, ICONS([x, y, 크기=32]: 아이콘의 왼쪽 위, 1080p 좌표)를 드래그해 설치기 (버프목록)로 등록한 뒤 2초마다 상태를 적는다
const { open, drag } = await import("file://__ROOT__/tests/browser/prelude.mjs");
const { page, ev, wait } = await open(taskSpace, { connect: true });
await page.evaluate(async ({ url, from }) => {
  const v = document.createElement("video"); v.muted = true; v.src = url; await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error("영상을 못 엶")); });
  v.currentTime = from; await new Promise(r => { v.onseeked = r; }); window.__v = v; __fake.resize(1920, 1080);
  const g = __fake.cv.getContext("2d"); g.imageSmoothingQuality = "high"; g.fillRect = () => {};   // 가짜 화면의 배경 칠하기를 막는다(영상 위에 덧칠됨)
  setInterval(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(v, 0, 0, 1920, 1080); }, 33);
}, { url: encodeURI("__VIDEO__"), from: __FROM__ });
await wait(1500);
const FAV = __FAV__;   // [x0, y0, x1, y1](1080p) 또는 null: 버프 즐겨찾기 창
if (FAV) { await page.click("#btnFav"); await wait(900); await drag(page, ...FAV); await wait(600); console.log("즐겨찾기", await ev(() => JSON.stringify(store.fav) + " " + document.querySelector("#watchNote").textContent)); }
for (const [x, y, z = 32] of __ICONS__) {
  await page.click("#btnAdd"); await ev(() => [...document.querySelectorAll("#addMenu button")].find(b => b.textContent === "설치기 (버프목록)").click()); await wait(900);
  await drag(page, x, y, x + z, y + z); await wait(500);
  console.log("등록", x, y, await ev(() => document.querySelector("#banner").classList.contains("on") ? document.querySelector("#bannerText").textContent : document.querySelector("#watchNote").textContent));
  await ev(() => { if (document.querySelector("#banner").classList.contains("on")) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
}
await ev(() => { __fake.reset(); __v.play(); });
for (let i = 0; i < __SEC__ / 2; i++) { await wait(2000);
  console.log(await ev(() => `${__v.currentTime.toFixed(0)}s ` + store.targets.filter(t => t.enabled && t.kind !== "rune").map(t => { const s = states[t.id] || {}; return `${t.name}: ${document.querySelector(`#card-${t.id} [data-s=status]`).textContent} ${(s.score || 0).toFixed(2)}@${s.pos ? Math.round(s.pos.x) : "-"} ${(s.ms || 0).toFixed(0)}ms`; }).join(" | "))); }
console.log("말한 알림", JSON.stringify(await ev(() => __fake.spoken)));
