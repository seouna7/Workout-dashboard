/* ============================================================
   @by.sunah · Clean Food Curation — 화면 로직
   데이터는 data.js 의 window.FOODS / window.CATEGORIES 를 읽습니다.
   ============================================================ */
(function () {
  'use strict';

  var CATS = window.CATEGORIES || [];
  var FOODS = window.FOODS || [];
  var SITE = window.SITE || {};

  var catMap = {};
  CATS.forEach(function (c) { catMap[c.id] = c; });

  var state = { cat: 'all', q: '' };

  var $grid = document.getElementById('grid');
  var $tabs = document.getElementById('tabs');
  var $search = document.getElementById('search');
  var $count = document.getElementById('count');
  var $cherry = document.getElementById('cherry');
  var $empty = document.getElementById('empty');
  var $reset = document.getElementById('reset');

  /* ── 아이콘 (이미지 없는 항목의 자리 표시) ───────────── */
  var ICONS = {
    cheese:
      '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M8 40 48 16c3-1.6 6 .5 6 3.6V44c0 2.2-1.8 4-4 4H12c-2.2 0-4-1.8-4-4v-4Z"/>' +
      '<path d="M8 40h46"/><circle cx="26" cy="34" r="2.4"/><circle cx="38" cy="30" r="1.8"/><circle cx="22" cy="43" r="1.6"/></svg>',
    yoghurt:
      '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M17 22h30l-3.2 27.4A4 4 0 0 1 39.8 53H24.2a4 4 0 0 1-4-3.6L17 22Z"/>' +
      '<path d="M14 16h36v6H14z"/><path d="M25 33c2.5-2.6 5-2.6 7 0 2-2.6 4.5-2.6 7 0"/></svg>',
    water:
      '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M32 10c7 9.5 12 16.4 12 23a12 12 0 0 1-24 0c0-6.6 5-13.5 12-23Z"/>' +
      '<path d="M27 37c.6 2.6 2.6 4.4 5.4 4.8"/></svg>',
    leaf:
      '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M50 14C33 14 20 22 17 36c-1.6 7 1 12 6 14 12 5 26-7 27-36Z"/><path d="M20 52c4-12 12-20 24-26"/></svg>'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  function matches(food) {
    if (state.cat !== 'all' && food.category !== state.cat) return false;
    if (!state.q) return true;
    var hay = [
      food.name, food.sub, food.desc, food.store,
      (food.tags || []).join(' '),
      (food.variants || []).map(function (v) { return v.name + ' ' + v.note; }).join(' ')
    ].join(' ');
    var q = norm(state.q);
    return norm(hay).indexOf(q) !== -1;
  }

  /* ── 탭 ──────────────────────────────────────────────── */
  function renderTabs() {
    $tabs.innerHTML = '';
    CATS.forEach(function (c) {
      var n = c.id === 'all' ? FOODS.length : FOODS.filter(function (f) { return f.category === c.id; }).length;
      if (c.id !== 'all' && n === 0) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', state.cat === c.id ? 'true' : 'false');
      b.dataset.cat = c.id;
      b.innerHTML = esc(c.label) + '<span class="n">' + n + '</span>';
      b.addEventListener('click', function () {
        state.cat = c.id;
        renderTabs();
        render();
        var bar = document.querySelector('.controlbar');
        if (bar && window.scrollY > bar.offsetTop) window.scrollTo({ top: bar.offsetTop, behavior: 'smooth' });
      });
      $tabs.appendChild(b);
    });
  }

  /* ── 카드 ────────────────────────────────────────────── */
  function card(food, index) {
    var c = catMap[food.category] || { label: food.category, fg: '#221E1A', bg: '#fff' };
    var el = document.createElement('article');
    el.className = 'card';
    el.style.animationDelay = Math.min(index * 45, 300) + 'ms';

    var media;
    if (food.image) {
      var fitClass = food.fit === 'contain' ? 'thumb contain' : 'thumb';
      media =
        '<button type="button" class="' + fitClass + '" data-open="' + esc(food.id) + '" aria-label="' + esc(food.name) + ' 이미지 크게 보기">' +
          '<img src="' + esc(food.image) + '" alt="' + esc(food.name) + ' 대표 이미지" loading="lazy" decoding="async">' +
          '<span class="badge" style="--b-fg:' + c.fg + ';--b-bg:' + c.bg + '">' + esc(c.label) + '</span>' +
          '<span class="zoom">크게 보기</span>' +
        '</button>';
    } else {
      media =
        '<div class="thumb">' +
          '<div class="plate">' + (ICONS[food.icon] || ICONS.leaf) + '<span>Photo soon</span><em>사진 준비 중</em></div>' +
          '<span class="badge" style="--b-fg:' + c.fg + ';--b-bg:' + c.bg + '">' + esc(c.label) + '</span>' +
        '</div>';
    }

    var tags = (food.tags || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    var variants = food.variants && food.variants.length
      ? '<ul class="variants">' + food.variants.map(function (v) {
          return '<li><b>' + esc(v.name) + '</b><i></i><span>' + esc(v.note) + '</span></li>';
        }).join('') + '</ul>'
      : '';

    var buy = food.link
      ? '<a class="btn-buy" href="' + esc(food.link) + '" target="_blank" rel="noopener">' + esc(food.linkLabel || '구매 링크 열기') +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg></a>'
      : '<span class="btn-soon">구매 링크 · 추가 예정</span>';

    el.innerHTML =
      media +
      '<div class="card-body">' +
        '<p class="card-sub">' + esc(food.sub || '') + '</p>' +
        '<h2 class="card-name">' + esc(food.name) + '</h2>' +
        (tags ? '<ul class="tags">' + tags + '</ul>' : '') +
        '<p class="desc">' + esc(food.desc || '') + '</p>' +
        variants +
        '<div class="buy">' + buy + '</div>' +
        (food.store ? '<p class="store">' + esc(food.store) + '</p>' : '') +
      '</div>';

    return el;
  }

  function visible() { return FOODS.filter(matches); }

  function render() {
    var list = visible();
    $grid.innerHTML = '';
    list.forEach(function (f, i) { $grid.appendChild(card(f, i)); });

    $count.textContent = state.cat === 'all' && !state.q
      ? '전체 ' + list.length + '개'
      : list.length + '개 표시';
    $cherry.textContent = state.q ? '“' + state.q + '” 검색 결과' : '';
    $empty.hidden = list.length !== 0;
    document.getElementById('hero-count').textContent = FOODS.length;
    bindOpeners();
  }

  function bindOpeners() {
    Array.prototype.forEach.call($grid.querySelectorAll('[data-open]'), function (btn) {
      btn.addEventListener('click', function () { openLightbox(btn.dataset.open); });
    });
  }

  /* ── 라이트박스 ──────────────────────────────────────── */
  var $lb = document.getElementById('lightbox');
  var $lbImg = document.getElementById('lb-img');
  var $lbName = document.getElementById('lb-name');
  var $lbCat = document.getElementById('lb-cat');
  var $lbDesc = document.getElementById('lb-desc');
  var gallery = [];
  var gi = 0;

  function openLightbox(id) {
    gallery = visible().filter(function (f) { return !!f.image; });
    gi = gallery.findIndex(function (f) { return f.id === id; });
    if (gi < 0) return;
    paint();
    $lb.hidden = false;
    document.body.style.overflow = 'hidden';
    document.getElementById('lb-close').focus();
  }

  function paint() {
    var f = gallery[gi];
    if (!f) return;
    $lbImg.src = f.image;
    $lbImg.alt = f.name + ' 대표 이미지';
    $lbName.textContent = f.name;
    $lbCat.textContent = (catMap[f.category] || {}).label || '';
    $lbDesc.textContent = f.desc || '';
    var many = gallery.length > 1;
    document.getElementById('lb-prev').style.display = many ? '' : 'none';
    document.getElementById('lb-next').style.display = many ? '' : 'none';
  }

  function move(step) {
    if (!gallery.length) return;
    gi = (gi + step + gallery.length) % gallery.length;
    paint();
  }

  function closeLightbox() {
    $lb.hidden = true;
    $lbImg.removeAttribute('src');
    document.body.style.overflow = '';
  }

  document.getElementById('lb-close').addEventListener('click', closeLightbox);
  document.getElementById('lb-prev').addEventListener('click', function () { move(-1); });
  document.getElementById('lb-next').addEventListener('click', function () { move(1); });
  $lb.addEventListener('click', function (e) {
    if (e.target === $lb || e.target.classList.contains('lb-figure')) closeLightbox();
  });
  document.addEventListener('keydown', function (e) {
    if ($lb.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  });

  /* ── 검색 / 초기화 ───────────────────────────────────── */
  var t;
  $search.addEventListener('input', function (e) {
    clearTimeout(t);
    t = setTimeout(function () {
      state.q = e.target.value.trim();
      render();
    }, 90);
  });

  $reset.addEventListener('click', function () {
    state.cat = 'all';
    state.q = '';
    $search.value = '';
    renderTabs();
    render();
  });

  /* ── 초기 렌더 ───────────────────────────────────────── */
  document.getElementById('updated').textContent = SITE.updated || '';
  renderTabs();
  render();
})();
