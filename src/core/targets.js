/* ===== 감지 대상 모델 (묶음 1 스펙 3절) + 실행 중 저장소 ===== */
import {normalizeFav} from './fav.js';
import {newState} from './detect-core.js';
import {KINDS,cardStatus} from './kinds.js';
import {PRESET_ICONS} from './preset-data.js';
import {eunNeun} from './util.js';
export const TARGET_MAX=12;
// 내장 3개: 기존 id를 그대로 써서 내 소리 슬롯 키(sol.pre 등)를 이전 없이 이어간다
export const BUILTIN={
  // 기준값 슬라이더는 없다(2026-11-14 사용자 결정). 솔 야누스는 0.75로 고정해 저장된 예전 값(잠시 썼던 0.45 포함)도 덮어쓴다.
  // 0.75로 못 찾던 원인은 기준값이 아니라 아이콘 크기(UI 크기 설정)였다. 크기 맞추기(PRESETS.sweep)로 고쳤다(2026-11-15)
  sol:{kind:'buff',name:'솔 야누스',sayName:'야누스',preset:'sol',threshold:0.75,fixedThreshold:true},
  booster:{kind:'countdown',name:'부스터',preset:'booster',threshold:0.7},
  rune:{kind:'rune',name:'룬',preset:'rune',threshold:0.8},
};
export const thresholdFixed=t=>!!(BUILTIN[t.id]&&BUILTIN[t.id].fixedThreshold);
// 내장 기본 아이콘 세트. 저장하지 않는 코드 상수. 아이콘 이미지는 preset-data.js
// 재획(묶음 8) 아이콘을 잴 때 뺄 자리(아이콘 크기 비율 [x0,y0,x1,y1]). 마스크 하나(b)를 처음부터 끝까지 쓴다: 위 띠(높이 0~0.27)와 오른쪽 아래(높이 0.78~1, 너비 0.62~1)만 잰다.
// 뺄 자리: 가운데 노란 숫자 띠(0.27~0.78), 왼쪽 아래 작은 분 숫자(실제 화면 너비 0~0.5, 높이 0.625~0.97), 경쿠 배수의 숫자 상자(×3의 '3', 너비 0.75~0.9, 높이 0.1~0.35),
// 네 모서리 3×3(둥근 모서리로 게임 화면이 들어온다). 2026-12-02 실제 화면 공유 2372프레임(메이플 창 1366×796, 아이콘 32px, tests/tools/hunt-frames.mjs score)에서 정했다:
//  - 가운데 그림을 재는 마스크(예전 a: 10분 이상용)는 시간만큼 아래에서 차오르는 회색 덮개의 경계가 그림을 지나는 동안 진짜 점수가 떨어졌다(남은 15~10분 5%분위 0.81~0.82).
//    10분 미만에는 노란 숫자 때문에 못 쓴다. 이 마스크 하나로 가린 것 없는 프레임의 진짜 최저가 0.898이었다(덮개 경계가 위 띠를 지나는 마지막 8분 포함)
//  - 배수 글자 전체(너비 0.45~1)를 빼면 경쿠가 1번째 줄의 남색 스킬 아이콘 같은 다른 파란 아이콘과 구별되지 않았다(아래 색 확인을 해도 다른 자리 0.876).
//    그래서 '×' 상자는 남기고 숫자 상자만 뺀다. ×4도 숫자만 다르다고 본다 [사용자. ×4 프레임은 아직 없다]
// 직접 등록한 아이콘(KINDS.hunt.tplVariants)과 내장 아이콘이 같이 쓴다
export const HUNT_TPL_SKIPS={b:[[0,0.27,1,0.78],[0,0.58,0.62,1],[0.72,0,1,0.42],[0,0,0.1,0.1],[0.9,0,1,0.1],[0,0.9,0.1,1],[0.9,0.9,1,1]]};
let huntIcons=null;
// 내장 아이콘의 색 확인(직접 등록한 아이콘은 하지 않는다). 위 마스크를 회색으로만 재면 다른 아이콘이 재획비 0.77·경쿠 0.86까지 맞아 정해진 자리 색을 본다.
// 덮개에 덮이면 색이 바래므로 비율로 본다. 2026-12-02 실제 화면 공유: 진짜 자리에서 재획비 1781프레임 모두, 경쿠 1802프레임 중 1801프레임 통과(못 통과한 하나는
// 버프창 전체가 노란 스킬 빛에 덮인 12:04:37). 색 확인 뒤 다른 자리 최고 재획비 0.737·경쿠 0.680
const HUNT_FILL={
  // 금색 병마개 가운데: 처음 (205,173,40), 덮이면 (114,108,59). 진짜는 (r-b)/r ≥ 0.35, (g-b)/g ≥ 0.39, g/r 0.78~1.11. 주황·빨강 아이콘은 g/r 0.6 안팎, 크림색은 (r-b)/r 0.2 안팎
  재획비:{fillAt:[0.5,0.18], fill:(r,g,b)=>r-b>=0.25*r&&g-b>=0.3*g&&g>=0.7*r&&g<=1.25*r},
  // 왼쪽 위 파란 바탕: 처음 (89,123,222), 덮이면 (60,83,148). 파란 정도 (2b-r-g)/b가 진짜 0.87 이상, 회색으로 0.78 넘게 맞던 남색·청록 스킬 아이콘은 0.54~0.70.
  // (파란 정도 0.81로 통과하는 남색 아이콘도 하나 있었지만 '×' 상자까지 재면 회색 점수가 0.68 아래였다)
  // 보라 아이콘은 파란 정도가 높아도 g < r이라 g ≥ r - 0.1b에서 걸린다(진짜 (g-r)/b는 0.01 이상)
  경쿠:{fillAt:[0.25,0.18], fill:(r,g,b)=>2*b-r-g>=0.8*b&&g>=r-0.1*b},
};
export const PRESETS={
  // sweep: 대략 찾은 자리에서 크기를 2%씩 바꿔 가장 잘 맞는 크기를 찾아 기억한다(core/scan.js). 메이플 UI 크기 설정에 따라 아이콘이 검색 크기 사이에 걸려도 찾는다
  // fill·fillAt: 숫자 띠 바로 위 가운데(가로 0.5, 세로 0.23)가 보라색이어야 야누스. 숫자 띠를 빼고 회색으로만 비교하면 버프 줄 가장자리 같은 엉뚱한 자리가
  // 0.77까지 나왔다(2026-11-15 실제 화면). 야누스 그 자리는 (112,60,144), 엉뚱한 자리는 (123,81,81)
  sol:{scales:[1,1.25,1.5], sweep:true, fillAt:[0.5,0.23], fill:(r,g,b)=>b-g>=40&&b>r, area:f=>({x:Math.round(f.w*0.35),y:0,w:Math.round(f.w*0.65),h:Math.round(f.h*0.3)}), get icons(){ return PRESET_ICONS.sol; }},
  // scanStep: 못 찾았을 때 틱마다 크기 하나씩만 넓게 본다. "◷ 남은시간" 글자는 가로로 길어 크기 4개를 다 보면 1920×1080에서 틱마다 약 500ms(2026-11-14)
  booster:{scales:[0.8,1,1.25,1.5], scanStep:1, sweep:true, area:f=>({x:Math.round(f.w*0.2),y:0,w:Math.round(f.w*0.6),h:Math.round(f.h*0.3)}), get icons(){ return PRESET_ICONS.booster; }},
  // 미니맵은 화면 왼쪽 위. 맵마다 크기가 달라 넉넉하게 잡는다(2026-11-10 스크린샷의 미니맵은 1352×751에서 x 5~205, y 60~155)
  // fill: 찾은 자리 가운데 색 확인. 미니맵의 내 위치(노랑)·다른 사람(분홍) 표시도 흰·검은 테두리라 무늬만으로 0.68까지 나온다(실제 화면). 룬 안쪽은 (221,103,255)
  // fillOnly: 가운데 색이 맞는 자리만 무늬를 잰다. 2026-11-25 실제 화면(1366×796): 룬 색이 맞는 자리는 14만 자리 중 184곳이었고,
  // 화면에 없는 룬을 미니맵 전체에서 재느라 틱마다 약 75~100ms가 들었다. 내장 룬 아이콘은 안쪽 마름모(반지름 3)가 모두 이 색이라 가운데 한 점으로 거른다
  // (tests/match.test.js. 실제 화면의 룬이 실시간 화면 공유 압축으로 가운데 색이 바래는지는 [추정: 안 바랜다] — 룬이 뜬 화면으로 확인 필요)
  rune:{scales:[1,1.25,1.5], area:f=>({x:0,y:0,w:Math.round(f.w*0.35),h:Math.round(f.h*0.4)}), get icons(){ return PRESET_ICONS.rune; },
    fill:(r,g,b)=>r>=160&&b>=200&&g<=170&&b-g>=70, fillOnly:true},
  // 재획(묶음 8): 재물 획득의 비약·경쿠(32×32, w·h는 찾은 상자 크기). 아이콘마다 HUNT_TPL_SKIPS의 마스크로 재고 HUNT_FILL로 색을 본다. 검색 배율·크기 맞추기는 솔 야누스와 같고(버프창 = 화면 오른쪽 위),
  // 높이는 0.35(2026-12-02: 버프 줄이 5~6줄로 늘어 맨 아래 줄이 창 높이의 약 0.295까지 내려왔다)
  hunt:{scales:[1,1.25,1.5], sweep:true, area:f=>({x:Math.round(f.w*0.35),y:0,w:Math.round(f.w*0.65),h:Math.round(f.h*0.35)}),
    get icons(){ return huntIcons||(huntIcons=[['재획비',PRESET_ICONS.huntPotion],['경쿠',PRESET_ICONS.huntCoupon]].flatMap(([name,url])=>Object.entries(HUNT_TPL_SKIPS).map(([vid,skip])=>({name,url,w:32,h:32,vid,skip,...(HUNT_FILL[name]||{})})))); }},
};
// 내장 아이콘 × 검색 크기 후보. 아이콘에 scales가 있으면 그 크기만(실제 배율에서 자른 룬 16×16은 크기 1 하나, 2026-11-28)
export const presetCands=P=>P.icons.flatMap(p=>(p.scales||P.scales).map(s=>({...p,s})));

