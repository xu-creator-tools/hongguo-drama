const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { parseSearchPayload } = require('./hongguo-app-search');
const { parsePublicDetails } = require('./public-details');
const { newReleaseFromRow, collectRows } = require('./hongguo-app-new');

const identity = {
  device_id: '9007199254740993',
  iid: '9007199254741993',
  cdid: '00000000-0000-4000-8000-000000000001',
};

function appEpisodeFixture(payload, sid = '7722161882240388158') {
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('./app-source'), 'utf8'), {
    module: mod,
    Buffer,
    URL,
    AbortSignal,
    setTimeout,
    clearTimeout,
    require(name) {
      if (name === './playback-device') {
        return {
          async getPlaybackDevice() { return identity; },
          async registerPlaybackDevice() { return identity; },
        };
      }
      if (name === 'axios') {
        return async config => {
          if (new URL(config.url).pathname === '/novel/player/video_detail/v1/') {
            return { status: 200, headers: {}, data: typeof payload === 'string' ? payload : JSON.stringify(payload) };
          }
          throw new Error(`unexpected request ${config.url}`);
        };
      }
      return require(name.startsWith('.') ? path.join(__dirname, name) : name);
    },
  }, { filename: require.resolve('./app-source') });
  return options => mod.exports.fetchAppEpisodeList(sid, options);
}

test('hongguo-app-search passes through record_number, copyright, celebrities, duration, vertical, play_count, tag_info, rec_tags', () => {
  const result = parseSearchPayload({
    code: 0,
    search_tabs: [{
      tab_type: 11,
      has_more: false,
      data: [{
        video_data: [
          {
            series_id: '7722161882240388158',
            title: '盛世下的钻石爱恋',
            content_type: 1,
            episode_cnt: 60,
            copyright: '星辰影业',
            duration: 4649,
            vertical: false,
            play_cnt: 123456,
            tag_info: { text: '热播', bg_color: '#FF4D4F' },
            rec_tags: ['甜宠', { text: '豪门' }],
            celebrities: [
              { celebrity_id: '1001', nickname: '林辰', role_name: '陆沉', sub_title: '主演' },
            ],
            video_detail: {
              record_info: { record_number: '网微剧备字(2026)第00123号' },
            },
          },
          {
            series_id: '7722161882240388159',
            title: '兜底演员测试剧',
            content_type: 1004,
            episode_cnt: 30,
            video_detail: {
              duration: 1800,
              series_play_cnt: 964,
              actor: '张三、李四',
              role: '男主、女主',
            },
          },
        ],
      }],
    }],
  });

  assert.equal(result.results.length, 2);
  const first = result.results[0];
  assert.equal(first.record_number, '网微剧备字(2026)第00123号');
  assert.equal(first.copyright, '星辰影业');
  assert.deepEqual(first.celebrities, [
    { celebrity_id: '1001', nickname: '林辰', role_name: '陆沉', sub_title: '主演' },
  ]);
  assert.equal(first.duration, 4649);
  assert.equal(first.vertical, false);
  assert.equal(first.play_count, 123456);
  assert.deepEqual(first.tag_info, { text: '热播', bg_color: '#FF4D4F' });
  assert.deepEqual(first.rec_tags, ['甜宠', '豪门']);

  const second = result.results[1];
  assert.equal(second.duration, 1800);
  assert.equal(second.vertical, null);
  assert.equal(second.play_count, 964);
  assert.deepEqual(second.celebrities, [
    { celebrity_id: '', nickname: '张三', role_name: '男主', sub_title: '' },
    { celebrity_id: '', nickname: '李四', role_name: '女主', sub_title: '' },
  ]);
});

