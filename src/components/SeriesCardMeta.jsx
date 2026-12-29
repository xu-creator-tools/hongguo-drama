import React from 'react';
import { t, translateMetric, useLanguage } from '../i18n';
import {
  formatMetricCount,
  formatOrientationLabel,
  formatPublishTime,
  safeBadgeColor,
} from './metadataFormat.mjs';

/**
 * 列表/卡片通用元数据分层展示组件：
 * - 第 1 层：制作公司（红字，若有）
 * - 第 2 层：上线 YYYY-MM-DD HH:mm（紫字，若有）
 * - 第 3 层：40集 | 964播放 | 180收藏（可选附加评分/热度，有哪个显示哪个，| 分隔）
 * - 第 4 层：横屏/竖屏 | 题材 | 运营角标
 */
export default function SeriesCardMeta({
  item,
  className = '',
  ratingText = '',
  heatText = '',
  showPublishTime = true,
  showTags = true,
  showBadges = true,
  maxTags = 2,
}) {
  useLanguage();
  if (!item || typeof item !== 'object') return null;

  const copyright = typeof item.copyright === 'string' ? item.copyright.trim() : '';
  const publishText = showPublishTime ? formatPublishTime(item.published_at || item.create_time) : '';

  const totalEpisodes = Number(item.episode_count || item.total) || 0;
  const episodeText = totalEpisodes > 0 ? t(`${totalEpisodes}集`) : '';
  const playText = formatMetricCount(item.play_count);
  const favText = formatMetricCount(item.favorite_count);

  const statsItems = [];
  if (episodeText) statsItems.push({ key: 'ep', text: episodeText });
  if (playText) statsItems.push({ key: 'play', text: `${playText}${t('播放')}` });
  if (favText) statsItems.push({ key: 'fav', text: `${favText}${t('收藏')}` });

  const orientation = showBadges ? formatOrientationLabel(item.vertical) : '';
  const tags = showTags && Array.isArray(item.tags)
    ? item.tags.filter((tag) => typeof tag === 'string' && tag.trim()).slice(0, maxTags)
    : [];
  const tagInfo = showBadges && item.tag_info && typeof item.tag_info === 'object' && item.tag_info.text
    ? item.tag_info
    : null;
  const tagBg = tagInfo ? safeBadgeColor(tagInfo.bg_color) : '';

  const hasBottomRow = Boolean(orientation || tags.length || tagInfo);
  const hasStatsRow = Boolean(ratingText || heatText || statsItems.length);

  if (!copyright && !publishText && !hasStatsRow && !hasBottomRow) {
    return null;
  }

  return (
    <div className={`series-card-meta ${className}`.trim()}>
      {copyright && (
        <div className="series-card-copyright" title={copyright}>
          {copyright}
        </div>
      )}

      {publishText && (
        <div className="series-card-published">
          {t('上线')} {publishText}
        </div>
      )}

      {hasStatsRow && (
        <div className="series-card-stats">
          {ratingText && (
            <span className="badge-rating" title={t('评分')}>
              ★ {translateMetric(ratingText)}
            </span>
          )}
          {heatText && (
            <span className="badge-heat" title={t('热度')}>
              {translateMetric(heatText)}
            </span>
          )}
          {statsItems.map((entry, idx) => (
            <React.Fragment key={entry.key}>
              {(idx > 0 || ratingText || heatText) && (
                <span className="series-meta-divider" aria-hidden="true">|</span>
              )}
              <span className="series-card-stat-item">{entry.text}</span>
            </React.Fragment>
          ))}
        </div>
      )}

      {hasBottomRow && (
        <div className="series-card-footer-meta">
          {orientation && (
            <span
              className={`series-card-orient ${item.vertical === false ? 'is-landscape' : 'is-portrait'}`}
            >
              {t(orientation)}
            </span>
          )}
          {tags.length > 0 && (
            <>
              {orientation && <span className="series-meta-divider" aria-hidden="true">|</span>}
              <span className="series-card-genres">
                {tags.map((tag) => translateMetric(tag)).join(' / ')}
              </span>
            </>
          )}
          {tagInfo && (
            <>
              {(orientation || tags.length > 0) && (
                <span className="series-meta-divider" aria-hidden="true">|</span>
              )}
              <span
                className="series-card-tag-badge"
                style={tagBg ? { backgroundColor: tagBg, color: '#fff', borderColor: 'transparent' } : undefined}
              >
                {tagInfo.text}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