/* ----- 저장소 v2: 형식·검사·이전 (순수 함수. 저장소 객체를 인자로 받아 node에서 시험한다) ----- */
export const STORE_V1='maple-web-timer-v1', STORE_V2='maple-web-timer-v2', STORE_BROKEN='maple-web-timer-v2-broken';
export const ID_RE=/^(sol|booster|rune|u\d+)$/;                  // sys·grp·manual·m<숫자>는 다른 용도로 예약
export const GROUP_WINDOWS=[5,10,20];
export const defaultGroup=()=>({on:false,windowSec:10});          // 알림 묶기는 기본 꺼짐(사용자 결정)
export function newTarget(id,kind,name,extra){
  return Object.assign({id,kind,name,preset:null,sayName:null,enabled:true,threshold:0.75,area:null,tpl:null,frameW:0,frameH:0,p:KINDS[kind].defaults()},extra||{});
}
export function builtinTarget(id){ const b=BUILTIN[id]; return newTarget(id,b.kind,b.name,{preset:b.preset,threshold:b.threshold,sayName:b.sayName||null}); }
export function defaultStore(){ return {ver:2,seq:0,targets:['sol','booster','rune'].map(builtinTarget),group:defaultGroup(),fav:null}; }
export const validRect=r=>!!r&&['x','y','w','h'].every(k=>Number.isFinite(+r[k]))&&r.w>0&&r.h>0;
// v2를 불러올 때마다 각 대상에 적용: 범위 밖 값은 자르고, 모르는 필드는 보존, 모르는 kind는 지우지 않고 끈다
export function normalizeTarget(t){
  const o=Object.assign({},t); o.id=String(o.id);
  const nm=typeof o.name==='string'?o.name.trim().slice(0,12):'';
  o.name=nm||(BUILTIN[o.id]&&BUILTIN[o.id].name)||o.id;
  o.sayName=(typeof o.sayName==='string'&&o.sayName.trim())?o.sayName.trim().slice(0,12):((BUILTIN[o.id]&&o.name===BUILTIN[o.id].name&&BUILTIN[o.id].sayName)||null);   // 부를 이름: 음성과 알림 문구(토스트·탭 제목·브라우저 알림)에 쓰고, 카드·작은 창·소리 설정에는 name을 보인다. 내장 기본값은 내장 이름일 때만
  o.enabled=typeof o.enabled==='boolean'?o.enabled:true;
  const th=+o.threshold; o.threshold=Number.isFinite(th)?Math.min(0.98,Math.max(0.4,th)):(BUILTIN[o.id]?BUILTIN[o.id].threshold:0.75);
  if(thresholdFixed(o)) o.threshold=BUILTIN[o.id].threshold;   // 저장된 예전 값(0.75 등)도 고정값으로 바꾼다
  o.preset=PRESETS[o.preset]?o.preset:null;
  if(!o.preset&&BUILTIN[o.id]&&BUILTIN[o.id].preset) o.preset=BUILTIN[o.id].preset;   // 내장 아이콘이 나중에 생긴 내장 대상(룬, 2026-11-10). 직접 등록한 아이콘(tpl)이 있으면 그것이 우선
  const kd=KINDS[o.kind]; if(!o.preset&&kd&&kd.defaultPreset&&PRESETS[kd.defaultPreset]) o.preset=kd.defaultPreset;   // 내장 아이콘이 나중에 생긴 종류(재획, 2026-12-02). 직접 등록한 아이콘이 있으면 그것이 우선
  o.frameW=Math.max(0,Math.round(+o.frameW)||0); o.frameH=Math.max(0,Math.round(+o.frameH)||0);
  o.area=validRect(o.area)?{x:+o.area.x,y:+o.area.y,w:+o.area.w,h:+o.area.h}:null;
  o.tpl=o.tpl&&typeof o.tpl.url==='string'&&o.tpl.w>0&&o.tpl.h>0?{url:o.tpl.url,w:o.tpl.w,h:o.tpl.h}:null;
  const k=KINDS[o.kind]; if(!k){ o.enabled=false; return o; }
  o.p=k.normalizeP(Object.assign(k.defaults(),o.p&&typeof o.p==='object'?o.p:{}));
  if(k.fixTarget) k.fixTarget(o);   // 종류가 필드 사이의 관계를 맞춘다(설치기: gainHi>gainLo, nccDim<threshold)
  return o;
}
export function normalizeStore(raw){
  const seen=new Set(), targets=[]; let maxU=0;
  for(const t of raw.targets){
    if(!t||typeof t!=='object'||!ID_RE.test(String(t.id))||seen.has(String(t.id))) continue;
    const m=/^u(\d+)$/.exec(t.id); if(m) maxU=Math.max(maxU,+m[1]);
    if(targets.length>=TARGET_MAX) continue;
    seen.add(String(t.id)); targets.push(normalizeTarget(t));
  }
  const g=raw.group||{}, seq=Number.isFinite(+raw.seq)?Math.floor(+raw.seq):0;
  return {ver:2,seq:Math.max(seq,maxU),targets,group:{on:g.on===true,windowSec:GROUP_WINDOWS.includes(g.windowSec)?g.windowSec:10},fav:normalizeFav(raw.fav)};
}
// 새 대상 id: u + 단조 증가 숫자. 삭제한 id는 다시 쓰지 않으므로 지워진 대상의 내 소리가 새 대상에 붙지 않는다
export function makeId(store){ store.seq=(store.seq||0)+1; return 'u'+store.seq; }
// v1(대상 id별 객체) → v2. 스펙 4.2 표
export function migrateV1(v1){
  const store=defaultStore();
  if(!v1||typeof v1!=='object'||Array.isArray(v1)) return store;
  const b=v1.booster&&typeof v1.booster==='object'?{...v1.booster}:null;
  if(b&&b.ver!==2) Object.assign(b,{tpl:null,area:null,frameW:0,frameH:0,threshold:0.7});   // 예전 부스터 재설정(ver 2 이전 값은 못 씀)
  const src={sol:v1.sol,booster:b,rune:v1.rune};
  store.targets=store.targets.map(t=>{
    const o=src[t.id]; if(!o||typeof o!=='object') return t;
    const m=Object.assign({},t,{enabled:typeof o.enabled==='boolean'?o.enabled:true,area:o.area||null,tpl:o.tpl||null,frameW:o.frameW,frameH:o.frameH});
    if(Number.isFinite(+o.threshold)&&o.threshold!=null) m.threshold=+o.threshold;
    const p=Object.assign({},t.p);
    if(t.id==='sol'&&o.leadSec!=null) p.leadSec=o.leadSec;   // v1의 지속시간은 옮기지 않는다(버프 지속시간 칸을 없앰, 2026-11-11)
    if(t.id==='booster'&&o.leadSec!=null) p.leadSec=o.leadSec;
    if(t.id==='rune'&&o.repeatSec!=null) p.repeatSec=o.repeatSec;
    m.p=p; return normalizeTarget(m);
  });
  return store;
}
export const browserStorage=()=>{ try{ return typeof localStorage!=='undefined'?localStorage:null; }catch(e){ return null; } };
export function saveStore(store,st){ try{ st=st===undefined?browserStorage():st; if(!st) return false; st.setItem(STORE_V2,JSON.stringify(store)); return true; }catch(e){ return false; } }
// status: 'ok'(v2 정상) | 'migrated'(v1에서 이전) | 'fresh'(저장된 것 없음) | 'broken'(v2를 못 읽음). 고아 정리는 ok·migrated일 때만
export function loadStore(st){
  st=st===undefined?browserStorage():st;
  const get=k=>{ try{ return st?st.getItem(k):null; }catch(e){ return null; } };
  const parse=raw=>{ try{ return JSON.parse(raw); }catch(e){ return undefined; } };
  const v2raw=get(STORE_V2);
  if(v2raw!=null){
    const v2=parse(v2raw);
    if(v2&&typeof v2==='object'&&v2.ver===2&&Array.isArray(v2.targets)) return {store:normalizeStore(v2),status:'ok',saveFailed:false};
    try{ st.setItem(STORE_BROKEN,v2raw); }catch(e){}
    return {store:defaultStore(),status:'broken',saveFailed:false};      // v1 이전은 하지 않는다
  }
  const v1raw=get(STORE_V1), v1=v1raw!=null?parse(v1raw):undefined;
  if(v1&&typeof v1==='object'&&!Array.isArray(v1)){
    const store=migrateV1(v1); return {store,status:'migrated',saveFailed:!saveStore(store,st)};   // v1 키는 지우지 않는다
  }
  return {store:defaultStore(),status:'fresh',saveFailed:false};
}
export function checkName(raw,targets,selfId){
  const name=String(raw==null?'':raw).trim();
  if(name.length<1||name.length>12||targets.some(t=>t.id!==selfId&&t.name===name)) return {ok:false,name,msg:'이름을 1~12자로, 다른 대상과 다르게 입력해 주세요'};
  return {ok:true,name,msg:''};
}
// 상태줄과 묶음 5의 PIP가 같이 쓰는 한 행. ctx={src:boolean, frame:{w,h}}
export function targetSnapshot(targets,states,ctx,now){
  return targets.map(t=>{
    const k=KINDS[t.kind], st=states[t.id]||newState();
    if(!k) return {id:t.id,name:t.name,kind:t.kind,enabled:false,stripState:'off',statusText:'이 버전에서 지원하지 않는 종류예요',remainSec:null};
    const s=k.stripState(t,st,now,ctx);
    const cs=cardStatus(t,st,now,ctx);
    return {id:t.id,name:t.name,kind:t.kind,enabled:t.enabled,stripState:s,stripText:k.stripText?k.stripText(t,st,s):null,statusText:cs.text,statusCls:cs.cls,remainSec:k.remainSec(t,st,now)};
  });
}

