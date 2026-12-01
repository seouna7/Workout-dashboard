(() => {
  const KEY = 'sehwa-cart-v1';
  const fmt = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const priceOf = it => it.price == null ? null : it.price;
  const el = id => document.getElementById(id);

  /* ---------- state ---------- */
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { cart = {}; }
  const bySku = new Map(MART_ITEMS.map(it => [it.sku, it]));
  for (const k of Object.keys(cart)) if (!bySku.has(k) || bySku.get(k).unavailable) delete cart[k];
  const isOff = sku => !!(bySku.get(sku) || {}).unavailable;

  let activeCat = '전체';
  let query = '';

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} };

  /* ---------- chips ---------- */
  const chips = el('chips');
  MART_CATS.forEach(c => {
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
  const frag = document.createDocumentFragment();
  const norm = s => (s || '').toLowerCase().replace(/\s+/g, '');

  MART_ITEMS.forEach(it => {
    const card = document.createElement('article');
    card.className = 'card' + (it.unavailable ? ' off' : '');
    card.dataset.sku = it.sku;
    card.dataset.cat = it.cat;
    card.dataset.hay = norm([it.name, it.en, it.sku, it.spec].join(' '));
    card.innerHTML = `
      <div class="thumb">
        <img src="${it.img}" alt="${it.name}" loading="lazy" decoding="async" width="360" height="360">
        <span class="badge">${it.cat.split('·')[0]}</span>
        ${it.unavailable ? '<span class="off-tag">주문 불가</span>' : ''}
      </div>
      <div class="body">
        <h3 class="nm">${esc(it.name)}</h3>
        <p class="en">${esc(it.en || '')}</p>
        <p class="spec">${esc(it.spec || '')}${it.unavailable ? ' · <b class="off-note">품절·주문 불가</b>' : ''}</p>
        <div class="bottom">
          <p class="pr ${it.price == null ? 'na' : ''}">${it.price == null ? '가격 문의' : fmt(it.price) + '<small>SAR</small>'}</p>
          <span class="ctl">${ctlHTML(it.sku)}</span>
        </div>
      </div>`;
    frag.appendChild(card);
  });
  grid.appendChild(frag);

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  grid.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const card = btn.closest('.card');
    if (!card) return;
    const sku = card.dataset.sku;
    if (btn.dataset.act === 'add') setQty(sku, 1);
    else if (btn.dataset.act === 'inc') setQty(sku, (cart[sku] || 0) + 1);
    else if (btn.dataset.act === 'dec') setQty(sku, (cart[sku] || 0) - 1);
  });

  function setQty(sku, q) {
    if (isOff(sku)) return;
    if (q <= 0) delete cart[sku]; else cart[sku] = Math.min(q, 999);
    save();
    paintCard(sku);
    renderCart();
    pulseBar();
  }

  function ctlHTML(sku) {
    if (isOff(sku)) return `<button class="add off" disabled aria-disabled="true" title="주문 불가 상품입니다">주문 불가</button>`;
    const q = cart[sku] || 0;
    if (!q) return `<button class="add" data-act="add">담기</button>`;
    return `<span class="step">
        <button data-act="dec" aria-label="수량 줄이기">−</button>
        <span>${q}</span>
        <button data-act="inc" aria-label="수량 늘리기">+</button>
      </span>`;
  }

  function paintCard(sku) {
    const card = grid.querySelector(`.card[data-sku="${cssEsc(sku)}"]`);
    if (!card) return;
    if (isOff(sku)) return;
    card.querySelector('.ctl').outerHTML = `<span class="ctl">${ctlHTML(sku)}</span>`;
    card.classList.toggle('in', !!cart[sku]);
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  /* ---------- filtering ---------- */
  const meta = el('resultMeta');
  const empty = el('empty');

  function render() {
    let n = 0, total = 0;
    const cards = grid.children;
    for (const card of cards) {
      total++;
      const okCat = activeCat === '전체' || card.dataset.cat === activeCat;
      const okQ = !query || card.dataset.hay.includes(query);
      const ok = okCat && okQ;
      card.style.display = ok ? '' : 'none';
      if (ok) n++;
    }
    const offTotal = MART_ITEMS.filter(it => it.unavailable).length;
    const offShown = [...cards].filter(c => c.style.display !== 'none' && c.classList.contains('off')).length;
    meta.textContent = ((query || activeCat !== '전체')
      ? `${activeCat === '전체' ? '전체' : activeCat} · ${n}개 품목`
      : `전체 ${total}개 품목`) + (offShown ? ` · 주문 불가 ${offShown}개` : '');
    empty.hidden = n !== 0;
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
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCart(); });

  list.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const sku = btn.dataset.sku;
    if (btn.dataset.act === 'inc') setQty(sku, (cart[sku] || 0) + 1);
    if (btn.dataset.act === 'dec') setQty(sku, (cart[sku] || 0) - 1);
    if (btn.dataset.act === 'del') setQty(sku, 0);
  });

  el('clearBtn').addEventListener('click', () => {
    if (!Object.keys(cart).length) return;
    if (!confirm('담은 상품을 모두 삭제할까요?')) return;
    const skus = Object.keys(cart);
    cart = {};
    save();
    skus.forEach(paintCard);
    renderCart();
  });

  function renderCart() {
    const skus = Object.keys(cart);
    let sumQty = 0, sumPrice = 0, ask = 0;
    list.innerHTML = '';
    if (!skus.length) {
      list.innerHTML = `<p class="cart-empty">아직 담은 상품이 없습니다.<br>상품 카드의 <b>담기</b>를 눌러<br>주문서를 만들어 보세요.</p>`;
    } else {
      const f = document.createDocumentFragment();
      skus.forEach(sku => {
        const it = bySku.get(sku); const q = cart[sku];
        if (!it || it.unavailable) return;
        sumQty += q;
        let sub = null;
        if (it.price != null) { sub = it.price * q; sumPrice += sub; } else ask++;
        const row = document.createElement('div');
        row.className = 'citem';
        row.innerHTML = `
          <img src="${it.img}" alt="" loading="lazy" width="56" height="56">
          <div class="ci-main">
            <p class="ci-nm">${esc(it.name)}</p>
            <p class="ci-sub">${esc(it.spec || '')} · ${it.price == null ? '가격 문의' : fmt(it.price) + ' SAR'}${q > 1 ? ' × ' + q : ''}</p>
            <div class="ci-row">
              <span class="step">
                <button data-act="dec" data-sku="${esc(sku)}" aria-label="수량 줄이기">−</button>
                <span>${q}</span>
                <button data-act="inc" data-sku="${esc(sku)}" aria-label="수량 늘리기">+</button>
              </span>
              <span class="ci-price">${sub == null ? '문의' : fmt(sub) + ' SAR'}</span>
            </div>
            <button class="ci-del" data-act="del" data-sku="${esc(sku)}">삭제</button>
          </div>`;
        f.appendChild(row);
      });
      list.appendChild(f);
    }
    el('sumQty').textContent = `${sumQty}개${ask ? ` (가격 문의 ${ask})` : ''}`;
    el('sumPrice').innerHTML = `${fmt(sumPrice)} <small>SAR</small>`;
    el('cartSub').textContent = skus.length ? `${skus.length}종 · ${sumQty}개` : '담긴 상품이 없습니다';
    el('cartCount').textContent = sumQty;
    el('bbQty').textContent = `${sumQty}개 담음`;
    el('bbPrice').textContent = `${fmt(sumPrice)} SAR`;
    el('bottombar').classList.toggle('show', sumQty > 0 && window.innerWidth < 1080);
    el('copyBtn').disabled = !skus.length;
    el('copyBtn').style.opacity = skus.length ? 1 : .5;
    window.__sum = { sumQty, sumPrice, ask };
  }

  /* ---------- copy ---------- */
  el('copyBtn').addEventListener('click', async () => {
    const skus = Object.keys(cart).filter(s => !isOff(s));
    if (!skus.length) return;
    const lines = ['[세화식품 주문서]'];
    let sumQty = 0, sumPrice = 0, ask = 0, i = 0;
    skus.forEach(sku => {
      const it = bySku.get(sku), q = cart[sku], n = ++i;
      sumQty += q;
      if (it.price == null) {
        ask++;
        lines.push(`${n}. [${sku}] ${it.name} ${it.spec ? '(' + it.spec + ')' : ''} x ${q} = 가격 문의`);
      } else {
        const sub = it.price * q; sumPrice += sub;
        lines.push(`${n}. [${sku}] ${it.name}${it.spec ? ' ' + it.spec : ''} x ${q} = ${fmt(sub)} SAR`);
      }
    });
    lines.push('');
    lines.push(`총 수량 ${sumQty}개 / 총액 ${fmt(sumPrice)} SAR${ask ? ` (가격 문의 ${ask}건 별도)` : ''}`);
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast('주문서를 복사했습니다 · 카톡에 붙여넣기 하세요');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('주문서를 복사했습니다'); }
      catch (e2) { toast('복사에 실패했습니다. 다시 시도해 주세요'); }
      ta.remove();
    }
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
  let pulseT;
  function pulseBar() {
    if (window.innerWidth >= 1080) return;
    const b = el('bottombar');
    b.classList.toggle('show', Object.keys(cart).length > 0);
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
