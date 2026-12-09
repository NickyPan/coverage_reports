import { extractUrls, canonicalizeUrl, createSiteMatcher } from './urls.js';
import { SITES } from './config.js';

var EN_BY_NAME = {};
var EN_BY_DOMAIN = {};
SITES.forEach(function (s) {
  if (s.nameEn) {
    EN_BY_NAME[s.name] = s.nameEn;
    EN_BY_DOMAIN[s.domain.toLowerCase()] = s.nameEn;
  }
});

export function mediaLabel(group) {
  if (!group) return '';
  if (group.mediaEn) return group.mediaEn;
  var d = group.domain ? String(group.domain).toLowerCase() : '';
  if (d && EN_BY_DOMAIN[d]) return EN_BY_DOMAIN[d];
  if (group.media && EN_BY_NAME[group.media]) return EN_BY_NAME[group.media];
  return group.media || '';
}

export function hitWord(n) {
  return n === 1 ? 'hit' : 'hits';
}

export function hitLabel(n) {
  return n + ' ' + hitWord(n);
}

function ingest(list, keySet, merged) {
  list.forEach(function (raw) {
    var norm = canonicalizeUrl(raw);
    if (!norm) return;
    keySet.add(norm.key);
    var hit = merged.get(norm.key);
    if (hit) {
      if (norm.cleanUrl !== hit.cleanUrl && hit.dups.indexOf(norm.cleanUrl) === -1) {
        hit.dups.push(norm.cleanUrl);
      }
      return;
    }
    merged.set(norm.key, {cleanUrl:norm.cleanUrl, host:norm.host, dups:[]});
  });
}

export function buildAnalysis(cisionText, searchText, allSites) {
  var matcher = createSiteMatcher(allSites);
  var cisionRaw = extractUrls(cisionText);
  var searchRaw = extractUrls(searchText);

  var merged = new Map();
  var cisionKeys = new Set();
  var searchKeys = new Set();

  ingest(cisionRaw, cisionKeys, merged);
  ingest(searchRaw, searchKeys, merged);

  var crossDup = 0;
  cisionKeys.forEach(function (k) { if (searchKeys.has(k)) crossDup++; });

  var groups = new Map();
  var otherUrls = [];

  merged.forEach(function (v) {
    var site = matcher(v.host);
    if (site) {
      var g = groups.get(site.domain);
      if (!g) {
        g = {media:site.name, mediaEn:site.nameEn || site.name, domain:site.domain, items:[]};
        groups.set(site.domain, g);
      }
      g.items.push({url:v.cleanUrl, dups:v.dups});
    } else {
      otherUrls.push(v.cleanUrl);
    }
  });

  var ordered = [];
  allSites.forEach(function (site) {
    var g = groups.get(site.domain);
    if (g && g.items.length) ordered.push(g);
  });

  var targetCount = 0;
  ordered.forEach(function (g) { targetCount += g.items.length; });

  var otherCount = otherUrls.length;
  var total = merged.size;
  var mergedAway = (cisionRaw.length + searchRaw.length) - total;

  return {
    sources: {
      cision: {raw:cisionRaw.length, unique:cisionKeys.size},
      search: {raw:searchRaw.length, unique:searchKeys.size}
    },
    crossDup: crossDup,
    mergedAway: mergedAway,
    target: {count:targetCount, groups:ordered},
    other: {count:otherCount, urls:otherUrls},
    total: total
  };
}

export function flatTargetUrls(analysis) {
  var out = [];
  analysis.target.groups.forEach(function (g) {
    g.items.forEach(function (it) { out.push(it.url); });
  });
  return out;
}

export function formatReportText(report) {
  var lines = [
    '=== Coverage Report 汇总 ===',
    '关键词: ' + (report.keyword || '未填写') +
      (report.pubDate ? ' | 上线日期: ' + report.pubDate + ' (' + report.span + '天内)' : ''),
    'Total Mentions: ' + report.stats.total,
    'Target Media Mentions: ' + report.stats.target,
    'Other Media Mentions: ' + report.stats.other,
    '',
    '--- Target Media 报道明细与网址 ---'
  ];

  if (!report.groups || !report.groups.length) {
    lines.push('（无）');
  } else {
    report.groups.forEach(function (g) {
      lines.push('· ' + mediaLabel(g) + ' (' + hitLabel(g.urls.length) + '):');
      g.urls.forEach(function (u) { lines.push('- ' + u); });
    });
  }
  return lines.join('\n');
}