/* ----- 대상 추가 (순수: 저장소 객체를 바꾸고 결과를 돌려준다. 화면 처리는 app/cards.js) ----- */
export const FULL_MSG=`대상은 ${TARGET_MAX}개까지 둘 수 있어요`;
export function missingBuiltins(targets){ return Object.keys(BUILTIN).filter(id=>!targets.some(t=>t.id===id)); }
// 지웠던 내장 대상을 기본값으로 다시 만든다(원래 id). 같은 이름이 이미 있으면 (기본)을 붙인다
export function addBuiltin(store,id){
  if(!BUILTIN[id]||store.targets.some(t=>t.id===id)) return {ok:false,msg:'이미 목록에 있어요'};
  if(store.targets.length>=TARGET_MAX) return {ok:false,msg:FULL_MSG};
  const t=builtinTarget(id); let name=t.name, n=1;
  while(store.targets.some(x=>x.name===name)){ name=`${t.name} (기본${n>1?' '+n:''})`; n++; }
  t.name=name; store.targets.push(t); return {ok:true,target:t};
}
// 이름만 채운 새 버프. 지속시간·아이콘은 비워 둔다(게임 안 값을 모르므로 미리 채우지 않음)
export function addBuff(store,rawName){
  if(store.targets.length>=TARGET_MAX) return {ok:false,msg:FULL_MSG};
  const c=checkName(rawName,store.targets,null); if(!c.ok) return {ok:false,msg:c.msg};
  const t=newTarget(makeId(store),'buff',c.name,{threshold:0.75}); store.targets.push(t); return {ok:true,target:t};
}

