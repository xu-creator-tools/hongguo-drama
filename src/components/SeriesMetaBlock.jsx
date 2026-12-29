import React from 'react';
import { t, useLanguage } from '../i18n';
import {
  formatTotalDuration,
  formatPublishTime,
  formatOrientationLabel,
  formatMetricCount,
  safeBadgeColor,
} from './metadataFormat.mjs';

export default function SeriesMetaBlock({
  detail,
  onSearchTerm,
  onFeedback,
  className = '',
}) {
  useLanguage();
  if (!detail || typeof detail !== 'object') return null;

  const copyright = typeof detail.copyright === 'string' ? detail.copyright.trim() : '';
  const celebrities = Array.isArray(detail.celebrities)
    ? detail.celebrities.filter((c) => c && String(c.nickname || '').trim())
    : [];
  const orientation = formatOrientationLabel(detail.vertical);
  const tagInfo = detail.tag_info && typeof detail.tag_info === 'object' && detail.tag_info.text
    ? detail.tag_info
    : null;
  const tagBg = tagInfo ? safeBadgeColor(tagInfo.bg_color) : '';

  const tags = Array.isArray(detail.tags) ? detail.tags.filter((item) => typeof item === 'string' && item.trim()) : [];
  const totalEpisodes = Number(detail.total || detail.episode_count) || 0;
  const playText = formatMetricCount(detail.play_count);
  const favText = formatMetricCount(detail.favorite_count);
  const durationText = formatTotalDuration(detail.duration);
  const publishText = formatPublishTime(detail.published_at || detail.create_time);
  const recordNumber = typeof detail.record_number === 'string' ? detail.record_number.trim() : '';

  const summaryItems = [];
  if (tags.length) summaryItems.push({ key: 'tags', text: tags.slice(0, 3).join(' / ') });
  if (totalEpisodes > 0) summaryItems.push({ key: 'episodes', text: t(`${totalEpisodes} 集`) });
  if (playText) summaryItems.push({ key: 'play', text: `${playText} ${t('播放')}` });
  if (favText) summaryItems.push({ key: 'fav', text: `${favText} ${t('收藏')}` });
  if (durationText) summaryItems.push({ key: 'duration', text: `${t('总时长')}: ${durationText}` });
  if (publishText) summaryItems.push({ key: 'published', text: `${t('上线时间')}: ${publishText}`, highlight: 'published' });
  if (recordNumber) summaryItems.push({ key: 'record', text: `${t('备案号')}: ${recordNumber}` });

  const hasRow1 = Boolean(copyright || celebrities.length);
  const hasBadges = Boolean(orientation || tagInfo);
  if (!hasRow1 && !summaryItems.length && !hasBadges) {
    return null;
  }

  const triggerTermAction = async (term, label) => {
    const clean = String(term || '').trim();
    if (!clean) return;
    if (typeof onSearchTerm === 'function') {
      onSearchTerm(clean);
      return;
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      const evt = new CustomEvent('hongguo-search-term', { detail: { term: clean }, cancelable: true });
      window.dispatchEvent(evt);
      if (evt.defaultPrevented) return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(clean);
        onFeedback?.(t(`已复制${label}：${clean}`), 'success');
        return;
      }
    } catch (_) {}
    onFeedback?.(`${label}：${clean}`, 'success');
  };

  return (
    <div className={`series-meta-block ${className}`.trim()}>
      {hasRow1 && (
        <div className="series-meta-credits-row">
          {copyright && (
            <span className="series-meta-credit-group">
              <span className="series-meta-label">{t('作者/制作公司')}: </span>
              <button
                type="button"
                className="series-meta-copyright"
                onClick={() => triggerTermAction(copyright, t('制作方'))}
                title={t(`点击搜索「${copyright}」`)}
              >
                {copyright}
              </button>
            </span>
          )}
          {copyright && celebrities.length > 0 && (
            <span className="series-meta-divider" aria-hidden="true">|</span>
          )}
          {celebrities.length > 0 && (
            <span className="series-meta-credit-group series-meta-cast">
              <span className="series-meta-label">{t('演员')}: </span>
              <span className="series-meta-cast-list">
                {celebrities.map((actor, idx) => {
                  const name = String(actor.nickname || '').trim();
                  const role = String(actor.role_name || '').trim();
                  const sub = String(actor.sub_title || '').trim();
                  const suffix = role ? ` (饰 ${role})` : sub ? ` (${sub})` : '';
                  return (
                    <React.Fragment key={`${actor.celebrity_id || name}:${idx}`}>
                      {idx > 0 && <span className="series-meta-cast-sep"> / </span>}
                      <span className="series-meta-actor-item">
                        <button
                          type="button"
                          className="series-meta-actor-btn"
                          onClick={() => triggerTermAction(name, t('演员'))}
                          title={t(`点击搜索演员「${name}」`)}
                        >
                          {name}
                        </button>
                        {suffix && <span className="series-meta-actor-role">{suffix}</span>}
                      </span>
                    </React.Fragment>
                  );
                })}
              </span>
            </span>
          )}
        </div>
      )}

      {summaryItems.length > 0 && (
        <div className="series-meta-summary">
          {summaryItems.map((item, idx) => (
            <React.Fragment key={item.key}>
              {idx > 0 && <span className="series-meta-divider" aria-hidden="true">|</span>}
              <span className={`series-meta-summary-item ${item.highlight === 'published' ? 'is-published' : ''}`.trim()}>
                {item.text}
              </span>
            </React.Fragment>
          ))}
        </div>
      )}

      {hasBadges && (
        <div className="series-meta-badges-row">
          {orientation && (
            <span className={`series-meta-orient ${detail.vertical === false ? 'is-landscape' : 'is-portrait'}`}>
              {t(orientation)}
            </span>
          )}
          {tagInfo && (
            <span
              className="series-meta-tag-badge"
              style={tagBg ? { backgroundColor: tagBg, color: '#fff', borderColor: 'transparent' } : undefined}
            >
              {tagInfo.text}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
