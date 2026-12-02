/* 세화식품 주문 UI — 주문 제출 / 내 주문 조회·수정 / 마감·공지 표시 */
(function () {
  'use strict';
  var API = window.SehwaAPI;
  if (!API || !window.Mart) return;

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) {
    return (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  };

  var state = {
    closed: false,
    notice: '',
    orderMode: 'new',      // new | edit
    pendingEdit: null,     // {orderId, name, pin, phone}
    lastLookupPin: ''
  };

  /* ---------------- 공통 ---------------- */
  function openModal(m) {
    m.hidden = false;
    document.body.classList.add('modal-open');
  }
  function closeModal(m) {
    m.hidden = true;
    if (!document.querySelector('.modal:not([hidden])')) document.body.classList.remove('modal-open');
  }
  function err(el, msg) {
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = msg;
  }
  function money(n) { return fmt(n) + ' SAR'; }
  function cartTotals() {
    var cart = Mart.cart;
    var qty = 0, total = 0, ask = 0, skus = Object.keys(cart);
    skus.forEach(function (sku) {
      var it = Mart.bySku.get(sku);
      if (!it) return;
      qty += cart[sku];
      if (it.price == null) ask++; else total += it.price * cart[sku];
    });
    return { count: skus.length, qty: qty, total: total, ask: ask };
  }

  /* ---------------- 마감·공지 ---------------- */
  function paintShopState() {
    var bar = $('shopBar'), txt = $('shopBarText');
    if (state.closed) {
      bar.hidden = false;
      bar.classList.add('closed');
      txt.innerHTML = state.notice
        ? '<b>주문 마감</b> · ' + esc(state.notice)
        : '<b>주문이 마감되었습니다.</b> 다음 주문 기간에 다시 이용해 주세요.';
    } else if (state.notice) {
      bar.hidden = false;
      bar.classList.remove('closed');
      txt.innerHTML = '<b>공지</b> · ' + esc(state.notice);
    } else {
      bar.hidden = true;
    }
    var ob = $('orderBtn');
    if (state.closed) {
      ob.textContent = '주문 마감';
      ob.classList.add('is-off');
    } else {
      ob.textContent = '주문 제출';
      ob.classList.remove('is-off');
    }
    $('cartNote').hidden = API.hasRemote();
    if (!API.hasRemote()) {
      $('cartNote').textContent = '로컬 테스트 모드입니다. 관리자 페이지에서 Apps Script 웹앱 주소를 넣으면 실제 주문이 시트에 저장됩니다.';
    }
  }

  function loadPublic() {
    return API.call('public', {}).then(function (d) {
      state.closed = !!d.closed;
      state.notice = d.notice || '';
      paintShopState();
      return d;
    }).catch(function () {
      // 연결 전/실패: 로컬 설정이 있으면 그대로, 없으면 기본 OPEN
      paintShopState();
    });
  }

  /* ---------------- 주문 제출 ---------------- */
  function openOrderModal(mode) {
    state.orderMode = mode || 'new';
    var m = $('orderModal');
    $('oForm').hidden = false;
    $('oDone').hidden = true;
    err($('oErr'), '');
    $('oName').readOnly = false;
    $('oPinRow').hidden = false;
    $('oMode').textContent = state.orderMode === 'edit' ? '기존 주문 수정' : '주문서 제출';
    $('oTitle').textContent = state.orderMode === 'edit' ? '기존 주문을 새 내용으로 덮어씁니다' : '주문 정보를 입력해 주세요';
    $('oSubmit').textContent = state.orderMode === 'edit' ? '주문 수정 제출' : '주문 제출';

    var t = cartTotals();
    $('oSum').innerHTML = t.qty
      ? esc(t.count + '종 · ' + t.qty + '개 · 총 ' + money(t.total)) + (t.ask ? ` <span class="o-ask">(가격 문의 ${t.ask}종 별도)</span>` : '')
      : '담긴 상품이 없습니다.';
    if (state.orderMode === 'edit' && state.pendingEdit) {
      $('oName').value = state.pendingEdit.name;
      $('oName').readOnly = true;
      $('oPhone').value = state.pendingEdit.phone || '';
      $('oPinRow').hidden = true;
    } else {
      var last = '';
      try { last = localStorage.getItem('sehwa-last-name') || ''; } catch (e) {}
      $('oName').value = last;
      $('oPhone').value = '';
      $('oPin').value = '';
      setTimeout(function () { $('oName').focus(); }, 40);
    }
    openModal(m);
  }

  function newToken() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return 'tk' + Date.now() + Math.random().toString(36).slice(2, 8);
  }

  function submitOrder() {
    var name = $('oName').value.trim();
    var phone = $('oPhone').value.trim();
    var pin = state.orderMode === 'edit'
      ? state.pendingEdit.pin
      : $('oPin').value.trim();
    var t = cartTotals();
    if (!t.qty) { err($('oErr'), '담긴 상품이 없습니다.'); return; }
    if (!name) { err($('oErr'), '이름을 입력해 주세요.'); return; }
    if (state.orderMode !== 'edit' && !/^\d{4}$/.test(pin)) {
      err($('oErr'), '4자리 숫자 비밀번호를 입력해 주세요.'); return;
    }
    if (state.closed) { err($('oErr'), '지금은 주문이 마감되었습니다.'); return; }

    var items = Object.keys(Mart.cart).map(function (sku) { return { sku: sku, qty: Mart.cart[sku] }; });
    var btn = $('oSubmit');
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = '제출 중…';
    err($('oErr'), '');

    var req = state.orderMode === 'edit'
      ? API.call('update', { orderId: state.pendingEdit.orderId, pin: pin, phone: phone, items: items })
      : API.call('submit', { name: name, phone: phone, pin: pin, items: items, token: newToken() });

    req.then(function (d) {
      try { localStorage.setItem('sehwa-last-name', name); } catch (e) {}
      Mart.clearCart();
      state.pendingEdit = null;
      paintEditBar();
      $('oForm').hidden = true;
      $('oDone').hidden = false;
      $('oDoneId').textContent = '#' + (d.orderId || '');
      $('oDoneSum').textContent = (d.totalQty || 0) + '개 · ' + money(d.total) + (d.ask ? ' (가격 문의 ' + d.ask + '종)' : '');
      Mart.closeCart();
      if (window.innerWidth < 1080) $('scrim').hidden = true;
    }).catch(function (e) {
      err($('oErr'), e.message || '제출에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    }).then(function () {
      btn.disabled = false;
      btn.textContent = label;
    });
  }

  /* ---------------- 내 주문 ---------------- */
  function openMyModal() {
    $('myLogin').hidden = false;
    $('myResult').hidden = true;
    err($('myErr'), '');
    var last = '';
    try { last = localStorage.getItem('sehwa-last-name') || ''; } catch (e) {}
    $('myName').value = last;
    $('myPin').value = '';
    openModal($('myModal'));
    setTimeout(function () { (last ? $('myPin') : $('myName')).focus(); }, 40);
  }

  function findOrders() {
    var name = $('myName').value.trim();
    var pin = $('myPin').value.trim();
    if (!name || !/^\d{4}$/.test(pin)) { err($('myErr'), '이름과 4자리 비밀번호를 넣어 주세요.'); return; }
    var btn = $('myFind');
    btn.disabled = true; btn.textContent = '찾는 중…';
    err($('myErr'), '');
    API.call('lookup', { name: name, pin: pin }).then(function (d) {
      state.lastLookupPin = pin;
      var orders = d.orders || [];
      if (!orders.length) {
        err($('myErr'), d.message || '일치하는 주문이 없습니다.');
        return;
      }
      renderMyOrders(orders, pin);
    }).catch(function (e) {
      err($('myErr'), e.message || '주문을 불러오지 못했습니다.');
    }).then(function () {
      btn.disabled = false; btn.textContent = '주문 찾기';
    });
  }

  function renderMyOrders(orders, pin) {
    var list = $('myList');
    list.innerHTML = '';
    orders.forEach(function (o) {
      var items = (o.items || []).map(function (it) {
        return '<li><span>' + esc(it.name) + (it.spec ? ' <em>' + esc(it.spec) + '</em>' : '') +
          ' × ' + it.qty + '</span><b>' + (it.price == null ? '문의' : fmt(it.price * it.qty)) + '</b></li>';
      }).join('');
      var div = document.createElement('div');
      div.className = 'my-order';
      div.innerHTML =
        '<div class="mo-head"><b>#' + esc(o.orderId) + '</b>' +
        '<span class="mo-status' + (o.status === '수정됨' ? ' edited' : '') + '">' + esc(o.status || '접수') + '</span></div>' +
        '<p class="mo-date">' + esc(o.submittedAt || '') + (o.updatedAt ? ' · 수정 ' + esc(o.updatedAt) : '') + '</p>' +
        '<ul class="mo-items">' + items + '</ul>' +
        '<div class="mo-foot"><span>' + (o.totalQty || 0) + '개</span><b>' + money(o.total) + '</b></div>' +
        '<button class="primary small" data-load="' + esc(o.orderId) + '">장바구니로 불러와 수정</button>';
      div.querySelector('[data-load]').addEventListener('click', function () {
        restoreOrder(o, pin);
      });
      list.appendChild(div);
    });
    $('myLogin').hidden = true;
    $('myResult').hidden = false;
  }

  function restoreOrder(o, pin) {
    var map = {};
    var skipped = 0;
    (o.items || []).forEach(function (it) {
      var cur = Mart.bySku.get(String(it.sku));
      if (!cur || Mart.isOff(String(it.sku))) { skipped++; return; }
      map[it.sku] = it.qty;
    });
    if (!Object.keys(map).length) {
      Mart.toast('이 주문의 상품이 지금은 모두 주문 불가입니다.');
      return;
    }
    if (Object.keys(Mart.cart).length) {
      if (!confirm('지금 담긴 상품을 지우고 이 주문으로 바꿀까요?')) return;
    }
    Mart.setCartMap(map);
    state.pendingEdit = {
      orderId: o.orderId,
      name: o.name,
      pin: pin,
      phone: o.phone || ''
    };
    paintEditBar();
    closeModal($('myModal'));
    Mart.openCart();
    Mart.toast('주문 #' + o.orderId + '을 불러왔습니다' + (skipped ? ' (' + skipped + '종은 주문 불가로 제외)' : ''));
  }

  function paintEditBar() {
    var bar = $('editBar'), btn = $('editSubmitBtn');
    var has = !!state.pendingEdit;
    bar.hidden = !has;
    btn.hidden = !has;
    $('orderBtn').hidden = has;
    if (has) $('editId').textContent = '#' + state.pendingEdit.orderId;
  }

  /* ---------------- 이벤트 ---------------- */
  $('orderBtn').addEventListener('click', function () {
    if (state.closed) { Mart.toast('지금은 주문이 마감되었습니다.'); return; }
    if (!Object.keys(Mart.cart).length) { Mart.openCart(); Mart.toast('먼저 상품을 담아 주세요.'); return; }
    openOrderModal('new');
  });
  $('editSubmitBtn').addEventListener('click', function () {
    if (!state.pendingEdit) return;
    if (state.closed) { Mart.toast('지금은 주문을 수정할 수 없습니다.'); return; }
    openOrderModal('edit');
  });
  $('editCancel').addEventListener('click', function () {
    state.pendingEdit = null;
    paintEditBar();
    Mart.toast('주문 수정을 취소했습니다.');
  });
  $('oSubmit').addEventListener('click', submitOrder);
  $('oPin').addEventListener('keydown', function (e) { if (e.key === 'Enter') submitOrder(); });
  $('oName').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('oPhone').focus(); });

  $('myOrdersBtn').addEventListener('click', openMyModal);
  $('myFind').addEventListener('click', findOrders);
  $('myPin').addEventListener('keydown', function (e) { if (e.key === 'Enter') findOrders(); });
  $('myAgain').addEventListener('click', function () {
    $('myLogin').hidden = false;
    $('myResult').hidden = true;
    err($('myErr'), '');
    $('myPin').focus();
  });

  [].forEach.call(document.querySelectorAll('#orderModal [data-close], #myModal [data-close]'), function (b) {
    b.addEventListener('click', function () { closeModal(b.closest('.modal')); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    ['orderModal', 'myModal'].forEach(function (id) {
      var m = $(id);
      if (m && !m.hidden) closeModal(m);
    });
  });

  /* ---------------- 시작 ---------------- */
  loadPublic();
  paintEditBar();
  window.SehwaOrders = { state: state, openOrderModal: openOrderModal, openMyModal: openMyModal };
})();
