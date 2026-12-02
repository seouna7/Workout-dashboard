/* 세화식품 관리자 — 주문 현황 / 엑셀 일괄 반영 / 마감·공지 설정 */
(function () {
  'use strict';
  var API = window.SehwaAPI;
  if (!API) return;

  var $ = function (id) { return document.getElementById(id); };
  var pin = '';
  try { pin = sessionStorage.getItem('sehwa-admin-pin') || ''; } catch (e) {}

  var state = {
    stats: null,
    orders: [],
    master: [],
    parsed: null,     // {rows:[], fileName:'', baseMaster:[]}
    closed: false
  };

  var CATS = ((typeof MART_CATS !== 'undefined' ? MART_CATS : window.MART_CATS) || ['전체', '쌀·잡곡·햇반', '면·라면', '장류·양념·오일', '냉동·만두·어묵·떡', '김치·반찬·젓갈', '과자·간식·음료·커피', '건어물·김·기타']).filter(function (c) { return c !== '전체'; });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function money(n) {
    return (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function toast(msg, bad) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.toggle('bad', !!bad);
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 3000);
  }
  function norm(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function normKey(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
  }
  function similar(a, b) {
    var x = normKey(a), y = normKey(b);
    if (!x || !y) return false;
    return x === y || x.indexOf(y) >= 0 || y.indexOf(x) >= 0;
  }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  /* 엑셀 DESCRIPTION 한 칸에 영문명 + 한글명 + 규격이 붙어 있다.
     예) "JA PONICA RICE 베트남산 (한국미)쌀 5KG / PACK" → en/name/spec */
  function splitDesc(desc) {
    var s = String(desc == null ? '' : desc).replace(/\s+/g, ' ').trim();
    s = s.replace(/\s*\/\s*(PACK|BOX|BAG|CASE|EA)\s*$/i, '').trim();
    var spec = '';
    var pats = [
      /(\d[\d.,]*\s*[*x×]\s*\d[\d.,]*\s*(?:KG|G|ML|L))$/i,
      /(\d+\s*(?:T|EA|P|매|입|개입|개)\s*[×x]\s*\d+)$/i,
      /(\d[\d.,]*\s*(?:KG|G|ML|L|M))$/i,
      /(\d+)\s*(개입|입|매)$/
    ];
    for (var i = 0; i < pats.length; i++) {
      var m = s.match(pats[i]);
      if (m) {
        spec = m[1].replace(/\s+/g, '').toUpperCase();
        s = s.slice(0, m.index).trim();
        break;
      }
    }
    var k = s.match(/[가-힣]/);
    var en = '', name = s;
    if (k) {
      var idx = s.indexOf(k[0]);
      en = s.slice(0, idx).trim();
      name = s.slice(idx).trim();
    }
    name = name.replace(/^[\s\-_,]+|[\s\-_,]+$/g, '');
    en = en.replace(/\s+/g, ' ').trim();
    return { name: name || s, en: en, spec: spec };
  }
  function call(action, payload) {
    return API.call(action, Object.assign({ pin: pin }, payload || {}));
  }

  /* ---------------- 연결 표시 ---------------- */
  function paintConn() {
    var b = $('connBadge');
    if (API.hasRemote()) {
      b.textContent = '구글 시트 연결';
      b.className = 'a-badge on';
    } else {
      b.textContent = '로컬 테스트 모드';
      b.className = 'a-badge';
      $('connText').textContent = '로컬 테스트 모드 — 이 브라우저에만 저장됩니다.';
    }
    if ($('gateUrl')) $('gateUrl').value = API.gasUrl();
    if ($('setUrl')) $('setUrl').value = API.gasUrl();
  }

  /* ---------------- 로그인 ---------------- */
  function login(p) {
    var btn = $('gateBtn');
    btn.disabled = true; btn.textContent = '확인 중…';
    API.call('adminLogin', { pin: p }).then(function (d) {
      pin = p;
      try { sessionStorage.setItem('sehwa-admin-pin', p); } catch (e) {}
      $('gate').hidden = true;
      $('app').hidden = false;
      pin = p;
      if (d && d.mustChange) toast('초기 비밀번호를 쓰고 있습니다. 설정에서 꼭 바꿔 주세요.');
      loadAll();
    }).catch(function (e) {
      $('gateErr').hidden = false;
      $('gateErr').textContent = e.message || '로그인에 실패했습니다.';
      if (!API.hasRemote()) {
        $('gateErr').textContent += ' (로컬 테스트 모드의 기본 비밀번호는 0000입니다)';
      }
    }).then(function () {
      btn.disabled = false; btn.textContent = '들어가기';
    });
  }
  $('gateBtn').addEventListener('click', function () { login($('gatePin').value.trim()); });
  $('gatePin').addEventListener('keydown', function (e) { if (e.key === 'Enter') login($('gatePin').value.trim()); });

  $('gateSaveUrl').addEventListener('click', function () {
    API.setGasUrl($('gateUrl').value);
    paintConn();
    $('gateUrlNote').textContent = API.hasRemote()
      ? '저장했습니다. 이제 관리자 비밀번호로 로그인해 주세요.'
      : '주소를 비웠습니다. 로컬 테스트 모드로 동작합니다.';
  });
  $('gateTest').addEventListener('click', function () {
    API.setGasUrl($('gateUrl').value);
    paintConn();
    if (!API.hasRemote()) { $('gateUrlNote').textContent = '웹앱 URL이 없습니다. 로컬 테스트 모드입니다.'; return; }
    $('gateUrlNote').textContent = '연결 확인 중…';
    API.call('ping', {}).then(function (d) {
      $('gateUrlNote').textContent = '연결됨 · 시트: ' + (d.sheetUrl || '(주소 없음)') + ' · 버전 ' + (d.version || '');
    }).catch(function (e) {
      $('gateUrlNote').textContent = '연결 실패: ' + (e.message || '') + ' — 배포 액세스가 “모든 사용자”인지 확인해 주세요.';
    });
  });

  /* ---------------- 공통 로드 ---------------- */
  function loadAll() {
    paintConn();
    loadStats();
    loadOrders();
    loadMaster();
  }

  function loadStats() {
    return call('adminState').then(function (d) {
      state.stats = d;
      state.closed = !!d.closed;
      paintStats(d);
      $('setClosed').checked = !!d.closed;
      $('closedLabel').textContent = d.closed ? '주문 마감됨' : '주문 받는 중';
      $('setNotice').value = d.notice || '';
      $('lastApply').textContent = d.lastApply ? '마지막 반영: ' + d.lastApply : '';
      $('connText').textContent = d.local ? '로컬 테스트 모드 — 이 브라우저에만 저장됩니다.' : '구글 시트와 연결되어 있습니다.';
      $('connUrl').textContent = API.gasUrl() || '(없음)';
      $('connSheet').innerHTML = d.sheetUrl
        ? '<a href="' + esc(d.sheetUrl) + '" target="_blank" rel="noopener">시트 열기</a>'
        : '(시트 주소 없음)';
      $('connProducts').textContent = (d.counts.products || 0) + '종 (주문 가능 ' + d.counts.available + '종)';
      $('connApply').textContent = d.lastApply || '-';
    }).catch(function (e) {
      toast(e.message || '관리 정보를 불러오지 못했습니다.', true);
    });
  }

  function paintStats(d) {
    var c = d.counts || {};
    $('aStats').innerHTML =
      '<div class="a-stat"><span>전체 주문</span><b>' + (c.orders || 0) + '<small>건</small></b></div>' +
      '<div class="a-stat"><span>오늘 주문</span><b>' + (c.todayOrders || 0) + '<small>건</small></b></div>' +
      '<div class="a-stat"><span>오늘 금액</span><b>' + money(c.todayTotal) + '<small>SAR</small></b></div>' +
      '<div class="a-stat"><span>누적 금액</span><b>' + money(c.totalAmount) + '<small>SAR</small></b></div>';
  }

  function loadOrders() {
    return call('adminOrders', { limit: 300 }).then(function (d) {
      state.orders = d.orders || [];
      var tb = $('aOrders').querySelector('tbody');
      if (!state.orders.length) {
        tb.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#8b9099;padding:26px">아직 주문이 없습니다.</td></tr>';
      } else {
        tb.innerHTML = state.orders.map(function (o) {
          return '<tr>' +
            '<td><b>' + esc(o.orderId) + '</b></td>' +
            '<td>' + esc(o.submittedAt || '') + (o.updatedAt ? '<br><span style="color:#a25a00">수정 ' + esc(o.updatedAt) + '</span>' : '') + '</td>' +
            '<td>' + esc(o.name) + '</td>' +
            '<td>' + esc(o.phone || '') + '</td>' +
            '<td title="' + esc(o.summary || '') + '">' + (o.itemCount || 0) + '종</td>' +
            '<td class="num">' + (o.totalQty || 0) + '</td>' +
            '<td class="num"><b>' + money(o.total) + '</b></td>' +
            '<td>' + esc(o.status || '') + '</td>' +
            '</tr>';
        }).join('');
      }
      $('aOrdersNote').textContent = '최근 ' + state.orders.length + '건 표시 / 전체 ' + (d.total || 0) + '건. 전체 내역은 구글 시트의 주문내역 탭에서 보실 수 있습니다.';
    }).catch(function (e) {
      $('aOrdersNote').textContent = e.message || '주문을 불러오지 못했습니다.';
    });
  }

  function loadMaster() {
    return API.call('products', {}).then(function (d) {
      state.master = (d && d.products) || [];
      return state.master;
    }).catch(function () {
      state.master = state.master || [];
      return state.master;
    });
  }

  /* ---------------- CSV ---------------- */
  function downloadCSV(name, rows) {
    var csv = rows.map(function (r) {
      return r.map(function (c) {
        var s = c == null ? '' : String(c);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  $('aCsv').addEventListener('click', function () {
    if (!state.orders.length) { toast('내려받을 주문이 없습니다.'); return; }
    var rows = [['주문ID', '제출일시', '수정일시', '주문자명', '연락처', '품목', '총수량', '총액(SAR)', '상태', '품목요약']];
    state.orders.forEach(function (o) {
      rows.push([o.orderId, o.submittedAt, o.updatedAt, o.name, o.phone, (o.itemCount || 0) + '종', o.totalQty, o.total, o.status, o.summary]);
    });
    downloadCSV('세화식품_주문_' + new Date().toISOString().slice(0, 10) + '.csv', rows);
  });

  $('aRefresh').addEventListener('click', function () { loadAll(); toast('새로고침했습니다.'); });

  $('dlMaster').addEventListener('click', function () {
    loadMaster().then(function (list) {
      var rows = [['SKU', '카테고리', '한글명', '영문명', '규격', '단가(SAR)', '주문가능', '이미지']];
      list.forEach(function (m) {
        rows.push([m.sku, m.cat, m.name, m.en, m.spec, m.price == null ? '' : m.price, m.available ? 'TRUE' : 'FALSE', m.img]);
      });
      downloadCSV('세화식품_상품마스터_' + new Date().toISOString().slice(0, 10) + '.csv', rows);
    });
  });

  /* ---------------- 탭 ---------------- */
  [].forEach.call(document.querySelectorAll('.a-tab'), function (b) {
    b.addEventListener('click', function () {
      [].forEach.call(document.querySelectorAll('.a-tab'), function (x) { x.classList.toggle('on', x === b); });
      ['orders', 'products', 'settings'].forEach(function (t) {
        $('tab-' + t).hidden = t !== b.dataset.tab;
      });
    });
  });

  /* ---------------- 엑셀 파싱 ---------------- */
  function cellRed(ws, r, c) {
    var cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
    if (!cell || !cell.s) return false;
    var cands = [];
    if (cell.s.font && cell.s.font.color) cands.push(cell.s.font.color.rgb);
    if (cell.s.fill) {
      if (cell.s.fill.fgColor) cands.push(cell.s.fill.fgColor.rgb);
      if (cell.s.fill.bgColor) cands.push(cell.s.fill.bgColor.rgb);
    }
    return cands.some(function (rgb) {
      if (!rgb) return false;
      var v = String(rgb).toUpperCase().replace(/^#/, '').replace(/^00/, '');
      return v === 'FF0000';
    });
  }

  function pickSheet(wb) {
    var names = wb.SheetNames || [];
    var pref = names.filter(function (n) { return /11[.\-]01/.test(n); })[0] ||
      names.filter(function (n) { return /list|가격|단가|price/i.test(n); })[0] || names[0];
    return { name: pref, ws: wb.Sheets[pref] };
  }

  function parseWorkbook(buf, redSet) {
    if (typeof XLSX === 'undefined') {
      throw new Error('엑셀을 읽는 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.');
    }
    var wb = XLSX.read(buf, { type: 'array', cellStyles: true, cellDates: true });
    var picked = pickSheet(wb);
    var ws = picked.ws;
    if (!ws || !ws['!ref']) throw new Error('선택한 시트에 내용이 없습니다.');
    var range = XLSX.utils.decode_range(ws['!ref']);
    var headerRow = -1, cols = {};
    for (var r = range.s.r; r <= Math.min(range.e.r, range.s.r + 30); r++) {
      var found = {};
      for (var c = range.s.c; c <= range.e.c; c++) {
        var cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
        if (!cell || cell.v == null) continue;
        var v = String(cell.v).trim().toLowerCase();
        if (!v) continue;
        if (found.sku == null && /^sku$|sku\s*(번호|코드)|^상품코드$/.test(v)) found.sku = c;
        else if (found.desc == null && /desc|상품명|품명|description/.test(v)) found.desc = c;
        else if (found.pack == null && /pack|packing|규격|중량/.test(v)) found.pack = c;
        else if (found.price == null && /t\s*\/\s*p|price|단가|판매가/.test(v)) found.price = c;
      }
      if (found.sku != null && found.desc != null) { headerRow = r; cols = found; break; }
    }
    if (headerRow < 0) {
      throw new Error('SKU·DESCRIPTION 헤더 줄을 찾지 못했습니다. 세화식품 가격표(11.01 시트) 형식인지 확인해 주세요.');
    }
    if (cols.price == null) cols.price = Math.min(range.e.c, (cols.pack != null ? cols.pack : cols.desc) + 1);

    var val = function (r, c) {
      if (c == null) return '';
      var cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
      return cell && cell.v != null ? cell.v : '';
    };
    var bySku = {};
    state.master.forEach(function (m) { bySku[String(m.sku)] = m; });

    var rows = [], seen = {};
    for (var rr = headerRow + 1; rr <= range.e.r; rr++) {
      var skuRaw = val(rr, cols.sku);
      var sku = String(skuRaw == null ? '' : skuRaw).trim();
      if (!sku || !/\d/.test(sku) || sku.length > 14) continue;
      if (seen[sku]) continue;
      seen[sku] = 1;
      var descRaw = String(val(rr, cols.desc) || '').replace(/\s+/g, ' ').trim();
      if (!descRaw) continue;
      var parsed = splitDesc(descRaw);
      var name = parsed.name;
      // PACKING 열은 무게가 아니라 단위(PACK/BOT/CUP…)라서 규격으로 쓰지 않는다.
      var spec = parsed.spec || '';
      var priceRaw = val(rr, cols.price);
      var price = priceRaw === '' || priceRaw == null ? null : round2(String(priceRaw).replace(/[^0-9.]/g, ''));
      if (price != null && (isNaN(price) || price < 0)) price = null;

      var red = !!(redSet && redSet.has(rr + 1));
      if (!red) {
        var from = Math.max(range.s.c, (cols.sku || 0) - 1);
        var to = Math.min(range.e.c, (cols.price || cols.desc) + 2);
        for (var cc = from; cc <= to; cc++) { if (cellRed(ws, rr, cc)) { red = true; break; } }
      }

      var old = bySku[sku] || null;
      var changes = [];
      if (!old) changes.push('new');
      else {
        if (name && !similar(old.name, name)) changes.push('name');
        if (spec && normKey(old.spec) !== normKey(spec)) changes.push('spec');
        var oldP = old.price == null ? null : round2(old.price);
        // 0.01 이내 차이는 반올림 차이로 보고 변경에서 제외
        if (oldP === null ? price !== null : (price === null || Math.abs(oldP - price) > 0.011)) changes.push('price');
        if (!!old.available !== !red) changes.push('avail');
      }
      rows.push({
        sku: sku, name: name, spec: spec, price: price,
        available: !red, red: red,
        cat: old ? old.cat : '건어물·김·기타',
        en: old ? old.en : parsed.en,
        img: old ? old.img : '',
        old: old || null,
        changes: changes,
        isNew: !old
      });
    }
    return { sheet: picked.name, rows: rows, fileName: '' };
  }

  function diffType(row) {
    if (row.isNew) return '<span class="tag new">신규</span>';
    if (!row.changes.length) return '<span class="tag same">변경 없음</span>';
    return row.changes.map(function (c) {
      return { price: '<span class="tag price">가격</span>', spec: '<span class="tag spec">규격</span>', name: '<span class="tag name">이름</span>', avail: '<span class="tag avail">주문불가</span>' }[c] || '';
    }).join(' ');
  }

  function renderDiff() {
    var p = state.parsed;
    if (!p) return;
    var showSame = $('showSame').checked;
    var tb = $('diffTable').querySelector('tbody');
    var list = p.rows.filter(function (r) { return showSame || r.isNew || r.changes.length; });
    if (!list.length) {
      tb.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:22px;color:#8b9099">변경된 상품이 없습니다. 엑셀과 현재 마스터가 같습니다.</td></tr>';
    } else {
      tb.innerHTML = list.map(function (r) {
        var i = p.rows.indexOf(r);
        var auto = r.isNew || r.changes.indexOf('avail') >= 0 || r.changes.indexOf('price') >= 0;
        var checked = auto ? ' checked' : '';
        var priceCell = r.isNew
          ? '<input type="number" step="0.01" min="0" data-price="' + i + '" value="' + (r.price == null ? '' : r.price) + '">'
          : (r.changes.indexOf('price') >= 0
            ? '<b>' + (r.price == null ? '—' : money(r.price)) + '</b> <s style="color:#a12b1c">' + (r.old.price == null ? '—' : money(r.old.price)) + '</s>'
            : money(r.price));
        var specCell = r.changes.indexOf('spec') >= 0
          ? esc(r.spec) + ' <s style="color:#a12b1c">' + esc(r.old.spec) + '</s>' : esc(r.spec || '—');
        var nameCell = esc(r.name) + (r.changes.indexOf('name') >= 0 ? '<br><s style="color:#a12b1c;font-size:11px">' + esc(r.old.name) + '</s>' : '');
        var catCell = r.isNew
          ? '<select data-cat="' + i + '">' + CATS.map(function (c) { return '<option value="' + esc(c) + '"' + (c === r.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>'
          : esc(r.cat);
        return '<tr class="' + (r.changes.length || r.isNew ? '' : 'gone') + '">' +
          '<td class="w-chk"><input type="checkbox" data-pick="' + i + '"' + checked + '></td>' +
          '<td>' + diffType(r) + '</td>' +
          '<td><b>' + esc(r.sku) + '</b></td>' +
          '<td>' + nameCell + '</td>' +
          '<td>' + specCell + '</td>' +
          '<td class="num">' + priceCell + '</td>' +
          '<td>' + (r.available ? '가능' : '<span class="tag red">불가</span>') + '</td>' +
          '<td>' + catCell + '</td>' +
          '</tr>';
      }).join('');
    }
    var changed = p.rows.filter(function (r) { return r.isNew || r.changes.length; });
    var reds = p.rows.filter(function (r) { return r.red; }).length;
    var missing = state.master.filter(function (m) { return !p.rows.some(function (r) { return String(r.sku) === String(m.sku); }); }).length;
    $('parseSummary').textContent = '엑셀 ' + p.rows.length + '행 · 신규 ' + p.rows.filter(function (r) { return r.isNew; }).length +
      ' · 변경 ' + p.rows.filter(function (r) { return !r.isNew && r.changes.length; }).length +
      ' · 주문불가(붉은색) ' + reds + ' · 엑셀에 없는 기존 상품 ' + missing + '종(유지)';
    $('parseCard').hidden = false;
    $('applyNote').textContent = '';
    applyBtnState(changed.length);
  }

  function applyBtnState(n) {
    $('applyBtn').textContent = '선택 항목 반영';
    $('applyBtn').disabled = false;
  }

  function readFile(file) {
    if (!file) return;
    var drop = $('drop');
    drop.classList.add('busy');
    loadMaster().then(function () {
      var reader = new FileReader();
      reader.onload = function () {
        var buf = reader.result;
        var redPromise = (window.XlsxRed && /\.xlsx$/i.test(file.name))
          ? window.XlsxRed.redRows(buf).catch(function () { return null; })
          : Promise.resolve(null);
        redPromise.then(function (redSet) {
          try {
            var parsed = parseWorkbook(buf, redSet);
            parsed.fileName = file.name;
            parsed.redKnown = !!redSet;
            state.parsed = parsed;
            renderDiff();
            toast(file.name + ' · ' + parsed.rows.length + '행' + (redSet ? ' · 붉은색 ' + redSet.size + '행' : ''));
          } catch (e) {
            toast(e.message || '엑셀을 읽지 못했습니다.', true);
          } finally {
            drop.classList.remove('busy');
          }
        });
      };
      reader.onerror = function () { drop.classList.remove('busy'); toast('파일을 읽지 못했습니다.', true); };
      reader.readAsArrayBuffer(file);
    });
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('file').addEventListener('change', function (e) { readFile(e.target.files[0]); });
  ['dragenter', 'dragover'].forEach(function (ev) {
    $('drop').addEventListener(ev, function (e) { e.preventDefault(); $('drop').classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    $('drop').addEventListener(ev, function (e) { e.preventDefault(); $('drop').classList.remove('over'); });
  });
  $('drop').addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
  });

  $('showSame').addEventListener('change', renderDiff);
  $('checkAll').addEventListener('change', function () {
    var on = $('checkAll').checked;
    [].forEach.call($('diffTable').querySelectorAll('[data-pick]'), function (chk) { chk.checked = on; });
  });
  $('onlyChangedOn').addEventListener('click', function () {
    var p = state.parsed;
    if (!p) return;
    [].forEach.call($('diffTable').querySelectorAll('[data-pick]'), function (chk) {
      var row = p.rows[Number(chk.dataset.pick)];
      chk.checked = !!(row && (row.isNew || row.changes.indexOf('avail') >= 0 || row.changes.indexOf('price') >= 0));
    });
  });
  $('diffTable').addEventListener('input', function (e) {
    var p = state.parsed;
    if (!p) return;
    var t = e.target;
    if (t.dataset.price != null) {
      var row = p.rows[Number(t.dataset.price)];
      if (row) row.price = t.value === '' ? null : Number(t.value);
    }
    if (t.dataset.cat != null) {
      var row2 = p.rows[Number(t.dataset.cat)];
      if (row2) row2.cat = t.value;
    }
  });

  $('cancelParse').addEventListener('click', function () {
    state.parsed = null;
    $('parseCard').hidden = true;
    $('file').value = '';
  });

  $('applyBtn').addEventListener('click', function () {
    var p = state.parsed;
    if (!p) return;
    var picked = [];
    [].forEach.call($('diffTable').querySelectorAll('[data-pick]'), function (chk) {
      if (!chk.checked) return;
      var row = p.rows[Number(chk.dataset.pick)];
      if (row) picked.push(row);
    });
    if (!picked.length) { toast('반영할 항목을 선택해 주세요.', true); return; }
    if (!confirm(picked.length + '개 상품을 상품마스터에 반영할까요?\n붉은색 ' + picked.filter(function (r) { return r.red; }).length + '종은 주문 불가로 저장됩니다.')) return;

    var changes = picked.map(function (r) {
      return {
        sku: r.sku, cat: r.cat, name: r.name, en: r.en, spec: r.spec,
        price: r.price, available: r.available, img: r.img
      };
    });
    var btn = $('applyBtn');
    btn.disabled = true; btn.textContent = '반영 중…';
    call('adminApply', { changes: changes, mode: 'merge' }).then(function (d) {
      toast('반영 완료 · 신규 ' + d.added + ' · 변경 ' + d.updated + ' · 전체 ' + d.total + '종');
      $('applyNote').textContent = '반영했습니다. 쇼핑몰은 방문자가 새로고침하면 최신 상품·가격으로 보입니다.';
      state.parsed = null;
      $('parseCard').hidden = true;
      $('file').value = '';
      state.master = [];
      loadMaster().then(loadStats);
    }).catch(function (e) {
      toast(e.message || '반영에 실패했습니다.', true);
      $('applyNote').textContent = e.message || '';
    }).then(function () {
      btn.disabled = false; btn.textContent = '선택 항목 반영';
    });
  });

  /* ---------------- 설정 ---------------- */
  $('setClosed').addEventListener('change', function () {
    var want = $('setClosed').checked;
    call('adminSetClosed', { closed: want }).then(function () {
      state.closed = want;
      $('closedLabel').textContent = want ? '주문 마감됨' : '주문 받는 중';
      toast(want ? '주문을 마감했습니다.' : '주문을 다시 받습니다.');
    }).catch(function (e) {
      $('setClosed').checked = !want;
      toast(e.message || '변경에 실패했습니다.', true);
    });
  });

  $('saveNotice').addEventListener('click', function () {
    call('adminSetNotice', { notice: $('setNotice').value }).then(function () {
      toast('공지를 저장했습니다.');
    }).catch(function (e) { toast(e.message || '저장에 실패했습니다.', true); });
  });

  $('saveUrl').addEventListener('click', function () {
    API.setGasUrl($('setUrl').value);
    paintConn();
    toast(API.hasRemote() ? '웹앱 주소를 저장했습니다. 다시 로그인해 주세요.' : '주소를 비웠습니다(로컬 테스트 모드).');
    if (!API.hasRemote()) return;
    setTimeout(function () { location.reload(); }, 900);
  });
  $('testUrl').addEventListener('click', function () {
    API.call('ping', {}).then(function (d) {
      toast('연결됨 · ' + (d.shop || '') + ' · ' + (d.sheetUrl || ''));
    }).catch(function (e) { toast('연결 실패: ' + (e.message || ''), true); });
  });

  $('savePin').addEventListener('click', function () {
    var oldP = $('pinOld').value.trim();
    var newP = $('pinNew').value.trim();
    if (!oldP || newP.length < 6) { $('pinNote').textContent = '현재 비밀번호와 6자 이상의 새 비밀번호를 넣어 주세요.'; return; }
    API.call('adminSetPin', { pin: oldP, newPin: newP }).then(function () {
      pin = newP;
      try { sessionStorage.setItem('sehwa-admin-pin', newP); } catch (e) {}
      $('pinOld').value = ''; $('pinNew').value = '';
      $('pinNote').textContent = '비밀번호를 바꿨습니다.';
      toast('관리자 비밀번호를 바꿨습니다.');
    }).catch(function (e) {
      $('pinNote').textContent = e.message || '변경에 실패했습니다.';
    });
  });

  /* ---------------- 시작 ---------------- */
  paintConn();
  if (pin) login(pin);
})();