// 종류로 새 대상(사냥 멈춤 등). 종류의 기본 이름(겹치면 번호), 종류별 인스턴스 상한
export function addKindTarget(store,kind){
  const k=KINDS[kind]; if(!k) return {ok:false,msg:'이 버전에서 지원하지 않는 종류예요'};
  if(store.targets.length>=TARGET_MAX) return {ok:false,msg:FULL_MSG};
  const base=k.defaultName||k.label, taken=nm=>store.targets.some(t=>t.name===nm);
  if(store.targets.filter(t=>t.kind===kind).length>=k.maxInstances) return {ok:false,msg:`${eunNeun(k.menuLabel||base)} ${k.maxInstances}개까지 둘 수 있어요`};
  let name;
  if(k.numbered){ let n=1; while(taken(`${base} ${n}`)) n++; name=`${base} ${n}`; }   // 설치기 1, 설치기 2 …
  else { name=base; let n=2; while(taken(name)) name=`${base} ${n++}`; }
  const extra={}; if(k.defaultThreshold!=null) extra.threshold=k.defaultThreshold;
  if(k.defaultPreset&&PRESETS[k.defaultPreset]) extra.preset=k.defaultPreset;   // 내장 아이콘이 있으면 등록 없이 자동 검색(재획)
  const t=newTarget(makeId(store),kind,name,extra); store.targets.push(t); return {ok:true,target:t};
}

