'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { formatSeriesIntroText, prepareNasExport } = require('./nas-export');

test('formatSeriesIntroText matches reference 简介.txt template exactly when all fields exist', () => {
  const text = formatSeriesIntroText({
    series_title: '覆手权臣',
    tags: ['古风权谋'],
    copyright: '芜湖米伦文化传媒有限公司',
    producer: '米伦传媒工作室',
    celebrities: [
      { nickname: '演员A', role_name: '沈惊鸿' },
      { nickname: '演员B', role_name: '柳如烟' },
    ],
    total: 110,
    play_count: 965,
    favorite_count: 2,
    duration: 7218,
    published_at: '2026-12-28 16:38',
    record_number: '（番茄）微短剧备字（2026）第518381号',
    description: '侯府少年沈惊鸿，曾被人视作不学无术的闲散子弟。',
  });

  const expected = [
    '剧名：覆手权臣',
    '类型：古风权谋',
    '作者：芜湖米伦文化传媒有限公司',
    '出品方：米伦传媒工作室',
    '角色：沈惊鸿 / 柳如烟',
    '总集数：110',
    '播放量：965',
    '收藏量：2',
    '总时长：2小时0分18秒',
    '上线时间：2026-12-28 16:38',
    '备案号：（番茄）微短剧备字（2026）第518381号',
    '简介：',
    '侯府少年沈惊鸿，曾被人视作不学无术的闲散子弟。',
    '',
  ].join('\n');

  assert.equal(text, expected);
});

test('formatSeriesIntroText omits missing producer and formats unix timestamp in UTC+8', () => {
  const text = formatSeriesIntroText({
    series_title: '盛世下的钻石爱恋',
    tags: ['都市日常'],
    copyright: '海南阿诗瓦影视科技有限责任公司',
    celebrities: [
      { nickname: '张政', role_name: '张政' },
      { nickname: '梁晶晶', role_name: '严小贝' },
      { nickname: '黄一山', role_name: '' },
    ],
    total: 40,
    play_count: 964,
    favorite_count: 182,
    duration: 4649,
    published_at: 1798381680,
    record_number: '（番茄）微短剧备字（2026）第505266号',
    description: '商业巨鳄张政曾是歌手。',
  });

  assert.doesNotMatch(text, /出品方：/);
  assert.match(text, /角色：张政 \/ 严小贝\n/);
  assert.match(text, /总时长：1小时17分29秒\n/);
  assert.match(text, /上线时间：2026-12-27 22:28\n/);
  assert.match(text, /备案号：（番茄）微短剧备字（2026）第505266号\n简介：\n商业巨鳄张政曾是歌手。\n$/);
});

test('prepareNasExport merges public, app detail, and app search metadata into 简介.txt', async t => {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hongguo-intro-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const seriesId = '7722161882240388158';
  const result = await prepareNasExport({
    root,
    folderName: '盛世下的钻石爱恋',
    series: {
      series_id: seriesId,
      series_title: '盛世下的钻石爱恋',
      cover: 'https://example.invalid/poster.jpg',
      total: 40,
    },
  }, {
    metadataFetcher: async () => ({
      success: true,
      description: '商业巨鳄张政曾是歌手。',
      favorite_count: 182,
      published_at: 1798381680,
      record_number: '（番茄）微短剧备字（2026）第505266号',
      celebrities: [{ nickname: '张政', role_name: '张政' }, { nickname: '梁晶晶', role_name: '严小贝' }],
    }),
    appDetailFetcher: async () => ({
      tags: ['都市日常'],
      duration: 4649,
      play_count: 964,
    }),
    appSearchFetcher: async () => ({
      results: [{ series_id: seriesId, copyright: '海南阿诗瓦影视科技有限责任公司' }],
    }),
    posterFetcher: async () => Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  });

  assert.deepEqual(result.warnings, []);
  const content = fs.readFileSync(path.join(result.destination.directory, '简介.txt'), 'utf8');
  assert.match(content, /^剧名：盛世下的钻石爱恋\n类型：都市日常\n作者：海南阿诗瓦影视科技有限责任公司\n角色：张政 \/ 严小贝\n总集数：40\n播放量：964\n收藏量：182\n总时长：1小时17分29秒\n上线时间：2026-12-27 22:28\n备案号：（番茄）微短剧备字（2026）第505266号\n简介：\n商业巨鳄张政曾是歌手。\n$/);
});
