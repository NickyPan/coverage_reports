import { IGNORED_HOSTS } from './config.js';

export function normalizeKeyword(value) {
  return String(value || '').replace(/[，,]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractUrls(text) {
  return String(text || '').match(/https?:\/\/[^\s<>"'()[\]]+/gi) || [];
}

function isIgnoredHost(host) {
  if (typeof location !== 'undefined' && location.hostname) {
    var self = location.hostname.toLowerCase().replace(/^www\./, '');
    if (self && (host === self || host.endsWith('.' + self))) return true;
  }
  return IGNORED_HOSTS.indexOf(host) !== -1;
}

var MOBILE_PREFIX = /^(m|wap|3g|mobile)\./;

export function canonicalizeUrl(rawUrl) {
  try {
    var u = new URL(rawUrl.replace(/[),.;'"\]>。，、；）】]+$/, ''));
    var host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (isIgnoredHost(host)) return null;

    var keepParams = new URLSearchParams();
    u.searchParams.forEach(function (val, key) {
      if (!/^(utm_|spm|from|source|ref|fbclid|gclid|igshid)/i.test(key)) {
        keepParams.set(key, val);
      }
    });
    var qs = keepParams.toString();
    var path = u.pathname.replace(/\/+$/, '').replace(/\/amp$/, '');
    var keyHost = host.replace(MOBILE_PREFIX, '');

    return {
      key: keyHost + path + (qs ? '?' + qs : ''),
      cleanUrl: u.origin + u.pathname + (qs ? '?' + qs : ''),
      host: host
    };
  } catch (e) {
    return null;
  }
}

export function createSiteMatcher(allSites) {
  var sorted = allSites.slice().sort(function (a, b) { return b.domain.length - a.domain.length; });
  var normalized = sorted.map(function (s) {
    return {site:s, domain:s.domain.toLowerCase().replace(/^www\./, '')};
  });
  return function (host) {
    for (var i = 0; i < normalized.length; i++) {
      var d = normalized[i].domain;
      if (host === d || host.endsWith('.' + d)) return normalized[i].site;
    }
    return null;
  };
}

export function matchTargetSite(host, allSites) {
  return createSiteMatcher(allSites)(host);
}

