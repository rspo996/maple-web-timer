import {Alerts} from './alerts.js';
import {batch} from './bus.js';
import {STALL_MS,dims,frame,grab,health,setFrameFresh,src,viewCtx} from './capture.js';
import {pipUpdate} from './pip.js';
import {drawPreview,reg} from './register.js';
import {store,targetById} from './store.js';
import {pulse,renderWatch,setNote} from './watch.js';
import {planGroup} from '../core/alerts-core.js';
import {newState,ocrBuffMinutes,ocrBuffTimer,ocrSevenSeg} from '../core/detect-core.js';
import {BUFF_TPL_THRESHOLD,KINDS,isPresetMode,sayName} from '../core/kinds.js';
import {buffListArea} from '../core/install.js';
import {REST_SCALES,RUNE_REST_ICON,restIsGray} from '../core/rune-rest.js';
import {bandMask,diamondMask,findStrips,findStripsSmall,matchTemplate,matchTemplateTop,prepStrips,prepTemplate,skipMask,toGray} from '../core/match.js';
import {nearRect,pickScale,proposals,scanSlice,sweepScales} from '../core/scan.js';
import {scratch} from '../core/scratch.js';
import {createSlowWatch} from '../core/slow-watch.js';
import {PRESETS,presetCands} from '../core/targets.js';
import {favAreaFor} from '../core/fav.js';
export const states={}; export const tplCache={};
export const stateOf=id=>states[id]||(states[id]=newState());
// 모든 대상의 감지 상태를 새로 시작. armed=true는 스크린샷 테스트(처음부터 켜짐 시각을 믿음)
export function resetAllStates(armed){ for(const t of store.targets){ states[t.id]=newState(); if(armed) states[t.id].armed=true; } }