test('app-source fetchAppEpisodeList passes through series and episode metadata without dropping likes/comments', async () => {
  const sid = '7722161882240388158';
  const load = appEpisodeFixture({
    code: 0,
    data: {
      video_data: {
        series_id: sid,
        series_title: '盛世下的钻石爱恋',
        episode_cnt: 2,
        duration: 4649,
        series_play_cnt: 889900,
        create_time: 1746770855,
        record_info: { record_number: '网微剧备字(2026)第00123号' },
        video_tag_info: { text: '独播', bg_color: '#E11D48' },
        celebrities: [
          { celebrity_id: '2001', nickname: '苏晚', role_name: '女主', sub_title: '领衔主演' },
        ],
        video_list: [
          {
            vid: '7722161882240388201',
            vid_index: 1,
            title: '第1集',
            duration: 92,
            vertical: false,
            digged_count: 1520,
            comment_count: 88,
          },
          {
            vid: '7722161882240388202',
            vid_index: 2,
            title: '第2集',
            duration: 85,
            vertical: false,
            digged_count: 964,
            comment_count: 42,
          },
        ],
      },
    },
  }, sid);

  const detail = await load();
  assert.equal(detail.record_number, '网微剧备字(2026)第00123号');
  assert.deepEqual(JSON.parse(JSON.stringify(detail.celebrities)), [
    { celebrity_id: '2001', nickname: '苏晚', role_name: '女主', sub_title: '领衔主演' },
  ]);
  assert.equal(detail.duration, 4649);
  assert.equal(detail.play_count, 889900);
  assert.equal(detail.create_time, 1746770855);
  assert.deepEqual(JSON.parse(JSON.stringify(detail.tag_info)), { text: '独播', bg_color: '#E11D48' });
  assert.equal(detail.vertical, false);
  assert.equal(detail.episodes[0].duration, 92);
  assert.equal(detail.episodes[0].vertical, false);
  assert.equal(detail.episodes[0].like_count, 1520);
  assert.equal(detail.episodes[0].comment_count, 88);
});

test('public-details parsePublicDetails passes through record_number, celebrities, and exact published_at timestamp', () => {
  const sid = '7722161882240388158';
  const exactSeconds = 1746770855; // 2025-05-09 14:07:35 UTC+8
  const html = `window._ROUTER_DATA=${JSON.stringify({
    loaderData: {
      detail: {
        seriesDetail: {
          series_id: sid,
          first_visible_time: exactSeconds,
          record_info: { record_number: '网微剧备字(2026)第00123号' },
          celebrities: [
            { celebrity_id: '3001', nickname: '周明', role_name: '顾总', sub_title: '主演' },
          ],
        },
        seriesSocialInfo: {
          series_favorite_count: '964',
          reviews: { total_count: 0, reviews: [] },
        },
      },
    },
  })};`;

  const parsed = parsePublicDetails(html, sid);
  assert.equal(parsed.record_number, '网微剧备字(2026)第00123号');
  assert.deepEqual(parsed.celebrities, [
    { celebrity_id: '3001', nickname: '周明', role_name: '顾总', sub_title: '主演' },
  ]);
  assert.equal(parsed.published_at, exactSeconds * 1000);
  assert.equal(parsed.favorite_count, 964);
});

test('hongguo-app-new preserves extended metadata across newReleaseFromRow and collectRows merge', () => {
  const rowA = {
    series_id: '7722161882240388158',
    title: '盛世下的钻石爱恋',
    episode_cnt: 60,
    copyright: '星辰影业',
    vertical: true,
    tag_info: { text: '新剧', bg_color: '#10B981' },
  };
  const rowB = {
    series_id: '7722161882240388158',
    title: '盛世下的钻石爱恋',
    episode_cnt: 60,
    duration: 4649,
    play_cnt: 54321,
    video_detail: { record_info: { record_number: '网微剧备字(2026)第00123号' } },
  };
  const single = newReleaseFromRow(rowA);
  assert.equal(single.copyright, '星辰影业');
  assert.equal(single.vertical, true);
  assert.deepEqual(single.tag_info, { text: '新剧', bg_color: '#10B981' });

  const merged = collectRows([rowA, rowB]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].copyright, '星辰影业');
  assert.equal(merged[0].duration, 4649);
  assert.equal(merged[0].play_count, 54321);
  assert.equal(merged[0].record_number, '网微剧备字(2026)第00123号');
});
