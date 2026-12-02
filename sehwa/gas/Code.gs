/**
 * 세화식품 온라인 주문 시스템 — Google Apps Script 백엔드
 * ------------------------------------------------------------
 * 이 파일은 세화식품 쇼핑몰(mart/)의 주문을 Google 스프레드시트에 저장하고,
 * 상품 마스터·주문 마감 상태를 쇼핑몰과 양방향으로 맞추는 웹앱입니다.
 *
 * [설치 순서 — 사장님/관리자용]
 * 1) https://script.google.com → 새 프로젝트 → 이 파일(Code.gs)과 Seed.gs를 붙여넣기
 * 2) 함수 선택에서 setup 실행 → 권한 승인 → '세화식품_주문관리' 시트가 자동 생성됩니다.
 * 3) 배포 → 새 배포 → 유형 '웹 앱'
 *      - 다음 사용자로 실행: 나
 *      - 액세스 권한: 모든 사용자
 *    → 배포 후 나오는 /exec 주소를 관리자 페이지에 입력하면 끝.
 *
 * 초기 관리자 비밀번호: sehwa2026  (관리자 페이지에서 반드시 변경하세요)
 */

var CFG = {
  SHOP: '세화식품',
  TZ: 'Asia/Riyadh',
  DEFAULT_ADMIN_PIN: 'sehwa2026',
  MAX_ITEMS: 200,
  MAX_QTY: 999,
  VERSION: '1.0.0'
};

var SHEET = {
  orders: '주문내역',
  detail: '주문상세',
  agg: '품목별집계',
  master: '상품마스터',
  settings: '설정'
};

var HEAD = {
  orders: ['주문ID', '제출일시', '수정일시', '주문자명', '연락처', '비밀번호해시', '주문품목JSON', '품목요약텍스트', '총수량', '총액(SAR)', '상태'],
  detail: ['주문ID', '주문자명', 'SKU', '상품명', '규격', '수량', '단가(SAR)', '금액(SAR)'],
  agg: ['SKU', '상품명', '규격', '단가(SAR)', '총주문수량', '총주문금액(SAR)', '주문건수'],
  master: ['SKU', '카테고리', '한글명', '영문명', '규격(중량)', '단가(SAR)', '주문가능여부', '이미지경로']
};

/* ============================================================
 *  설치 / 시트 구성
 * ============================================================ */

/**
 * 최초 1회 실행: 시트를 만들고 431개 상품을 적재합니다.
 * 이미 연결된 시트가 있으면 그대로 재사용합니다(데이터 유지).
 */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  var ss = null;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }
  }
  if (!ss) {
    // ① 시트에 붙인(bound) 스크립트면 그 시트를 그대로 사용
    try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  }
  if (!ss) {
    // ② 독립 스크립트면 새로 만든다
    ss = SpreadsheetApp.create('세화식품_주문관리');
  }
  props.setProperty('SPREADSHEET_ID', ss.getId());
  ensureTabs_(ss);
  seedMasterIfEmpty_(ss);
  initSettings_(ss);
  var url = ss.getUrl();
  Logger.log('시트 준비 완료: ' + url);
  return url;
}

