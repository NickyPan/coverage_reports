import { CATS, DEFAULT_SPAN } from './config.js';
import { getDateRange } from './dates.js';
import { ENGINE, buildSearch as buildEngineSearch } from './engines.js';
import { normalizeKeyword } from './urls.js';
import { loadRecent, addRecent, loadCustom, saveCustom, getAllSites } from './store.js';
import { toast, copyText } from './ui.js';
import { buildAnalysis, formatReportText, mediaLabel, hitLabel } from './report.js';
import { addReport, listReports, deleteReport } from './db.js';

var state = {q:'', date:'', span:DEFAULT_SPAN, engine:'google', cat:'all', filter:''};
var cards = [];
var opened = Object.create(null);
var openedKey = null;
var analysis = null;
var archive = null;
var reports = [];

function $(id) { return document.getElementById(id); }

var form = $('searchForm');
var qInput = $('q');
var pubDateInput = $('pubDate');
var dateSpanSel = $('dateSpan');
var engineSel = $('engine');
var clearBtn = $('clearBtn');
var btnTarget = $('btnTarget');
var btnGlobalExclude = $('btnGlobalExclude');
var btnGlobalAll = $('btnGlobalAll');
var queryHint = $('queryHint');
var recentEl = $('recent');

var cisionInput = $('cisionInput');
var searchInput = $('searchInput');
var cisionMeta = $('cisionMeta');
var searchMeta = $('searchMeta');
var statTarget = $('statTarget');
var statOther = $('statOther');
var statTotal = $('statTotal');
var breakdownEl = $('breakdown');
var btnSave = $('btnSave');
var btnCopyReport = $('btnCopyReport');
var btnCopyTarget = $('btnCopyTarget');
var archiveBar = $('archiveBar');
var archiveLabel = $('archiveLabel');
var archiveExit = $('archiveExit');
var detailWrap = $('detailWrap');
var detailCount = $('detailCount');
var detailBody = $('detailBody');
var lastSaved = $('lastSaved');

var histMeta = $('histMeta');
var btnExportAll = $('btnExportAll');
var histList = $('histList');
var histMore = $('histMore');
var histMoreSummary = $('histMoreSummary');
var histMoreList = $('histMoreList');

var cardsPanel = $('cardsPanel');
var cardsCount = $('cardsCount');
var catsEl = $('cats');
var filterInput = $('filter');
var copyBtn = $('copyBtn');
var batchSize = $('batchSize');
var openBtn = $('openBtn');
var openStatus = $('openStatus');
var resetOpenBtn = $('resetOpenBtn');
var addToggle = $('addToggle');
var addForm = $('addForm');
var addName = $('addName');
var addDomain = $('addDomain');
var addCancel = $('addCancel');
var countEl = $('count');
var sitesEl = $('sites');

