// 재획 프레임 도구(묶음 8 계획 Task 7~11). DIR = 모은 프레임 폴더(<시각ms>.png + log.jsonl).
//   node tests/tools/hunt-frames.mjs view  FRAME.png x y w h k OUT.png   확대 그림(눈으로 보기)
//   node tests/tools/hunt-frames.mjs cut   FRAME.png x y w h OUT.png     원본 크기로 자르기(템플릿)
//   node tests/tools/hunt-frames.mjs track DIR NAME TPL.png              프레임마다 아이콘 자리 → DIR/track-NAME.json
//   node tests/tools/hunt-frames.mjs clip  DIR NAME FROM_MS TO_MS        진짜 구간 밖의 찾음을 지운다(track 다음, ocr 전에)
//   node tests/tools/hunt-frames.mjs ocr   DIR NAME                      자리마다 숫자 읽기 → DIR/ocr-NAME.json
//   node tests/tools/hunt-frames.mjs truth DIR NAME                      노란 숫자로 끝 시각 → DIR/truth-NAME.json, 분이 바뀌는 프레임
//   node tests/tools/hunt-frames.mjs glyphs DIR NAME                     작은 흰 숫자 글자 모양 → BUFF_MIN_GLYPHS
//   node tests/tools/hunt-frames.mjs fixture DIR OUT.js NAME...          아이콘 조각 시험 데이터
//   node tests/tools/hunt-frames.mjs bars  DIR OUT.js T1,T2,... N1,N2,...  버프창 조각 시험 데이터(T=재획 있음, N=없음. 항목을 시각:x:y:w:h로 쓰면 그만큼만)
//   node tests/tools/hunt-frames.mjs score DIR [STEP] [--icons] [--manual TPL.png]  내장 아이콘(PRESETS.hunt) 일치도: 재획 있는/없는 프레임
//   node tests/tools/hunt-frames.mjs timeline DIR OUT.js NAME...         프레임마다 감지·읽은 값 시험 데이터
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { decodePng } from '../png.js';
import { detect } from '../sim.js';
import { toGray, prepTemplate, matchTemplate, skipMask } from '../../src/core/match.js';
import * as D from '../../src/core/detect-core.js';
import { PRESETS } from '../../src/core/targets.js';
import { KINDS } from '../../src/core/kinds.js';
import '../../src/core/hunt.js';

const [cmd, ...a] = process.argv.slice(2);
const load = f => decodePng(fs.readFileSync(f));
const frames = dir => fs.readdirSync(dir).filter(f => /^\d+\.png$/.test(f)).sort().map(f => ({ t: +f.slice(0, -4), file: path.join(dir, f) }));
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const crop = (d, x, y, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = ((y + j) * d.W + x + i) * 4, q = (j * w + i) * 4; for (let c = 0; c < 4; c++) o[q + c] = d.px[s + c]; } return o; };
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function png(px, W, H) {
  const raw = Buffer.alloc((W * 4 + 1) * H); for (let y = 0; y < H; y++) Buffer.from(px.buffer, px.byteOffset + y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
  const chunk = (type, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(type), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const rgbB64 = (px, w, h) => { const rgb = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) { rgb[i * 3] = px[i * 4]; rgb[i * 3 + 1] = px[i * 4 + 1]; rgb[i * 3 + 2] = px[i * 4 + 2]; } return zlib.brotliCompressSync(rgb).toString('base64'); };
// 버프창 조각(bars)은 게임 화면이 많아 RGB를 그대로 압축하면 크다. PNG처럼 왼쪽·위·왼쪽 위로 예측한 차이(Paeth)를 압축한다(약 15~20% 작다)
const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
const paethB64 = (px, w, h) => { const o = Buffer.alloc(w * h * 3), v = (x, y, c) => x < 0 || y < 0 ? 0 : px[(y * w + x) * 4 + c];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) o[(y * w + x) * 3 + c] = (v(x, y, c) - paeth(v(x - 1, y, c), v(x, y - 1, c), v(x - 1, y - 1, c))) & 255;
  return zlib.brotliCompressSync(o, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24 } }).toString('base64'); };