function ensureTabs_(ss) {
  var names = [SHEET.orders, SHEET.detail, SHEET.agg, SHEET.master, SHEET.settings];
  names.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    var head = HEAD[{
      '주문내역': 'orders', '주문상세': 'detail', '품목별집계': 'agg',
      '상품마스터': 'master', '설정': 'settings'
    }[name]];
    if (head) {
      var first = sh.getRange(1, 1, 1, head.length).getValues()[0].join('');
      if (!first) {
        sh.getRange(1, 1, 1, head.length).setValues([head]);
        sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#e8f0ea');
        sh.setFrozenRows(1);
      }
    } else {
      if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, 2).setValues([['항목', '값']]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  // 기본 시트 정리
  var def = ss.getSheetByName('Sheet1') || ss.getSheetByName('시트1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
}

function initSettings_(ss) {
  var sh = ss.getSheetByName(SHEET.settings);
  var keys = readSettings_(ss);
  var defaults = [
    ['주문마감여부', 'OPEN'],
    ['공지사항', ''],
    ['사이트URL', 'https://seouna7.github.io/Workout-dashboard/mart/'],
    ['가격기준일', '2026-11-13'],
    ['마지막상품반영일시', ''],
    ['운영메모', '주문마감여부는 OPEN / CLOSED 중 하나로 입력하세요. 관리자 페이지에서도 바꿀 수 있습니다.']
  ];
  var rows = [];
  defaults.forEach(function (kv) { if (!(kv[0] in keys)) rows.push(kv); });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 2).setValues(rows);
}

function seedMasterIfEmpty_(ss) {
  var sh = ss.getSheetByName(SHEET.master);
  if (sh.getLastRow() > 1) return;
  var rows = SEED_ITEMS.map(function (it) {
    return [it.sku, it.cat || '', it.name || '', it.en || '', it.spec || '', it.price == null ? '' : it.price, it.available !== false, it.img || ''];
  });
  if (!rows.length) return;
  sh.getRange(2, 1, rows.length, HEAD.master.length).setValues(rows);
  try { sh.getRange(2, 7, rows.length, 1).insertCheckboxes(); } catch (e) {}
}

/* ============================================================
 *  웹앱 진입점
 * ============================================================ */

function doGet(e) {
  var p = (e && e.parameter) || {};
  var payload = {};
  if (p.data) {
    try { payload = JSON.parse(p.data); } catch (err) { payload = {}; }
  }
  payload.action = p.action || payload.action || 'ping';
  return respond_(handle_(payload), p.callback);
}

function doPost(e) {
  var body = {};
  try {
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
    else if (e && e.parameter) body = e.parameter;
  } catch (err) {
    return respond_({ ok: false, error: { code: 'bad_json', message: '요청 형식을 읽을 수 없습니다.' } }, null);
  }
  return respond_(handle_(body), null);
}

function respond_(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function handle_(body) {
  var action = String(body.action || 'ping');
  try {
    var data;
    switch (action) {
      case 'ping':
        data = { version: CFG.VERSION, shop: CFG.SHOP, sheetUrl: sheetUrl_(), siteUrl: getSetting_('사이트URL') };
        break;
      case 'public':
        data = publicState_();
        break;
      case 'products':
        data = { products: readMaster_(), updatedAt: getSetting_('마지막상품반영일시') };
        break;
      case 'submit':
        data = submitOrder_(body);
        break;
      case 'lookup':
        data = lookupOrders_(body);
        break;
      case 'update':
        data = updateOrder_(body);
        break;
      case 'adminLogin':
        data = adminLogin_(body.pin);
        break;
      case 'adminState':
        requireAdmin_(body.pin);
        data = adminState_();
        break;
      case 'adminOrders':
        requireAdmin_(body.pin);
        data = adminOrders_(body.limit);
        break;
      case 'adminApply':
        requireAdmin_(body.pin);
        data = applyProducts_(body.changes || [], body.mode || 'merge');
        break;
      case 'adminSetClosed':
        requireAdmin_(body.pin);
        data = setClosed_(body.closed);
        break;
      case 'adminSetNotice':
        requireAdmin_(body.pin);
        var notice = String(body.notice || '').slice(0, 500);
        setSetting_('공지사항', notice);
        data = { notice: notice };
        break;
      case 'adminSetPin':
        data = adminSetPin_(body.pin, body.newPin);
        break;
      default:
        throw { code: 'unknown_action', message: '알 수 없는 요청입니다: ' + action };
    }
    return { ok: true, data: data };
  } catch (err) {
    return {
      ok: false,
      error: {
        code: err && err.code ? err.code : 'error',
        message: err && err.message ? err.message : String(err)
      }
    };
  }
}

/* ============================================================
 *  공개(쇼핑몰) API
 * ============================================================ */

function publicState_() {
  return {
    shop: CFG.SHOP,
    closed: getSetting_('주문마감여부') === 'CLOSED',
    notice: getSetting_('공지사항') || '',
    siteUrl: getSetting_('사이트URL') || '',
    productCount: readMaster_().length,
    updatedAt: getSetting_('마지막상품반영일시') || '',
    sheetUrl: sheetUrl_()
  };
}

function submitOrder_(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    ensureOpen_();
    var name = cleanName_(p.name);
    var pin = cleanPin_(p.pin);
    var phone = String(p.phone || '').trim().slice(0, 40);
    var token = String(p.token || '').slice(0, 40);

    var existing = token ? findOrderByToken_(token) : null;
    if (existing) return orderSummary_(existing);

    var built = buildItems_(expandItems_(p));
    var now = new Date();
    var id = newOrderId_();
    var salt = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
    var hash = pinHash_(name, pin, salt);
    var ss = ss_();
    var sh = ss.getSheetByName(SHEET.orders);
    sh.appendRow([
      id, stamp_(now), '', name, phone, salt + ':' + hash,
      JSON.stringify({ v: 1, token: token, items: built.items, ask: built.ask }),
      summaryText_(built.items), built.qty, built.total, '접수'
    ]);
    rebuildDetails_(ss);
    rebuildAggregates_(ss);
    return {
      orderId: id, submittedAt: stamp_(now), status: '접수',
      items: built.items, totalQty: built.qty, total: built.total, ask: built.ask
    };
  } finally {
    lock.releaseLock();
  }
}

function lookupOrders_(p) {
  var name = cleanName_(p.name);
  var pin = cleanPin_(p.pin);
  throttle_('lookup:' + norm_(name));
  var rows = readOrders_().filter(function (o) { return norm_(o.name) === norm_(name); });
  var hits = rows.filter(function (o) { return checkPin_(o, name, pin); });
  if (!hits.length) {
    return { orders: [], message: '이름과 4자리 비밀번호가 일치하는 주문이 없습니다.' };
  }
  hits.sort(function (a, b) { return b.row - a.row; });
  return { orders: hits.slice(0, 20).map(orderSummary_) };
}

function updateOrder_(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    ensureOpen_();
    var id = String(p.orderId || '').trim();
    var pin = cleanPin_(p.pin);
    var sh = ss_().getSheetByName(SHEET.orders);
    var rows = readOrders_();
    var target = null;
    for (var i = 0; i < rows.length; i++) { if (rows[i].id === id) { target = rows[i]; break; } }
    if (!target) throw { code: 'not_found', message: '주문을 찾을 수 없습니다.' };
    if (!checkPin_(target, target.name, pin)) {
      throw { code: 'bad_pin', message: '비밀번호가 일치하지 않습니다.' };
    }
    var built = buildItems_(expandItems_(p));
    var phone = p.phone === undefined ? target.phone : String(p.phone || '').trim().slice(0, 40);
    var now = new Date();
    var json = JSON.stringify({ v: 1, token: '', items: built.items, ask: built.ask });
    // C(수정일시) ~ K(상태) 9칸을 한 번에 덮어쓴다. 주문ID(A)·제출일시(B)는 유지.
    sh.getRange(target.row, 3, 1, 9).setValues([[
      stamp_(now), target.name, phone, target.hashRaw, json,
      summaryText_(built.items), built.qty, built.total, '수정됨'
    ]]);
    rebuildDetails_(ss_());
    rebuildAggregates_(ss_());
    return {
      orderId: id, submittedAt: target.submittedAt, updatedAt: stamp_(now), status: '수정됨',
      items: built.items, totalQty: built.qty, total: built.total, ask: built.ask
    };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================
 *  관리자 API
 * ============================================================ */

function adminLogin_(pin) {
  var ok = checkAdminPin_(pin);
  if (!ok) throw { code: 'bad_admin_pin', message: '관리자 비밀번호가 맞지 않습니다.' };
  return {
    ok: true,
    mustChange: !PropertiesService.getScriptProperties().getProperty('ADMIN_HASH') || isDefaultAdmin_(pin)
  };
}

function adminState_() {
  var orders = readOrders_();
  var active = orders.filter(function (o) { return o.status !== '취소'; });
  var today = Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd');
  var todayOrders = active.filter(function (o) { return String(o.submittedAt).indexOf(today) === 0; });
  var master = readMaster_();
  return {
    shop: CFG.SHOP,
    closed: getSetting_('주문마감여부') === 'CLOSED',
    notice: getSetting_('공지사항') || '',
    siteUrl: getSetting_('사이트URL') || '',
    sheetUrl: sheetUrl_(),
    lastApply: getSetting_('마지막상품반영일시') || '',
    counts: {
      products: master.length,
      available: master.filter(function (m) { return m.available; }).length,
      orders: active.length,
      todayOrders: todayOrders.length,
      todayTotal: round2_(todayOrders.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0)),
      totalAmount: round2_(active.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0))
    }
  };
}

