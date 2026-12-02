/* xlsx 붉은색(FF0000) 행 감지
 * SheetJS 무료판은 글자색(font color)을 읽지 못합니다.
 * 엑셀 파일(zip)에서 styles.xml과 시트 XML을 직접 읽어, 글자색 또는 채우기가
 * 빨간(FFFF0000) 셀이 있는 "행 번호"를 찾습니다.
 * 브라우저의 DecompressionStream('deflate-raw')을 사용합니다.
 */
(function () {
  'use strict';

  function isRed(hex) {
    if (!hex) return false;
    var v = String(hex).toUpperCase().replace(/^#/, '');
    if (v.length === 8) return v.slice(2) === 'FF0000';
    return v === 'FF0000';
  }

  function attrs(tag) {
    var out = {};
    var re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"/g, m;
    while ((m = re.exec(tag))) out[m[1]] = m[2];
    return out;
  }

  function block(xml, name) {
    var m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>'));
    return m ? m[1] : '';
  }

  async function unzip(buffer) {
    var u8 = new Uint8Array(buffer);
    var dv = new DataView(buffer);
    var eocd = -1;
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('엑셀(zip) 형식이 아닙니다.');
    var count = dv.getUint16(eocd + 10, true);
    var off = dv.getUint32(eocd + 16, true);
    var files = {};
    for (var k = 0; k < count; k++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      var method = dv.getUint16(off + 10, true);
      var csize = dv.getUint32(off + 20, true);
      var nlen = dv.getUint16(off + 28, true);
      var elen = dv.getUint16(off + 30, true);
      var clen = dv.getUint16(off + 32, true);
      var lho = dv.getUint32(off + 42, true);
      var name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nlen));
      files[name] = { method: method, csize: csize, lho: lho };
      off += 46 + nlen + elen + clen;
    }
    async function get(name) {
      var f = files[name];
      if (!f) return null;
      var lnameLen = dv.getUint16(f.lho + 26, true);
      var lextra = dv.getUint16(f.lho + 28, true);
      var start = f.lho + 30 + lnameLen + lextra;
      var data = u8.subarray(start, start + f.csize);
      if (f.method === 0) return new TextDecoder().decode(data);
      if (typeof DecompressionStream === 'undefined') throw new Error('이 브라우저는 압축 해제를 지원하지 않습니다.');
      var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      var ab = await new Response(stream).arrayBuffer();
      return new TextDecoder().decode(ab);
    }
    return { get: get, names: Object.keys(files) };
  }

  async function redRows(buffer) {
    var zip = await unzip(buffer);
    var stylesXml = await zip.get('xl/styles.xml');
    if (!stylesXml) return new Set();

    /* 글꼴(font)별 빨강 여부 */
    var fontsBlock = block(stylesXml, 'fonts');
    var fontTags = fontsBlock.match(/<font(?:\s[^>]*)?(?:\/>|>[\s\S]*?<\/font>)/g) || [];
    var fontRed = fontTags.map(function (t) {
      var m = t.match(/<color\b[^>]*>/);
      if (!m) return false;
      var a = attrs(m[0]);
      return isRed(a.rgb);
    });

    /* 채우기(fill)별 빨강 여부 */
    var fillsBlock = block(stylesXml, 'fills');
    var fillTags = fillsBlock.match(/<fill(?:\s[^>]*)?(?:\/>|>[\s\S]*?<\/fill>)/g) || [];
    var fillRed = fillTags.map(function (t) {
      var m = t.match(/<(fgColor|bgColor)\b[^>]*rgb="([^"]+)"/gi) || [];
      return m.some(function (x) {
        var a = x.match(/rgb="([^"]+)"/);
        return a && isRed(a[1]);
      });
    });

    var xfsBlock = block(stylesXml, 'cellXfs');
    var xfTags = xfsBlock.match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) || [];
    var styleRed = xfTags.map(function (t) {
      var head = t.slice(0, t.indexOf('>') + 1);
      var a = attrs(head);
      var fid = parseInt(a.fontId || '0', 10);
      var flid = parseInt(a.fillId || '0', 10);
      return !!fontRed[fid] || !!fillRed[flid];
    });

    /* 시트 파일: workbook.xml → 첫 시트 r:id → workbook.xml.rels */
    var rows = new Set();
    var wbXml = await zip.get('xl/workbook.xml');
    var sheetPath = 'xl/worksheets/sheet1.xml';
    if (wbXml) {
      var sh = (wbXml.match(/<sheet\b[^>]*>/g) || []).find(function (t) { return /sheetId/.test(t); });
      var rid = sh ? (attrs(sh)['r:id'] || '') : '';
      if (rid) {
        var rels = await zip.get('xl/_rels/workbook.xml.rels');
        if (rels) {
          var relTag = (rels.match(/<Relationship\b[^>]*>/g) || []).find(function (t) { return attrs(t).Id === rid; });
          if (relTag) {
            var target = attrs(relTag).Target || '';
            sheetPath = target.indexOf('/') === 0 ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
          }
        }
      }
    }
    var sheetXml = await zip.get(sheetPath);
    if (!sheetXml) {
      var cand = zip.names.filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); })[0];
      if (cand) sheetXml = await zip.get(cand);
    }
    if (!sheetXml) return rows;

    var cellRe = /<c\b[^>]*>/g, m;
    while ((m = cellRe.exec(sheetXml))) {
      var a = attrs(m[0]);
      if (a.s == null) continue;
      var sidx = parseInt(a.s, 10);
      if (!styleRed[sidx]) continue;
      var rm = (a.r || '').match(/(\d+)$/);
      if (rm) rows.add(parseInt(rm[1], 10));
    }
    return rows;
  }

  window.XlsxRed = { redRows: redRows, isRed: isRed };
})();