const RGBA_OF_PAETH = `const paeth=(a,b,c)=>{ const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c); return pa<=pb&&pa<=pc?a:pb<=pc?b:c; };
export function rgbaOf(o){ const d=zlib.brotliDecompressSync(Buffer.from(o.rgb,'base64')), w=o.w, px=new Uint8ClampedArray(w*o.h*4), v=(x,y,c)=>x<0||y<0?0:px[(y*w+x)*4+c];
  for(let y=0;y<o.h;y++) for(let x=0;x<w;x++){ const i=(y*w+x)*4; for(let c=0;c<3;c++) px[i+c]=(d[(y*w+x)*3+c]+paeth(v(x-1,y,c),v(x,y-1,c),v(x-1,y-1,c)))&255; px[i+3]=255; }
  return px; }
`;
const RGBA_OF = `export function rgbaOf(o){ const rgb=zlib.brotliDecompressSync(Buffer.from(o.rgb,'base64')), px=new Uint8ClampedArray(o.w*o.h*4); for(let i=0,j=0;i<o.w*o.h;i++,j+=3){ px[i*4]=rgb[j]; px[i*4+1]=rgb[j+1]; px[i*4+2]=rgb[j+2]; px[i*4+3]=255; } return px; }\n`;
// 자리 찾기용 마스크: 가운데 노란 숫자 띠와 왼쪽 아래 작은 숫자 자리를 빼고 잰다(10분 이상·미만 모두에 맞게)
const TRACK_SKIP = [[0, 0.27, 1, 0.78], [0, 0.55, 0.7, 1]], TRACK_MIN = 0.8;
const remainOf = (E, t) => (E - t) / 1000;

if (cmd === 'view' || cmd === 'cut') {
  const [f, x, y, w, h, k, out] = cmd === 'view' ? a : [...a.slice(0, 5), '1', a[5]];
  const d = load(f), K = +k, px = crop(d, +x, +y, +w, +h), W = +w * K, H = +h * K, o = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = (Math.floor(j / K) * +w + Math.floor(i / K)) * 4, q = (j * W + i) * 4; for (let c = 0; c < 4; c++) o[q + c] = px[s + c]; }
  fs.writeFileSync(out, png(o, W, H)); console.log(`${out} ${W}×${H}`);
}

if (cmd === 'track') {
  const [dir, name, tplFile] = a, T = load(tplFile), tg = prepTemplate(toGray(T.px, T.W * T.H), T.W, T.H, skipMask(T.W, T.H, TRACK_SKIP));
  const out = []; let last = null;
  for (const f of frames(dir)) {
    const d = load(f.file), g = toGray(d.px, d.W * d.H);
    const search = r => { const sub = new Float32Array(r.w * r.h); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) sub[y * r.w + x] = g[(r.y + y) * d.W + r.x + x]; const m = matchTemplate(sub, r.w, r.h, tg); return { score: m.score, x: r.x + m.x, y: r.y + m.y }; };
    let m = null;
    if (last) { const R = 60, x0 = Math.max(0, last.x - R), y0 = Math.max(0, last.y - R); m = search({ x: x0, y: y0, w: Math.min(d.W, last.x + T.W + R) - x0, h: Math.min(d.H, last.y + T.H + R) - y0 }); }
    if (!m || m.score < TRACK_MIN) m = search({ x: 0, y: 0, w: d.W, h: d.H });
    if (m.score >= TRACK_MIN) last = m;
    out.push({ t: f.t, score: +m.score.toFixed(3), x: m.x, y: m.y, w: T.W, h: T.H });
  }
  fs.writeFileSync(path.join(dir, `track-${name}.json`), JSON.stringify(out));
  const on = out.filter(o => o.score >= TRACK_MIN);
  console.log(`${name}: ${out.length}장 중 ${on.length}장 찾음(${TRACK_MIN} 이상). 처음 ${on.length && new Date(on[0].t).toISOString()}, 마지막 ${on.length && new Date(on[on.length - 1].t).toISOString()}`);
}