function adminOrders_(limit) {
  var rows = readOrders_().sort(function (a, b) { return b.row - a.row; });
  var out = rows.slice(0, Math.min(Number(limit) || 300, 1000)).map(function (o) {
    return {
      orderId: o.id, submittedAt: o.submittedAt, updatedAt: o.updatedAt,
      name: o.name, phone: o.phone, status: o.status,
      totalQty: o.totalQty, total: o.total, itemCount: (o.items || []).length,
      summary: o.summary
    };
  });
  return { orders: out, total: rows.length };
}

function applyProducts_(changes, mode) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = ss_();
    var master = readMaster_();
    var bySku = {};
    master.forEach(function (m) { bySku[m.sku] = m; });
    var added = 0, updated = 0, removed = 0;

    if (mode === 'replace') {
      removed = master.length;
      master = [];
      bySku = {};
    }

    changes.forEach(function (c) {
      var sku = String(c.sku == null ? '' : c.sku).trim();
      if (!sku) return;
      var price = c.price === '' || c.price == null ? null : Number(c.price);
      if (price != null && (isNaN(price) || price < 0)) return;
      var rec = {
        sku: sku,
        cat: String(c.cat || '').slice(0, 40),
        name: String(c.name || '').slice(0, 120),
        en: String(c.en || '').slice(0, 160),
        spec: String(c.spec || '').slice(0, 60),
        price: price == null ? null : round2_(price),
        available: c.available !== false && String(c.available).toUpperCase() !== 'FALSE',
        img: String(c.img || '').slice(0, 200)
      };
      if (bySku[sku]) {
        var old = bySku[sku];
        var changed = old.name !== rec.name || old.spec !== rec.spec || old.price !== rec.price ||
          old.available !== rec.available || old.cat !== rec.cat || old.en !== rec.en || old.img !== rec.img;
        if (changed) updated++;
        Object.assign(old, rec);
      } else {
        bySku[sku] = rec;
        master.push(rec);
        added++;
      }
    });

    writeMaster_(ss, master);
    setSetting_('마지막상품반영일시', stamp_(new Date()));
    return { added: added, updated: updated, total: master.length, mode: mode };
  } finally {
    lock.releaseLock();
  }
}

