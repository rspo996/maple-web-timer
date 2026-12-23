/* ===== 재획 (묶음 8, 2026-12-02): 재물 획득의 비약·경험치 쿠폰 아이콘 중 하나라도 보이면 켜짐, 보이던 것이 모두 사라지면 끝.
   남은 시간은 버프처럼 아이콘 숫자로 센다. 10분 미만은 가운데 노란 숫자(초, ocrBuffTimer), 10분 이상은 왼쪽 아래 작은 흰 숫자(분, ocrBuffMinutes).
   스펙: docs/superpowers/specs/2026-12-02-8-hunt-end-alert-design.md ===== */
import {HOLD_GRACE_MS,stepCountdown,stepDetector} from './detect-core.js';
import {hooks} from './hooks.js';
import {KINDS,NOT_SEEN,cfgView,commonStatus,leadField,markPreRemain,registerKind,remainOf,sayName} from './kinds.js';
import {HUNT_TPL_SKIPS} from './targets.js';
import {clampInt,fmt} from './util.js';

export const HUNT_PRE_SAME_MS=60000;     // 같은 아이콘에서 미리 알림을 울린 끝 시각과 이만큼 안이면 같은 버프로 본다(새로 쓰면 30분 가까이 차이 난다)
export const HUNT_UNREAD_HOLD_MS=10000;   // 남은 시간을 한 번도 못 읽은 채 안 보이면 마지막으로 본 뒤 이만큼 기다린 뒤 끝으로 본다(스펙 4.4)
// 작은 흰 숫자(남은 분 m)로 남은 시간을 추정한다. 같은 값을 두 번 연속 읽어야 받아들이고, 지금 세는 값을 [m분, m+1분) 안으로 맞춘다
// (2026-12-02 실제 화면 공유 모든 프레임: 분은 올림한 남은 초를 60으로 나눠 내린 값이라 m은 남은 초 (60m-1, 60m+59]이다. 노란 9:59가 나올 때까지 10). 추정값(st.assumed)이라 노란 숫자를 확인하는 근거로 쓰지 않는다(stepCountdown).
// 10분 이상 남았으므로 미리 알림을 다시 울릴 수 있게 한다
export function stepMinutes(st,m,now){
  if(m==null) return;
  if(st.minCand!==m){ st.minCand=m; return; }
  const lo=m*60-1, hi=(m+1)*60-1, est=st.remain!=null?st.remain-(now-st.remainAt)/1000:null;
  st.remain=est==null?hi:Math.min(hi,Math.max(lo,est)); st.remainAt=now; st.assumed=true; st.cand=null;
  st.alertedPre=false; st.preMarkRemain=0;
}

