/* ----- 미리보기 캔버스 그리기와 드래그 등록의 엔진 쪽. 캔버스·안내줄 요소는 ui/StagePanel.jsx가 만든다 ----- */
import {dims,grab,src} from './capture.js';
import {areaOf,stateOf,states} from './detect-run.js';
import {bump} from './bus.js';
import {saveTargets,store,targetById} from './store.js';
import {isOpen,removeTargetNow} from './cards.js';
import {renderWatch,setNote} from './watch.js';
import {newState} from '../core/detect-core.js';
import {KINDS} from '../core/kinds.js';
import {eulReul} from '../core/util.js';
import {FAV_NAME,checkFavRect,favAreaFor} from '../core/fav.js';
import {INSTALL_MIN_CONTRAST} from '../core/install.js';
import {prepStrips,stripContrast} from '../core/match.js';
// 등록 절차의 정의: 보통은 대상의 종류. 대상이 아닌 것(버프 즐겨찾기 창)은 def를 직접 들고 온다
const defOf=t=>t.def||KINDS[t.kind];
const FAV_DEF={labels:()=>({area:FAV_NAME,icon:''}),register:{
  steps:['area'], stepText:{area:()=>'게임의 버프 즐겨찾기 창 전체를 조금 넉넉하게 드래그하세요'},
  validate:(t,rects,snap)=>checkFavRect(rects.area,snap.width,snap.height),
  save(t,rects,snap){ store.fav={area:rects.area,frameW:snap.width,frameH:snap.height}; },
  doneNote:()=>`${FAV_NAME}을 지정했어요 · 버프 대상은 이 창 안을 먼저 찾아요`}};