function setClosed_(closed) {
  var v = closed === true || String(closed).toUpperCase() === 'TRUE' || String(closed) === 'CLOSED';
  setSetting_('주문마감여부', v ? 'CLOSED' : 'OPEN');
  return { closed: v };
}

function adminSetPin_(pin, newPin) {
  if (!checkAdminPin_(pin)) throw { code: 'bad_admin_pin', message: '현재 비밀번호가 맞지 않습니다.' };
  var np = String(newPin || '').trim();
  if (np.length < 6) throw { code: 'weak_pin', message: '새 비밀번호는 6자 이상으로 정해 주세요.' };
  PropertiesService.getScriptProperties().setProperty('ADMIN_HASH', sha_(adminSalt_() + '|' + np));
  PropertiesService.getScriptProperties().deleteProperty('ADMIN_IS_DEFAULT');
  return { changed: true };
}

/* ============================================================
 *  주문/상품 데이터 처리
 * ============================================================ */

/* items 배열 또는 JSONP(주소 길이 제한)용 축약 문자열 'sku:qty,sku:qty' 모두 허용 */
function expandItems_(p) {
  if (!p) return [];
  if (Array.isArray(p.items)) return p.items;
  if (typeof p.items === 'string' && p.items.trim()) {
    return p.items.split(',').map(function (s) {
      var m = s.split(':');
      return { sku: m[0], qty: Number(m[1]) };
    });
  }
  if (typeof p.itemsC === 'string' && p.itemsC.trim()) {
    return p.itemsC.split(',').map(function (s) {
      var m = s.split(':');
      return { sku: m[0], qty: Number(m[1]) };
    });
  }
  return [];
}