// 진짜 구간(FROM~TO, ms) 밖의 찾음을 지운다. 2026-12-02 프레임: 켜기 전·끝난 뒤에는 비슷한 다른 아이콘을 0.80~0.83으로 잡았다(재획비 574장 중 311장)
if (cmd === 'clip') {
  const [dir, name, from, to] = a, f = path.join(dir, `track-${name}.json`), tr = json(f).map(o => o.t < +from || o.t > +to ? { ...o, score: 0 } : o);
  fs.writeFileSync(f, JSON.stringify(tr)); console.log(`${name}: ${tr.filter(o => o.score >= TRACK_MIN).length}장 남김(${new Date(+from).toISOString()} ~ ${new Date(+to).toISOString()})`);
}

if (cmd === 'ocr') {
  const [dir, name] = a, tr = json(path.join(dir, `track-${name}.json`));
  const out = tr.map(o => {
    if (o.score < TRACK_MIN) return { t: o.t, vis: false };
    const px = crop(load(path.join(dir, `${o.t}.png`)), o.x, o.y, o.w, o.h), y = D.ocrBuffTimer(px, o.w, o.h), m = D.ocrBuffMinutes ? D.ocrBuffMinutes(px, o.w, o.h) : null;
    return { t: o.t, vis: true, yellow: y && y.value, ytext: y && y.text, min: m && m.value };
  });
  fs.writeFileSync(path.join(dir, `ocr-${name}.json`), JSON.stringify(out));
  console.log(`${name}: 보임 ${out.filter(o => o.vis).length}장, 노란 숫자 ${out.filter(o => o.yellow != null).length}장, 작은 숫자 ${out.filter(o => o.min != null).length}장`);
}

// 노란 숫자(초)를 읽은 프레임마다 끝 시각 = 찍힌 시각 + 값 - 0.5초(남은 초를 올림해 찍는다고 보고 가운데). 가운데값을 끝 시각으로 쓴다
if (cmd === 'truth') {
  const [dir, name] = a, oc = json(path.join(dir, `ocr-${name}.json`));
  const ends = oc.filter(o => o.yellow != null).map(o => o.t + (o.yellow - 0.5) * 1000).sort((p, q) => p - q);
  if (!ends.length) { console.log('노란 숫자를 읽은 프레임이 없어요'); process.exit(1); }
  const E = ends[ends.length >> 1], off = ends.filter(e => Math.abs(e - E) > 1500).length;
  fs.writeFileSync(path.join(dir, `truth-${name}.json`), JSON.stringify({ end: E }));
  console.log(`${name}: 끝 시각 ${new Date(E).toISOString()} (읽은 ${ends.length}장 중 1.5초 넘게 어긋난 것 ${off}장)`);
  const vis = oc.filter(o => o.vis);   // 남은 분(내림)이 바뀌는 앞뒤 프레임: view로 열어 작은 숫자가 언제 바뀌는지 눈으로 본다
  for (let i = 1; i < vis.length; i++) { const r0 = remainOf(E, vis[i - 1].t), r1 = remainOf(E, vis[i].t);
    if (r1 >= 540 && Math.floor(r0 / 60) !== Math.floor(r1 / 60)) console.log(`  남은 ${r0.toFixed(1)}s → ${r1.toFixed(1)}s : ${vis[i - 1].t}.png → ${vis[i].t}.png`); }
}

