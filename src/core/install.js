/* ===== 설치기 (버프목록) (2026-12-23 사용자 결정): 그림은 퀵슬롯(쿨타임 중이어도 됨)이나 스킬창에서 한 번 드래그해 따고,
   켜짐과 남은 초는 화면 오른쪽 위 버프목록에서 같은 그림을 찾아 읽는다. 감지·숫자 읽기·알림은 버프(KINDS.buff)와 같다.
   쿨타임으로 어두워진 그림도 쓸 수 있다: 비교(match.js stripScore)는 자리마다 평균을 빼고 상관을 재서 밝기 비에 영향을 받지 않고, 가운데 숫자는 보지 않는다.
   퀵슬롯과 버프목록의 아이콘 크기가 같다고 본다 [추정: 실제 화면으로 확인하지 않음].
   2026-12-23 사냥 영상 둘째(버프 즐겨찾기 사용): 즐겨찾기 창에서 딴 그림은 그 창에서 0.82~0.99로 따라갔고, 퀵슬롯에서 딴 그림은 0.63~0.72로 기준값을 오르내렸다(단축키 글자·테두리가 다름).
   그래서 즐겨찾기 창을 쓰면 그 창에서 따도록 안내한다 ===== */
import {prepStrips,stripContrast} from './match.js';
import {BUFF_TPL_THRESHOLD,KINDS,NOT_SEEN,commonStatus,registerKind,templateRegisterSave} from './kinds.js';
// 버프목록 자리: 재획(PRESETS.hunt.area)과 같다. 버프 줄이 5~6줄이면 창 높이의 약 0.295까지 내려온다(2026-12-02)
// 등록할 그림의 위 띠 무늬가 이보다 약하면 거절한다. 2026-12-23 사냥 영상: 빈 칸은 어디에나 맞았고, 쿨타임 직후 몇 초는 거의 다 덮여 밝은 그림과의 일치도가 0.5 안팎이었다
export const INSTALL_MIN_CONTRAST=22;
export const buffListArea=(w,h)=>({x:Math.round(w*0.35),y:0,w:w-Math.round(w*0.35),h:Math.round(h*0.35)});
const B=KINDS.buff;
registerKind('install',{...B,
  label:'설치기', menuLabel:'설치기 (버프목록)', defaultName:'설치기', numbered:true, defaultThreshold:BUFF_TPL_THRESHOLD,
  // 찾는 곳이 넓어 24px로 줄여 후보 30곳을 고르고 원본 크기 색으로 확정한다
  tplVariants:tpl=>[{...tpl,px:24,strips:true}],
  labels:t=>({area:'버프목록',icon:`${t.name} 아이콘`}),
  register:{
    steps:['icon'],
    stepText:{icon:()=>'버프 즐겨찾기 창·퀵슬롯·스킬창 중 한 곳에서 이 아이콘 하나만 꼭 맞게 드래그하세요(즐겨찾기 창을 쓰면 거기서 따는 것이 가장 정확해요)'},
    validate(t,rects,snap){ const r=rects.icon;
      if(r.x<0||r.y<0||r.x+r.w>snap.width||r.y+r.h>snap.height) return '아이콘을 화면 안에서 드래그해 주세요';
      if(r.w<16||r.h<16) return '아이콘이 너무 작아요';
      const px=snap.getContext('2d').getImageData(r.x,r.y,r.w,r.h).data;
      return stripContrast(prepStrips(px,r.w,r.h))<INSTALL_MIN_CONTRAST?'아이콘 그림이 거의 안 보여요. 빈 칸이 아닌지 보고, 방금 쓴 스킬이면 10초쯤 뒤 “화면 다시 찍기”를 누르고 다시 드래그해 주세요':null; },
    save(t,rects,snap){ templateRegisterSave(t,{area:rects.icon,icon:rects.icon},snap); t.area=buffListArea(snap.width,snap.height); t.threshold=BUFF_TPL_THRESHOLD; },
    doneNote:t=>`${t.name} 등록했어요 · 설치기를 쓰면 버프 즐겨찾기 창과 오른쪽 위 버프목록에서 찾아 남은 시간을 세요`,
  },
  status(t,st,now,ctx){
    const k=KINDS.install;
    if(!k.isRegistered(t)) return {text:'등록 필요',cls:'off',sub:'버프 즐겨찾기 창·퀵슬롯·스킬창의 아이콘을 드래그'};
    const c=commonStatus(k,t,ctx); if(c) return c;
    if(!st.present&&!st.seen) return {...NOT_SEEN,sub:'설치기를 쓰면 버프 즐겨찾기 창과 오른쪽 위 버프목록에서 찾아요 · 버프가 보이는데도 이러면 스킬창 아이콘으로 다시 등록해 보세요'};
    return B.status(t,st,now,ctx);
  },
});
