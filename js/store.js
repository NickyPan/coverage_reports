import { SITES, RECENT_KEY, CUSTOM_KEY } from './config.js';

function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key) || '[]') || []; }
  catch (e) { return []; }
}

function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
}

export function loadRecent() {
  var list = readStore(RECENT_KEY);
  return Array.isArray(list) ? list.filter(function (x) { return typeof x === 'string'; }) : [];
}

export function addRecent(keyword) {
  var list = loadRecent().filter(function (x) { return x !== keyword; });
  list.unshift(keyword);
  list = list.slice(0, 8);
  writeStore(RECENT_KEY, list);
  return list;
}

export function loadCustom() {
  var list = readStore(CUSTOM_KEY);
  return Array.isArray(list) ? list.filter(function (x) { return x && x.name && x.domain; }) : [];
}

export function saveCustom(list) {
  writeStore(CUSTOM_KEY, list);
}

export function getAllSites() {
  var all = SITES.map(function (s) {
    return {name:s.name, nameEn:s.nameEn, domain:s.domain, cat:s.cat, custom:false};
  });
  loadCustom().forEach(function (s) {
    all.push({name:s.name, domain:s.domain, cat:'custom', custom:true});
  });
  return all;
}
