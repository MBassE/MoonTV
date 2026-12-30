export interface LiveChannel {
  id: string;
  name: string;
  url: string;
  group: string;
  logo?: string;
  tvgId?: string;
}

function attr(line: string, key: string): string | undefined {
  const m = line.match(new RegExp(`${key}="([^"]*)"`, 'i'));
  return m?.[1]?.trim() || undefined;
}

/** Parse an M3U/M3U8 playlist text into channels. No sources are bundled. */
export function parseM3u(text: string): LiveChannel[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const channels: LiveChannel[] = [];
  let pending: Omit<LiveChannel, 'id' | 'url'> | null = null;
  let currentGroup = '未分组';

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTGRP:')) {
      currentGroup = line.slice(8).trim() || currentGroup;
      continue;
    }
    if (line.startsWith('#EXTINF')) {
      const comma = line.lastIndexOf(',');
      const name = comma >= 0 ? line.slice(comma + 1).trim() : '';
      pending = {
        name: name || attr(line, 'tvg-name') || '未命名频道',
        group: attr(line, 'group-title') || currentGroup,
        logo: attr(line, 'tvg-logo'),
        tvgId: attr(line, 'tvg-id'),
      };
      continue;
    }
    if (line.startsWith('#')) continue;
    // A stream URL line
    if (/^https?:\/\//i.test(line)) {
      const base = pending || { name: line, group: currentGroup };
      channels.push({
        ...base,
        url: line,
        id: `${base.name}|${line}`,
      });
      pending = null;
    }
  }
  return channels;
}

export function groupChannels(
  channels: LiveChannel[]
): Array<{ group: string; channels: LiveChannel[] }> {
  const map = new Map<string, LiveChannel[]>();
  for (const c of channels) {
    const list = map.get(c.group) || [];
    list.push(c);
    map.set(c.group, list);
  }
  return Array.from(map.entries()).map(([group, list]) => ({
    group,
    channels: list,
  }));
}
