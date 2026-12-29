import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTotalDuration,
  formatPublishTime,
  formatOrientationLabel,
  formatMetricCount,
  formatCelebrityRole,
  formatCelebritiesText,
  safeBadgeColor,
  mergeSeriesMetadata,
} from '../metadataFormat.mjs';

test('formatTotalDuration formats hours, minutes, and seconds cleanly', () => {
  assert.equal(formatTotalDuration(4649), '1小时17分29秒');
  assert.equal(formatTotalDuration(3600), '1小时');
  assert.equal(formatTotalDuration(3660), '1小时1分');
  assert.equal(formatTotalDuration(125), '2分5秒');
  assert.equal(formatTotalDuration(120), '2分');
  assert.equal(formatTotalDuration(45), '45秒');
  assert.equal(formatTotalDuration(0), '');
  assert.equal(formatTotalDuration(-10), '');
  assert.equal(formatTotalDuration(null), '');
  assert.equal(formatTotalDuration(true), '');
});

test('formatPublishTime formats seconds and milliseconds to YYYY-MM-DD HH:mm', () => {
  const sample = new Date(2026, 4, 9, 14, 7, 35);
  const ms = sample.getTime();
  const sec = Math.floor(ms / 1000);
  assert.equal(formatPublishTime(ms), '2026-05-09 14:07');
  assert.equal(formatPublishTime(sec), '2026-05-09 14:07');
  assert.equal(formatPublishTime(String(sec)), '2026-05-09 14:07');
  assert.equal(formatPublishTime(0), '');
  assert.equal(formatPublishTime(null), '');
  assert.equal(formatPublishTime('not-a-date'), '');
});

test('formatOrientationLabel handles boolean vertical values', () => {
  assert.equal(formatOrientationLabel(false), '横屏');
  assert.equal(formatOrientationLabel(true), '竖屏');
  assert.equal(formatOrientationLabel(null), '');
  assert.equal(formatOrientationLabel(undefined), '');
});

test('formatMetricCount formats counts with 万/亿 suffixes', () => {
  assert.equal(formatMetricCount(0), '0');
  assert.equal(formatMetricCount(964), '964');
  assert.equal(formatMetricCount(10000), '1万');
  assert.equal(formatMetricCount(12345), '1.2万');
  assert.equal(formatMetricCount(125000000), '1.3亿');
  assert.equal(formatMetricCount(-1), '');
  assert.equal(formatMetricCount(null), '');
  assert.equal(formatMetricCount(false), '');
});

test('formatCelebrityRole and formatCelebritiesText render actor and role text', () => {
  assert.equal(formatCelebrityRole({ nickname: '张三', role_name: '男主' }), '张三 (饰 男主)');
  assert.equal(formatCelebrityRole({ nickname: '李四', sub_title: '特别出演' }), '李四 (特别出演)');
  assert.equal(formatCelebrityRole({ nickname: '王五' }), '王五');
  assert.equal(formatCelebrityRole({ role_name: '无名' }), '');
  assert.equal(
    formatCelebritiesText([
      { nickname: '张三', role_name: '陆沉' },
      { nickname: '李四', role_name: '林夏' },
    ]),
    '张三 (饰 陆沉)、李四 (饰 林夏)'
  );
});

test('safeBadgeColor accepts safe hex/rgb colors and rejects unsafe strings', () => {
  assert.equal(safeBadgeColor('#FF5500'), '#FF5500');
  assert.equal(safeBadgeColor('rgba(255, 0, 0, 0.8)'), 'rgba(255, 0, 0, 0.8)');
  assert.equal(safeBadgeColor('url(javascript:alert(1))'), '');
  assert.equal(safeBadgeColor('red; background:url(x)'), '');
});

test('mergeSeriesMetadata preserves non-empty metadata across card, resolve, and public details', () => {
  const merged = mergeSeriesMetadata(
    {
      series_id: '7722161882240388158',
      copyright: '星辰影业',
      vertical: false,
      tag_info: { text: '热播', bg_color: '#ff4d4f' },
      tags: ['都市', '甜宠'],
    },
    {
      series_id: '7722161882240388158',
      duration: 4649,
      play_count: 12345,
      copyright: '',
      tags: [],
      vertical: null,
    },
    {
      favorite_count: 964,
      published_at: 1746770855000,
      record_number: '网微剧备字(2026)第00123号',
      celebrities: [{ celebrity_id: '1001', nickname: '张三', role_name: '陆沉', sub_title: '' }],
    }
  );
  assert.equal(merged.copyright, '星辰影业');
  assert.equal(merged.vertical, false);
  assert.deepEqual(merged.tag_info, { text: '热播', bg_color: '#ff4d4f' });
  assert.deepEqual(merged.tags, ['都市', '甜宠']);
  assert.equal(merged.duration, 4649);
  assert.equal(merged.play_count, 12345);
  assert.equal(merged.favorite_count, 964);
  assert.equal(merged.published_at, 1746770855000);
  assert.equal(merged.record_number, '网微剧备字(2026)第00123号');
  assert.equal(merged.celebrities.length, 1);
});