/* ----- 감지 ----- */
// px: 줄인 뒤의 짧은 변. 아이콘이 정하지 않으면 14(설치기 (버프목록)는 24)
export function scaleFor(tw,th,px=14){ return Math.min(1,Math.max(0.25,px/Math.min(tw,th))); }
// band([lo,hi])를 주면 그 가운데 행 띠를 빼고 비교하는 템플릿을 만들고, 축소 검색 뒤 다시 잴 원본 크기 템플릿(full)도 같이 만든다.
// 아이콘의 shape가 'diamond'(내장 룬)면 마름모 안쪽만 비교한다(모서리의 미니맵 배경은 맵마다 다름)
export function loadTpl(t,band){
  const sk=t.skip||null, s=t.s||1, key=t.url+"@"+s+(band?"#"+band.join(","):"")+(t.shape?"#"+t.shape:"")+(t.strips?"#strips"+(t.px||""):"")+(t.fullRes?"#full":"")+(sk?"#"+JSON.stringify(sk):""); const ca=tplCache[key]; if(ca) return ca.ready?ca:null;
  const ent={ready:false}; tplCache[key]=ent;
  const img=new Image(); img.onload=()=>{
    const m=t.crop||0, iw=img.width-2*m, ih=img.height-2*m;
    const drawPx=(w,h)=>{ const {work,wctx}=scratch(); work.width=w; work.height=h; wctx.fillStyle="#000"; wctx.fillRect(0,0,w,h); wctx.drawImage(img,m,m,iw,ih,0,0,w,h); return wctx.getImageData(0,0,w,h).data; }, draw=(w,h)=>toGray(drawPx(w,h),w*h);
    // skip(재획 아이콘): 아이콘 크기 비율 사각형 [x0,y0,x1,y1]들을 빼고 비교한다. band가 있으면 그 띠도 함께 뺀다
    const maskOf=(w,h)=>t.shape==='diamond'?diamondMask(w,h):sk?skipMask(w,h,band?[[0,band[0],1,band[1]],...sk]:sk):band?bandMask(w,h,band[0],band[1]):undefined;
    // fullRes: 줄이지 않고 잰다(실제 배율로 자른 룬 16×16. 14px로 줄이면 같은 화면에서도 0.85로 떨어졌다, 2026-11-28. 룬은 색이 맞는 자리만 재서 가볍다)
    const k=t.fullRes?1:scaleFor(iw*s,ih*s,t.px), w=Math.max(4,Math.round(iw*s*k)), h=Math.max(4,Math.round(ih*s*k));
    const gray=draw(w,h);   // 원본 회색값도 보관(설치기의 밝기 비, 묶음 4 스펙 15-1)
    let full=null;
    if((band||sk)&&k<1){ const fw=Math.max(4,Math.round(iw*s)), fh=Math.max(4,Math.round(ih*s)); full=prepTemplate(draw(fw,fh),fw,fh,maskOf(fw,fh)); }
    // strips(직접 등록한 버프): 숫자 띠 위·아래를 색 채널째로 따로 비교할 값. 드래그에 섞이는 테두리·옆 아이콘 때문에 가장자리 10%는 뺀다
    const sw=Math.max(4,Math.round(iw*s)), sh=Math.max(4,Math.round(ih*s)), strips=t.strips&&band?prepStrips(drawPx(sw,sh),sw,sh):null;   // 내장 그림은 검색 크기 s로 늘려 잰다(직접 등록은 s=1)
    Object.assign(ent,{k,m:m*s,ready:true,gray,full,strips},prepTemplate(gray,w,h,maskOf(w,h)));
  }; img.src=t.url; return null;
}
// 축소 검색으로 찾은 위치(x,y: 원본 화면 좌표) 주변 ±R px를 원본 해상도로 다시 잰다. 축소하면 숫자 띠를 뺀 템플릿이 작아져 다른 아이콘과 점수 차가 줄어들기 때문
export function refineAt(source,tp,x,y,R){
  const x0=Math.max(0,Math.round(x)-R), y0=Math.max(0,Math.round(y)-R);
  const W=Math.min(frame.w,Math.round(x)+tp.w+R)-x0, H=Math.min(frame.h,Math.round(y)+tp.h+R)-y0;
  if(W<tp.w||H<tp.h) return null;
  const {work,wctx}=scratch(); work.width=W; work.height=H; wctx.drawImage(source,x0,y0,W,H,0,0,W,H);
  const r=matchTemplate(toGray(wctx.getImageData(0,0,W,H).data,W*H),W,H,tp);
  return {score:r.score,x:x0+r.x,y:y0+r.y};
}
// pos 상자 안 (fx, fy) 비율 지점(기본은 가운데) 3×3의 평균 색이 fill(r,g,b)을 만족하는지
export function fillAt(source,pos,fill,fx=0.5,fy=0.5){
  const x=Math.round(pos.x+pos.w*fx-1.5), y=Math.round(pos.y+pos.h*fy-1.5);
  if(x<0||y<0||x+3>frame.w||y+3>frame.h) return false;
  const {work,wctx}=scratch(); work.width=3; work.height=3; wctx.drawImage(source,x,y,3,3,0,0,3,3);
  const d=wctx.getImageData(0,0,3,3).data; let r=0,g=0,b=0; for(let i=0;i<36;i+=4){ r+=d[i]; g+=d[i+1]; b+=d[i+2]; }
  return fill(r/9,g/9,b/9);
}
export function areaOf(t){
  if(t.area&&(t.tpl||(KINDS[t.kind]&&KINDS[t.kind].needsTemplate===false))) return t.area;   // 사냥 멈춤처럼 템플릿 없이 영역만 쓰는 종류
  if(isPresetMode(t)&&frame.w) return (t.p&&favAreaFor(t.p.map,frame))||PRESETS[t.preset].area(frame);   // 룬은 지정한 미니맵 자리가 있으면 그 안만   // 내장 아이콘: 솔 야누스는 오른쪽 위, 부스터는 위쪽 가운데, 룬은 왼쪽 위(미니맵)
  return null;
}
// 후보 하나(c)를 화면의 사각형 r 안에서 잰다. {score, t, pos}. r이 템플릿보다 작으면 일치도 0(예전처럼 "없음"으로 센다)
function measureIn(source,c,tp,r,P,t){
  const W=Math.round(r.w*tp.k), H=Math.round(r.h*tp.k);
  if(W<tp.w||H<tp.h) return {score:0,t:c,pos:{x:r.x,y:r.y,w:c.w*(c.s||1),h:c.h*(c.s||1)}};
  const {work,wctx}=scratch(); work.width=W; work.height=H; wctx.drawImage(source,r.x,r.y,r.w,r.h,0,0,W,H);
  const rgba=wctx.getImageData(0,0,W,H).data, gray=toGray(rgba,W*H);
  if(tp.strips){ let b;
    if(tp.k<1){ const rw=Math.round(r.w), rh=Math.round(r.h); work.width=rw; work.height=rh; wctx.drawImage(source,r.x,r.y,rw,rh,0,0,rw,rh);
      b=findStripsSmall(wctx.getImageData(0,0,rw,rh).data,rw,rh,gray,W,H,tp.k,tp,tp.strips,c.ok); }
    else b=findStrips(rgba,gray,W,H,tp,tp.strips,c.ok);
    return {score:b.score,t:c,pos:{x:r.x+b.x,y:r.y+b.y,w:c.w,h:c.h}}; }
  // 한 자리를 원본 크기로 다시 재고(refineAt) 상자로
  const at=m=>{ let score=m.score, x=r.x+m.x/tp.k, y=r.y+m.y/tp.k;
    if(tp.full){ const f=refineAt(source,tp.full,x,y,Math.ceil(1/tp.k)+1); if(f){ score=f.score; x=f.x; y=f.y; } }
    return {score,t:c,pos:{x:x-tp.m,y:y-tp.m,w:c.w*(c.s||1),h:c.h*(c.s||1)}}; };
  // 색 확인은 아이콘마다 정할 수 있다(재획: 재획비·경쿠, 묶음 8). 없으면 내장 세트의 값
  const fill=!t.tpl&&(c.fill||(P&&P.fill)), fillPt=c.fillAt||(P&&P.fillAt)||null, fillOnly=c.fillOnly??(P&&P.fillOnly);
  if(!fill) return at(matchTemplate(gray,W,H,tp));
  // 내장 룬·솔 야누스: 무늬는 비슷해도 정해진 자리 색이 다르면 아니다. 회색 무늬 1등이 색에서 걸러져도 진짜를 놓치지 않게
  // 상위 FILL_TOP 자리를 보고, 색 확인을 통과한 자리 중 가장 높은 것을 쓴다(2026-11-15: 다른 버프 아이콘이 야누스보다 회색 무늬 점수가 높았다)
  // 줄인 화면에서도 색 확인 자리를 미리 보고, 그 색이 맞는 자리 상위 FILL_TOP개를 더 본다(2026-11-21: 회색 점수만으로는 야누스가 29등으로 밀렸다)
  const [fx,fy]=fillPt||[0.5,0.5], ox=(c.w*(c.s||1)*fx-tp.m)*tp.k, oy=(c.h*(c.s||1)*fy-tp.m)*tp.k;
  const okSmall=(x,y)=>{ const px=Math.round(x+ox), py=Math.round(y+oy); if(px<0||py<0||px>=W||py>=H) return false; const i=(py*W+px)*4; return fill(rgba[i],rgba[i+1],rgba[i+2]); };
  let best=null, first=null;
  for(const m of matchTemplateTop(gray,W,H,tp,FILL_TOP,okSmall,!!fillOnly)){   // fillOnly(룬): 색이 맞는 자리만 잰다
    const o=at(m); if(!first) first=o;
    if(fillAt(source,o.pos,fill,fx,fy)&&(!best||o.score>best.score)) best=o;
  }
  return best||{...first,score:0};
}
export const FILL_TOP=12;
// 템플릿 매칭으로 대상을 찾는다. buff·countdown·rune이 공용(KINDS.detect의 기본값). 돌려주는 값은 {score, pos} 또는 null
function detectIn(t, source, a, ai){
  // 기본 아이콘은 UI 배율이 달라도 찾도록 여러 크기로 검색. 한 번 찾으면 그 크기부터 먼저 확인
  const P=t.preset&&PRESETS[t.preset];
  // 직접 등록한 아이콘도 종류가 비교에서 뺄 자리를 붙인 후보로 바꿀 수 있다(재획: 숫자·배수·모서리를 뺀 마스크, KINDS.hunt.tplVariants)
  const K=KINDS[t.kind], cands=t.tpl?(K&&K.tplVariants?K.tplVariants(t.tpl):[t.tpl]):presetCands(P);
  const st=stateOf(t.id), sweep=!t.tpl&&P&&P.sweep;
  // 기억한 후보. 크기 맞추기로 고른 크기는 검색 크기 목록에 없으므로 아이콘에 그 크기를 붙여 만든다
  const ck=x=>x.url+'|'+(x.vid||'');   // 같은 그림을 다른 마스크로 쓰는 후보(vid)를 구분하는 키
  const remembered=()=>{ const p=sweep&&P.icons.find(p=>ck(p)===st.hit.key); return p?{...p,s:st.hit.s}:null; };
  const hit=st.hit&&(cands.find(x=>ck(x)===st.hit.key&&x.s===st.hit.s)||remembered());
  const band=KINDS[t.kind]&&KINDS[t.kind].timerBand||null;   // 버프: 남은 시간 숫자 띠를 빼고 비교
  // 1) 지난번에 찾은 후보를 그 자리 주변에서만 다시 잰다(넓게 찾는 것보다 수십 배 가볍다, core/scan.js).
  //    크기 맞추기를 아직 못 끝냈으면(템플릿 준비 중) 넓게 찾기로 넘어가 다시 맞춘다
  if(hit&&st.hitPos&&(!sweep||st.hit.tuned)){
    const tp=loadTpl(hit,band), r=tp&&nearRect(st.hitPos,a), m=r&&measureIn(source,hit,tp,r,P,t);
    if(m&&m.score>=t.threshold){ st.hitPos=m.pos; return m; }
  }
  // 직접 등록한 버프의 넓게 찾기는 원본 크기라 영역이 크면 무겁다. 걸린 시간의 WIDE_REST배만큼 쉬었다 다시 찾는다(38ms면 매 틱, 150ms면 1.5초마다)
  const wide=!!cands[0].strips, w0=performance.now(); const wk='wideAt'+ai; if(wide&&w0<(st[wk]||0)) return null;
  // 2) 넓게 찾기. 내장 아이콘에 scanStep이 있으면 후보를 틱마다 그 개수씩 돌아가며 본다(부스터)
  const order=hit?[hit,...cands.filter(x=>!(ck(x)===ck(hit)&&x.s===hit.s))]:cands;
  const step=!t.tpl&&P&&P.scanStep, sl=scanSlice(cands.length,st.scanAt||0,step); st.scanAt=sl.next;
  const list=step?sl.idx.map(i=>cands[i]):order;
  let best=null; const seen=[];
  for(const c of list){
    const tp=loadTpl(c,band); if(!tp) continue;
    if(best&&best.score>=t.threshold&&c!==list[0]) break;
    const m=measureIn(source,c,tp,a,P,t); seen.push(m);
    if(!best||m.score>best.score) best=m;
  }
  if(wide){ const w1=performance.now(); st[wk]=w1+(w1-w0)*WIDE_REST; }
  // 3) 크기 맞추기: 대략 찾은 자리 몇 곳에서 크기를 2%씩 바꿔 다시 잰다. 이미 맞춘 크기로 찾았으면 건너뛴다.
  //    기준값에 못 미친 후보(야누스가 없을 때 비슷한 다른 아이콘 등)는 SWEEP_GAP_MS에 한 번만 다시 해 본다
  let tuned=!!(best&&st.hit&&st.hit.tuned&&ck(best.t)===st.hit.key&&best.t.s===st.hit.s);
  if(sweep&&best&&!(tuned&&best.score>=t.threshold)){
    const now=Date.now();
    if(best.score>=t.threshold||now-(st.sweepAt||0)>=SWEEP_GAP_MS){
      let allReady=true;
      for(const pr of proposals(seen,P.sweepMin??0.4)){
        const icon=pr.t, r=nearRect(pr.pos,a); if(!r) continue;
        const {best:b,ready}=pickScale(sweepScales(icon.s||1),s=>{ const c={...icon,s}, tp=loadTpl(c,band); return tp?measureIn(source,c,tp,r,P,t):null; });
        if(!ready) allReady=false;
        if(b&&b.score>best.score) best=b;
      }
      if(allReady){ st.sweepAt=now; tuned=true; }
    }
  }
  if(best&&best.score>=t.threshold){ st.hit={key:ck(best.t),s:best.t.s,tuned}; st.hitPos=best.pos; }
  return best;
}
export const SWEEP_GAP_MS=2000, WIDE_REST=10;
/* 룬: 룬을 쓰면 버프목록에 생기는 버프(사용자가 등록, t.p.rest)가 켜져 있는 동안은 룬이 뜨지 않으므로 미니맵을 찾지 않는다(2026-12-23 사용자 요청).
   그 버프는 REST_CHECK_MS마다 한 번만 본다: 지난번 자리 둘레 → 즐겨찾기 창 → 버프목록. 한 번 놓쳐도 그 사이 룬을 다시 찾을 뿐이다 */
