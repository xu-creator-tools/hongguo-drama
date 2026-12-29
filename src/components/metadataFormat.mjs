/**
 * 剧集与分集元数据格式化纯函数工具。
 */

export function formatTotalDuration(seconds) {
  if (seconds === null || seconds === undefined || seconds === '' || typeof seconds === 'boolean') return '';
  const total = Math.floor(Number(seconds));
  if (!Number.isFinite(total) || total <= 0) return '';
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    if (minutes === 0 && secs === 0) return `${hours}小时`;
    if (secs === 0) return `${hours}小时${minutes}分`;
    return `${hours}小时${minutes}分${secs}秒`;
  }
  if (minutes > 0) {
    return secs > 0 ? `${minutes}分${secs}秒` : `${minutes}分`;
  }
  return `${secs}秒`;
}

export function formatPublishTime(timestamp) {
  if (timestamp === null || timestamp === undefined || timestamp === '' || typeof timestamp === 'boolean') return '';
  let ms;
  if (typeof timestamp === 'number' || /^\d+$/.test(String(timestamp).trim())) {
    const raw = Number(timestamp);
    if (!Number.isFinite(raw) || raw <= 0) return '';
    ms = raw < 1e12 ? raw * 1000 : raw;
  } else {
    ms = Date.parse(String(timestamp));
  }
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatOrientationLabel(vertical) {
  if (vertical === false) return '横屏';
  if (vertical === true) return '竖屏';
  return '';
}

export function formatMetricCount(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return '';
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return '';
  const whole = Math.floor(num);
  if (whole >= 1e8) return `${(whole / 1e8).toFixed(1).replace(/\.0$/, '')}亿`;
  if (whole >= 1e4) return `${(whole / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
  return String(whole);
}

export function formatCelebrityRole(celebrity) {
  if (!celebrity || typeof celebrity !== 'object') return '';
  const nickname = String(celebrity.nickname ?? celebrity.name ?? '').trim();
  if (!nickname) return '';
  const role = String(celebrity.role_name ?? celebrity.role ?? '').trim();
  if (role) return `${nickname} (饰 ${role})`;
  const sub = String(celebrity.sub_title ?? '').trim();
  if (sub) return `${nickname} (${sub})`;
  return nickname;
}

export function formatCelebritiesText(celebrities) {
  if (!Array.isArray(celebrities) || !celebrities.length) return '';
  return celebrities.map(formatCelebrityRole).filter(Boolean).join('、');
}

export function safeBadgeColor(color) {
  if (typeof color !== 'string') return '';
  const trimmed = color.trim();
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) return trimmed;
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/.test(trimmed)) return trimmed;
  return '';
}

export function mergeSeriesMetadata(...sources) {
  const merged = {};
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    for (const [key, value] of Object.entries(src)) {
      if (value === undefined || value === null) continue;
      if (typeof value === 'string') {
        if (value.trim() || merged[key] === undefined) merged[key] = value;
        continue;
      }
      if (Array.isArray(value)) {
        if (value.length > 0 || merged[key] === undefined) merged[key] = value;
        continue;
      }
      if (key === 'vertical') {
        if (typeof value === 'boolean') merged.vertical = value;
        continue;
      }
      if (key === 'tag_info') {
        if (value && typeof value === 'object' && value.text) merged.tag_info = value;
        continue;
      }
      if (typeof value === 'number') {
        if (Number.isFinite(value) && (value > 0 || merged[key] === undefined)) {
          merged[key] = value;
        }
        continue;
      }
      merged[key] = value;
    }
  }
  return merged;
}

export function pickDownloadSeriesMeta(detail) {
  if (!detail || typeof detail !== 'object') return undefined;
  const keys = [
    'tags', 'category', 'copyright', 'producer', 'studio', 'celebrities',
    'total', 'episode_count', 'play_count', 'favorite_count', 'duration',
    'published_at', 'create_time', 'record_number', 'description', 'cover',
  ];
  const out = {};
  for (const key of keys) {
    const value = detail[key];
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && !value.trim()) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}