/* ----- 이름 바꾸기·순서·삭제 (순수. 화면 처리는 app/cards.js) ----- */
export function renameTarget(store,id,raw){
  const t=store.targets.find(x=>x.id===id); if(!t) return {ok:false,msg:'대상을 찾을 수 없어요'};
  const c=checkName(raw,store.targets,id); if(!c.ok) return {ok:false,msg:c.msg};
  t.name=c.name;
  if(BUILTIN[t.id]) t.sayName=(c.name===BUILTIN[t.id].name)?(BUILTIN[t.id].sayName||null):null;   // 내장 부를 이름은 내장 이름일 때만
  return {ok:true,msg:''};            // id·내 소리 슬롯은 그대로
}
// delta -1(위)·+1(아래). 바뀐 새 위치를 돌려주고, 끝이라 못 움직이면 -1
export function moveTarget(store,id,delta){
  const i=store.targets.findIndex(x=>x.id===id), j=i+delta;
  if(i<0||j<0||j>=store.targets.length) return -1;
  [store.targets[i],store.targets[j]]=[store.targets[j],store.targets[i]]; return j;
}
// 삭제 되돌리기: 같은 위치로 복원(위치가 목록 길이를 넘으면 끝). 그 사이 같은 이름이 생겼으면 (복원)을 붙인다
export function insertTargetAt(store,t,index){
  if(store.targets.some(x=>x.name===t.name)) t.name=t.name.slice(0,6)+' (복원)';
  store.targets.splice(Math.min(index,store.targets.length),0,t);
}
export function deleteConfirmText(name,soundCount){ return `"${name}" 대상을 지울까요?`+(soundCount?` 내 소리 ${soundCount}개도 함께 지워져요.`:''); }
export function ownedSlotKeys(keys,id){ return keys.filter(k=>String(k).split('.')[0]===id); }