export const REST_CHECK_MS=5000;
export function detectRune(t,source){
  const st=stateOf(t.id), r=t.p.rest, now=Date.now();
  if(now-(st.restAt||0)>=REST_CHECK_MS){
    // 직접 등록한 그림이 있으면(화면 크기가 같을 때) 그것, 없으면 내장 그림을 크기 후보마다(지난번에 맞은 크기부터)
    const cands=r&&r.frameW===frame.w&&r.frameH===frame.h?[{url:r.url,w:r.w,h:r.h,px:24,strips:true}]
      :[st.restS,...REST_SCALES].filter((s,i,a)=>s&&a.indexOf(s)===i).map(s=>({...RUNE_REST_ICON,s,px:24,strips:true,ok:restIsGray}));
    let hit=null, ready=false;
    for(const c of cands){ const tp=loadTpl(c,KINDS.buff.timerBand); if(!tp) continue; ready=true;
      for(const a of [favArea(),buffListArea(frame.w,frame.h)].filter(Boolean)){
        for(const rc of [st.restPos&&nearRect(st.restPos,a),a].filter(Boolean)){ const m=measureIn(source,c,tp,rc,null,{tpl:true}); if(m.score>=BUFF_TPL_THRESHOLD){ hit=m; break; } }
        if(hit) break; }
      if(hit){ st.restS=c.s||null; break; } }
    if(ready){ st.restAt=now; st.restOn=!!hit; st.restPos=hit?hit.pos:null; }
  }
  return st.restOn?{score:0,pos:null}:detectTemplate(t,source);
}
// 찾을 영역들: 버프 종류는 지정한 즐겨찾기 창(작아서 가볍다)을 먼저, 그다음 원래 영역
export const favArea=()=>favAreaFor(store.fav,frame);
export function searchAreas(t){ const a=areaOf(t), k=KINDS[t.kind], f=a&&k&&k.usesFav?favArea():null; return [f,a].filter(Boolean); }
export function detectTemplate(t, source){
  const areas=searchAreas(t); if(!areas.length) return null;
  if(t.tpl && t.frameW && (t.frameW!==frame.w||t.frameH!==frame.h)) return null;
  const st=stateOf(t.id), first=Math.min(st.areaAt||0,areas.length-1); let best=null;
  for(const i of [first,...areas.keys()].filter((v,n,arr)=>arr.indexOf(v)===n)){   // 지난번에 찾은 영역부터
    const m=detectIn(t,source,areas[i],i); if(m&&(!best||m.score>best.score)) best=m;
    if(m&&m.score>=t.threshold){ st.areaAt=i; break; }
  }
  return best;
}
// “남은시간” 글자 오른쪽의 숫자 영역을 원본 해상도로 잘라 읽기
export function readTimer(source, p){
  const x0=Math.round(p.x+p.w*1.05), x1=Math.round(p.x+p.w*2.75), y0=Math.round(p.y), y1=Math.round(p.y+p.h*2.0);
  const W=Math.min(x1,frame.w)-x0, H=Math.min(y1,frame.h)-y0; if(W<10||H<8||x0<0||y0<0) return null;
  const {work,wctx}=scratch(); work.width=W; work.height=H; wctx.drawImage(source,x0,y0,W,H,0,0,W,H);
  return {rect:{x:x0,y:y0,w:W,h:H}, read:ocrSevenSeg(wctx.getImageData(0,0,W,H).data,W,H)};
}
// 버프 아이콘 상자(찾은 자리 p)를 원본 해상도로 잘라 가운데 노란 남은 시간 숫자 읽기(2026-11-11)
export function grabIcon(source,r){ const cv=document.createElement('canvas'); cv.width=r.w; cv.height=r.h; cv.getContext('2d').drawImage(source,r.x,r.y,r.w,r.h,0,0,r.w,r.h); return cv.toDataURL('image/png'); }
export function readBuffTimer(source, p){
  const x0=Math.max(0,Math.round(p.x)), y0=Math.max(0,Math.round(p.y)), W=Math.min(Math.round(p.x+p.w),frame.w)-x0, H=Math.min(Math.round(p.y+p.h),frame.h)-y0;
  if(W<8||H<8) return null;
  const {work,wctx}=scratch(); work.width=W; work.height=H; wctx.drawImage(source,x0,y0,W,H,0,0,W,H);
  return {rect:{x:x0,y:y0,w:W,h:H}, read:ocrBuffTimer(wctx.getImageData(0,0,W,H).data,W,H)};
}
// 버프 아이콘 상자에서 왼쪽 아래 작은 흰 숫자(남은 분) 읽기(재획, 묶음 8)
export function readBuffMinutes(source, p){
  const x0=Math.max(0,Math.round(p.x)), y0=Math.max(0,Math.round(p.y)), W=Math.min(Math.round(p.x+p.w),frame.w)-x0, H=Math.min(Math.round(p.y+p.h),frame.h)-y0;
  if(W<8||H<8) return null;
  const {work,wctx}=scratch(); work.width=W; work.height=H; wctx.drawImage(source,x0,y0,W,H,0,0,W,H);
  return {rect:{x:x0,y:y0,w:W,h:H}, read:ocrBuffMinutes(wctx.getImageData(0,0,W,H).data,W,H)};
}
// 거의 검은 프레임(맵 이동 중 암전, 창 최소화 등)인지. 이때 감지하면 버프가 꺼진 것으로 오판하므로 건너뜀
export function isBlank(s){
  const [w,h]=dims(s); if(!w||!h) return true;
  const {work,wctx}=scratch(); work.width=64; work.height=36; wctx.drawImage(s,0,0,w,h,0,0,64,36);
  const p=wctx.getImageData(0,0,64,36).data;
  for(let i=0;i<p.length;i+=4) if(0.299*p[i]+0.587*p[i+1]+0.114*p[i+2]>=8) return false;
  return true;
}
// 종류의 step이 돌려준 이벤트를 알림 후보로 모은다. events에 선언된 키만 알림이 되고(appear-unknown 같은 내부 이벤트는 버림), effect는 종류가 처리한다
export function collectEvents(t,evs,out){
  const k=KINDS[t.kind];
  for(const ev of evs){
    const e=typeof ev==='string'?{key:ev}:ev;
    if(e.effect){ k.applyEffect(t,e); continue; }
    const def=k.events.find(x=>x.key===e.key); if(def) out.push({t,def,info:e.info||{}});
  }
}
export function reqFor(t,def,info,rank){
  return {src:'target',id:t.id,event:def.key,text:def.msg(t,info||{}),beep:def.beep,slot:def.noSlot?null:`${t.id}.${def.key}`,mode:'full',flash:'card-'+t.id,
    group:def.group?{cls:def.group,label:sayName(t),rank:rank==null?(t.p.leadSec||0):rank,order:store.targets.indexOf(t)}:null};
}
// 이번 틱의 이벤트를 알림으로 보낸다. 묶기가 켜져 있으면 미리 알림이 난 틱에 곧 끝나는 다른 대상을 같이 묶는다(당겨 알림)
export function dispatchEvents(list,now){
  const reqs=list.map(x=>reqFor(x.t,x.def,x.info));
  if(store.group.on){
    const fired=list.filter(x=>x.def.group==='pre').map(x=>x.t.id);
    for(const p of planGroup(fired,store.targets,states,KINDS,now,store.group.windowSec).pulled){
      const t=targetById(p.id), k=KINDS[t.kind];
      k.markPre(stateOf(t.id),now);                     // 당겨 알린 주기는 자체 pre·꺼짐 알림을 다시 울리지 않는다
      reqs.push(reqFor(t,k.events.find(e=>e.group==='pre'),{},p.rank));
    }
  }
  for(const r of reqs) Alerts.fire(r);
}
// 카드의 "알림 테스트": 묶지 않고 첫 이벤트를 개별 알림으로 재생
export function testAlert(t){ const def=KINDS[t.kind].events[0]; Alerts.fire({...reqFor(t,def,{}),src:'test',group:null}); }
/* 틱마다 화면 사본 하나. 2026-11-25 실제 화면 공유(1366×796): video에서 조각을 잘라 올 때마다 한 번에 1~2ms가 들어(3×3 조각 100번 241ms, 사본에서는 0.3ms)
   탭이 보이는 동안 틱마다 drawImage를 170번 넘게 불러 10초 중 약 7초를 붙잡혔고, 탭이 최대 8.6초 응답하지 않았다.
   video만 한 번(약 3~10ms) 복사하고 감지는 모두 사본에서 읽는다. 숨은 탭의 ImageBitmap은 조각을 잘라 와도 싸서(같은 날 2344번에 0.2초) 그대로 쓴다 */
