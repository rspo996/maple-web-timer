/* ===== 핵심 계산: 정규화 상호상관(NCC) 템플릿 매칭 ===== */
export function toGray(rgba, n){
  const g = new Float32Array(n);
  for(let i=0,j=0;i<n;i++,j+=4) g[i] = 0.299*rgba[j] + 0.587*rgba[j+1] + 0.114*rgba[j+2];
  return g;
}
// mask: 비교에 쓸 픽셀(Uint8Array w*h, 1=씀). 생략하면 모든 픽셀.
// 버프 아이콘 가운데의 남은 시간 숫자처럼 매번 바뀌는 부분이나, 룬 마름모 바깥의 맵 배경처럼 상관없는 부분을 빼고 비교할 때 쓴다
export function prepTemplate(gray, w, h, mask){
  const rects=maskRects(mask,w,h); let n=0, s=0;
  for(const [y0,y1,x0,x1] of rects) for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){ s+=gray[y*w+x]; n++; }
  const m=s/n, t=new Float32Array(w*h); let ss=0;          // 뺀 픽셀은 0으로 남는다(비교에 쓰지 않음)
  for(const [y0,y1,x0,x1] of rects) for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++){ const i=y*w+x; t[i]=gray[i]-m; ss+=t[i]*t[i]; }
  return {t, w, h, n, rects, norm:Math.sqrt(ss)};
}
// 마스크를 사각형 [y0, y1, x0, x1) 목록으로. 행마다 이어진 구간을 찾고, 바로 위 행과 구간이 같으면 사각형을 아래로 늘린다
export function maskRects(mask, w, h){
  if(!mask) return [[0,h,0,w]];
  const out=[]; let open=[];
  for(let y=0;y<h;y++){ const next=[];
    for(let x=0;x<w;){ if(!mask[y*w+x]){ x++; continue; } const x0=x; while(x<w&&mask[y*w+x]) x++;
      const r=open.find(r=>r[2]===x0&&r[3]===x); if(r){ r[1]=y+1; next.push(r); } else { const nr=[y,y+1,x0,x]; out.push(nr); next.push(nr); } }
    open=next; }
  return out;
}
// 행 중심 비율 (y+0.5)/h가 lo~hi인 가운데 띠를 뺀 마스크
export function bandMask(w, h, lo, hi){ const m=new Uint8Array(w*h); for(let y=0;y<h;y++){ const f=(y+0.5)/h; if(f<lo||f>hi) m.fill(1,y*w,y*w+w); } return m; }
// 비교에서 뺄 사각형들(아이콘 크기 비율 [x0,y0,x1,y1])을 뺀 마스크(1=비교함). 픽셀 가운데가 사각형 안이면 뺀다.
// 재획(묶음 8): 버프 아이콘의 가운데 노란 숫자, 왼쪽 아래 작은 분 숫자, 경험치 쿠폰의 배수 글자(×4·×3)처럼 바뀌는 자리를 뺀다
export function skipMask(w, h, skips){ const m=new Uint8Array(w*h).fill(1);
  for(const [x0,y0,x1,y1] of skips) for(let y=0;y<h;y++){ const fy=(y+0.5)/h; if(fy<y0||fy>y1) continue;
    for(let x=0;x<w;x++){ const fx=(x+0.5)/w; if(fx>=x0&&fx<=x1) m[y*w+x]=0; } }
  return m; }
