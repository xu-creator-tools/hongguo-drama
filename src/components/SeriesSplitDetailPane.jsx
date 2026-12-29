import React, { useEffect, useMemo, useRef, useState } from 'react';
import { t, useLanguage, getLanguage } from '../i18n';
import useMediaSources from './useMediaSources';
import { mediaSourceLabel } from './mediaSourcesModel.mjs';
import { DOWNLOAD_QUALITY_OPTIONS, downloadQualityLabel } from './qualityModel.mjs';
import { Film, RefreshCw, Download, Play, Pause, Check, CheckSquare, Square, Folder, X } from './icons';
import { isSubmitKey } from './episodeRange';
import SeriesQuickActions from './SeriesQuickActions';
import SeriesMetaBlock from './SeriesMetaBlock';
import SeasonSwitcher from './SeasonSwitcher';
import { formatMetricCount, mergeSeriesMetadata, pickDownloadSeriesMeta } from './metadataFormat.mjs';
import './SeriesSplitDetailPane.css';

function formatScheduleText(detail) {
  if (!detail) return '';
  if (detail.schedule_text) return detail.schedule_text;
  if (detail.note) return detail.note;
  const ts = Number(detail.schedule_publish_time || detail.publishAt) || 0;
  if (ts > 0) {
    const date = new Date(ts < 1e12 ? ts * 1000 : ts);
    if (!Number.isNaN(date.getTime())) {
      return t('预计上线：{0}', [date.toLocaleDateString(getLanguage())]);
    }
  }
  return '';
}

function buildPublicPatch(pub) {
  if (!pub?.success) return null;
  const patch = {
    ...(pub.favorite_count != null ? { favorite_count: pub.favorite_count } : {}),
    ...(pub.published_at ? { published_at: pub.published_at } : {}),
    ...(pub.record_number ? { record_number: pub.record_number } : {}),
    ...(Array.isArray(pub.celebrities) && pub.celebrities.length ? { celebrities: pub.celebrities } : {}),
    ...(pub.like_count != null ? { like_count: pub.like_count } : {}),
    ...(pub.rating != null ? { rating: pub.rating } : {}),
    ...(pub.copyright ? { copyright: pub.copyright } : {}),
    ...(pub.duration ? { duration: pub.duration } : {}),
    ...(pub.play_count != null ? { play_count: pub.play_count } : {}),
    ...(pub.tag_info ? { tag_info: pub.tag_info } : {}),
    ...(typeof pub.vertical === 'boolean' ? { vertical: pub.vertical } : {}),
    ...(pub.description ? { description: pub.description } : {}),
  };
  return Object.keys(patch).length ? patch : null;
}

function needsPublicDetails(item) {
  if (!item || typeof item !== 'object') return false;
  const desc = [item.description, item.intro, item.series_intro].find((v) => typeof v === 'string' && v.trim());
  const hasCelebrities = Array.isArray(item.celebrities) && item.celebrities.length > 0;
  return !desc
    || !(item.published_at || item.create_time)
    || item.favorite_count == null
    || !item.record_number
    || !hasCelebrities;
}