function buildItems_(rawItems) {
  var list = Array.isArray(rawItems) ? rawItems : [];
  if (!list.length) throw { code: 'empty_cart', message: '담긴 상품이 없습니다.' };
  if (list.length > CFG.MAX_ITEMS) throw { code: 'too_many', message: '한 번에 담을 수 있는 품목 수를 넘었습니다.' };
  var master = {};
  readMaster_().forEach(function (m) { master[m.sku] = m; });
  var items = [], qty = 0, total = 0, ask = 0;
  var missing = [];
  list.forEach(function (raw) {
    var sku = String(raw.sku == null ? '' : raw.sku).trim();
    var q = Math.floor(Number(raw.qty));
    if (!sku || !q || q < 1) return;
    q = Math.min(q, CFG.MAX_QTY);
    var m = master[sku];
    if (!m) { missing.push(sku); return; }
    if (!m.available) { missing.push(m.name || sku); return; }
    var price = m.price == null ? null : Number(m.price);
    items.push({ sku: sku, name: m.name, spec: m.spec, qty: q, price: price });
    qty += q;
    if (price == null) ask++; else total += price * q;
  });
  if (missing.length) {
    throw { code: 'unavailable', message: '주문할 수 없는 상품이 있습니다: ' + missing.slice(0, 5).join(', ') };
  }
  if (!items.length) throw { code: 'empty_cart', message: '담긴 상품이 없습니다.' };
  return { items: items, qty: qty, total: round2_(total), ask: ask };
}

function readMaster_() {
  var sh = ss_().getSheetByName(SHEET.master);
  var v = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < v.length; i++) {
    var r = v[i];
    if (r[0] === '' || r[0] === null) continue;
    out.push({
      sku: String(r[0]).trim(),
      cat: String(r[1] || ''),
      name: String(r[2] || ''),
      en: String(r[3] || ''),
      spec: String(r[4] || ''),
      price: r[5] === '' || r[5] === null ? null : Number(r[5]),
      available: r[6] === true || String(r[6]).toUpperCase() === 'TRUE',
      img: String(r[7] || '')
    });
  }
  return out;
}

function writeMaster_(ss, master) {
  var sh = ss.getSheetByName(SHEET.master);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), HEAD.master.length).clearContent();
  if (!master.length) return;
  var rows = master.map(function (m) {
    return [m.sku, m.cat, m.name, m.en, m.spec, m.price == null ? '' : m.price, !!m.available, m.img];
  });
  sh.getRange(2, 1, rows.length, HEAD.master.length).setValues(rows);
}

