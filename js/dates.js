export function getDateRange(dateStr, spanDays) {
  var days = parseInt(spanDays, 10) || 0;
  if (!dateStr || days <= 0) return null;
  var parts = dateStr.split('-');
  if (parts.length !== 3) return null;
  var start = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
  if (isNaN(start.getTime())) return null;
  var end = new Date(start.getTime() + days * 86400000);
  return {start: start, end: end};
}

export function formatGoogleDate(d) {
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '/' + d.getUTCFullYear();
}

export function daysSinceEpoch(d) {
  return Math.floor(d.getTime() / 86400000);
}
