import { groupChannels, parseM3u } from './live';

const SAMPLE = `#EXTM3U
#EXTINF:-1 tvg-id="cctv1" tvg-logo="https://example.com/logo.png" group-title="央视",CCTV-1 综合
https://example.com/cctv1.m3u8
#EXTINF:-1 group-title="卫视",湖南卫视
https://example.com/hunan.m3u8
#EXTINF:-1,无分组频道
https://example.com/other.m3u8
`;

describe('parseM3u', () => {
  it('parses name, group, logo and url', () => {
    const list = parseM3u(SAMPLE);
    expect(list).toHaveLength(3);
    expect(list[0]).toMatchObject({
      name: 'CCTV-1 综合',
      group: '央视',
      logo: 'https://example.com/logo.png',
      url: 'https://example.com/cctv1.m3u8',
    });
    expect(list[2].group).toBe('未分组');
  });

  it('groups channels', () => {
    const groups = groupChannels(parseM3u(SAMPLE));
    expect(groups.map((g) => g.group)).toEqual(['央视', '卫视', '未分组']);
  });

  it('returns empty for non-playlist text', () => {
    expect(parseM3u('hello')).toEqual([]);
  });
});