export default function SeriesSplitDetailPane({
  series = null,
  active = true,
  onNavigate,
  onSearchTerm,
  onToast,
  onDownloaded,
  enableQuality = false,
  downloadQuality = 'auto',
  onDownloadQualityChange,
  qualityLoading = false,
  enableTextExport = false,
  exportKinds = { danmaku: false, comments: false, reviews: false },
  onExportKindsChange,
  exportProgress = null,
  exportNote = '',
  exportSettingsNote = '',
  onTogglePauseExport,
  onCancelExport,
  onCloseExportProgress,
  onOpenExportFolder,
  onDanmakuOnlyDownload,
  onBatchDownload,
  enableSeasonSwitcher = false,
  onSelectSeason,
  switchingSeasonId = '',
  emptyTitle = '从左侧选择一部短剧',
  emptyHint = '点击任意短剧即可在此查看完整资料、立即播放或批量选集下载。',
}) {
  useLanguage();
  const { sources: mediaSources } = useMediaSources();
  const [detail, setDetail] = useState(null);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(() => new Set());
  const [startEp, setStartEp] = useState('');
  const [endEp, setEndEp] = useState('');
  const [rangeError, setRangeError] = useState('');
  const [showEpisodeSocial, setShowEpisodeSocial] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [playingVid, setPlayingVid] = useState(null);
  const [actionNotice, setActionNotice] = useState('');
  const [actionNoticeType, setActionNoticeType] = useState('info');
  const requestIdRef = useRef(0);
  const scrollRef = useRef(null);

  const seriesKey = series?.series_id ? `${series.source || ''}:${series.series_id}` : '';

  useEffect(() => {
    if (!series?.series_id) {
      requestIdRef.current++;
      setDetail(null);
      setEpisodesLoading(false);
      setLoadError('');
      setSelectedIdx(new Set());
      setStartEp('');
      setEndEp('');
      setRangeError('');
      setActionNotice('');
      return;
    }

    const request = ++requestIdRef.current;
    const seriesId = String(series.series_id);
    const fallbackCover = series.cover || '';
    const fallbackTitle = series.series_title || series.title || `剧集 ${seriesId}`;
    const fallbackDescription = [series.description, series.intro, series.series_intro]
      .find((v) => typeof v === 'string' && v.trim())?.trim() || '';
    const isMarkedUpcoming = series.upcoming === true || series.online === false;
    const preResolvedEpisodes = Array.isArray(series.episodes) && series.episodes.length > 0 ? series.episodes : null;

    // 立即展示已有卡片信息，切换丝滑无闪烁
    setDetail(mergeSeriesMetadata(series, {
      series_id: seriesId,
      series_title: fallbackTitle,
      cover: fallbackCover,
      description: fallbackDescription,
      total: Number(series.total || series.episode_count) || (preResolvedEpisodes ? preResolvedEpisodes.length : 0),
      completedCount: preResolvedEpisodes ? preResolvedEpisodes.filter((e) => e.status === 'completed').length : 0,
      episodes: preResolvedEpisodes || [],
      upcoming: isMarkedUpcoming,
      schedule_text: series.schedule_text || series.note || '',
      schedule_publish_time: series.schedule_publish_time || series.publishAt || 0,
    }));
    setEpisodesLoading(!isMarkedUpcoming);
    setLoadError('');
    setSelectedIdx(preResolvedEpisodes
      ? new Set(preResolvedEpisodes.filter((e) => !e.locked && !e.account_locked && e.status !== 'completed').map((e) => e.vid_index))
      : new Set());
    setStartEp('');
    setEndEp('');
    setRangeError('');
    setActionNotice('');
    setPlayingVid(null);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;

    (async () => {
      const isHongguoSeries = /^\d{6,30}$/.test(seriesId) && (!series.source || series.source === 'hongguo');
      const publicPromise = isHongguoSeries
        && needsPublicDetails(series)
        && typeof window.electronAPI?.getPublicDetails === 'function'
        ? window.electronAPI.getPublicDetails(seriesId).catch(() => null)
        : null;

      const applyPublic = (pub) => {
        if (request !== requestIdRef.current) return;
        const patch = buildPublicPatch(pub);
        if (!patch) return;
        setDetail((prev) => (prev && String(prev.series_id) === seriesId ? mergeSeriesMetadata(prev, patch) : prev));
      };

      if (publicPromise) {
        publicPromise.then(applyPublic);
      }

      if (isMarkedUpcoming) {
        if (request === requestIdRef.current) setEpisodesLoading(false);
        return;
      }

      try {
        const resolvePromise = preResolvedEpisodes
          ? Promise.resolve({ success: true, data: series })
          : window.electronAPI.searchResolve(seriesId, { contentType: series.content_type });
        const episodesPromise = typeof window.electronAPI?.getSeriesEpisodes === 'function'
          ? window.electronAPI.getSeriesEpisodes(seriesId).catch(() => null)
          : Promise.resolve(null);

        const [res, epRes] = await Promise.all([resolvePromise, episodesPromise]);
        if (request !== requestIdRef.current) return;

        if (!res?.success || !res.data) {
          setDetail((prev) => mergeSeriesMetadata(prev || series, {
            series_id: seriesId,
            series_title: fallbackTitle,
            cover: fallbackCover,
            description: fallbackDescription,
            total: 0,
            completedCount: 0,
            episodes: [],
            upcoming: true,
          }));
          setLoadError(res?.error || '拉取分集失败');
          return;
        }

        const data = res.data;
        const statusMap = {};
        if (epRes?.success && Array.isArray(epRes.data?.episodes)) {
          for (const ep of epRes.data.episodes) statusMap[ep.vid_index] = ep;
        }
        const rawEps = Array.isArray(data.episodes) ? data.episodes : [];
        const episodes = rawEps.map((ep) => ({
          ...ep,
          status: statusMap[ep.vid_index] ? statusMap[ep.vid_index].status : (ep.status || 'missing'),
          progress: statusMap[ep.vid_index] ? statusMap[ep.vid_index].progress : (ep.progress || 0),
          fileUrl: statusMap[ep.vid_index] ? statusMap[ep.vid_index].fileUrl : (ep.fileUrl || null),
        }));
        const total = Number(data.total) || episodes.length;
        const completedCount = episodes.filter((e) => e.status === 'completed').length;

        setDetail((prev) => mergeSeriesMetadata(prev || series, data, {
          series_id: seriesId,
          series_title: data.series_title || fallbackTitle,
          cover: data.cover || prev?.cover || fallbackCover,
          description: [data.description, data.intro, data.series_intro, prev?.description, fallbackDescription]
            .find((v) => typeof v === 'string' && v.trim())?.trim() || '',
          episodes,
          total,
          completedCount,
          upcoming: total === 0 || episodes.length === 0,
        }));
        setSelectedIdx(new Set(
          episodes.filter((e) => e.status !== 'completed' && !e.locked && !e.account_locked).map((e) => e.vid_index)
        ));

        // 若此前未触发 getPublicDetails，但合并后仍缺关键字段，再补拉一次
        if (!publicPromise && isHongguoSeries && typeof window.electronAPI?.getPublicDetails === 'function') {
          const mergedSnapshot = mergeSeriesMetadata(series, data);
          if (needsPublicDetails(mergedSnapshot)) {
            window.electronAPI.getPublicDetails(seriesId).then(applyPublic).catch(() => {});
          }
        }
      } catch (error) {
        if (request !== requestIdRef.current) return;
        setLoadError(error?.message || '拉取剧集详情失败');
      } finally {
        if (request === requestIdRef.current) setEpisodesLoading(false);
      }
    })();
  }, [seriesKey, series]);

  const episodes = detail?.episodes || [];
  const isUpcoming = Boolean(detail && !episodesLoading && (detail.upcoming || detail.total === 0 || episodes.length === 0));
  const isHongguoSource = /^\d{6,30}$/.test(String(detail?.series_id || ''));
  const scheduleText = formatScheduleText(detail);

  const downloadableEpisodes = useMemo(
    () => episodes.filter((ep) => !ep.locked && !ep.account_locked),
    [episodes]
  );
  const firstPlayable = useMemo(
    () => episodes.find((ep) => !ep.locked) || null,
    [episodes]
  );
  const allDownloadableSelected = downloadableEpisodes.length > 0
    && downloadableEpisodes.every((ep) => selectedIdx.has(ep.vid_index));

  const showNotice = (text, type = 'info') => {
    setActionNotice(text);
    setActionNoticeType(type);
    onToast?.(text, type);
  };

  const handleSearchTerm = (term) => {
    const clean = String(term || '').trim();
    if (!clean) return;
    if (typeof onSearchTerm === 'function') {
      onSearchTerm(clean);
      return;
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('hongguo-search-term', { detail: { term: clean }, cancelable: true }));
    }
  };

  const toggleIdx = (idx) => {
    if (!episodes.some((ep) => ep.vid_index === idx && !ep.locked)) return;
    setSelectedIdx((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleSelectAllToggle = () => {
    if (selectedIdx.size > 0 && allDownloadableSelected) {
      setSelectedIdx(new Set());
      return;
    }
    setSelectedIdx(new Set(downloadableEpisodes.map((ep) => ep.vid_index)));
  };

  const handleClearSelection = () => {
    setSelectedIdx(new Set());
  };

  const handleApplyStartEnd = () => {
    if (!episodes.length) return;
    const rawStart = startEp.trim();
    const rawEnd = endEp.trim();
    if (!rawStart && !rawEnd) {
      setRangeError('');
      return;
    }
    const maxEp = episodes.reduce((max, ep) => Math.max(max, Number(ep.vid_index) || 0), episodes.length);
    const s = rawStart ? Number.parseInt(rawStart, 10) : 1;
    const e = rawEnd ? Number.parseInt(rawEnd, 10) : maxEp;
    if (!Number.isFinite(s) || !Number.isFinite(e) || s < 1 || e < 1) {
      setRangeError('请输入有效的起始与结束集数');
      return;
    }
    const lo = Math.min(s, e);
    const hi = Math.max(s, e);
    const picked = episodes
      .filter((ep) => !ep.locked && ep.vid_index >= lo && ep.vid_index <= hi)
      .map((ep) => ep.vid_index);
    if (!picked.length) {
      setRangeError(`第 ${lo}-${hi} 集范围内暂无可选分集`);
      return;
    }
    setSelectedIdx(new Set(picked));
    setRangeError('');
  };

  const playSeriesNow = async (vidIndex) => {
    if (!detail) return;
    const target = typeof vidIndex === 'number'
      ? episodes.find((ep) => ep.vid_index === vidIndex && !ep.locked)
      : firstPlayable;
    if (!target) {
      showNotice(t('该剧暂未开放可播放集数'), 'error');
      return;
    }
    setPlayingVid(typeof vidIndex === 'number' ? vidIndex : 'resume');
    try {
      const payload = typeof vidIndex === 'number'
        ? { seriesId: detail.series_id, vidIndex: target.vid_index }
        : { seriesId: detail.series_id, resume: true };
      const res = await window.electronAPI.playSeries(payload);
      if (!res?.success) {
        showNotice(res?.error || t('打开播放器失败，请重试'), 'error');
      }
    } catch (error) {
      showNotice(`打开播放器失败: ${error.message}`, 'error');
    } finally {
      setPlayingVid(null);
    }
  };

  const handleDownloadAction = async () => {
    if (!detail || submitting || episodesLoading || isUpcoming) return;
    const picked = selectedIdx.size > 0
      ? episodes.filter((ep) => !ep.locked && selectedIdx.has(ep.vid_index))
      : downloadableEpisodes;
    if (!picked.length) {
      showNotice(t('没有可下载的分集'), 'error');
      return;
    }
    if (typeof onBatchDownload === 'function') {
      setSubmitting(true);
      try {
        await onBatchDownload(detail, picked);
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const request = requestIdRef.current;
    setSubmitting(true);
    try {
      const res = await window.electronAPI.hongguoDownloadBatch({
        seriesId: detail.series_id,
        seriesTitle: detail.series_title,
        episodes: picked,
        ...(enableQuality ? { quality: downloadQuality } : {}),
        seriesMeta: pickDownloadSeriesMeta(detail),
      });
      if (request !== requestIdRef.current) return;
      if (res?.success) {
        showNotice(t('已加入下载队列：{0} 集', [res.count ?? picked.length]), 'success');
        onDownloaded?.(detail.series_id);
      } else {
        showNotice(res?.error || t('提交下载失败'), 'error');
      }
    } catch (error) {
      if (request === requestIdRef.current) {
        showNotice(`提交失败: ${error.message}`, 'error');
      }
    } finally {
      if (request === requestIdRef.current) setSubmitting(false);
    }
  };

  const handleDanmakuOnly = async () => {
    if (!detail || typeof onDanmakuOnlyDownload !== 'function') return;
    const picked = selectedIdx.size > 0
      ? episodes.filter((ep) => !ep.locked && selectedIdx.has(ep.vid_index))
      : downloadableEpisodes;
    if (!picked.length) {
      showNotice(t('请至少选择一集'), 'error');
      return;
    }
    setSubmitting(true);
    try {
      await onDanmakuOnlyDownload(detail, picked);
    } finally {
      setSubmitting(false);
    }
  };

  if (!series || !detail) {
    return (
      <div className="split-detail-pane split-detail-empty">
        <Film size={36} />
        <h3>{t(emptyTitle)}</h3>
        <p>{t(emptyHint)}</p>
      </div>
    );
  }

  return (
    <div className="split-detail-pane" ref={scrollRef}>
      {/* 上部详情区 */}
      <div className="split-detail-hero">
        {detail.cover ? (
          <img
            key={detail.cover}
            src={detail.cover}
            alt={detail.series_title}
            className="split-detail-cover"
            referrerPolicy="no-referrer"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        ) : (
          <div className="split-detail-cover split-detail-cover-placeholder">
            <Film size={28} />
          </div>
        )}

        <div className="split-detail-info">
          <div className="split-detail-title-row">
            <h3 className="split-detail-title">{detail.series_title}</h3>
            <span className="split-detail-source-pill">{t(mediaSourceLabel(detail.series_id, mediaSources))}</span>
            {isUpcoming && <span className="badge-preview">{t(detail.preview_badge || '预告')}</span>}
            {isUpcoming && scheduleText && <span className="split-detail-schedule">{scheduleText}</span>}
          </div>

          <SeriesMetaBlock
            detail={detail}
            onSearchTerm={handleSearchTerm}
            onFeedback={showNotice}
            className="split-detail-meta-block"
          />

          {detail.description ? (
            <p className="split-detail-desc" id="series-description-text">{detail.description}</p>
          ) : null}

          <div className="split-detail-quick-row">
            <SeriesQuickActions
              seriesId={detail.series_id}
              title={detail.series_title}
              cover={detail.cover}
              upcoming={isUpcoming}
              showLocalFavorite
              showAccountFollow
              showAccountReserve={isUpcoming}
              onFeedback={showNotice}
            />
            {onNavigate && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onNavigate('manager')}
              >
                <Folder size={13} />
                <span>{t('下载管理')}</span>
              </button>
            )}
          </div>

          {actionNotice && (
            <div className={`split-detail-notice is-${actionNoticeType}`} role="status">
              {t(actionNotice)}
            </div>
          )}
          {loadError && (
            <div className="split-detail-notice is-error" role="alert">
              {t(loadError)}
            </div>
          )}
          {detail.web_accessible_episodes != null && detail.web_accessible_episodes < detail.total && (
            <div className="split-detail-hint">
              {t('网页源提供前 ')}{t(detail.web_accessible_episodes)}{t(' 集，后续集数自动尝试 App 片源。')}
            </div>
          )}
          {/^(reelshort|dramabox):/.test(String(detail.series_id || '')) && (
            <div className="split-detail-hint builtin-source-risk-inline" role="note">
              {t('风险提示：如已登录个人会员账号，请仅按正常观看需求使用，切勿拼命下载或批量抓取付费视频，高频请求极易触发平台风控导致封号，请勿滥用。')}
            </div>
          )}
        </div>
      </div>

      {enableSeasonSwitcher && (
        <SeasonSwitcher
          seriesId={detail.series_id}
          active={active}
          switchingId={switchingSeasonId}
          hintText="共 {0} 季，点击直接切换"
          onSelectSeason={onSelectSeason}
        />
      )}

      {/* 中部剧集控制栏 */}
      <div className="split-ep-controls">
        <div className="split-ep-controls-top">
          <div className="split-ep-heading">
            <span className="split-ep-heading-title">{t('剧集列表')}</span>
            <span className="split-ep-heading-stat">
              {episodesLoading
                ? t('正在加载分集…')
                : isUpcoming
                  ? t('暂未上线')
                  : t('已加载 {0} 集 · 已下载 {1} 集', [episodes.length, detail.completedCount || 0])}
            </span>
          </div>

          <div className="split-ep-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm split-ep-play-main"
              disabled={episodesLoading || isUpcoming || !firstPlayable || playingVid !== null}
              onClick={() => playSeriesNow()}
              title={t('立即播放当前剧集（已下载优先本地，未下载在线播）')}
            >
              {playingVid === 'resume' ? <RefreshCw size={14} className="spin" /> : <Play size={14} />}
              <span>{t('立即播放')}</span>
            </button>

            <label className="split-ep-social-toggle">
              <input
                type="checkbox"
                checked={showEpisodeSocial}
                onChange={(e) => setShowEpisodeSocial(e.target.checked)}
              />
              <span>{t('显示点赞评论')}</span>
            </label>

            {enableQuality && (
              <select
                className="input-field split-ep-quality-select"
                aria-label={t('下载清晰度')}
                value={downloadQuality}
                disabled={qualityLoading || submitting}
                onChange={(e) => onDownloadQualityChange?.(e.target.value)}
              >
                {DOWNLOAD_QUALITY_OPTIONS.map((q) => (
                  <option key={q} value={q}>{t(downloadQualityLabel(q))}</option>
                ))}
              </select>
            )}

            {!isUpcoming && episodes.length > 0 && (
              <>
                <div className="split-ep-range-inputs">
                  <input
                    type="number"
                    min="1"
                    max={episodes.length}
                    className="split-ep-range-num"
                    aria-label={t('起始集')}
                    placeholder={t('起始')}
                    value={startEp}
                    onChange={(e) => { setStartEp(e.target.value); setRangeError(''); }}
                    onKeyDown={(e) => isSubmitKey(e) && handleApplyStartEnd()}
                  />
                  <span className="split-ep-range-dash">-</span>
                  <input
                    type="number"
                    min="1"
                    max={episodes.length}
                    className="split-ep-range-num"
                    aria-label={t('结束集')}
                    placeholder={t('结束')}
                    value={endEp}
                    onChange={(e) => { setEndEp(e.target.value); setRangeError(''); }}
                    onKeyDown={(e) => isSubmitKey(e) && handleApplyStartEnd()}
                  />
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={handleApplyStartEnd}
                  >
                    {t('选区间')}
                  </button>
                </div>

                <button
                  type="button"
                  className="btn-chip"
                  onClick={handleSelectAllToggle}
                >
                  {t(allDownloadableSelected ? '取消选中' : '全选')}
                </button>
                {selectedIdx.size > 0 && !allDownloadableSelected && (
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={handleClearSelection}
                  >
                    {t('取消选中')}
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={submitting || qualityLoading || downloadableEpisodes.length === 0}
                  onClick={handleDownloadAction}
                >
                  <Download size={14} />
                  <span>
                    {selectedIdx.size > 0
                      ? t('下载选中 ({0})', [selectedIdx.size])
                      : t('下载全集')}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {rangeError && (
          <div className="split-detail-notice is-error" role="alert">{t(rangeError)}</div>
        )}

        {/* 随下载导出选项（弹幕/评论/剧评 + 仅下载弹幕） */}
        {enableTextExport && isHongguoSource && !isUpcoming && (
          <div className="split-export-bar" role="group" aria-label={t('随下载导出的文字数据')}>
            <span className="batch-export-title">{t('随下载导出')}</span>
            {[['danmaku', '弹幕'], ['comments', '评论'], ['reviews', '剧评']].map(([key, label]) => (
              <label key={key} className="batch-export-check">
                <input
                  type="checkbox"
                  aria-label={t(label)}
                  checked={Boolean(exportKinds?.[key])}
                  disabled={qualityLoading || submitting}
                  onChange={(e) => onExportKindsChange?.({ ...exportKinds, [key]: e.target.checked })}
                />
                <span>{t(label)}</span>
              </label>
            ))}
            {typeof onDanmakuOnlyDownload === 'function' && typeof window.electronAPI?.exportDanmakuOnly === 'function' && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={qualityLoading || submitting || episodesLoading || downloadableEpisodes.length === 0}
                onClick={handleDanmakuOnly}
                title={t('只下载选中集数的弹幕文件，不下载视频')}
              >
                <Download size={13} />
                <span>
                  {selectedIdx.size > 0
                    ? t('仅下载弹幕 ({0})', [selectedIdx.size])
                    : t('仅下载弹幕')}
                </span>
              </button>
            )}
            {exportProgress && (
              <div className={`batch-export-progress is-${exportProgress.status}`} role="status" aria-live="polite">
                <div className="batch-export-progress-head">
                  <div className="batch-export-progress-summary">
                    <span className={`batch-export-status-pill is-${exportProgress.status}`}>
                      {exportProgress.status === 'running' ? (
                        <><RefreshCw size={11} className="spin" />{t('下载中')}</>
                      ) : exportProgress.status === 'paused' ? (
                        <><Pause size={11} />{t('已暂停')}</>
                      ) : exportProgress.status === 'done' ? (
                        <><Check size={11} />{t('已完成')}</>
                      ) : (
                        t('已取消')
                      )}
                    </span>
                    <span className="batch-export-progress-text">
                      {exportProgress.status === 'running' || exportProgress.status === 'paused'
                        ? `${t(exportProgress.kindLabel || '弹幕')} · ${exportProgress.done} / ${exportProgress.total} ${t('集')}${exportProgress.vidIndex ? ` · ${t('第 {0} 集', [exportProgress.vidIndex])}` : ''}${exportProgress.items > 0 ? ` · ${t('已获取')} ${exportProgress.items} ${t('条')}` : ''}`
                        : t(exportProgress.status === 'cancelled' ? (exportProgress.cancelText || '已取消弹幕下载') : '导出完成')}
                    </span>
                  </div>
                  <div className="batch-export-progress-controls">
                    {(exportProgress.status === 'running' || exportProgress.status === 'paused') && (
                      <>
                        <button
                          type="button"
                          className={`btn-chip batch-export-ctrl-btn ${exportProgress.status === 'paused' ? 'is-resume' : ''}`}
                          onClick={onTogglePauseExport}
                        >
                          {exportProgress.status === 'paused'
                            ? <><Play size={11} />{t('继续')}</>
                            : <><Pause size={11} />{t('暂停')}</>}
                        </button>
                        <button
                          type="button"
                          className="btn-chip batch-export-ctrl-btn"
                          onClick={onCancelExport}
                        >
                          {t('取消')}
                        </button>
                      </>
                    )}
                    {exportProgress.status !== 'running' && exportProgress.status !== 'paused' && (
                      <button
                        type="button"
                        className="batch-export-progress-close"
                        aria-label={t('关闭')}
                        onClick={onCloseExportProgress}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="batch-export-bar-row">
                  <div className="batch-export-progress-track">
                    <div
                      className="batch-export-progress-fill"
                      style={{ width: `${Math.max(exportProgress.status === 'running' ? 3 : 0, exportProgress.percent)}%` }}
                    />
                  </div>
                  <span className="batch-export-pct">{exportProgress.percent}%</span>
                </div>
                {exportProgress.directory && (
                  <button
                    type="button"
                    className="batch-export-folder-link"
                    title={t('点击打开保存文件夹')}
                    onClick={() => onOpenExportFolder?.(exportProgress.directory)}
                  >
                    <Folder size={13} />
                    <span className="batch-export-folder-path">{t('保存到：')}{exportProgress.directory}</span>
                    <span className="batch-export-folder-open">{t('打开文件夹')}</span>
                  </button>
                )}
              </div>
            )}
            {exportNote && <span className="batch-export-note" role="status">{t(exportNote)}</span>}
            {exportSettingsNote && <span className="batch-export-note" role="alert">{t(exportSettingsNote)}</span>}
          </div>
        )}
      </div>

      {/* 下部剧集网格 */}
      {episodesLoading ? (
        <div className="split-ep-loading">
          <RefreshCw size={18} className="spin" />
          <span>{t('正在拉取全集…')}</span>
        </div>
      ) : isUpcoming ? (
        <div className="split-ep-upcoming" role="status">
          {t('该剧尚未上线或暂无公开分集；可使用上方的「收藏」「追更(账号)」「预约(账号)」提前关注。')}
        </div>
      ) : (
        <div className={`split-ep-grid ${showEpisodeSocial ? 'with-social' : ''}`}>
          {episodes.map((ep) => {
            const isChecked = selectedIdx.has(ep.vid_index);
            const isCompleted = ep.status === 'completed';
            const isLocked = ep.locked === true;
            const isPlayingThis = playingVid === ep.vid_index;
            return (
              <div
                key={ep.vid || ep.vid_index}
                role="checkbox"
                aria-checked={isChecked}
                aria-disabled={isLocked}
                tabIndex={isLocked ? -1 : 0}
                className={`split-ep-capsule ${isChecked ? 'is-selected' : ''} ${isCompleted ? 'is-completed' : ''} ${isLocked ? 'is-locked' : ''}`}
                onClick={() => !isLocked && toggleIdx(ep.vid_index)}
                onKeyDown={(e) => {
                  if (!isLocked && (e.key === ' ' || e.key === 'Enter')) {
                    e.preventDefault();
                    toggleIdx(ep.vid_index);
                  }
                }}
                title={isLocked ? t('需在来源平台解锁') : (ep.title || t('第 {0} 集', [ep.vid_index]))}
              >
                <div className="split-ep-capsule-main">
                  <span className="split-ep-check">
                    {isChecked
                      ? <CheckSquare size={15} className="icon-checked" />
                      : <Square size={15} className="icon-unchecked" />}
                  </span>
                  <span className="split-ep-label">
                    {t('第{0}集', [ep.vid_index])}
                  </span>
                  {isCompleted && (
                    <span className="split-ep-done-badge" title={t('已下载')}>
                      <Check size={11} />
                    </span>
                  )}
                  {isLocked && (
                    <span className="split-ep-lock-badge">{t('锁定')}</span>
                  )}
                  {!isLocked && (
                    <button
                      type="button"
                      className="split-ep-play-btn"
                      disabled={playingVid !== null}
                      aria-label={t('立即播放第 {0} 集', [ep.vid_index])}
                      title={t('立即播放第 {0} 集', [ep.vid_index])}
                      onClick={(e) => {
                        e.stopPropagation();
                        void playSeriesNow(ep.vid_index);
                      }}
                    >
                      {isPlayingThis ? <RefreshCw size={11} className="spin" /> : <Play size={11} />}
                    </button>
                  )}
                </div>

                {showEpisodeSocial && (ep.like_count != null || ep.comment_count != null) && (
                  <div className="split-ep-social">
                    {ep.like_count != null && <span title={t('点赞数')}>♥ {formatMetricCount(ep.like_count)}</span>}
                    {ep.comment_count != null && <span title={t('评论数')}>💬 {formatMetricCount(ep.comment_count)}</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
