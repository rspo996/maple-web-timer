/* ===== 버프 즐겨찾기 창 (2026-12-23): 게임의 "버프 즐겨찾기"는 고른 버프만 모아 보여 주는 작은 창이고 화면 어디에나 둘 수 있다.
   그 창에 넣은 버프는 오른쪽 위 버프목록에서 접혀 안 보일 수 있다(사용자 제공 사냥 영상). 창 자리를 한 번 지정하면 버프 종류 대상(KINDS의 usesFav)이 그 안을 먼저 찾는다.
   창 안에서 아이콘 순서가 바뀌므로 칸이 아니라 창 전체를 영역으로 쓴다. 순수 함수만 둔다 ===== */
export const FAV_NAME='버프 즐겨찾기 창';
const num=v=>typeof v==='number'&&Number.isFinite(v);
// 저장된 값 검사. 잘못됐으면 null
export function normalizeFav(f){
  const a=f&&f.area; if(!a||![a.x,a.y,a.w,a.h,f.frameW,f.frameH].every(num)) return null;
  if(a.w<24||a.h<24||a.x<0||a.y<0||f.frameW<=0||f.frameH<=0||a.x+a.w>f.frameW||a.y+a.h>f.frameH) return null;
  return {area:{x:Math.round(a.x),y:Math.round(a.y),w:Math.round(a.w),h:Math.round(a.h)},frameW:Math.round(f.frameW),frameH:Math.round(f.frameH)};
}
// 드래그한 사각형 검사. 문제가 있으면 이유 문구
export function checkFavRect(r,W,H){
  if(r.x<0||r.y<0||r.x+r.w>W||r.y+r.h>H) return '창을 화면 안에서 드래그해 주세요';
  if(r.w<40||r.h<40) return '너무 작아요. 즐겨찾기 창 전체를 드래그해 주세요';
  if(r.w*r.h>W*H*0.25) return '너무 넓어요. 즐겨찾기 창만 드래그해 주세요';
  return null;
}
// 지금 화면 크기에서 쓸 수 있는 영역. 화면 크기가 지정할 때와 다르면 null(다시 지정해야 한다)
export const favAreaFor=(fav,frame)=>fav&&frame&&fav.frameW===frame.w&&fav.frameH===frame.h?fav.area:null;
export const favStale=(fav,frame)=>!!(fav&&frame&&frame.w&&(fav.frameW!==frame.w||fav.frameH!==frame.h));
