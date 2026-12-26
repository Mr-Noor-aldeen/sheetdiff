/* Comparing two versions of the same table. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SHEETDIFF = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalize(value, options) {
    options = options || {};
    var s = String(value == null ? '' : value);
    if (options.trim !== false) s = s.trim();
    if (options.ignoreSpaces) s = s.replace(/\s+/g, ' ');
    if (options.ignoreCase !== false) s = s.toLowerCase();
    return s;
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  function indexBy(rows, keyIndex, options) {
    var map = {};
    var order = [];
    var duplicates = [];
    for (var r = 1; r < rows.length; r++) {
      var key = normalize(rows[r][keyIndex], options);
      if (key === '') continue;
      if (Object.prototype.hasOwnProperty.call(map, key)) {
        if (duplicates.indexOf(key) === -1) duplicates.push(key);
        continue;
      }
      map[key] = r;
      order.push(key);
    }
    return { map: map, order: order, duplicates: duplicates };
  }

  /**
   * left is the old file, right is the new one.
   * Returns added rows (only in the new file), removed rows (only in the old),
   * and changed cells, one entry per column that differs on a row present in both.
   */
  function diff(left, right, options) {
    options = options || {};
    var leftKey = options.leftKey || 0;
    var rightKey = options.rightKey || 0;
    var compare = options.compare || null; // column indexes to compare, null means every shared column
    var settings = {
      trim: options.trim !== false,
      ignoreCase: options.ignoreCase !== false,
      ignoreSpaces: !!options.ignoreSpaces
    };

    var leftHead = headerNames(left);
    var rightHead = headerNames(right);
    var rightIndex = indexBy(right, rightKey, settings);
    var leftIndex = indexBy(left, leftKey, settings);

    var columns = [];
    for (var c = 0; c < leftHead.length; c++) {
      var match = -1;
      for (var d = 0; d < rightHead.length; d++) {
        if (normalize(leftHead[c], { ignoreCase: true }) === normalize(rightHead[d], { ignoreCase: true })) { match = d; break; }
      }
      if (match === -1) continue;
      // The key column matched by definition, so it is not a change.
      if (c === leftKey && match === rightKey) continue;
      if (compare && compare.indexOf(c) === -1) continue;
      columns.push({ name: leftHead[c], left: c, right: match });
    }

    var added = [], removed = [], changed = [], unchanged = 0;

    rightIndex.order.forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(leftIndex.map, key)) {
        added.push({ key: key, row: right[rightIndex.map[key]] });
      }
    });

    leftIndex.order.forEach(function (key) {
      var leftRow = left[leftIndex.map[key]];
      if (!Object.prototype.hasOwnProperty.call(rightIndex.map, key)) {
        removed.push({ key: key, row: leftRow });
        return;
      }
      var rightRow = right[rightIndex.map[key]];
      var rowChanged = false;
      columns.forEach(function (column) {
        var before = leftRow[column.left] == null ? '' : String(leftRow[column.left]);
        var after = rightRow[column.right] == null ? '' : String(rightRow[column.right]);
        if (before !== after) {
          rowChanged = true;
          changed.push({ key: key, column: column.name, before: before, after: after });
        }
      });
      if (!rowChanged) unchanged++;
    });

    return {
      added: added,
      removed: removed,
      changed: changed,
      unchanged: unchanged,
      duplicatesLeft: leftIndex.duplicates,
      duplicatesRight: rightIndex.duplicates,
      columns: columns,
      leftHeaders: leftHead,
      rightHeaders: rightHead
    };
  }

  function reportRows(result) {
    var rows = [['change', 'key', 'column', 'before', 'after']];
    result.added.forEach(function (item) {
      rows.push(['added', item.key, '', '', item.row.join(' | ')]);
    });
    result.removed.forEach(function (item) {
      rows.push(['removed', item.key, '', item.row.join(' | '), '']);
    });
    result.changed.forEach(function (item) {
      rows.push(['changed', item.key, item.column, item.before, item.after]);
    });
    return rows;
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    normalize: normalize,
    headerNames: headerNames,
    diff: diff,
    reportRows: reportRows,
    decodeBytes: decodeBytes
  };
});