function readOrders_() {
  var sh = ss_().getSheetByName(SHEET.orders);
  var v = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < v.length; i++) {
    var r = v[i];
    if (!r[0]) continue;
    var parsed = {};
    try { parsed = JSON.parse(r[6] || '{}') || {}; } catch (e) { parsed = {}; }
    out.push({
      row: i + 1,
      id: String(r[0]),
      submittedAt: fmtCell_(r[1]),
      updatedAt: fmtCell_(r[2]),
      name: String(r[3] || ''),
      phone: String(r[4] || ''),
      hashRaw: String(r[5] || ''),
      items: Array.isArray(parsed.items) ? parsed.items : [],
      token: parsed.token || '',
      qty: Number(r[8]) || 0,
      total: Number(r[9]) || 0,
      status: String(r[10] || '접수'),
      summary: String(r[7] || '')
    });
  }
  return out;
}

function findOrderByToken_(token) {
  var rows = readOrders_();
  for (var i = rows.length - 1; i >= Math.max(0, rows.length - 50); i--) {
    if (rows[i].token && rows[i].token === token) return rows[i];
  }
  return null;
}

function orderSummary_(o) {
  return {
    orderId: o.id, submittedAt: o.submittedAt, updatedAt: o.updatedAt, status: o.status,
    name: o.name, phone: o.phone, items: o.items, totalQty: o.qty, total: o.total,
    summary: o.summary
  };
}

function rebuildDetails_(ss) {
  var sh = ss.getSheetByName(SHEET.detail);
  var rows = [];
  readOrders_().forEach(function (o) {
    if (o.status === '취소') return;
    (o.items || []).forEach(function (it) {
      rows.push([o.id, o.name, it.sku, it.name, it.spec || '', it.qty,
        it.price == null ? '' : it.price, it.price == null ? '' : round2_(it.price * it.qty)]);
    });
  });
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, HEAD.detail.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, HEAD.detail.length).setValues(rows);
}

function rebuildAggregates_(ss) {
  var sh = ss.getSheetByName(SHEET.agg);
  var map = {};
  readOrders_().forEach(function (o) {
    if (o.status === '취소') return;
    (o.items || []).forEach(function (it) {
      var k = it.sku;
      if (!map[k]) map[k] = { sku: k, name: it.name, spec: it.spec || '', price: it.price, qty: 0, amount: 0, count: 0 };
      map[k].qty += Number(it.qty) || 0;
      if (it.price != null) map[k].amount += Number(it.price) * Number(it.qty);
      map[k].count += 1;
    });
  });
  var rows = Object.keys(map).map(function (k) { return map[k]; })
    .sort(function (a, b) { return b.qty - a.qty; })
    .map(function (m) { return [m.sku, m.name, m.spec, m.price == null ? '' : m.price, m.qty, round2_(m.amount), m.count]; });
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, HEAD.agg.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, HEAD.agg.length).setValues(rows);
}

/* ============================================================
 *  설정 / 인증 / 유틸
 * ============================================================ */

function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) {}
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', active.getId());
    ensureTabs_(active);
    seedMasterIfEmpty_(active);
    initSettings_(active);
    return active;
  }
  throw { code: 'no_sheet', message: '시트가 연결되지 않았습니다. Apps Script 편집기에서 setup()을 먼저 실행해 주세요.' };
}

function sheetUrl_() {
  try { return ss_().getUrl(); } catch (e) { return ''; }
}

function readSettings_(ss) {
  var sh = ss.getSheetByName(SHEET.settings);
  var v = sh.getDataRange().getValues();
  var out = {};
  for (var i = 1; i < v.length; i++) if (v[i][0]) out[String(v[i][0])] = v[i][1];
  return out;
}

function getSetting_(key) {
  var v = readSettings_(ss_());
  return v[key] === undefined ? '' : String(v[key]);
}

