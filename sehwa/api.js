/* 세화식품 주문 API — Apps Script 웹앱 연결 + 로컬 테스트 모드
 * 웹앱 URL이 없으면 브라우저(localStorage)에서 똑같이 동작합니다.
 */
(function () {
  'use strict';

  var LS = {
    url: 'sehwa-gas-url',
    db: 'sehwa-local-db-v1',
    master: 'sehwa-master-v1',
    lastOrder: 'sehwa-last-order'
  };

  function cfg() { return (window.SEHWA_CONFIG || {}); }

  /* data.js의 const MART_ITEMS는 window 속성이 아니라 전역 어휘 스코프에 있다.
     bare 이름으로 접근하고, 불가능하면 빈 배열. */
  function catalog() {
    try { if (typeof MART_ITEMS !== 'undefined' && MART_ITEMS) return MART_ITEMS; } catch (e) {}
    return window.MART_ITEMS || [];
  }
  function gasUrl() {
    var u = '';
    try { u = localStorage.getItem(LS.url) || ''; } catch (e) {}
    return (u || cfg().gasUrl || '').trim();
  }
  function setGasUrl(u) {
    u = (u || '').trim();
    try {
      if (u) localStorage.setItem(LS.url, u);
      else localStorage.removeItem(LS.url);
    } catch (e) {}
  }
  function hasRemote() { return !!gasUrl(); }

  /* ---------- 원격 호출 ---------- */
  function postJSON(action, payload, ms) {
    var url = gasUrl();
    var body = JSON.stringify(Object.assign({ action: action }, payload || {}));
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 15000) : null;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body,
      redirect: 'follow',
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.text();
    }).then(function (t) {
      try { return JSON.parse(t); }
      catch (e) { throw new Error('서버 응답을 읽을 수 없습니다. 웹앱 배포 상태를 확인해 주세요.'); }
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  var seq = 0;
  function jsonpCall(action, payload, ms) {
    return new Promise(function (resolve, reject) {
      if (!gasUrl()) { reject(new Error('웹앱 URL이 없습니다.')); return; }
      var cb = 'sehwaCb' + (++seq) + '_' + Date.now();
      var s = document.createElement('script');
      var done = false;
      var timer = setTimeout(function () { finish(); reject(new Error('서버 응답 시간이 초과되었습니다.')); }, ms || 20000);
      function finish() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
      }
      window[cb] = function (data) { finish(); resolve(data); };
      s.onerror = function () { finish(); reject(new Error('서버에 연결하지 못했습니다.')); };
      var slim = Object.assign({}, payload || {});
      if (Array.isArray(slim.items)) {
        slim.itemsC = slim.items.map(function (it) { return it.sku + ':' + it.qty; }).join(',');
        delete slim.items;
      }
      var q = '?action=' + encodeURIComponent(action) +
        '&data=' + encodeURIComponent(JSON.stringify(slim)) +
        '&callback=' + cb + '&_=' + Date.now();
      s.src = gasUrl() + q;
      document.head.appendChild(s);
    });
  }

  function unwrap(res) {
    if (!res || typeof res !== 'object') throw new Error('서버 응답이 비어 있습니다.');
    if (res.ok) return res.data;
    var msg = (res.error && res.error.message) || '요청을 처리하지 못했습니다.';
    var err = new Error(msg);
    err.code = (res.error && res.error.code) || 'error';
    throw err;
  }

  function call(action, payload, opts) {
    opts = opts || {};
    if (!hasRemote()) return localCall(action, payload, opts);
    return postJSON(action, payload, opts.timeoutMs).catch(function (err) {
      // CORS/네트워크로 응답을 못 받은 경우 JSONP(GET)로 한 번 더 시도
      if (opts.noFallback) throw err;
      return jsonpCall(action, payload, opts.timeoutMs);
    }).then(unwrap);
  }

  /* ---------- 로컬 테스트 모드 ---------- */
  function readDB() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(LS.db) || 'null'); } catch (e) {}
    if (!d) d = { seq: 0, orders: [], settings: { closed: false, notice: '', adminPin: '0000' } };
    d.orders = d.orders || [];
    d.settings = d.settings || { closed: false, notice: '', adminPin: '0000' };
    return d;
  }
  function saveDB(d) { try { localStorage.setItem(LS.db, JSON.stringify(d)); } catch (e) {} }

  /* 저장된 마스터가 현재 카탈로그(data.js)보다 오래된 것이면 무시한다.
     예전 배포의 마스터가 남아 있으면 이름·가격·주문가능여부를 되돌려 놓기 때문. */
  function masterCoversCatalog(m) {
    var cat = catalog();
    if (!cat.length) return true;
    if (!m || !m.length || m.length < cat.length) return false;
    var have = {};
    m.forEach(function (r) { have[String(r.sku)] = 1; });
    for (var i = 0; i < cat.length; i++) if (!have[String(cat[i].sku)]) return false;
    return true;
  }
  function readLocalMaster() {
    try {
      var m = JSON.parse(localStorage.getItem(LS.master) || 'null');
      if (m && m.length && !masterCoversCatalog(m)) return null;
      return m;
    } catch (e) { return null; }
  }
  /* 저장된 마스터가 없거나 비어 있으면 내장 카탈로그(data.js)를 기준으로 본다 */
  function localMasterRows() {
    var m = readLocalMaster();
    if (m && m.length) return m;
    return catalog().map(localRow);
  }
  function saveLocalMaster(list) {
    try { localStorage.setItem(LS.master, JSON.stringify(list)); } catch (e) {}
  }

  function stamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
      p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function money(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function localItems(rawItems, db) {
    var master = readLocalMaster();
    if (!master || !master.length) master = catalog();
    var by = {};
    master.forEach(function (m) { by[String(m.sku)] = m; });
    var items = [], qty = 0, total = 0, ask = 0, bad = [];
    (rawItems || []).forEach(function (r) {
      var sku = String(r.sku);
      var q = Math.floor(Number(r.qty));
      if (!q || q < 1) return;
      var m = by[sku];
      if (!m) { bad.push(sku); return; }
      if (m.unavailable || m.available === false) { bad.push(m.name || sku); return; }
      q = Math.min(q, 999);
      var price = m.price == null ? null : Number(m.price);
      items.push({ sku: sku, name: m.name, spec: m.spec || '', qty: q, price: price });
      qty += q;
      if (price == null) ask++; else total += price * q;
    });
    if (bad.length) throw new Error('주문할 수 없는 상품이 있습니다: ' + bad.slice(0, 5).join(', '));
    if (!items.length) throw new Error('담긴 상품이 없습니다.');
    return { items: items, qty: qty, total: money(total), ask: ask };
  }

  function localCall(action, payload, opts) {
    payload = payload || {};
    return new Promise(function (resolve) { setTimeout(resolve, opts && opts.latency || 120); })
      .then(function () {
        var db = readDB();
        switch (action) {
          case 'ping':
            return { version: 'local', shop: '세화식품', sheetUrl: '', siteUrl: '', local: true };
          case 'public':
            return {
              closed: !!db.settings.closed, notice: db.settings.notice || '',
              productCount: localMasterRows().length,
              updatedAt: db.settings.updatedAt || '', local: true
            };
          case 'products': {
            var lm = readLocalMaster();
            if (!lm || !lm.length) lm = catalog().map(localRow);
            return { products: lm };
          }
          case 'submit': {
            if (db.settings.closed) { var e1 = new Error('지금은 주문이 마감되었습니다.'); e1.code = 'closed'; throw e1; }
            var name = String(payload.name || '').trim();
            var pin = String(payload.pin || '').trim();
            if (!name) throw new Error('이름을 입력해 주세요.');
            if (!/^\d{4}$/.test(pin)) throw new Error('4자리 숫자 비밀번호를 입력해 주세요.');
            var built = localItems(payload.items);
            db.seq += 1;
            var id = 'L' + String(db.seq).padStart(4, '0');
            db.orders.push({
              orderId: id, submittedAt: stamp(), updatedAt: '', status: '접수',
              name: name, phone: String(payload.phone || ''), pin: pin,
              items: built.items, totalQty: built.qty, total: built.total
            });
            saveDB(db);
            return { orderId: id, submittedAt: stamp(), status: '접수', items: built.items, totalQty: built.qty, total: built.total };
          }
          case 'lookup': {
            var nm = String(payload.name || '').trim().toLowerCase();
            var pn = String(payload.pin || '').trim();
            var hits = db.orders.filter(function (o) {
              return o.name.toLowerCase() === nm && o.pin === pn;
            }).reverse();
            return { orders: hits, message: hits.length ? '' : '이름과 4자리 비밀번호가 일치하는 주문이 없습니다.' };
          }
          case 'update': {
            var t = db.orders.filter(function (o) { return o.orderId === payload.orderId; })[0];
            if (!t) throw new Error('주문을 찾을 수 없습니다.');
            if (t.pin !== String(payload.pin || '')) throw new Error('비밀번호가 일치하지 않습니다.');
            if (db.settings.closed) throw new Error('지금은 주문을 수정할 수 없습니다.');
            var b2 = localItems(payload.items);
            t.items = b2.items; t.totalQty = b2.qty; t.total = b2.total;
            t.updatedAt = stamp(); t.status = '수정됨';
            if (payload.phone !== undefined) t.phone = String(payload.phone || '');
            saveDB(db);
            return { orderId: t.orderId, submittedAt: t.submittedAt, updatedAt: t.updatedAt, status: '수정됨', items: t.items, totalQty: t.totalQty, total: t.total };
          }
          case 'adminLogin':
            if (String(payload.pin) !== db.settings.adminPin) throw new Error('관리자 비밀번호가 맞지 않습니다.');
            return { ok: true, mustChange: db.settings.adminPin === '0000', local: true };
          case 'adminState':
            return {
              closed: !!db.settings.closed, notice: db.settings.notice || '',
              lastApply: db.settings.updatedAt || '', sheetUrl: '', local: true,
              counts: {
                products: localMasterRows().length,
                available: localMasterRows().filter(function (m) { return m.available !== false && !m.unavailable; }).length,
                orders: db.orders.length,
                todayOrders: db.orders.filter(function (o) { return o.submittedAt.slice(0, 10) === stamp().slice(0, 10); }).length,
                todayTotal: money(db.orders.filter(function (o) { return o.submittedAt.slice(0, 10) === stamp().slice(0, 10); }).reduce(function (s, o) { return s + o.total; }, 0)),
                totalAmount: money(db.orders.reduce(function (s, o) { return s + o.total; }, 0))
              }
            };
          case 'adminOrders':
            return {
              orders: db.orders.slice().reverse().map(function (o) {
                var q = 0;
                (o.items || []).forEach(function (it) { q += Number(it.qty) || 0; });
                return {
                  orderId: o.orderId, submittedAt: o.submittedAt, updatedAt: o.updatedAt,
                  name: o.name, phone: o.phone, status: o.status,
                  totalQty: o.totalQty || q, total: o.total, itemCount: (o.items || []).length,
                  summary: (o.items || []).map(function (it) { return it.name + ' x' + it.qty; }).join(' / ')
                };
              }),
              total: db.orders.length
            };
          case 'adminApply': {
            var list = localMasterRows();
            var by = {};
            list.forEach(function (m) { by[String(m.sku)] = m; });
            var added = 0, updated = 0;
            if (payload.mode === 'replace') { list = []; by = {}; }
            (payload.changes || []).forEach(function (c) {
              var rec = {
                sku: String(c.sku), cat: c.cat || '', name: c.name || '', en: c.en || '',
                spec: c.spec || '', price: c.price === '' || c.price == null ? null : money(c.price),
                available: c.available !== false, img: c.img || ''
              };
              if (by[rec.sku]) { Object.assign(by[rec.sku], rec); updated++; }
              else { by[rec.sku] = rec; list.push(rec); added++; }
            });
            saveLocalMaster(list);
            db.settings.updatedAt = stamp(); saveDB(db);
            return { added: added, updated: updated, total: list.length };
          }
          case 'adminSetClosed':
            db.settings.closed = !!(payload.closed === true || payload.closed === 'CLOSED');
            saveDB(db);
            return { closed: db.settings.closed };
          case 'adminSetNotice':
            db.settings.notice = String(payload.notice || '').slice(0, 500);
            saveDB(db);
            return { notice: db.settings.notice };
          case 'adminSetPin':
            if (String(payload.pin) !== db.settings.adminPin) throw new Error('현재 비밀번호가 맞지 않습니다.');
            if (String(payload.newPin || '').length < 6) throw new Error('새 비밀번호는 6자 이상으로 정해 주세요.');
            db.settings.adminPin = String(payload.newPin);
            saveDB(db);
            return { changed: true };
          default:
            throw new Error('알 수 없는 요청입니다: ' + action);
        }
      });
  }

  function localRow(it) {
    return {
      sku: it.sku, cat: it.cat, name: it.name, en: it.en, spec: it.spec,
      price: it.price, available: !it.unavailable,
      img: String(it.img || '').replace(/^images\//, '')
    };
  }

  /* ---------- 상품 마스터 동기화 ---------- */
  var lastSync = null;

  function applyMaster(rows) {
    if (!rows || !rows.length || !catalog().length) return 0;
    var idx = {};
    catalog().forEach(function (it) { idx[String(it.sku)] = it; });
    var changed = 0;
    rows.forEach(function (r) {
      var it = idx[String(r.sku)];
      if (!it) {
        catalog().push({
          sku: String(r.sku), name: r.name, en: r.en || '', spec: r.spec || '',
          price: r.price == null ? null : Number(r.price), cat: r.cat || '기타',
          img: r.img ? (String(r.img).indexOf('images/') === 0 ? r.img : 'images/' + String(r.img).replace(/^.*\//, '')) : 'images/placeholder.svg',
          unavailable: !(r.available !== false && String(r.available).toUpperCase() !== 'FALSE')
        });
        changed++;
        return;
      }
      var avail = !(r.available === false || String(r.available).toUpperCase() === 'FALSE');
      var next = {
        name: r.name || it.name,
        en: r.en == null ? it.en : r.en,
        spec: r.spec == null ? it.spec : r.spec,
        price: r.price == null ? null : Number(r.price),
        cat: r.cat || it.cat,
        unavailable: !avail
      };
      Object.keys(next).forEach(function (k) {
        if (it[k] !== next[k]) { it[k] = next[k]; changed++; }
      });
    });
    lastSync = rows;
    return changed;
  }

  function syncCatalog() {
    if (!hasRemote()) {
      var local = readLocalMaster();
      if (local) applyMaster(local);
      return Promise.resolve({ ok: true, local: true, remote: false });
    }
    return call('products', {}, { timeoutMs: 3500 })
      .then(function (d) {
        var rows = (d && d.products) || [];
        applyMaster(rows);
        try { localStorage.setItem(LS.master, JSON.stringify(rows)); } catch (e) {}
        return { ok: true, remote: true, count: rows.length };
      })
      .catch(function (err) {
        // 연결 실패 시 마지막으로 받은 마스터로라도 화면을 채운다
        try {
          var cached = JSON.parse(localStorage.getItem(LS.master) || 'null');
          if (cached) applyMaster(cached);
        } catch (e) {}
        return { ok: false, error: err.message, remote: true };
      });
  }

  window.SehwaAPI = {
    call: call,
    hasRemote: hasRemote,
    gasUrl: gasUrl,
    setGasUrl: setGasUrl,
    syncCatalog: syncCatalog,
    applyMaster: applyMaster,
    readLocalMaster: readLocalMaster,
    saveLocalMaster: saveLocalMaster,
    localDB: readDB,
    saveLocalDB: saveDB,
    lastSync: function () { return lastSync; },
    keys: LS
  };
})();
