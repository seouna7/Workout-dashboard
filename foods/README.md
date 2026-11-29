# @by.sunah · Clean Food Curation

건강한 식품 리스트를 모바일에서 바로 공유할 수 있게 만든 큐레이션 페이지입니다.
GitHub Pages: <https://seouna7.github.io/Workout-dashboard/foods/>

## 파일 구성

```
foods/
├── index.html   화면 구조
├── styles.css   디자인 (화이트·아이보리·웜그레이)
├── app.js       카드 렌더링 · 카테고리 필터 · 검색 · 이미지 크게 보기
├── data.js      ★ 식품 데이터 (여기만 고치면 됩니다)
└── images/      대표 이미지
```

## 새 식품 추가하는 법

`data.js` 의 `FOODS` 배열 끝에 객체 하나를 추가합니다.

```js
{
  id: 'olive-oil',                       // 고유값 (영문·숫자·하이픈)
  category: 'condiment',                 // protein | dairy | meal | water | condiment
  name: '엑스트라 버진 올리브오일',
  sub: 'Extra Virgin Olive Oil',         // 작은 영문 줄
  image: 'images/olive-oil.jpg',         // 없으면 null
  tags: ['냉압착', '첨가물 無'],
  desc: '왜 건강한지 한두 문장.',
  link: 'https://...',                   // 없으면 null → '구매 링크 · 추가 예정' 배지
  linkLabel: '구매 링크 열기',            // (선택)
  store: '사우디 현지 마트에서 구매'        // (선택)
}
```

- **이미지**: 정사각 또는 4:5 세로 사진을 권장. 가로 사진은 `fit: 'contain'` 을 넣으면 잘리지 않습니다.
  파일은 `images/` 에 넣고, 긴 변 1000px·JPEG 품질 85 정도면 충분합니다.
- **이미지 없는 항목**: `image: null` 로 두면 'Photo soon' 자리 표시가 나옵니다.
- **카테고리 추가**: `data.js` 의 `CATEGORIES` 에 `{ id, label, fg, bg }` 를 넣으면 필터 탭에 자동으로 생깁니다.
- **여러 제품 묶기**(예: 생수 3종): `variants: [{ name, note }]` 로 목록을 넣을 수 있습니다.

## 배포

`Workout-dashboard` 저장소의 `foods/` 폴더가 그대로 GitHub Pages(`main` 브랜치)로 올라갑니다.
수정 후 커밋·푸시하면 1분 안에 반영됩니다.

```bash
git add foods && git commit -m "foods: ..." && git push
```
