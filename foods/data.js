/* ============================================================
   @by.sunah · Clean Food Curation — 데이터 파일
   ------------------------------------------------------------
   새 식품을 추가하려면 아래 FOODS 배열에 객체 하나를 추가하세요.

   id        : 고유값 (영문·숫자·하이픈)
   category  : protein | dairy | meal | water | condiment
   name      : 제품명 (카드 제목)
   sub       : 영문 제품명 (작은 회색 줄)
   image     : images/파일명  (없으면 null → '사진 준비 중' 자리 표시)
   fit       : cover(기본, 4:5로 꽉 채움) | contain(정사각·가로 사진용)
   tags      : 핵심 포인트 짧은 태그 2~3개
   desc      : '왜 건강한가' 한두 문장
   variants  : (선택) 한 카드에 여러 제품을 묶을 때 [{name, note}]
   link      : 구매 링크 URL (없으면 null → '링크 추가 예정' 비활성 배지)
   linkLabel : (선택) 버튼 문구, 기본값 '구매 링크 열기'
   store     : (선택) 구매처 안내 한 줄
   ============================================================ */

window.SITE = {
  handle: '@by.sunah',
  instagram: 'https://www.instagram.com/by.sunah/',
  updated: '2026.11.29'
};

window.CATEGORIES = [
  { id: 'all',       label: '전체',            fg: '#221E1A', bg: '#FFFFFF' },
  { id: 'protein',   label: '단백질·고기',      fg: '#8F452B', bg: '#FBEDE6' },
  { id: 'dairy',     label: '유제품·간식',      fg: '#8E6425', bg: '#FBF2DF' },
  { id: 'meal',      label: '식사·면',          fg: '#6A662C', bg: '#F4F1DD' },
  { id: 'water',     label: '물·음료',          fg: '#35697A', bg: '#E9F2F5' },
  { id: 'condiment', label: '조미료·기본재료',   fg: '#6E5140', bg: '#F5EDE6' }
];

window.FOODS = [
  {
    id: 'grassfed-beef',
    category: 'protein',
    name: '뉴질랜드 100% 그라스피드 소고기',
    sub: 'New Zealand · Grass-fed Beef',
    image: 'images/grassfed-beef.jpg',
    tags: ['목초만 먹고 자람', '호르몬·항생제 無', '오메가-3 비율 우수'],
    desc: '호르몬·항생제 없이 목초만 먹고 자란 소고기. 곡물로 키운 소보다 지방의 오메가-3 비율이 좋아요.',
    link: null,
    store: '사우디 현지 마트·정육점에서 구매'
  },
  {
    id: 'haagendazs-strawberry',
    category: 'dairy',
    name: '하겐다즈 딸기 (Häagen-Dazs Strawberry)',
    sub: 'Häagen-Dazs · Strawberry Ice Cream',
    image: 'images/haagendazs-strawberry.jpg',
    tags: ['원재료 5가지', '유화제 無', '합성향료 無'],
    desc: '크림·탈지유·딸기·설탕·난황, 다섯 가지 원재료가 전부예요. 유화제·안정제·합성향료 없이 만든 아이스크림.',
    link: null,
    store: '사우디 현지 마트·편의점에서 구매'
  },
  {
    id: 'janchi-guksu',
    category: 'meal',
    name: '홈메이드 잔치국수',
    sub: 'Homemade · Janchi Guksu',
    image: 'images/janchi-guksu.jpg',
    fit: 'contain',
    tags: ['방부제 無', '향미증진제 無', '집밥 한 그릇'],
    desc: '소면·소고기·계란지단·애호박·당근·깻잎으로 만든 집밥. 방부제와 향미증진제 없이 국물까지 직접 끓여요.',
    link: null,
    store: '직접 조리 · 레시피는 @by.sunah'
  },
  {
    id: 'frigo-string-cheese',
    category: 'dairy',
    name: 'Frigo Stringalicious 라이트 스트링 치즈',
    sub: 'Frigo · Light String Cheese',
    image: null,
    icon: 'cheese',
    tags: ['팜유 無', '보존료 無', '전분 無'],
    desc: '100% 자연 모짜렐라. 1개(24g) 50kcal · 단백질 6g · 나트륨 170mg으로 아이 간식과 운동 간식에 다 좋아요.',
    link: null,
    store: '루루마트 등 사우디 현지 마트에서 구매'
  },
  {
    id: 'nada-greek-yoghurt',
    category: 'dairy',
    name: 'Nada Greek Yoghurt Plain 1kg',
    sub: 'Nada · Greek Yoghurt Plain',
    image: null,
    icon: 'yoghurt',
    tags: ['첨가당 0g', '안정제 無', '증점제 無'],
    desc: '안정제·증점제·첨가당 없이 우유로만 만든 그릭요거트. 100g당 111kcal · 단백질 7g.',
    link: null,
    store: '사우디 현지 마트에서 구매'
  },
  {
    id: 'saudi-water',
    category: 'water',
    name: '사우디 데일리 생수',
    sub: 'Nova · Arwa · Berain',
    image: null,
    icon: 'water',
    tags: ['극저나트륨', '미네랄 균형', '매일 마시는 물'],
    desc: '집에서 매일 마시는 세 가지 물. 아이 물부터 운동할 때 마시는 물까지 용도가 달라요.',
    variants: [
      { name: 'Nova',  note: '미네랄 균형 · 데일리' },
      { name: 'Arwa',  note: '나트륨 1.4mg/L · 아기용' },
      { name: 'Berain', note: '오존 브롬산염 관리 · 운동용' }
    ],
    link: null,
    store: '사우디 마트·편의점 어디서나'
  },
  {
    id: 'momsalt',
    category: 'condiment',
    name: '맘솔트 태움용융소금 300g',
    sub: 'Momsalt · 소금아가씨',
    image: 'images/momsalt.png',
    fit: 'contain',
    tags: ['정제소금 100%', '50µm↑ 미플 불검출', '무첨가·유리병'],
    desc: '바닷물을 여과·정제한 정제소금 100%를 1000도에서 녹인 태움·용융소금이에요. 고결방지제 등 첨가물 없이 단일 원료이며, 시험성적서상 50µm 이상 미세플라스틱 불검출(10g 기준)·방사능 적합 판정을 받았습니다.',
    link: 'https://m.smartstore.naver.com/saltigotc2025',
    linkLabel: '스마트스토어에서 보기',
    store: '소금아가씨 공식 스마트스토어 · 39,000원 · 배송비 3,000원'
  }
];