// 룬 카드의 추가 등록: 미니맵 자리(map) · 룬 쉬는 버프 아이콘(rest). 대상의 p에 저장한다
const EXTRA_DEFS={
  map:{labels:()=>({area:'미니맵',icon:''}),register:{steps:['area'],stepText:{area:()=>'게임의 미니맵 창 전체를 드래그하세요(룬은 이 안에서만 찾아요)'},
    validate:(t,rects,snap)=>{ const r=rects.area; return r.x<0||r.y<0||r.x+r.w>snap.width||r.y+r.h>snap.height?'화면 안에서 드래그해 주세요':r.w<30||r.h<30?'너무 작아요. 미니맵 창 전체를 드래그해 주세요':null; },
    save(t,rects,snap){ t.target.p.map={area:rects.area,frameW:snap.width,frameH:snap.height}; },
    doneNote:t=>`${t.target.name} 미니맵 자리를 지정했어요 · 이 안에서만 찾아요`}},
  rest:{labels:()=>({area:'',icon:'룬 버프 아이콘'}),register:{steps:['icon'],stepText:{icon:()=>'룬을 쓴 뒤 버프목록(또는 즐겨찾기 창)에 생긴 버프 아이콘 하나만 꼭 맞게 드래그하세요'},
    validate:(t,rects,snap)=>{ const r=rects.icon; if(r.x<0||r.y<0||r.x+r.w>snap.width||r.y+r.h>snap.height) return '화면 안에서 드래그해 주세요'; if(r.w<16||r.h<16) return '아이콘이 너무 작아요';
      return stripContrast(prepStrips(snap.getContext('2d').getImageData(r.x,r.y,r.w,r.h).data,r.w,r.h))<INSTALL_MIN_CONTRAST?'아이콘 그림이 거의 안 보여요. 버프 아이콘을 다시 드래그해 주세요':null; },
    save(t,rects,snap){ const r=rects.icon, cv=document.createElement('canvas'); cv.width=r.w; cv.height=r.h; cv.getContext('2d').drawImage(snap,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
      t.target.p.rest={url:cv.toDataURL('image/png'),w:r.w,h:r.h,frameW:snap.width,frameH:snap.height}; },
    doneNote:t=>`${t.target.name} 쉬는 버프를 등록했어요 · 이 버프가 켜져 있는 동안은 룬을 찾지 않아요`}},
};
export function startExtraRegister(t,what){ return startRegister({id:t.id,name:`${t.name} ${what==='map'?'미니맵':'쉬는 버프'}`,def:EXTRA_DEFS[what],target:t}); }
export function startFavRegister(){ return startRegister({id:'fav',name:FAV_NAME,def:FAV_DEF}); }
export function clearFav(){ store.fav=null; saveTargets(); setNote(`${FAV_NAME} 지정을 풀었어요`,'info'); bump(); }
export let pv=null, pctx=null;   // 미리보기 캔버스. StagePanel이 만들어지면 setPreviewCanvas로 채운다
export function setPreviewCanvas(el){ pv=el; pctx=el?el.getContext('2d'):null; }
export let reg=null; // {t, steps, i, snap, rects:{area?,icon?}, drag, msg, fresh, queue}  fresh: 방금 만든 대상의 첫 등록(취소하면 대상도 지운다), queue: 이어서 다시 등록할 대상 id
export function drawPreview(source){
  const s = reg ? reg.snap : source; if(!s||!pctx) return;
  const [w,h]=dims(s); if(!w) return;
  if(pv.width!==w||pv.height!==h){ pv.width=w; pv.height=h; }
  pctx.drawImage(s,0,0);
  const lw=Math.max(2,w/600); pctx.lineWidth=lw;
  const tu=Math.max(lw,1.6*w/Math.max(1,pv.clientWidth||w));   // 라벨 글자 단위: 미리보기가 작게 보여도 화면에서 11px 이상
  pctx.font=`${Math.round(tu*7)}px sans-serif`;
  const placed=[];
  if(!reg) for(const t of store.targets){ if(!KINDS[t.kind]) continue; const st=stateOf(t.id), ar=areaOf(t);
    // 점선 영역과 이름은 펼친 카드의 대상만(10개가 겹치지 않게). 일치 박스는 모든 대상에 그린다
    if(ar&&isOpen(t)){ pctx.setLineDash([lw*3,lw*2]); pctx.strokeStyle='rgba(255,255,255,.55)'; pctx.strokeRect(ar.x,ar.y,ar.w,ar.h);
      pctx.setLineDash([]); pctx.fillStyle='rgba(255,255,255,.8)'; pctx.fillText(t.name,ar.x+2,ar.y+tu*8); }
    // 종류가 박스·라벨을 정할 수 있다(사냥 멈춤: 영역과 "변화 N / 기준 M"). 기본은 찾은 위치와 일치도/기준값
    const K=KINDS[t.kind], pl=!src?null:K.previewLabel?K.previewLabel(t,st):st.pos?{rect:st.pos,text:`${t.name} ${st.score.toFixed(2)} / ${t.threshold.toFixed(2)}`,hit:st.score>=t.threshold}:null;
    if(pl){ const hit=pl.hit, P=pl.rect;
      pctx.setLineDash([]); pctx.strokeStyle=pl.color||(hit?'#3ccf7d':'rgba(255,107,107,.7)'); pctx.strokeRect(P.x,P.y,P.w,P.h);
      // 기준값을 맞출 때 카드와 캔버스를 오가지 않도록 일치도/기준값을 박스 바로 아래에 표시
      const label=pl.text, fs=Math.round(tu*9);
      pctx.save(); pctx.font=`600 ${fs}px sans-serif`;
      const bw=pctx.measureText(label).width+tu*4, bh=fs+tu*3;
      let ly=P.y+P.h+tu*2; if(ly+bh>h) ly=Math.max(0,P.y-bh-tu*2);
      const lx=Math.min(Math.max(0,P.x),w-bw);
      while(placed.some(p=>lx<p.x+p.w&&p.x<lx+bw&&ly<p.y+p.h&&p.y<ly+bh)) ly+=bh+tu;   // 다른 대상의 표시와 겹치면 아래로 비킴
      placed.push({x:lx,y:ly,w:bw,h:bh});
      pctx.fillStyle='rgba(0,0,0,.75)'; pctx.fillRect(lx,ly,bw,bh);
      pctx.fillStyle=hit?'#3ccf7d':'#ff8a8a'; pctx.fillText(label,lx+tu*2,ly+fs+tu/2);
      pctx.restore(); }
    if(st.ocrRect&&src){ pctx.strokeStyle='#f0c040'; pctx.strokeRect(st.ocrRect.x,st.ocrRect.y,st.ocrRect.w,st.ocrRect.h); } }
  const fa=!reg&&src?favAreaFor(store.fav,{w,h}):null;   // 지정한 버프 즐겨찾기 창
  if(fa){ pctx.setLineDash([lw*3,lw*2]); pctx.strokeStyle='rgba(240,192,64,.8)'; pctx.strokeRect(fa.x,fa.y,fa.w,fa.h); pctx.setLineDash([]); pctx.fillStyle='rgba(240,192,64,.9)'; pctx.fillText('즐겨찾기',fa.x+2,fa.y-tu*2); }
  if(reg){
    pctx.setLineDash([]);
    if(reg.rects.area){ pctx.strokeStyle='#6aa1ff'; pctx.strokeRect(reg.rects.area.x,reg.rects.area.y,reg.rects.area.w,reg.rects.area.h); }
    if(reg.drag){ const r=norm(reg.drag); pctx.strokeStyle='#f08a45'; pctx.strokeRect(r.x,r.y,r.w,r.h); }
  }
}
export function norm(g){ return {x:Math.round(Math.min(g.x0,g.x1)),y:Math.round(Math.min(g.y0,g.y1)),w:Math.round(Math.abs(g.x1-g.x0)),h:Math.round(Math.abs(g.y1-g.y0))}; }
export async function snapshot(){
  const s=(await grab()).frame; if(!s) return null; const [w,h]=dims(s);
  const cv=document.createElement('canvas'); cv.width=w; cv.height=h; cv.getContext('2d').drawImage(s,0,0); return cv;
}
export async function startRegister(t,opts={}){
  if(!src){ setNote(`${t.name} 등록은 게임 화면을 연결하거나 스크린샷을 불러온 뒤에 할 수 있어요`); return; }
  setNote('');
  const snap=opts.snap||await snapshot(); if(!snap) return;   // 차례로 등록할 때는 앞 단계에서 찍은 화면을 재사용
  if(reg) cancelRegister();   // 다른 대상을 등록 중이었으면 그만둔다(첫 등록이었으면 그 대상은 지워진다)
  reg={t,steps:defOf(t).register.steps,i:0,snap,rects:{},drag:null,msg:'',fresh:!!opts.fresh,queue:opts.queue||[]}; updateBanner(); drawPreview(null);
  document.getElementById('stage').scrollIntoView({behavior:'smooth',block:'center'});
}
export const STEP_TEXT={ area:l=>`${eulReul(l.area)} 넉넉하게 드래그하세요`, icon:l=>`${l.icon} 하나만 꼭 맞게 드래그하세요` };
export const stepTextOf=(t,step)=>{ const o=defOf(t).register.stepText; return (o&&o[step]?o[step]:STEP_TEXT[step])(defOf(t).labels(t)); };   // 종류가 문구를 덮어쓸 수 있다
// 등록 안내줄 문구. 등록 중이 아니면 null
export function bannerText(){
  if(!reg) return null;
  return (reg.msg?`⚠ ${reg.msg} · `:'')+`${reg.t.name} ${'①②③'[reg.i]} ${stepTextOf(reg.t,reg.steps[reg.i])}`+(reg.queue.length?` · 이어서 ${reg.queue.length}개 더`:'');
}
export function updateBanner(){ bump(); }
// 등록 상태만 비운다(대상을 지우는 쪽에서 부름). 첫 등록 취소 처리는 cancelRegister
export function clearRegister(){ reg=null; updateBanner(); }
export function cancelRegister(){
  const r=reg; reg=null; updateBanner();
  if(r&&r.fresh){ removeTargetNow(r.t); setNote(`${r.t.name} 등록을 취소해서 목록에서 뺐어요`,'info'); }   // 빈 "등록 필요" 카드가 쌓이지 않게
}
// 모든 단계를 마치면 종류의 검사(validate)를 거쳐 저장(save). 검사에 걸리면 이유를 배너에 보이고 처음 단계부터 다시 드래그
export function finishRegister(){
  const t=reg.t, k=defOf(t), why=k.register.validate(t,reg.rects,reg.snap);
  if(why){ reg.msg=why; reg.rects={}; reg.i=0; updateBanner(); drawPreview(null); return; }
  k.register.save(t,reg.rects,reg.snap); saveTargets();
  states[t.id]=newState(); states[t.id].armed=!!(src&&src.type==='image');
  const queue=reg.queue, snap=reg.snap; reg=null; updateBanner(); renderWatch(); setNote(k.register.doneNote?k.register.doneNote(t):`${t.name} 등록했어요`,'info');
  const next=queue.map(targetById).find(Boolean);           // 해상도가 바뀐 뒤 여러 대상을 차례로 다시 등록
  if(next) startRegister(next,{queue:queue.slice(queue.indexOf(next.id)+1),snap});
}
// 차례로 등록: 첫 대상부터 등록하고 끝나면 다음 대상으로 이어 간다. Esc·취소로 중단
export function startRegisterQueue(ids){ const first=ids.map(targetById).find(Boolean); if(first) return startRegister(first,{queue:ids.slice(ids.indexOf(first.id)+1)}); }
export function toImg(e){ const r=pv.getBoundingClientRect(); return {x:(e.clientX-r.left)*pv.width/r.width, y:(e.clientY-r.top)*pv.height/r.height}; }
// "화면 다시 찍기": 등록 중인 화면을 지금 화면으로 바꾼다
export async function retakeSnapshot(){ if(!reg) return; const s=await snapshot(); if(s){ reg.snap=s; drawPreview(null); } }
// 미리보기 캔버스 위 드래그(StagePanel의 포인터 이벤트)
export function dragStart(e){ if(!reg) return; const p=toImg(e); reg.drag={x0:p.x,y0:p.y,x1:p.x,y1:p.y}; pv.setPointerCapture(e.pointerId); }
export function dragMove(e){ if(!reg||!reg.drag) return; const p=toImg(e); reg.drag.x1=p.x; reg.drag.y1=p.y; drawPreview(null); }
export function dragEnd(){
  if(!reg||!reg.drag) return; const r=norm(reg.drag); reg.drag=null;
  if(r.w<6||r.h<6){ drawPreview(null); return; }
  reg.rects[reg.steps[reg.i]]=r; reg.msg=''; reg.i++;
  if(reg.i<reg.steps.length){ updateBanner(); drawPreview(null); return; }
  finishRegister();
}
export function initRegister(){
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&reg) cancelRegister(); });
}
