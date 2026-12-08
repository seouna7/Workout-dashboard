(() => {
  const KEY = 'kesaa-cart-v1';
  const fmt = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtWon = n => Number(n).toLocaleString('ko-KR');
  const el = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- state ---------- */
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { cart = {}; }
  const byNo = new Map(KESAA_ITEMS.map(it => [String(it.no), it]));
  for (const k of Object.keys(cart)) if (!byNo.has(k) || byNo.get(k).soldOut) delete cart[k];
  const isOut = no => !!(byNo.get(String(no)) || {}).soldOut;
  const OUT_COUNT = KESAA_ITEMS.filter(it => it.soldOut).length;
  const ON_COUNT = KESAA_ITEMS.length - OUT_COUNT;

  let activeCat = '전체';
  let query = '';
  let onlyCart = false;
  let onlyOk = false;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} };

  const BADGE = {'장류·소스·오일':'장류','면·라면':'면','김치·반찬':'김치','냉동·간편식':'냉동','김·건어물·곡물':'건어물','간식·음료·기타':'간식'};
  const PH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 4.5-4.5a2 2 0 0 1 2.8 0L20 20"/></svg>';
  function phHTML(it) {
    /* 사진이 없는 품목 = 매장 품절 → '사진 준비 중' 대신 품절 표시 */
    if (it.soldOut) return `<div class="ph ph-out">${PH_ICON}<span class="ph-no">No.${it.no}</span><span class="ph-out-t">품절</span></div>`;
    return `<div class="ph">${PH_ICON}<span class="ph-no">No.${it.no}</span><span>사진 준비 중</span></div>`;
  }
  const thumbHTML = it => it.img
    ? `<img src="${it.img}?v=3" alt="${esc(it.name)}" loading="lazy" decoding="async" width="360" height="360">`
    : phHTML(it);

  /* ---------- chips ---------- */
  const chips = el('chips');
  KESAA_CATS.forEach(c => {
    const b = document.createElement('button');
    b.className = 'chip' + (c === '전체' ? ' on' : '');
    b.textContent = c;
    b.dataset.cat = c;
    b.addEventListener('click', () => {
      activeCat = c;
      [...chips.children].forEach(x => x.classList.toggle('on', x.dataset.cat === c));
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    chips.appendChild(b);
  });

  /* ---------- grid ---------- */
  const grid = el('grid');
  const norm = s => (s || '').toLowerCase().replace(/\s+/g, '');

  const frag = document.createDocumentFragment();
  KESAA_ITEMS.forEach(it => {
    const card = document.createElement('article');
    card.className = 'card' + (it.soldOut ? ' off' : '');
    card.dataset.no = String(it.no);
    card.dataset.cat = it.cat;
    card.dataset.hay = norm([it.name, it.en, it.no, it.spec].join(' '));
    card.innerHTML = `
      <div class="thumb">
        ${thumbHTML(it)}
        <span class="badge">${esc(BADGE[it.cat] || it.cat)}</span>
        <span class="no-tag">${it.no}</span>
        ${it.soldOut ? '<span class="off-tag">품절</span>' : ''}
      </div>
      <div class="body">
        <h3 class="nm">${esc(it.name)}</h3>
        <p class="en">${esc(it.en || '')}</p>
        <p class="spec">${esc(it.spec || '규격 미표기')}${it.soldOut ? ' · <b class="off-note">품절</b>' : ''}</p>
        <div class="bottom">
          <p class="pr">${fmt(it.price)}<small>SAR</small></p>
          <span class="ctl">${ctlHTML(String(it.no))}</span>
        </div>
      </div>`;
    frag.appendChild(card);
  });
  grid.appendChild(frag);

  grid.addEventListener('click', e => {
    const btn = e.target.closest('button');
    const card = e.target.closest('.card');
    if (!card) return;
    const no = card.dataset.no;
    if (!btn) { openDetail(no); return; }
    if (isOut(no)) return;
    if (btn.dataset.act === 'add') setQty(no, 1);
    else if (btn.dataset.act === 'inc') setQty(no, (cart[no] || 0) + 1);
    else if (btn.dataset.act === 'dec') setQty(no, (cart[no] || 0) - 1);
  });

  function setQty(no, q) {
    if (isOut(no)) return;
    if (q <= 0) delete cart[no]; else cart[no] = Math.min(q, 999);
    save();
    paintCard(no);
    if (modalNo === no) paintModalCtl();
    renderCart();
    if (onlyCart) render();
  }

  function ctlHTML(no) {
    if (isOut(no)) return `<button class="add off" disabled aria-disabled="true" title="품절 상품입니다">품절</button>`;
    const q = cart[no] || 0;
    if (!q) return `<button class="add" data-act="add">담기</button>`;
    return `<span class="step">
        <button data-act="dec" aria-label="수량 줄이기">−</button>
        <span>${q}</span>
        <button data-act="inc" aria-label="수량 늘리기">+</button>
      </span>`;
  }

  function paintCard(no) {
    const card = grid.querySelector(`.card[data-no="${no}"]`);
    if (!card || isOut(no)) return;
    card.querySelector('.ctl').outerHTML = `<span class="ctl">${ctlHTML(no)}</span>`;
    card.classList.toggle('in', !!cart[no]);
  }

  /* ---------- filtering ---------- */
  const meta = el('resultMeta');
  const empty = el('empty');

  function render() {
    let n = 0, outShown = 0;
    for (const card of grid.children) {
      const out = card.classList.contains('off');
      const okCat = activeCat === '전체' || card.dataset.cat === activeCat;
      const okQ = !query || card.dataset.hay.includes(query);
      const okC = !onlyCart || !!cart[card.dataset.no];
      const okO = !onlyOk || !out;
      const ok = okCat && okQ && okC && okO;
      card.style.display = ok ? '' : 'none';
      if (ok) { n++; if (out) outShown++; }
    }
    const filtered = query || activeCat !== '전체' || onlyCart || onlyOk;
    meta.textContent = filtered
      ? `${onlyCart ? '담은 ' : ''}${onlyOk ? '주문 가능 ' : ''}${activeCat === '전체' ? '전체' : activeCat} · ${n}개 품목`
        + (!onlyOk && outShown ? ` · 품절 ${outShown}개` : '')
      : `전체 ${KESAA_ITEMS.length}개 품목 · 주문 가능 ${ON_COUNT}개 · 품절 ${OUT_COUNT}개`;
    empty.hidden = n !== 0;
    empty.innerHTML = onlyCart && !Object.keys(cart).length
      ? '아직 담은 상품이 없습니다.<br><span>상품 카드의 <b>담기</b>를 눌러 주문서를 만들어 보세요.</span>'
      : query && onlyOk
        ? '조건에 맞는 주문 가능 상품이 없습니다.<br><span>검색어를 바꾸거나 ‘품절 제외’를 해제해 보세요.</span>'
        : '조건에 맞는 상품이 없습니다.<br><span>다른 검색어나 카테고리를 선택해 보세요.</span>';
  }

  const search = el('search');
  const clearBtn = el('clearSearch');
  search.addEventListener('input', () => {
    query = norm(search.value);
    clearBtn.hidden = !search.value;
    render();
  });
  clearBtn.addEventListener('click', () => {
    search.value = ''; query = ''; clearBtn.hidden = true; render(); search.focus();
  });

  const onlyCartBtn = el('onlyCart');
  onlyCartBtn.addEventListener('click', () => {
    onlyCart = !onlyCart;
    onlyCartBtn.setAttribute('aria-pressed', onlyCart ? 'true' : 'false');
    render();
  });

  const onlyOkBtn = el('onlyOk');
  onlyOkBtn.addEventListener('click', () => {
    onlyOk = !onlyOk;
    onlyOkBtn.setAttribute('aria-pressed', onlyOk ? 'true' : 'false');
    render();
  });

  /* ---------- cart panel ---------- */
  const cartEl = el('cart');
  const scrim = el('scrim');
  const list = el('cartList');

  function openCart() {
    cartEl.classList.add('open');
    if (window.innerWidth < 1080) scrim.hidden = false;
    document.body.style.overflow = window.innerWidth < 1080 ? 'hidden' : '';
  }
  function closeCart() {
    cartEl.classList.remove('open');
    scrim.hidden = true;
    document.body.style.overflow = '';
  }
  el('openCart').addEventListener('click', openCart);
  el('bbOpen').addEventListener('click', openCart);
  el('closeCart').addEventListener('click', closeCart);
  el('closeCart2').addEventListener('click', closeCart);
  scrim.addEventListener('click', closeCart);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal.hidden) closeCart(); });

  list.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const no = btn.dataset.no;
    if (btn.dataset.act === 'inc') setQty(no, (cart[no] || 0) + 1);
    if (btn.dataset.act === 'dec') setQty(no, (cart[no] || 0) - 1);
    if (btn.dataset.act === 'del') setQty(no, 0);
  });

  el('clearBtn').addEventListener('click', () => {
    if (!Object.keys(cart).length) return;
    if (!confirm('담은 상품을 모두 삭제할까요?')) return;
    const nos = Object.keys(cart);
    cart = {};
    save();
    nos.forEach(paintCard);
    renderCart();
    if (onlyCart) render();
  });

  function totals() {
    let sumQty = 0, sumPrice = 0;
    Object.keys(cart).forEach(no => {
      const it = byNo.get(no);
      if (!it) return;
      sumQty += cart[no];
      sumPrice += it.price * cart[no];
    });
    return { sumQty, sumPrice };
  }

  function renderCart() {
    const nos = Object.keys(cart);
    list.innerHTML = '';
    if (!nos.length) {
      list.innerHTML = `<p class="cart-empty">아직 담은 상품이 없습니다.<br>상품 카드의 <b>담기</b>를 눌러<br>주문서를 만들어 보세요.</p>`;
    } else {
      const f = document.createDocumentFragment();
      nos.forEach(no => {
        const it = byNo.get(no), q = cart[no];
        if (!it) return;
        const sub = it.price * q;
        const row = document.createElement('div');
        row.className = 'citem';
        row.innerHTML = `
          ${it.img
            ? `<div class="cimg"><img src="${it.img}?v=3" alt="" loading="lazy" width="56" height="56"></div>`
            : `<div class="cimg ph-mini">${it.no}</div>`}
          <div class="ci-main">
            <p class="ci-nm">${esc(it.name)}</p>
            <p class="ci-sub">No.${it.no} · ${esc(it.spec || '')} · ${fmt(it.price)} SAR${q > 1 ? ' × ' + q : ''}</p>
            <div class="ci-row">
              <span class="step">
                <button data-act="dec" data-no="${no}" aria-label="수량 줄이기">−</button>
                <span>${q}</span>
                <button data-act="inc" data-no="${no}" aria-label="수량 늘리기">+</button>
              </span>
              <span class="ci-price">${fmt(sub)} SAR</span>
            </div>
            <button class="ci-del" data-act="del" data-no="${no}">삭제</button>
          </div>`;
        f.appendChild(row);
      });
      list.appendChild(f);
    }
    const { sumQty, sumPrice } = totals();
    el('sumQty').textContent = `${sumQty}개`;
    el('sumPrice').innerHTML = `${fmt(sumPrice)} <small>SAR</small>`;
    el('sumKrw').textContent = `약 ${fmtWon(Math.round(sumPrice * KESAA_FX_KRW))}원`;
    el('cartSub').textContent = nos.length ? `${nos.length}종 · ${sumQty}개` : '담긴 상품이 없습니다';
    el('cartCount').textContent = sumQty;
    el('bbQty').textContent = `${sumQty}개 담음`;
    el('bbPrice').textContent = `${fmt(sumPrice)} SAR`;
    el('bottombar').classList.toggle('show', sumQty > 0 && window.innerWidth < 1080);
    el('excelBtn').disabled = !nos.length;
    el('excelBtn').style.opacity = nos.length ? 1 : .5;
    el('copyBtn').disabled = !nos.length;
    el('copyBtn').style.opacity = nos.length ? 1 : .5;
    el('shareBtn').disabled = !nos.length;
    el('shareBtn').style.opacity = nos.length ? 1 : .5;
  }

  /* ---------- 상품 상세 모달 ---------- */
  const modal = el('modal');
  let modalNo = null;

  function openDetail(no) {
    const it = byNo.get(no);
    if (!it) return;
    const d = (typeof KESAA_DETAILS !== 'undefined' && KESAA_DETAILS[String(it.no)]) || {};
    modalNo = String(no);
    const box = el('mImgBox');
    if (it.img) {
      box.innerHTML = `<img id="mImg" alt="${esc(it.name)}" width="420" height="420" src="${it.img}?v=3">`
        + (it.soldOut ? '<span class="m-off">품절</span>' : '');
    } else {
      box.innerHTML = `<div class="ph ph-out">${PH_ICON}<span class="ph-no">No.${it.no}</span><span class="ph-out-t">품절</span><span style="font-weight:500">매장 재고 리스트에 사진이 없습니다</span></div>`
        + (it.soldOut ? '<span class="m-off">품절</span>' : '');
    }
    el('mMeta').textContent = `${it.cat} · No.${it.no}`;
    el('mName').textContent = it.name;
    el('mEn').textContent = it.en || '';
    el('mSpec').innerHTML = (it.spec ? `규격 ${esc(it.spec)}` : '규격 미표기')
      + (it.soldOut ? ' · <b class="off-note">품절·주문 불가</b>' : '');
    el('mPrice').innerHTML = `${fmt(it.price)}<small>SAR</small>`;
    el('mDesc').textContent = d.d || '상품 정보를 준비 중입니다.';
    el('mUse').textContent = d.u || '';
    el('mUseRow').hidden = !d.u;
    el('mStore').textContent = d.s || '';
    const krw = Math.round(it.price * KESAA_FX_KRW);
    el('mKrw').innerHTML = `<span class="m-krw-now">약 ${fmtWon(krw)}원</span>
      <span class="m-krw-cmp">${fmt(it.price)} SAR × ${KESAA_FX_KRW}원 (${KESAA_FX_DATE} 기준 참고 환율) · 실제 결제 금액과 다를 수 있습니다</span>`;
    el('mLink').href = 'https://www.coupang.com/np/search?q=' + encodeURIComponent(it.name + ' ' + (it.spec || ''));
    paintModalCtl();
    modal.hidden = false;
    document.body.classList.add('modal-open');
    el('mClose').focus({ preventScroll: true });
  }

  function paintModalCtl() {
    if (!modalNo) return;
    el('mCtl').innerHTML = ctlHTML(modalNo);
  }

  window.__kesaa = { totalCount: KESAA_ITEMS.length, onCount: ON_COUNT, outCount: OUT_COUNT, isOut };  /* 화면 검수용 훅 */

  window.__openDetail = openDetail;  /* 화면 검수용 훅 */

  function closeDetail() {
    modal.hidden = true;
    modalNo = null;
    document.body.classList.remove('modal-open');
  }

  el('mClose').addEventListener('click', closeDetail);
  modal.querySelector('.modal-scrim').addEventListener('click', closeDetail);
  el('mCtl').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn || !modalNo) return;
    if (isOut(modalNo)) return;
    if (btn.dataset.act === 'add') setQty(modalNo, 1);
    else if (btn.dataset.act === 'inc') setQty(modalNo, (cart[modalNo] || 0) + 1);
    else if (btn.dataset.act === 'dec') setQty(modalNo, (cart[modalNo] || 0) - 1);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeDetail(); });

  /* ---------- 주문서 텍스트 / 복사 / 공유 ---------- */
  /* 셀 안의 탭·줄바꿈은 공백으로 (엑셀/시트에서 열이 밀리지 않게) */
  const cell = s => String(s == null ? '' : s).replace(/[\t\r\n]+/g, ' ').trim();

  /* 엑셀·구글 시트 붙여넣기용 TSV (탭 구분) — 숫자 셀에 '개'/'SAR' 없이 */
  function orderTSV() {
    const nos = Object.keys(cart);
    if (!nos.length) return '';
    const rows = [['품번', '제품명', '규격', '수량', '단가(SAR)', '총액(SAR)'].join('\t')];
    let totalQty = 0, totalPrice = 0;
    nos.forEach(no => {
      const it = byNo.get(no), q = cart[no];
      const sub = it.price * q;
      totalQty += q; totalPrice += sub;
      rows.push([it.no, cell(it.name), cell(it.spec), q, it.price.toFixed(2), sub.toFixed(2)].join('\t'));
    });
    rows.push(['합계', '', '', totalQty, '', totalPrice.toFixed(2)].join('\t'));
    return rows.join('\n');
  }

  /* 카톡·문자용 주문서 (슬래시 구분) */
  function orderText() {
    const nos = Object.keys(cart);
    if (!nos.length) return '';
    let sumQty = 0, sumPrice = 0;
    const body = nos.map(no => {
      const it = byNo.get(no), q = cart[no];
      const sub = it.price * q;
      sumQty += q; sumPrice += sub;
      const nm = cell(it.name) + (it.spec ? ' ' + cell(it.spec) : '');
      return `${it.no} / ${nm} / ${q}개 / ${it.price.toFixed(2)} / ${sub.toFixed(2)} SAR`;
    });
    return [
      '[Kesaa Al Khair 한국식품 주문서]',
      '품번 / 제품명 / 수량 / 단가 / 합계',
      ...body,
      `총 ${nos.length}종 ${sumQty}개 · 총액 ${sumPrice.toFixed(2)} SAR`
    ].join('\n');
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
      return ok;
    }
  }

  el('excelBtn').addEventListener('click', async () => {
    const text = orderTSV();
    if (!text) return;
    const ok = await copyText(text);
    toast(ok ? '엑셀용 주문서를 복사했습니다 · 시트에 붙여넣기 하세요' : '복사에 실패했습니다. 다시 시도해 주세요');
  });

  el('copyBtn').addEventListener('click', async () => {
    const text = orderText();
    if (!text) return;
    const ok = await copyText(text);
    toast(ok ? '카톡용 주문서를 복사했습니다 · 카톡에 붙여넣기 하세요' : '복사에 실패했습니다. 다시 시도해 주세요');
  });

  el('shareBtn').addEventListener('click', async () => {
    const text = orderText();
    if (!text) return;
    if (navigator.share) {
      try { await navigator.share({ title: 'Kesaa Al Khair 주문서', text }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const ok = await copyText(text);
    toast(ok ? '주문서를 복사했습니다' : '공유를 지원하지 않는 환경입니다');
  });

  /* ---------- toast / bar ---------- */
  let toastTimer;
  function toast(msg) {
    const t = el('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  window.addEventListener('resize', () => {
    if (window.innerWidth >= 1080) { scrim.hidden = true; document.body.style.overflow = ''; }
    renderCart();
  });

  /* ---------- init ---------- */
  Object.keys(cart).forEach(paintCard);
  render();
  renderCart();
})();