/* ----- 상태줄 요약 (스펙 5.6). rows는 targetSnapshot의 행. 켜진 대상이 6개 이상이면 정상은 한 덩어리로 묶는다 ----- */
// 돌려주는 항목: {type:'text',id,text,cls} | {type:'btn',id,label} | {type:'reregAll',ids,n,label} | {type:'okGroup',n,open,label}
export function summarizeStrip(rows,open){
  const group=rows.filter(r=>r.enabled).length>=6;
  const reIds=rows.filter(r=>r.stripState==='rereg').map(r=>r.id);
  const items=[], oks=[]; let reDone=false;
  for(const r of rows){
    const s=r.stripState;
    if(s==='rereg'&&reIds.length>=3){ if(!reDone){ reDone=true; items.push({type:'reregAll',ids:reIds,n:reIds.length,label:`다시 등록 ${reIds.length}개 · 차례로 등록`}); } continue; }
    if(s==='reg'||s==='rereg'){ items.push({type:'btn',id:r.id,label:`${r.name} ${s==='reg'?'등록하기':'다시 등록'}`}); continue; }
    if(s==='ok'&&group){ oks.push(r.name); continue; }
    items.push({type:'text',id:r.id,cls:s==='ok'?'':s,text:r.stripText||(s==='off'?`${r.name} 꺼둠`:s==='unseen'?`${r.name} 아직 못 찾음`:r.name)});
  }
  if(oks.length){ items.push({type:'okGroup',n:oks.length,open:!!open,label:`정상 ${oks.length}개`}); if(open) for(const n of oks) items.push({type:'text',id:null,cls:'',text:n}); }
  return items;
}