function setSetting_(key, value) {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET.settings);
  var v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) {
    if (String(v[i][0]) === key) {
      sh.getRange(i + 1, 2).setValue(value);
      return { key: key, value: value };
    }
  }
  sh.appendRow([key, value]);
  return { key: key, value: value };
}

function ensureOpen_() {
  if (getSetting_('주문마감여부') === 'CLOSED') {
    throw { code: 'closed', message: '지금은 주문이 마감되었습니다. 다음 주문 기간에 다시 이용해 주세요.' };
  }
}

function checkAdminPin_(pin) {
  var props = PropertiesService.getScriptProperties();
  var stored = props.getProperty('ADMIN_HASH');
  var p = String(pin || '').trim();
  if (!stored) {
    if (p === CFG.DEFAULT_ADMIN_PIN) {
      props.setProperty('ADMIN_HASH', sha_(adminSalt_() + '|' + p));
      return true;
    }
    return false;
  }
  return sha_(adminSalt_() + '|' + p) === stored;
}

function isDefaultAdmin_(pin) {
  return String(pin || '').trim() === CFG.DEFAULT_ADMIN_PIN;
}

function adminSalt_() {
  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('ADMIN_SALT');
  if (!salt) {
    salt = Utilities.getUuid();
    props.setProperty('ADMIN_SALT', salt);
  }
  return salt;
}

function requireAdmin_(pin) {
  if (!checkAdminPin_(pin)) throw { code: 'bad_admin_pin', message: '관리자 비밀번호가 맞지 않습니다.' };
}

function checkPin_(order, name, pin) {
  var parts = String(order.hashRaw || '').split(':');
  if (parts.length !== 2) return false;
  return pinHash_(name, String(pin), parts[0]) === parts[1];
}

function pinHash_(name, pin, salt) {
  return sha_(salt + '|' + norm_(name) + '|' + String(pin));
}

function sha_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) {
      var v = (b < 0 ? b + 256 : b).toString(16);
      return v.length === 1 ? '0' + v : v;
    }).join('');
}

function cleanName_(s) {
  var v = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  if (!v) throw { code: 'no_name', message: '이름을 입력해 주세요.' };
  if (v.length > 30) throw { code: 'long_name', message: '이름이 너무 깁니다.' };
  return v;
}

function cleanPin_(s) {
  var v = String(s == null ? '' : s).trim();
  if (!/^\d{4}$/.test(v)) throw { code: 'bad_pin', message: '4자리 숫자 비밀번호를 입력해 주세요.' };
  return v;
}

function norm_(s) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase();
}

function newOrderId_() {
  var d = Utilities.formatDate(new Date(), CFG.TZ, 'yyMMdd');
  var r = Utilities.getUuid().replace(/-/g, '').slice(0, 4).toUpperCase();
  return 'S' + d + '-' + r;
}

function summaryText_(items) {
  var t = items.map(function (it) {
    return it.name + (it.spec ? ' ' + it.spec : '') + ' x' + it.qty;
  }).join(' / ');
  return t.length > 480 ? t.slice(0, 477) + '...' : t;
}

function stamp_(d) {
  return Utilities.formatDate(d, CFG.TZ, 'yyyy-MM-dd HH:mm:ss');
}

function fmtCell_(v) {
  if (v instanceof Date) return stamp_(v);
  return v == null ? '' : String(v);
}

function round2_(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function throttle_(key) {
  try {
    var cache = CacheService.getScriptCache();
    var n = Number(cache.get(key) || 0) + 1;
    cache.put(key, String(n), 600);
    if (n > 12) throw { code: 'too_many_tries', message: '시도가 너무 많습니다. 10분 뒤에 다시 시도해 주세요.' };
  } catch (e) {
    if (e && e.code) throw e;
  }
}

/* 관리자 페이지 '연결 테스트'용 (브라우저에서 직접 호출) */
function testConnection() {
  return handle_({ action: 'ping' });
}