// 작은 흰 숫자 글자 모양: 끝 시각으로 구한 남은 분(내림)을 정답으로, 숫자 덩어리 둘(십의 자리, 일의 자리)을 모은다. 분이 바뀌는 앞뒤 1초는 뺀다
if (cmd === 'glyphs') {
  const [dir, name] = a, tr = json(path.join(dir, `track-${name}.json`)), { end: E } = json(path.join(dir, `truth-${name}.json`));
  const shapes = {}, heights = {}; let used = 0, skipped = 0;
  for (const o of tr) {
    const r = remainOf(E, o.t); if (o.score < TRACK_MIN || r < 602 || r % 60 < 1 || r % 60 > 59) continue;
    const px = crop(load(path.join(dir, `${o.t}.png`)), o.x, o.y, o.w, o.h), blobs = D.buffMinuteBlobs(px, o.w, o.h), truth = String(Math.floor(r / 60));
    for (const b of blobs) { const k = (b.h / o.h).toFixed(2); heights[k] = (heights[k] || 0) + 1; }
    if (blobs.length !== 2) { skipped++; continue; }
    blobs.forEach((b, i) => { const rows = []; for (let y = 0; y < b.h; y++) { let s = ''; for (let x = 0; x < b.w; x++) s += b.on(x, y) ? '#' : '.'; rows.push(s); }
      const key = rows.join(' '); (shapes[truth[i]] ||= {})[key] = (shapes[truth[i]][key] || 0) + 1; });
    used++;
  }
  console.log(`쓴 프레임 ${used}장, 덩어리가 둘이 아니라 뺀 프레임 ${skipped}장. 덩어리 높이/아이콘 높이 분포 ${JSON.stringify(heights)}`);
  const keep = {};
  for (const [ch, m] of Object.entries(shapes).sort()) { const tot = Object.values(m).reduce((p, q) => p + q, 0);
    keep[ch] = Object.entries(m).filter(([, n]) => n >= Math.max(2, 0.05 * tot)).sort((p, q) => q[1] - p[1]).map(([k]) => k);
    console.log(`'${ch}': ${tot}번, 모양 ${Object.keys(m).length}가지 → ${keep[ch].length}가지 남김`); }
  console.log('export const BUFF_MIN_GLYPHS=' + JSON.stringify(keep).replace(/"/g, "'") + ';');
}

// 아이콘 조각 시험 데이터: 아이콘마다 분 값마다 2장(10분 이상), 노란 숫자 약 30장 + 마지막 12초, 사라진 뒤 그 자리 10장. r: 남은 초(끝 시각에서 계산)
if (cmd === 'fixture') {
  const [dir, out, ...names] = a, items = [];
  for (const name of names) {
    const tr = json(path.join(dir, `track-${name}.json`)), { end: E } = json(path.join(dir, `truth-${name}.json`)), on = tr.filter(o => o.score >= TRACK_MIN), pick = new Set();
    const byMin = {}; for (const o of on) { const r = remainOf(E, o.t); if (r >= 602 && r % 60 >= 1 && r % 60 <= 59) (byMin[Math.floor(r / 60)] ||= []).push(o); }
    for (const l of Object.values(byMin)) { pick.add(l[0]); pick.add(l[l.length >> 1]); }
    const ys = on.filter(o => { const r = remainOf(E, o.t); return r > 0.5 && r < 598; }), step = Math.max(1, Math.floor(ys.length / 30));
    ys.forEach((o, i) => { if (i % step === 0 || remainOf(E, o.t) < 12) pick.add(o); });
    const last = on[on.length - 1];
    for (const o of [...pick].sort((p, q) => p.t - q.t)) items.push({ name, t: o.t, w: o.w, h: o.h, r: +remainOf(E, o.t).toFixed(2), gone: false, rgb: rgbB64(crop(load(path.join(dir, `${o.t}.png`)), o.x, o.y, o.w, o.h), o.w, o.h) });
    // 사라진 뒤: 마지막으로 찾은 때 + 3초부터(경쿠는 노란 숫자로 구한 끝보다 약 10초 늦게 사라졌다, 2026-12-02)
    for (const o of tr.filter(o => o.t > last.t + 3000).slice(0, 10)) items.push({ name, t: o.t, w: last.w, h: last.h, r: null, gone: true, rgb: rgbB64(crop(load(path.join(dir, `${o.t}.png`)), last.x, last.y, last.w, last.h), last.w, last.h) });
  }
  fs.writeFileSync(out, `// 실제 화면 공유 프레임(${new Date(items[0].t).toISOString().slice(0, 10)})에서 자른 재획 아이콘 시험 데이터 ${items.length}장(tests/tools/hunt-frames.mjs fixture).\n// r: 남은 초(노란 숫자로 구한 끝 시각에서 계산). 10분 이상이면 작은 흰 숫자가 floor(r/60)이어야 한다. gone: 아이콘이 사라진 뒤 그 자리\nimport zlib from 'node:zlib';\nexport const HUNT_LIVE=${JSON.stringify(items)};\n${RGBA_OF}`);
  console.log(`${out}: ${items.length}장`);
}

// 버프창 조각 시험 데이터(내장 아이콘 찾기용): T=재획 아이콘이 있는 프레임 시각들, N=없는 프레임 시각들. 항목을 시각:x:y:w:h로 쓰면 그 사각형만 자른다(파일 크기)
if (cmd === 'bars') {
  const [dir, out, T, N] = a, items = [];
  for (const [list, has] of [[T, true], [N, false]]) for (const e of list.split(',')) { const [t, ...r] = e.split(':'), d = load(path.join(dir, `${t}.png`));
    const [x, y, w, h] = r.length === 4 ? r.map(Number) : [0, 0, d.W, d.H]; items.push({ t: +t, has, x, y, w, h, rgb: paethB64(crop(d, x, y, w, h), w, h) }); }
  fs.writeFileSync(out, `// 실제 화면 공유 프레임(${new Date(items[0].t).toISOString().slice(0, 10)}, 메이플 창 1366×796의 오른쪽 45%·위쪽)에서 자른 버프창 시험 데이터 ${items.length}장(tests/tools/hunt-frames.mjs bars).\n// has: 재획비·경쿠 아이콘이 있는지. x·y: 프레임 안에서 자른 자리. rgb: Paeth 예측 차이(PNG와 같은 방식)를 brotli로 압축\nimport zlib from 'node:zlib';\nexport const HUNT_BARS=${JSON.stringify(items)};\n${RGBA_OF_PAETH}`);
  console.log(`${out}: ${items.length}장, ${(fs.statSync(out).size / 1024).toFixed(0)}KB`);
}

// 내장 아이콘 일치도: 프레임마다 sim.detect(앱과 같은 순서)로 가장 높은 점수. 있음 = 아이콘마다 clip한 track의 처음~마지막 찾음 사이(가려져 track이 놓친 프레임도 있음으로 센다).
// STEP(기본 5): STEP장에 한 장. --icons: 아이콘(name)마다 따로 재서 그 아이콘이 있을 때 최저·없을 때 최고.
// --manual TPL.png: 직접 등록 경로(KINDS.hunt.tplVariants. 앱처럼 배율 1, 색 확인·크기 맞추기 없음. 검색 영역은 프레임 전체)
// 기준값(KINDS.hunt.defaultThreshold) 아래로 떨어진 있음 프레임은 이어진 구간으로 묶어 보인다(몇 초짜리 가림인지 보려고)
if (cmd === 'score') {
  const [dir, ...opt] = a, step = +(opt.find(o => /^\d+$/.test(o)) || 5), mi = opt.indexOf('--manual'), th = KINDS.hunt.defaultThreshold ?? 0.8;
  let cands = PRESETS.hunt.icons, scales = PRESETS.hunt.scales;
  if (mi >= 0) { const b = fs.readFileSync(opt[mi + 1]), d = decodePng(b); cands = KINDS.hunt.tplVariants({ url: 'data:image/png;base64,' + b.toString('base64'), w: d.W, h: d.H }); scales = [1]; }
  const iv = fs.readdirSync(dir).filter(f => /^track-.*\.json$/.test(f)).map(f => { const on = json(path.join(dir, f)).filter(o => o.score >= TRACK_MIN); return { name: f.slice(6, -5), from: on[0].t, to: on[on.length - 1].t }; });
  const inIv = (t, name) => iv.some(v => (!name || v.name === name) && t >= v.from && t <= v.to);
  const kst = t => new Date(t + 9 * 3600e3).toISOString().slice(11, 19), names = opt.includes('--icons') && mi < 0 ? [...new Set(cands.map(c => c.name))] : [];
  const rows = [];
  for (const [i, f] of frames(dir).entries()) { if (i % step) continue;
    const d = load(f.file), g = toGray(d.px, d.W * d.H), run = c => detect(g, d.W, d.H, c, scales, null, { px: d.px, sweepMin: mi >= 0 ? 2 : 0.4 }).best, b = run(cands);
    rows.push({ t: f.t, has: inIv(f.t), s: +b.score.toFixed(3), n: b.ig.name, vid: b.ig.vid, at: `${Math.round(b.pos.x)},${Math.round(b.pos.y)}`, per: Object.fromEntries(names.map(n => [n, +run(cands.filter(c => c.name === n)).score.toFixed(3)])) }); }
  const fmt = o => `${kst(o.t)} ${o.s} ${o.n || ''}/${o.vid}@(${o.at})`, pos = rows.filter(o => o.has), neg = rows.filter(o => !o.has);
  const lo = Math.min(...pos.map(o => o.s)), hi = Math.max(...neg.map(o => o.s));
  console.log(`${mi >= 0 ? '직접 등록 ' + path.basename(opt[mi + 1]) : '내장 아이콘'}: 재획 있음 ${pos.length}장 최저 ${lo}, 없음 ${neg.length}장 최고 ${hi}, 차 ${(lo - hi).toFixed(3)}`);
  console.log(' 있음 낮은 8장:', [...pos].sort((p, q) => p.s - q.s).slice(0, 8).map(fmt).join(' | '));
  console.log(' 없음 높은 8장:', [...neg].sort((p, q) => q.s - p.s).slice(0, 8).map(fmt).join(' | '));
  const runs = []; let cur = null; for (const o of rows) { if (o.has && o.s < th) { if (!cur) runs.push(cur = []); cur.push(o); } else cur = null; }
  console.log(` 기준값 ${th} 아래 있음 구간 ${runs.length}개:`, runs.map(r => `${kst(r[0].t)}~${kst(r[r.length - 1].t)}(${r.length}장, 최저 ${Math.min(...r.map(o => o.s))})`).join(', '), `/ 기준값 넘은 없음 ${neg.filter(o => o.s >= th).length}장`);
  for (const n of names) { const p = rows.filter(o => inIv(o.t, n)), q = rows.filter(o => !inIv(o.t, n)), wp = p.reduce((m, o) => o.per[n] < m.per[n] ? o : m), wq = q.reduce((m, o) => o.per[n] > m.per[n] ? o : m);
    console.log(` ${n}: 있음 ${p.length}장 최저 ${wp.per[n]}(${kst(wp.t)}), 없음 ${q.length}장 최고 ${wq.per[n]}(${kst(wq.t)})`); }
}

// 프레임마다 앱처럼 찾고(sim.detect, PRESETS.hunt) 찾은 자리에서 읽은 값. 시험은 이 값을 틱 순서로 hunt 종류에 넣는다
if (cmd === 'timeline') {
  const [dir, out, ...names] = a, P = PRESETS.hunt, ends = Object.fromEntries(names.map(n => [n, json(path.join(dir, `truth-${n}.json`)).end])), list = [];
  // 아이콘이 실제로 마지막으로 보인 때(clip한 track에서). 경쿠는 노란 숫자로 구한 끝보다 약 10초 늦게 사라졌다(2026-12-02)
  const lastSeen = Object.fromEntries(names.map(n => [n, Math.max(...json(path.join(dir, `track-${n}.json`)).filter(o => o.score >= TRACK_MIN).map(o => o.t))]));
  for (const f of frames(dir)) {
    const d = load(f.file), { best: b } = detect(toGray(d.px, d.W * d.H), d.W, d.H, P.icons, P.scales, null, { px: d.px });
    const x = Math.max(0, Math.round(b.pos.x)), y = Math.max(0, Math.round(b.pos.y)), w = Math.min(d.W - x, Math.round(b.pos.w)), h = Math.min(d.H - y, Math.round(b.pos.h)), px = crop(d, x, y, w, h);
    const yv = D.ocrBuffTimer(px, w, h), mv = D.ocrBuffMinutes(px, w, h);
    list.push({ t: f.t, s: +b.score.toFixed(3), n: b.ig.name, y: yv && yv.value, m: mv && mv.value });
  }
  fs.writeFileSync(out, `// 실제 재획 한 번(${new Date(list[0].t).toISOString().slice(0, 10)})의 프레임마다 내장 아이콘 일치도(s)·찾은 아이콘(n)·노란 숫자(y, 초)·작은 숫자(m, 분)(tests/tools/hunt-frames.mjs timeline).\n// ends: 아이콘마다 노란 숫자로 구한 끝 시각(ms), lastSeen: 아이콘이 마지막으로 보인 프레임 시각(ms)\nexport const HUNT_TIMELINE=${JSON.stringify({ ends, lastSeen, frames: list })};\n`);
  console.log(`${out}: ${list.length}프레임`);
}