/* ----- 내 소리 슬롯 키 = 대상id.이벤트 (묶음 1 스펙 4.4·4.5) ----- */
export const MANUAL_SLOTS=[['manual.pre','미리 알림'],['manual.end','타이머 끝'],['manual.next1','구간 1 → 구간 2'],['manual.next2','구간 2 → 구간 1']];   // 묶음 2 스펙 6.1
// 소리 설정 화면의 행 목록. 대상이 추가·삭제·개명될 때마다 다시 계산한다. opts.manual=false면 수동 타이머(묶음 2) 슬롯을 뺀다
export function slotsOf(targets,opts){
  const out=[], manual=!(opts&&opts.manual===false);
  for(const t of targets){ const k=KINDS[t.kind]; if(!k) continue; for(const e of k.events) if(!e.noSlot) out.push({key:`${t.id}.${e.key}`,group:t.name,label:e.label}); }
  out.push({key:'grp.pre',group:'묶음 알림',label:'미리 알림'});   // 묶음 꺼짐은 없음(꺼짐 알림을 뺌, 2026-11-10)
  if(manual) for(const [key,label] of MANUAL_SLOTS) out.push({key,group:'수동 타이머',label});
  return out;
}
export const RESERVED_OWNER=/^(sys|grp|manual|m\d+)$/;
// 저장된 소리 키 중 지울 것: 소유자가 예약 접두어도 현재 대상도 아닌 것. 저장소를 정상으로 읽었을 때(ok·migrated)만 지운다
export function orphanSlots(keys,targets,status){
  if(status!=='ok'&&status!=='migrated') return [];
  const ids=new Set(targets.map(t=>t.id));
  return keys.filter(k=>{ const owner=String(k).split('.')[0]; return !RESERVED_OWNER.test(owner)&&!ids.has(owner); });
}
