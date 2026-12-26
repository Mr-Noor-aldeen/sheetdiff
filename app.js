(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var OLD = [
    'sku,product,price,stock',
    'A-1,Cable 1m,10.00,4',
    'A-2,Cable 2m,12.50,0',
    'A-3,Adapter USB-C,9.99,7',
    'A-5,Case small,4.50,12'
  ].join('\n');

  var NEW = [
    'sku,product,price,stock',
    'A-1,Cable 1m,10.00,6',
    'A-3,Adapter USB-C,9.99,7',
    'A-4,Case large,5.00,2',
    'A-5,Case small,4.50,12'
  ].join('\n');

  var state = { left: null, right: null, output: null };

  function parse(text) {
    var source = String(text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });
    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function setSide(side, text) {
    var rows = parse(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state[side] = rows;
    var head = SHEETDIFF.headerNames(rows);
    var loadedRows = Math.max(0, rows.length - 1);
    $('loaded-' + side).innerHTML = '<strong class="small">' + loadedRows + (loadedRows === 1 ? ' row, ' : ' rows, ') +
      head.length + (head.length === 1 ? ' column' : ' columns') + '</strong>' +
      '<div class="small muted mono" style="margin-top:6px;word-break:break-word">' + head.map(escapeHtml).join(' &middot; ') + '</div>';
    $('loaded-' + side).classList.remove('hidden');
    $('drop-' + side).classList.add('hidden');
    if (state.left && state.right) buildOptions();
  }

  function guessKey(headers) {
    var wanted = ['sku', 'id', 'email', 'code', 'key', 'orderid', 'customerid', 'product'];
    for (var w = 0; w < wanted.length; w++) {
      for (var i = 0; i < headers.length; i++) {
        if (String(headers[i]).toLowerCase().replace(/[^a-z0-9]/g, '') === wanted[w]) return i;
      }
    }
    return 0;
  }

  function fillSelect(id, headers, selected) {
    var select = $(id);
    select.innerHTML = '';
    headers.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name;
      if (index === selected) option.selected = true;
      select.appendChild(option);
    });
  }

  function buildOptions() {
    var leftHead = SHEETDIFF.headerNames(state.left);
    var rightHead = SHEETDIFF.headerNames(state.right);
    fillSelect('key-left', leftHead, guessKey(leftHead));
    fillSelect('key-right', rightHead, guessKey(rightHead));
    $('options').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
  }

  function render() {
    var result = SHEETDIFF.diff(state.left, state.right, {
      leftKey: Number($('key-left').value),
      rightKey: Number($('key-right').value),
      ignoreCase: $('opt-case').checked,
      ignoreSpaces: $('opt-spaces').checked
    });

    $('stats').innerHTML =
      '<div class="stat"><b class="count added">' + result.added.length + '</b><span>' + (result.added.length === 1 ? 'new row' : 'new rows') + '</span></div>' +
      '<div class="stat"><b class="count removed">' + result.removed.length + '</b><span>' + (result.removed.length === 1 ? 'gone row' : 'gone rows') + '</span></div>' +
      '<div class="stat"><b class="count changed">' + result.changed.length + '</b><span>' + (result.changed.length === 1 ? 'changed cell' : 'changed cells') + '</span></div>' +
      '<div class="stat"><b class="count">' + result.unchanged + '</b><span>' + (result.unchanged === 1 ? 'row the same' : 'rows the same') + '</span></div>';

    var warnings = '';
    if (result.duplicatesLeft.length || result.duplicatesRight.length) {
      warnings += '<div class="small" style="color:#b45309;margin:6px 0 0">The key repeats in ' +
        (result.duplicatesLeft.length ? 'the older file (' + result.duplicatesLeft.length + ')' : '') +
        (result.duplicatesLeft.length && result.duplicatesRight.length ? ' and ' : '') +
        (result.duplicatesRight.length ? 'the newer file (' + result.duplicatesRight.length + ')' : '') +
        '. Only the first row for each key is compared.</div>';
    }
    $('warnings').innerHTML = warnings;

    var changed = '<tr><th>Key</th><th>Column</th><th>Before</th><th>After</th></tr>';
    result.changed.slice(0, 20).forEach(function (item) {
      changed += '<tr><td class="mono">' + escapeHtml(item.key) + '</td><td>' + escapeHtml(item.column) +
        '</td><td class="mono removed">' + escapeHtml(item.before) + '</td><td class="mono added">' + escapeHtml(item.after) + '</td></tr>';
    });
    if (!result.changed.length) changed = '<tr><td class="muted">No cell changed.</td></tr>';
    $('changed').innerHTML = changed;

    var added = '<tr><th>Key</th><th>Row</th></tr>';
    result.added.slice(0, 20).forEach(function (item) {
      added += '<tr><td class="mono added">' + escapeHtml(item.key) + '</td><td class="mono">' + escapeHtml(item.row.join(' | ')) + '</td></tr>';
    });
    if (!result.added.length) added = '<tr><td class="muted">No new rows.</td></tr>';
    $('added').innerHTML = added;

    var removed = '<tr><th>Key</th><th>Row</th></tr>';
    result.removed.slice(0, 20).forEach(function (item) {
      removed += '<tr><td class="mono removed">' + escapeHtml(item.key) + '</td><td class="mono">' + escapeHtml(item.row.join(' | ')) + '</td></tr>';
    });
    if (!result.removed.length) removed = '<tr><td class="muted">No rows disappeared.</td></tr>';
    $('removed').innerHTML = removed;

    state.output = toCSV(SHEETDIFF.reportRows(result));
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function wireDrop(side) {
    var drop = $('drop-' + side);
    var input = $('file-' + side);
    drop.addEventListener('click', function () { input.click(); });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('hot'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('hot'); });
    drop.addEventListener('drop', function (e) {
      e.preventDefault();
      drop.classList.remove('hot');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) read(e.dataTransfer.files[0], side);
    });
    input.addEventListener('change', function () {
      if (this.files && this.files[0]) read(this.files[0], side);
    });
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = SHEETDIFF.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  function read(file, side) {
    readFileText(file, function (text, encoding) {
      showEncoding(encoding);
      setSide(side, text);
    });
  }

  wireDrop('left');
  wireDrop('right');

  ['left', 'right'].forEach(function (side) {
    var toggle = $('paste-toggle-' + side);
    var box = $('paste-box-' + side);
    var area = $('paste-' + side);
    toggle.addEventListener('click', function () {
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) area.focus();
    });
    $('paste-go-' + side).addEventListener('click', function () {
      if (!area.value.trim()) { alert('Paste the CSV first.'); return; }
      setSide(side, area.value);
    });
  });

  $('sample').addEventListener('click', function () {
    setSide('left', OLD);
    setSide('right', NEW);
  });

  ['key-left', 'key-right', 'opt-case', 'opt-spaces'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (state.left && state.right) render(); });
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'changes.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.left = null;
    state.right = null;
    state.output = null;
    $('options').classList.add('hidden');
    $('result').classList.add('hidden');
    $('loaded-left').classList.add('hidden');
    $('loaded-right').classList.add('hidden');
    $('drop-left').classList.remove('hidden');
    $('drop-right').classList.remove('hidden');
    $('file-left').value = '';
    ['left', 'right'].forEach(function (side) {
      $('paste-' + side).value = '';
      $('paste-box-' + side).classList.add('hidden');
    });
    $('file-right').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