registerKind('hunt',{
  label:'재획', menuLabel:'재획 (재획비·경쿠)', defaultName:'재획', defaultPreset:'hunt', maxInstances:1, trackSeen:true, usesFav:true,
  // 기준값: 2026-12-02 실제 화면 공유 2372프레임에서 가린 것 없이 재획이 있을 때 최저 0.898, 없을 때 최고 0.737의 가운데(HUNT_TPL_SKIPS·HUNT_FILL, targets.js)
  defaultThreshold:0.81,
  timerBand:null,                                              // 비교에서 뺄 자리는 아이콘마다(skip) 정한다
  tplVariants:tpl=>Object.entries(HUNT_TPL_SKIPS).map(([vid,skip])=>({...tpl,vid,skip})),
  defaults:()=>({leadSec:10}),
  normalizeP:p=>({...p,leadSec:clampInt(p.leadSec,1,120,10)}),
  labels:()=>({area:'버프창 영역',icon:'재획비나 경험치 쿠폰 아이콘'}),
  events:[
    {key:'pre',label:'미리 알림',beep:'buff',group:'pre',msg:t=>`${sayName(t)} 곧 끝나요`},
    // 끝 알림(2026-12-02 사용자 결정): 이 대상만 '꺼짐 알림 없음'(2026-11-10)과 '미리 알림 뒤에는 끝날 때 다시 알리지 않음'(2026-11-09)의 예외
    {key:'end',label:'끝났을 때',beep:'gone',group:null,msg:t=>`${sayName(t)} 끝났어요`},
  ],
  step(t,st,det,source,now){
    const hit=det.score>=t.threshold; if(hit) st.lastHitAt=now;
    // 안 보여도 켜짐으로 두는 때: 읽어 둔 끝 시각 + 2초. 한 번도 못 읽었으면 마지막으로 본 때 + 10초(스펙 4.4)
    const holdUntil=!st.present?0:st.remain!=null?st.remainAt+st.remain*1000+HOLD_GRACE_MS:(st.lastHitAt??now)+HUNT_UNREAD_HOLD_MS;
    const was=st.present, evs=stepDetector(st,{...cfgView(t),holdUntil},hit,now);
    if(st.present) st.seen=true;
    if(hit) st.icon=(det.t&&det.t.name)||null;               // 지금 찾은 아이콘(내장 아이콘만 이름이 있다)
    const o=st.present&&hit?hooks.readBuffTimer(source,det.pos):null; if(o&&o.read){ st.lastText=o.read.text; st.minCand=null; }   // 노란 숫자를 읽었으면 분 후보를 비운다(10분 경계의 '10'이 남아 오독 한 번으로 받아들여지지 않게)
    if(st.present&&hit&&!(o&&o.read)){ const m=hooks.readBuffMinutes(source,det.pos); stepMinutes(st,m&&m.read?m.read.value:null,now); }
    // 30분 버프는 처음 20분 동안 노란 숫자가 없으므로 '숫자 못 읽음'은 쓰지 않는다(버프와 같다)
    const cd=stepCountdown(st,cfgView(t),o&&o.read?o.read.value:null,now).filter(e=>e!=='unread');
    // 미리 알림은 아이콘마다 그 버프의 끝에 한 번. 감지가 다른 아이콘으로 잠깐 옮겨 그 숫자(lead+5 초과)로 alertedPre가 풀려도, 돌아와서 같은 버프에 다시 울리지 않는다(검토 2026-12-02)
    if(cd.includes('pre')){ const k=st.icon||'', E=now+(st.remain-(now-st.remainAt)/1000)*1000, pe=st.preEnds||(st.preEnds={});
      if(pe[k]!=null&&Math.abs(pe[k]-E)<=HUNT_PRE_SAME_MS) cd.splice(cd.indexOf('pre'),1); else pe[k]=E; }
    evs.push(...cd);
    if(was&&!st.present){ evs.push('end'); st.minCand=null; st.icon=null; st.preEnds=null; }
    return evs;
  },
  markPre:markPreRemain,
  remainSec:(t,st,now)=>remainOf(st,now),
  status(t,st,now,ctx){
    const c=commonStatus(KINDS.hunt,t,ctx); if(c) return c;
    if(!st.present&&!st.seen) return NOT_SEEN;
    if(!st.present) return {text:'꺼져 있음',cls:'off',sub:''};
    const icon=st.icon?`${st.icon} 아이콘`:'아이콘';
    if(st.remain==null) return {text:'켜짐',cls:'on',sub:st.held?'아이콘이 안 보여요 · 남은 시간을 몰라 10초 넘게 안 보이면 끝으로 봐요':`${icon} · 남은 시간 숫자를 아직 못 읽었어요`};
    const rem=st.remain-(now-st.remainAt)/1000;
    if(st.assumed) return {text:`약 ${Math.max(0,Math.floor(Math.ceil(rem)/60))}분`,cls:'on',sub:st.held?'아이콘이 안 보여요 · 읽어 둔 분으로 계속 세요':`${icon} · 작은 숫자로 분 단위만 알아요`};
    return {text:'남은 시간 '+fmt(rem),cls:rem<=t.p.leadSec?'alert':'on',sub:st.held?'아이콘이 안 보여요 · 읽어 둔 시간으로 계속 세요':`${icon} · 숫자 ${st.lastText}`};
  },
  cardFields:()=>[leadField],
});