function el(tag, cls, text) {
  var node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pad2(n) { return n < 10 ? '0' + n : String(n); }

function fmtDate(ts) {
  var d = new Date(ts);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function fmtMD(d) { return (d.getUTCMonth() + 1) + '/' + pad2(d.getUTCDate()); }

function debounce(fn, ms) {
  var timer = null;
  return function () {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
}

/* ---------------- 检索条件 ---------------- */

function readHash() {
  var params = new URLSearchParams(location.hash.replace(/^#/, ''));
  var engine = params.get('engine');
  var cat = params.get('cat');
  state.q = normalizeKeyword(params.get('q'));
  state.date = params.get('date') || '';
  state.span = params.get('span') || DEFAULT_SPAN;
  state.engine = Object.prototype.hasOwnProperty.call(ENGINE, engine) ? engine : 'google';
  state.cat = Object.prototype.hasOwnProperty.call(CATS, cat) ? cat : 'all';
}

function writeHash() {
  var params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.date) params.set('date', state.date);
  if (state.span !== DEFAULT_SPAN) params.set('span', state.span);
  if (state.engine !== 'google') params.set('engine', state.engine);
  if (state.cat !== 'all') params.set('cat', state.cat);
  var next = params.toString();
  if (next !== location.hash.replace(/^#/, '')) location.hash = next;
}

function buildSearch(domain, excludeSites) {
  var range = getDateRange(state.date, state.span);
  return buildEngineSearch(state.engine, state.q, domain, range, excludeSites);
}

function updateQueryHint() {
  var kws = state.q ? state.q.split(' ').filter(Boolean) : [];
  if (!kws.length) {
    queryHint.textContent = '填写关键词后生成检索链接';
    return;
  }
  var text = '已识别 ' + kws.length + ' 个关键词，按 AND 检索';
  var range = getDateRange(state.date, state.span);
  if (range) text += ' · 时间窗 ' + fmtMD(range.start) + ' – ' + fmtMD(range.end);
  queryHint.textContent = text;
}

function updateLinks() {
  var q = state.q;
  var currentKey = q + '|' + state.date + '|' + state.span + '|' + state.engine;
  if (openedKey !== currentKey) {
    opened = Object.create(null);
    openedKey = currentKey;
  }
  var allDomains = getAllSites().map(function (s) { return s.domain; });

  cards.forEach(function (card) {
    card.link.href = q ? buildSearch(card.site.domain) : 'https://' + card.site.domain;
  });

  if (q) {
    btnGlobalAll.href = buildSearch('');
    btnGlobalExclude.href = buildSearch('', allDomains);
  } else {
    btnGlobalAll.href = 'https://www.google.com/';
    btnGlobalExclude.href = 'https://www.google.com/';
  }
  updateQueryHint();
}

/* ---------------- 站点卡片 ---------------- */

function makeCard(site) {
  var li = el('div', 'card');
  li.dataset.cat = site.cat;
  li.dataset.search = (site.name + ' ' + site.domain).toLowerCase();

  var main = el('a', 'card-main');
  main.target = '_blank';
  main.rel = 'noopener noreferrer';

  main.appendChild(el('span', 'card-name', site.name));
  main.appendChild(el('span', 'card-domain', site.domain));
  li.appendChild(main);

  if (site.custom) {
    var remove = el('button', 'remove', '\u00d7');
    remove.type = 'button';
    remove.title = '删除自定义站点';
    remove.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      saveCustom(loadCustom().filter(function (x) { return x.domain !== site.domain; }));
      rebuildCards();
      toast('已删除：' + site.name);
    });
    li.appendChild(remove);
  }

  return {el:li, link:main, site:site};
}

function rebuildCards() {
  cards = [];
  sitesEl.textContent = '';
  getAllSites().forEach(function (site) {
    var card = makeCard(site);
    cards.push(card);
    sitesEl.appendChild(card.el);
  });
  cardsCount.textContent = cards.length + ' 个站点 · 用得不多，默认折叠';
  updateLinks();
  applyFilters();
}

function applyFilters() {
  var term = state.filter.trim().toLowerCase();
  var visible = 0;
  cards.forEach(function (card) {
    var okCat = state.cat === 'all' || card.site.cat === state.cat;
    var okTerm = !term || card.el.dataset.search.indexOf(term) !== -1;
    card.el.hidden = !(okCat && okTerm);
    if (okCat && okTerm) visible++;
  });
  countEl.textContent = visible + ' 个站点';
  updateOpenButton();
}

function remainingCards() {
  return cards.filter(function (card) { return !card.el.hidden && !opened[card.site.domain]; });
}

function updateOpenButton() {
  var active = !!state.q;
  batchSize.hidden = !active;
  openBtn.hidden = !active;
  openStatus.hidden = !active;
  if (!active) {
    openStatus.textContent = '';
    return;
  }
  var visible = cards.filter(function (card) { return !card.el.hidden; });
  var remaining = remainingCards();
  var size = parseInt(batchSize.value, 10) || 5;
  var done = visible.length - remaining.length;
  openStatus.textContent = '已打开 ' + done + ' / ' + visible.length;
  resetOpenBtn.hidden = done === 0;
  openBtn.disabled = remaining.length === 0;
  openBtn.textContent = remaining.length === 0 ? '已全部打开' :
    (done === 0 ? '打开前 ' + Math.min(size, remaining.length) + ' 个' :
      '再打开 ' + Math.min(size, remaining.length) + ' 个');
}

function updateChips() {
  Array.prototype.forEach.call(catsEl.children, function (chip) {
    var active = chip.dataset.cat === state.cat;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function syncFromState(syncInput) {
  if (syncInput) {
    qInput.value = state.q;
    pubDateInput.value = state.date;
    dateSpanSel.value = state.span;
  }
  engineSel.value = state.engine;
  updateLinks();
  applyFilters();
  updateChips();
}

function renderCats() {
  Object.keys(CATS).forEach(function (key) {
    var chip = el('button', 'chip', CATS[key]);
    chip.type = 'button';
    chip.dataset.cat = key;
    chip.addEventListener('click', function () {
      state.cat = key;
      writeHash();
      syncFromState(false);
    });
    catsEl.appendChild(chip);
  });
}

function renderRecent() {
  var list = loadRecent();
  recentEl.textContent = '';
  recentEl.hidden = !list.length;
  if (!list.length) return;
  recentEl.appendChild(el('span', 'recent-label', '最近：'));
  list.forEach(function (keyword) {
    var chip = el('button', 'recent-chip', keyword);
    chip.type = 'button';
    chip.addEventListener('click', function () {
      qInput.value = keyword;
      if (form.requestSubmit) form.requestSubmit();
      else form.dispatchEvent(new Event('submit', {cancelable:true}));
    });
    recentEl.appendChild(chip);
  });
}

/* ---------------- 统计 ---------------- */

function setBreakdown(parts) {
  breakdownEl.textContent = '';
  parts.forEach(function (p) {
    var node = document.createElement(p.bold ? 'b' : 'span');
    node.textContent = p.bold || p.text;
    breakdownEl.appendChild(node);
  });
}

function renderDetail(groups) {
  detailBody.textContent = '';

  if (!groups || !groups.length) {
    detailCount.textContent = '';
    detailBody.appendChild(el('div', 'empty', '暂无 Target 报道。粘贴内容后会自动识别。'));
    return;
  }

  var total = 0;
  groups.forEach(function (g) { total += g.urls.length; });
  detailCount.textContent = hitLabel(total);

  groups.forEach(function (g) {
    var box = el('div', 'group');
    var head = el('div', 'group-name');
    head.appendChild(document.createTextNode(mediaLabel(g) + ' '));
    head.appendChild(el('span', 'n', '(' + hitLabel(g.urls.length) + ')'));
    box.appendChild(head);

    g.items.forEach(function (item) {
      box.appendChild(el('div', 'url', item.url));
      item.dups.forEach(function (d) {
        box.appendChild(el('div', 'dup', d));
      });
    });
    detailBody.appendChild(box);
  });
}

function paintStats(target, other, total, breakdownParts, groups) {
  statTarget.textContent = target;
  statOther.textContent = other;
  statTotal.textContent = total;
  setBreakdown(breakdownParts);
  renderDetail(groups);
  btnSave.disabled = !!archive;
  btnSave.title = archive ? '正在查看存档，退出存档后才能保存新记录' : '';
}

function liveGroupsForView() {
  if (!analysis) return [];
  return analysis.target.groups.map(function (g) {
    return {
      media: g.media,
      mediaEn: g.mediaEn,
      domain: g.domain,
      urls: g.items.map(function (i) { return i.url; }),
      items: g.items
    };
  });
}

function renderLive() {
  var a = analysis;
  if (!a) return;

  cisionMeta.textContent = '';
  cisionMeta.appendChild(document.createTextNode('识别 '));
  cisionMeta.appendChild(el('b', '', a.sources.cision.raw));
  cisionMeta.appendChild(document.createTextNode(' 条 · 去重后 '));
  cisionMeta.appendChild(el('b', '', a.sources.cision.unique));
  cisionMeta.appendChild(document.createTextNode(' 条'));

  searchMeta.textContent = '';
  searchMeta.appendChild(document.createTextNode('识别 '));
  searchMeta.appendChild(el('b', '', a.sources.search.raw));
  searchMeta.appendChild(document.createTextNode(' 条 · 去重后 '));
  searchMeta.appendChild(el('b', '', a.sources.search.unique));
  searchMeta.appendChild(document.createTextNode(' 条'));

  var parts;
  if (a.sources.cision.unique > 0 && a.sources.search.unique > 0) {
    parts = [
      {text:'原始 '}, {bold:String(a.sources.cision.raw + a.sources.search.raw)},
      {text:' 条（Cision '}, {bold:String(a.sources.cision.raw)},
      {text:' + 搜索 '}, {bold:String(a.sources.search.raw)},
      {text:'）→ 去重后 '}, {bold:String(a.total)},
      {text:' 条 · 跨来源重复 '}, {bold:String(a.crossDup)}, {text:' 条'}
    ];
  } else if (a.total > 0) {
    var only = a.sources.cision.raw > 0 ? 'Cision' : '搜索';
    parts = [
      {text:only + ' 原始 '}, {bold:String(a.sources.cision.raw + a.sources.search.raw)},
      {text:' 条 → 去重后 '}, {bold:String(a.total)}, {text:' 条'}
    ];
  } else {
    parts = [{text:'粘贴内容后自动统计'}];
  }

  paintStats(a.target.count, a.other.count, a.total, parts, liveGroupsForView());
}

function renderArchiveView() {
  var r = archive;
  if (!r) return;

  cisionMeta.textContent = '存档记录，不重新解析';
  searchMeta.textContent = '存档记录，不重新解析';

  var groups = (r.groups || []).map(function (g) {
    return {
      media: g.media,
      mediaEn: g.mediaEn,
      domain: g.domain,
      urls: g.urls,
      items: g.urls.map(function (u) { return {url:u, dups:[]}; })
    };
  });

  paintStats(
    r.stats.target,
    r.stats.other,
    r.stats.total,
    [{text:'存档于 ' + fmtDate(r.savedAt) + ' · 数字与链接均按当时结果保留'}],
    groups
  );
}

function recompute() {
  var allSites = getAllSites();
  analysis = buildAnalysis(cisionInput.value, searchInput.value, allSites);
  if (archive) return;
  renderLive();
}

var scheduleRecompute = debounce(recompute, 160);

function onPasteInput() {
  if (archive) exitArchive(true);
  scheduleRecompute();
}

/* ---------------- 存档与历史 ---------------- */

function buildReportFromAnalysis() {
  if (!analysis) return null;
  var groups = analysis.target.groups.map(function (g) {
    return {media:g.media, mediaEn:g.mediaEn, domain:g.domain, urls:g.items.map(function (i) { return i.url; })};
  });
  return {
    id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    keyword: state.q,
    pubDate: state.date,
    span: state.span,
    engine: state.engine,
    savedAt: Date.now(),
    stats: {
      target: analysis.target.count,
      other: analysis.other.count,
      total: analysis.total
    },
    crossDup: analysis.crossDup,
    mergedAway: analysis.mergedAway,
    sources: {
      cision: analysis.sources.cision.unique,
      search: analysis.sources.search.unique
    },
    groups: groups
  };
}

function saveReport() {
  if (archive) { toast('正在查看存档，退出存档后才能保存'); return; }
  recompute();
  if (!analysis || analysis.total === 0) { toast('当前没有可保存的统计结果'); return; }
  var report = buildReportFromAnalysis();
  addReport(report).then(function () {
    toast('已保存：3 个数字 + ' + report.stats.target + ' 条 Target 链接');
    return refreshHistory();
  }).catch(function (err) {
    console.error(err);
    toast('保存失败：' + (err && err.message ? err.message : '未知错误'));
  });
}

function loadReport(id) {
  var r = reports.filter(function (x) { return x.id === id; })[0];
  if (!r) { toast('记录不存在，可能已被删除'); return; }
  archive = r;
  archiveLabel.textContent = fmtDate(r.savedAt) + ' · ' + (r.keyword || '(未命名)');
  archiveBar.hidden = false;
  renderArchiveView();
  document.querySelector('.panel').scrollIntoView({behavior:'smooth', block:'start'});
  toast('已载入存档：数字与链接按保存时结果展示');
}

function exitArchive(silent) {
  archive = null;
  archiveBar.hidden = true;
  if (silent) return;
  recompute();
  toast('已退出存档，回到实时统计');
}

function makeHistRow(r) {
  var row = el('div', 'hist-row');

  var date = el('span', 'hist-date', fmtDate(r.savedAt));
  var name = el('span', 'hist-name', r.keyword || '(未命名)');
  name.title = r.keyword || '';

  var nums = el('span', 'hist-nums');
  [['Target', r.stats.target, false], ['Other', r.stats.other, false], ['Total', r.stats.total, true]]
    .forEach(function (item) {
      var box = el('span', item[2] ? 't' : '');
      box.appendChild(document.createTextNode(item[0] + ' '));
      box.appendChild(el('b', '', item[1]));
      nums.appendChild(box);
    });

  var act = el('span', 'hist-act');
  var btnOpen = el('button', 'btn-sm', '打开');
  btnOpen.type = 'button';
  btnOpen.addEventListener('click', function () { loadReport(r.id); });

  var btnExport = el('button', 'btn-sm', '导出');
  btnExport.type = 'button';
  btnExport.addEventListener('click', function () { exportReports([r], 'coverage-' + fmtDate(r.savedAt) + '.json'); });

  var btnDel = el('button', 'btn-sm del', '删除');
  btnDel.type = 'button';
  btnDel.addEventListener('click', function () {
    if (!window.confirm('删除「' + (r.keyword || '(未命名)') + '」这条记录？此操作不可撤销。')) return;
    deleteReport(r.id).then(function () {
      if (archive && archive.id === r.id) exitArchive(true);
      toast('已删除该记录');
      return refreshHistory();
    });
  });

  act.appendChild(btnOpen);
  act.appendChild(btnExport);
  act.appendChild(btnDel);

  row.appendChild(date);
  row.appendChild(name);
  row.appendChild(nums);
  row.appendChild(act);
  return row;
}

function renderHistory() {
  histList.textContent = '';
  histMoreList.textContent = '';
  histMore.hidden = true;

  if (!reports.length) {
    histList.appendChild(el('div', 'empty', '还没有保存过报告。统计完成后点「保存本次结果」。'));
    histMeta.textContent = '共 0 份';
    btnExportAll.disabled = true;
    lastSaved.textContent = '';
    return;
  }

  var head = reports.slice(0, 3);
  var rest = reports.slice(3);

  head.forEach(function (r) { histList.appendChild(makeHistRow(r)); });

  if (rest.length) {
    histMore.hidden = false;
    histMoreSummary.textContent = '查看更早的 ' + rest.length + ' 份';
    rest.forEach(function (r) { histMoreList.appendChild(makeHistRow(r)); });
    histMeta.textContent = '共 ' + reports.length + ' 份 · 显示最近 3 份';
  } else {
    histMeta.textContent = '共 ' + reports.length + ' 份';
  }

  btnExportAll.disabled = false;
  lastSaved.textContent = '最后保存：' + fmtDate(reports[0].savedAt) + ' ' + (reports[0].keyword || '');
}

function refreshHistory() {
  return listReports().then(function (rows) {
    reports = rows;
    renderHistory();
  }).catch(function (err) {
    console.error(err);
    toast('读取历史失败：' + (err && err.message ? err.message : '未知错误'));
  });
}

function download(filename, text) {
  var blob = new Blob([text], {type:'application/json;charset=utf-8'});
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
}

function exportReports(list, filename) {
  if (!list.length) { toast('没有可导出的记录'); return; }
  var payload = {
    app: 'coverage_reports',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    count: list.length,
    reports: list
  };
  download(filename, JSON.stringify(payload, null, 2));
  toast('已导出 ' + list.length + ' 份报告');
}

/* ---------------- 事件绑定 ---------------- */

cisionInput.addEventListener('input', onPasteInput);
searchInput.addEventListener('input', onPasteInput);

btnSave.addEventListener('click', saveReport);
archiveExit.addEventListener('click', function () { exitArchive(false); });

btnCopyReport.addEventListener('click', function () {
  var view = archive || currentLiveView();
  if (!view || !view.stats.total) { toast('当前没有可复制的统计结果'); return; }
  copyText(formatReportText(view), '已复制完整统计报告');
});

btnCopyTarget.addEventListener('click', function () {
  var urls = [];
  var view = archive || currentLiveView();
  if (view && view.groups) {
    view.groups.forEach(function (g) { urls = urls.concat(g.urls); });
  }
  if (!urls.length) { toast('当前没有 Target 网址'); return; }
  copyText(urls.join('\n'), '已复制 ' + urls.length + ' 条 Target 网址');
});

function currentLiveView() {
  if (!analysis) return null;
  return {
    keyword: state.q,
    pubDate: state.date,
    span: state.span,
    stats: {
      target: analysis.target.count,
      other: analysis.other.count,
      total: analysis.total
    },
    groups: analysis.target.groups.map(function (g) {
      return {media:g.media, mediaEn:g.mediaEn, domain:g.domain, urls:g.items.map(function (i) { return i.url; })};
    })
  };
}

btnExportAll.addEventListener('click', function () {
  exportReports(reports, 'coverage-reports-' + fmtDate(Date.now()) + '.json');
});

btnTarget.addEventListener('click', function () {
  cardsPanel.open = true;
  cardsPanel.scrollIntoView({behavior:'smooth', block:'start'});
  if (!state.q) toast('已展开站点列表；先填关键词并点「查询」才会带上检索条件');
});

form.addEventListener('submit', function (e) {
  e.preventDefault();
  var keyword = normalizeKeyword(qInput.value);
  if (!keyword) { clearBtn.click(); return; }
  state.q = keyword;
  state.date = pubDateInput.value;
  state.span = dateSpanSel.value;
  addRecent(keyword);
  writeHash();
  syncFromState(true);
  renderRecent();
  qInput.blur();
});

function clearSearch() {
  state.q = '';
  writeHash();
  syncFromState(true);
  qInput.focus();
}

clearBtn.addEventListener('click', clearSearch);

[engineSel, pubDateInput, dateSpanSel].forEach(function (node) {
  node.addEventListener('change', function () {
    var typed = normalizeKeyword(qInput.value);
    if (typed !== state.q) {
      state.q = typed;
      if (typed) addRecent(typed);
    }
    state.engine = engineSel.value;
    state.date = pubDateInput.value;
    state.span = dateSpanSel.value;
    writeHash();
    syncFromState(false);
    renderRecent();
  });
});

filterInput.addEventListener('input', function () {
  state.filter = filterInput.value;
  applyFilters();
});

copyBtn.addEventListener('click', function () {
  var urls = [];
  cards.forEach(function (card) { if (!card.el.hidden) urls.push(card.link.href); });
  if (!urls.length) { toast('当前没有可复制的链接'); return; }
  copyText(urls.join('\n'), '已复制 ' + urls.length + ' 条链接');
});

batchSize.addEventListener('change', updateOpenButton);

resetOpenBtn.addEventListener('click', function () {
  opened = Object.create(null);
  updateOpenButton();
  toast('已重置，可重新请求打开');
});

openBtn.addEventListener('click', function () {
  var size = parseInt(batchSize.value, 10) || 5;
  var batch = remainingCards().slice(0, size);
  if (!batch.length) { toast('已全部打开'); return; }
  if (size >= 20 && !window.confirm('一次打开 20 个页面可能较慢，也可能被浏览器拦截。继续？')) return;
  batch.forEach(function (card) {
    var a = document.createElement('a');
    a.href = card.link.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    opened[card.site.domain] = true;
  });
  updateOpenButton();
  toast('已请求打开 ' + batch.length + ' 个；若浏览器拦截，请允许本页弹窗或用「复制全部链接」');
});

addToggle.addEventListener('click', function () {
  addForm.hidden = !addForm.hidden;
  if (!addForm.hidden) addName.focus();
});

addCancel.addEventListener('click', function () { addForm.hidden = true; });

addForm.addEventListener('submit', function (e) {
  e.preventDefault();
  var name = addName.value.trim();
  var domain = addDomain.value.trim().replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '').toLowerCase();
  if (!name || !/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(domain)) {
    toast('请填写名称和有效域名');
    return;
  }
  var exists = getAllSites().some(function (s) { return s.domain === domain; });
  if (exists) { toast('该站点已存在'); return; }
  var list = loadCustom();
  list.push({name:name, domain:domain});
  saveCustom(list);
  addName.value = '';
  addDomain.value = '';
  addForm.hidden = true;
  rebuildCards();
  toast('已添加：' + name);
});

document.addEventListener('keydown', function (e) {
  var tag = document.activeElement ? document.activeElement.tagName : '';
  var typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
  if (e.key === '/' && !typing) {
    e.preventDefault();
    qInput.focus();
    qInput.select();
  }
  if (e.key === 'Escape') {
    if (document.activeElement === filterInput) {
      filterInput.value = '';
      state.filter = '';
      applyFilters();
    } else if (state.q && !typing) {
      clearSearch();
    }
  }
});

window.addEventListener('hashchange', function () {
  readHash();
  syncFromState(true);
});

/* ---------------- 初始化 ---------------- */

readHash();
renderCats();
renderRecent();
rebuildCards();
syncFromState(true);
recompute();
refreshHistory();
if (!state.q) qInput.focus();