// 상자에 꼭 맞는 마름모 |dx|/rx + |dy|/ry ≤ 1 (룬 미니맵 아이콘)
export function diamondMask(w, h){ const m=new Uint8Array(w*h), cx=(w-1)/2, cy=(h-1)/2, rx=Math.max(cx,0.5), ry=Math.max(cy,0.5);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(Math.abs(x-cx)/rx+Math.abs(y-cy)/ry<=1+1e-9) m[y*w+x]=1; return m; }
// 적분 배열은 매 호출마다 새로 만들지 않고 재사용(546×142 영역이면 약 1.2MB씩 만들던 것). 더 큰 크기가 필요할 때만 다시 만든다
export const matchStats={allocs:0}; export let bufS=null, bufQ=null;
export function integralBuffers(n){ if(!bufS||bufS.length<n){ bufS=new Float64Array(n); bufQ=new Float64Array(n); matchStats.allocs++; } return [bufS,bufQ]; }
// 검색 영역(img, W×H)에서 템플릿과 가장 비슷한 위치와 점수(-1~1)를 반환
export function matchTemplate(img, W, H, tpl){
  const {t,w,h,norm}=tpl, n=tpl.n??w*h, rects=tpl.rects??[[0,h,0,w]];
  if(W<w||H<h||norm<1e-3) return {score:0,x:0,y:0};
  const W1=W+1, [S,Q]=integralBuffers(W1*(H+1));
  S.fill(0,0,W1); Q.fill(0,0,W1);          // 재사용 배열이라 첫 행·첫 열의 0은 직접 채운다
  for(let y=0;y<H;y++){ let rs=0,rq=0; S[(y+1)*W1]=0; Q[(y+1)*W1]=0;
    for(let x=0;x<W;x++){ const v=img[y*W+x]; rs+=v; rq+=v*v;
      S[(y+1)*W1+x+1]=S[y*W1+x+1]+rs; Q[(y+1)*W1+x+1]=Q[y*W1+x+1]+rq; } }
  let best=-2,bx=0,by=0;
  for(let y=0;y<=H-h;y++) for(let x=0;x<=W-w;x++){
    let sum=0, sq=0;                         // 마스크 사각형마다 적분 영상으로 합(마스크가 없으면 사각형 하나 = 예전 계산)
    for(const [y0,y1,x0,x1] of rects){ const a=(y+y0)*W1+x+x0,b=a+(x1-x0),c=(y+y1)*W1+x+x0,d=c+(x1-x0); sum+=S[d]-S[b]-S[c]+S[a]; sq+=Q[d]-Q[b]-Q[c]+Q[a]; }
    const v=sq-sum*sum/n; if(v<1e-3) continue;
    let cr=0;
    for(const [y0,y1,x0,x1] of rects) for(let ty=y0;ty<y1;ty++){ const ro=(y+ty)*W+x, to=ty*w; for(let tx=x0;tx<x1;tx++) cr+=t[to+tx]*img[ro+tx]; }
    const sc=cr/(norm*Math.sqrt(v));
    if(sc>best){best=sc;bx=x;by=y;}
  }
  return {score:Math.max(best,0),x:bx,y:by};
}
// matchTemplate과 같은 계산을 하되 점수 높은 자리 n개를 돌려준다([{score,x,y}], 높은 순). 서로 템플릿 반 크기 안쪽으로 가까운 자리는 높은 것 하나만.
// 색 확인(fill)처럼 회색 무늬 다음에 거르는 조건이 있을 때 쓴다: 1등이 걸러져도 2등 이하에서 진짜를 찾는다(2026-11-15, 솔 야누스)
// ok(x,y)를 주면 회색 상위 n자리에 더해, ok를 통과한 자리 중 상위 n자리도 넣는다(같은 자리는 한 번, 점수 높은 순).
// 2026-11-21 실제 화면 공유: 줄인 화면에서 야누스의 회색 점수가 배경 수십 곳과 비슷해, 픽셀이 조금만 달라도(가려진 탭의 ImageBitmap) 29등으로 밀려 못 찾았다
// okOnly면 ok를 통과한 자리만 재고 그중 상위 n자리를 돌려준다(회색 상위 자리는 보지 않는다). 2026-11-25 실제 화면: 룬 색을 통과한 자리는 14만 자리 중 184곳이라
// 화면에 없는 룬을 틱마다 미니맵 전체에서 재던 약 75~100ms를 줄인다
export function matchTemplateTop(img, W, H, tpl, n, ok=null, okOnly=false){
  const {t,w,h,norm}=tpl, cnt=tpl.n??w*h, rects=tpl.rects??[[0,h,0,w]];
  if(W<w||H<h||norm<1e-3) return [{score:0,x:0,y:0}];
  const W1=W+1, [S,Q]=integralBuffers(W1*(H+1));
  S.fill(0,0,W1); Q.fill(0,0,W1);
  for(let y=0;y<H;y++){ let rs=0,rq=0; S[(y+1)*W1]=0; Q[(y+1)*W1]=0;
    for(let x=0;x<W;x++){ const v=img[y*W+x]; rs+=v; rq+=v*v;
      S[(y+1)*W1+x+1]=S[y*W1+x+1]+rs; Q[(y+1)*W1+x+1]=Q[y*W1+x+1]+rq; } }
  const MW=W-w+1, MH=H-h+1, map=new Float64Array(MW*MH).fill(-2);
  const gate=okOnly&&ok;
  for(let y=0;y<MH;y++) for(let x=0;x<MW;x++){
    if(gate&&!ok(x,y)) continue;
    let sum=0, sq=0;
    for(const [y0,y1,x0,x1] of rects){ const a=(y+y0)*W1+x+x0,b=a+(x1-x0),c=(y+y1)*W1+x+x0,d=c+(x1-x0); sum+=S[d]-S[b]-S[c]+S[a]; sq+=Q[d]-Q[b]-Q[c]+Q[a]; }
    const v=sq-sum*sum/cnt; if(v<1e-3) continue;
    let cr=0;
    for(const [y0,y1,x0,x1] of rects) for(let ty=y0;ty<y1;ty++){ const ro=(y+ty)*W+x, to=ty*w; for(let tx=x0;tx<x1;tx++) cr+=t[to+tx]*img[ro+tx]; }
    map[y*MW+x]=cr/(norm*Math.sqrt(v));
  }
  const rx=Math.max(1,w>>1), ry=Math.max(1,h>>1);
  // 점수 지도 m에서 높은 자리 n개를 고른다(고른 자리 둘레는 지운다)
  const pick=m=>{ const out=[];
    while(out.length<n){
      let bi=-1, bs=-2; for(let i=0;i<m.length;i++) if(m[i]>bs){ bs=m[i]; bi=i; }
      if(bi<0||bs<=-2) break;
      const bx=bi%MW, by=(bi/MW)|0; out.push({score:Math.max(bs,0),x:bx,y:by});
      for(let y=Math.max(0,by-ry+1);y<Math.min(MH,by+ry);y++) for(let x=Math.max(0,bx-rx+1);x<Math.min(MW,bx+rx);x++) m[y*MW+x]=-2;
    }
    return out; };
  let okMap=null;
  if(ok&&!gate){ okMap=Float64Array.from(map); for(let i=0;i<okMap.length;i++) if(okMap[i]>-2&&!ok(i%MW,(i/MW)|0)) okMap[i]=-2; }
  const out=pick(map);
  if(okMap) for(const p of pick(okMap)) if(!out.some(q=>q.x===p.x&&q.y===p.y)) out.push(p);
  out.sort((a,b)=>b.score-a.score);
  return out.length?out:[{score:0,x:0,y:0}];
}
/* 색·띠별 비교(직접 등록한 버프). 메이플은 남은 시간이 줄수록 버프 아이콘을 아래쪽부터 어둡게 덮어서, 회색으로 위·아래 띠를 한꺼번에 비교하면
   "위가 밝고 아래가 어둡다"만 맞아도 다른 아이콘이 0.9까지 나왔다. 띠마다, 색 채널마다 평균을 따로 빼고 비교한다(2026-12-23, 실제 버프창 두 장의 같은 버프 13개로 확인) */
