import { formatGoogleDate, daysSinceEpoch } from './dates.js';

export function withSite(q, site) {
  return (site ? 'site:' + site + ' ' : '') + q;
}

function excludeClause(excludeSites) {
  if (!excludeSites || !excludeSites.length) return '';
  return ' ' + excludeSites.map(function (d) { return '-site:' + d; }).join(' ');
}

export const ENGINE = {
  google: {
    label:'Google',
    supportsRange:true,
    supportsExclude:true,
    build:function (q, site, range, excludeSites) {
      var query = q + excludeClause(excludeSites);
      var url = 'https://www.google.com/search?filter=0&as_sitesearch=' + encodeURIComponent(site || '') + '&as_q=' + encodeURIComponent(query);
      if (range) {
        url += '&tbs=' + encodeURIComponent('cdr:1,cd_min:' + formatGoogleDate(range.start) + ',cd_max:' + formatGoogleDate(range.end));
      }
      return url;
    }
  },
  bing: {
    label:'必应',
    supportsRange:true,
    supportsExclude:true,
    build:function (q, site, range, excludeSites) {
      var query = withSite(q, site) + excludeClause(excludeSites);
      var url = 'https://cn.bing.com/search?q=' + encodeURIComponent(query);
      if (range) {
        url += '&filters=' + encodeURIComponent('ex1:"ez5_' + daysSinceEpoch(range.start) + '_' + daysSinceEpoch(range.end) + '"');
      }
      return url;
    }
  },
  baidu: {
    label:'百度',
    supportsRange:false,
    supportsExclude:true,
    build:function (q, site, range, excludeSites) {
      var query = withSite(q, site) + excludeClause(excludeSites);
      return 'https://www.baidu.com/s?wd=' + encodeURIComponent(query);
    }
  },
  sogou: {
    label:'搜狗',
    supportsRange:false,
    supportsExclude:false,
    build:function (q, site, range, excludeSites) {
      return 'https://www.sogou.com/web?query=' + encodeURIComponent(withSite(q, site));
    }
  }
};

export function buildSearch(engineKey, q, site, range, excludeSites) {
  var engine = ENGINE[engineKey] || ENGINE.google;
  return engine.build(q, site, range, excludeSites);
}