let frameCv=null, frameCtx=null;
export function frameCopy(s){
  if(!(s instanceof HTMLVideoElement)) return s;
  const [w,h]=dims(s); if(!w||!h) return s;
  if(!frameCv){ frameCv=document.createElement('canvas'); frameCtx=frameCv.getContext('2d',{willReadFrequently:true}); }
  if(frameCv.width!==w||frameCv.height!==h){ frameCv.width=w; frameCv.height=h; }
  frameCtx.drawImage(s,0,0); return frameCv;
}
export const slowWatch=createSlowWatch(450,20);
export let busy=false;
export async function tick(){
  if(busy) return; busy=true;
  try{
    const t0=performance.now(), now=Date.now(), g=await grab(), raw=g.frame, source=raw&&frameCopy(raw); setFrameFresh(g.fresh);
    batch(()=>{   // 이번 틱에 바뀐 상태줄·카드·알림 문구를 한 번에 그린다
      if(source){ [frame.w,frame.h]=dims(source); }
      const live=!!src&&src.type==='stream', ok=!!source&&!(live&&isBlank(source));
      if(live){   // 화면 안 들어옴은 상태줄에만 표시(소리 알림은 없음, 2026-11-10 사용자 결정)
        if(ok){ health.okAt=now; health.badSince=null; health.badWarned=false; }
        else { health.badSince=health.badSince||now; if(now-health.badSince>=STALL_MS) health.badWarned=true; }
      }
      const evq=[], ctx=viewCtx();
      for(const t of store.targets){
        const k=KINDS[t.kind]; if(!k) continue;
        const st=stateOf(t.id);
        if(ok && t.enabled && !reg){
          const d0=performance.now(), det=k.detect(t,source,ctx);
          if(det){ st.score=det.score; st.pos=det.pos; collectEvents(t,k.step(t,st,det,source,now,ctx),evq); }
          else if(k.onSkip) collectEvents(t,k.step(t,st,null,source,now,ctx),evq);
          const dt=performance.now()-d0; st.ms=st.ms==null?dt:st.ms*0.8+dt*0.2;     // 대상별 감지 시간(지수 이동 평균). 카드에 표시
        } else if(k.onSkip && t.enabled) collectEvents(t,k.step(t,st,null,null,now,ctx),evq);   // 감지를 건너뛴 틱에도 부르는 종류(묶음 3)
      }
      dispatchEvents(evq,now);
      const slow=ok&&live?slowWatch.push(performance.now()-t0):null;
      if(slow) setNote(`감지가 느려요 (평균 ${slow} ms) · 사용 안 하는 대상은 꺼 주세요`);
      renderWatch();   // 탭 제목은 숨겨져 있어도 갱신
      pipUpdate(Date.now());   // 작은 창도 숨겨진 동안이 주 사용 조건이라 매 틱 갱신(묶음 5)
      if(!document.hidden){ drawPreview(raw); if(live&&ok) pulse(); }   // 미리보기는 원본에서 그린다(CPU 사본을 화면 캔버스로 다시 올리지 않게 [추정: 이쪽이 싸다])
    });
  } finally { busy=false; Alerts.flush(Date.now()); }
}