// 비교하는 자리: 위 띠, 숫자 양옆, 오른쪽 아래(왼쪽 아래는 중첩·분 숫자가 바뀐다). 덮개가 아래부터 차서 위쪽에 무게를 둔다.
// 2026-12-23 실제 사냥 영상(6분, 1080p로 키움)의 늘 떠 있는 버프 14개로 고름: 기준값 0.70에서 있을 때 놓침 3.5%, 없을 때 오검출 1.3%(위·아래 반반은 0.65에서 1~7%, 5~10%).
// 숫자 양옆은 "3:05"처럼 넓은 숫자가 덮으므로 비중을 작게 둔다(2026-11-15 버프창)
export const BUFF_PARTS=[
  {weight:0.75,rects:[[0,0,1,0.27]]},
  {weight:0.05,rects:[[0,0.27,0.17,0.6],[0.83,0.27,1,0.6]]},
  {weight:0.2,rects:[[0.5,0.78,1,1]]},
];
// rgba(w×h)에서 parts의 비교할 픽셀(가장자리 edge 비율은 뺌)과 값을 미리 뽑는다. rects는 아이콘 크기 비율 [x0,y0,x1,y1]
export function prepStrips(rgba, w, h, parts=BUFF_PARTS, edge=0.1){
  const strips=[];
  for(const {weight,rects} of parts){ const xy=[];
    for(let y=0;y<h;y++){ const fy=(y+0.5)/h; if(fy<edge||fy>1-edge) continue;
      for(let x=0;x<w;x++){ const fx=(x+0.5)/w; if(fx>=edge&&fx<=1-edge&&rects.some(([x0,y0,x1,y1])=>fx>=x0&&fx<x1&&fy>=y0&&fy<y1)) xy.push(x,y); } }
    const n=xy.length/2; if(!n) continue;
    const t=new Float32Array(n*3); let ss=0;
    for(let c=0;c<3;c++){ let m=0; for(let i=0;i<n;i++) m+=rgba[(xy[2*i+1]*w+xy[2*i])*4+c]; m/=n;
      for(let i=0;i<n;i++){ const v=rgba[(xy[2*i+1]*w+xy[2*i])*4+c]-m; t[i*3+c]=v; ss+=v*v; } }
    strips.push({xy:Int32Array.from(xy),n,t,ss,weight}); }
  return {w,h,strips};
}
// 위 띠의 무늬 세기(채널마다 평균과의 차이의 표준편차). 빈 칸이나 막 쿨타임이 시작돼 거의 다 덮인 아이콘은 작다
export function stripContrast(sp){ const s=sp.strips[0]; return s?Math.sqrt(s.ss/s.n/3):0; }
// 화면 rgba(너비 W)의 (x,y)에 놓고 잰 자리별 상관을 weight로 더한 값(-1~1)
export function stripScore(rgba, W, sp, x, y){
  let out=0;
  for(const {xy,n,t,ss,weight} of sp.strips){ let cr=0, vb=0;
    for(let c=0;c<3;c++){ let s=0, q=0;
      for(let i=0;i<n;i++){ const v=rgba[((y+xy[2*i+1])*W+x+xy[2*i])*4+c]; s+=v; q+=v*v; cr+=t[i*3+c]*v; }   // t의 채널 평균은 0이라 v의 평균은 안 빼도 된다
      vb+=q-s*s/n; }
    out+=ss>1e-3&&vb>1e-3?weight*cr/Math.sqrt(ss*vb):0; }
  return out;
}
// 원본 크기 화면에서 회색 점수(tp) 상위 12자리를 고르고, 그 둘레 1px까지 색·띠별 점수(sp)로 다시 재서 가장 높은 자리
export function findStrips(rgba, gray, W, H, tp, sp, ok){ return bestStrip(rgba,W,H,sp,matchTemplateTop(gray,W,H,tp,12),1,ok); }
// 넓은 영역용: k배로 줄인 회색 화면(w×h)에서 후보 30자리를 고르고, 원본 rgba(W×H)에서 줄여서 생긴 오차만큼 둘레를 다시 잰다
export function findStripsSmall(rgba, W, H, small, w, h, k, tp, sp, ok){
  return bestStrip(rgba,W,H,sp,matchTemplateTop(small,w,h,tp,30).map(m=>({x:Math.round(m.x/k),y:Math.round(m.y/k)})),Math.ceil(1/k),ok); }
// 후보 자리들([{x,y}]) 둘레 ±R에서 가장 높은 자리. ok(rgba,W,x,y,w,h)가 있으면 그것을 통과한 자리만(무늬가 같고 색만 다른 아이콘 거르기)
export function bestStrip(rgba, W, H, sp, cands, R, ok){
  let best={score:0,x:0,y:0}; const seen=new Set();
  for(const c of cands) for(let y=Math.max(0,c.y-R);y<=Math.min(H-sp.h,c.y+R);y++) for(let x=Math.max(0,c.x-R);x<=Math.min(W-sp.w,c.x+R);x++){
    const k=y*W+x; if(seen.has(k)) continue; seen.add(k);
    const s=stripScore(rgba,W,sp,x,y); if(s>best.score&&(!ok||ok(rgba,W,x,y,sp.w,sp.h))) best={score:s,x,y}; }
  return best;
}
