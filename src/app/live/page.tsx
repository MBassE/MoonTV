'use client';

import { Radio, Search, Star } from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';

import { groupChannels, LiveChannel, parseM3u } from '@/lib/live';

import PageLayout from '@/components/PageLayout';

const SOURCE_KEY = 'moontv-live-source-url';
const CHANNELS_KEY = 'moontv-live-channels';
const FAVORITES_KEY = 'moontv-live-favorites';

function LivePageClient() {
  const [sourceUrl, setSourceUrl] = useState('');
  const [channels, setChannels] = useState<LiveChannel[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('全部');
  const [showFavorites, setShowFavorites] = useState(false);
  const [current, setCurrent] = useState<LiveChannel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    try {
      setSourceUrl(localStorage.getItem(SOURCE_KEY) || '');
      const saved = localStorage.getItem(CHANNELS_KEY);
      if (saved) setChannels(JSON.parse(saved));
      const fav = localStorage.getItem(FAVORITES_KEY);
      if (fav) setFavorites(JSON.parse(fav));
    } catch {
      // ignore corrupted cache
    }
  }, []);

  const saveChannels = (list: LiveChannel[]) => {
    setChannels(list);
    try {
      localStorage.setItem(CHANNELS_KEY, JSON.stringify(list));
    } catch {
      // storage full: keep in-memory only
    }
  };

  const importFromUrl = async () => {
    const url = sourceUrl.trim();
    if (!url) {
      setError('先填入你的 M3U 直播源链接');
      return;
    }
    setLoading(true);
    setError('');
    try {
      localStorage.setItem(SOURCE_KEY, url);
      const res = await fetch(`/api/live?url=${encodeURIComponent(url)}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '获取直播源失败');
      }
      const text = await res.text();
      const list = parseM3u(text);
      if (!list.length) throw new Error('没有解析到频道，请确认这是 M3U 直播源');
      saveChannels(list);
      setGroup('全部');
    } catch (e) {
      setError(e instanceof Error ? e.message : '导入失败');
    } finally {
      setLoading(false);
    }
  };

  const importFromFile = async (file: File) => {
    setError('');
    const text = await file.text();
    const list = parseM3u(text);
    if (!list.length) {
      setError('没有解析到频道，请确认文件是 M3U 格式');
      return;
    }
    saveChannels(list);
    setGroup('全部');
  };

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      return next;
    });
  };

  // HLS playback: native (Safari) or hls.js
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !current) return;
    let hls: { destroy: () => void } | null = null;
    let cancelled = false;
    const url = current.url;
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      video.play().catch(() => undefined);
    } else {
      import('hls.js').then(({ default: Hls }) => {
        if (cancelled || !videoRef.current) return;
        if (Hls.isSupported()) {
          const instance = new Hls();
          hls = instance;
          instance.loadSource(url);
          instance.attachMedia(videoRef.current);
          instance.on(Hls.Events.MANIFEST_PARSED, () => {
            videoRef.current?.play().catch(() => undefined);
          });
          instance.on(Hls.Events.ERROR, (_e, data) => {
            if (data.fatal) {
              setError(
                '这个频道播放失败，可能是直播源失效或跨域限制，换一个频道试试'
              );
            }
          });
        } else {
          videoRef.current.src = url;
        }
      });
    }
    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [current]);

  const groups = useMemo(
    () => ['全部', ...groupChannels(channels).map((g) => g.group)],
    [channels]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels.filter((c) => {
      if (showFavorites && !favorites.includes(c.id)) return false;
      if (group !== '全部' && c.group !== group) return false;
      if (q && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [channels, query, group, showFavorites, favorites]);

  return (
    <PageLayout activePath='/live'>
      <div className='mx-auto max-w-6xl px-4 py-6 pb-24 md:pb-8'>
        <h1 className='mb-1 flex items-center gap-2 text-2xl font-bold'>
          <Radio className='h-6 w-6 text-green-600' /> 电视直播
        </h1>
        <p className='mb-4 text-sm text-gray-500 dark:text-gray-400'>
          导入你自己的 M3U 直播源即可观看，本站不内置直播源。请使用你有权观看的来源。
        </p>

        <div className='mb-4 flex flex-col gap-2 sm:flex-row'>
          <input
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && importFromUrl()}
            placeholder='粘贴 M3U 直播源链接（https://…/playlist.m3u）'
            className='flex-1 rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-green-500 dark:border-gray-700'
          />
          <button
            onClick={importFromUrl}
            disabled={loading}
            className='rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50'
          >
            {loading ? '导入中…' : '导入直播源'}
          </button>
          <label className='cursor-pointer rounded-lg border border-gray-300 px-4 py-2 text-center text-sm dark:border-gray-700'>
            导入文件
            <input
              type='file'
              accept='.m3u,.m3u8,text/plain'
              className='hidden'
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importFromFile(f);
              }}
            />
          </label>
        </div>

        {error && (
          <div className='mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400'>
            {error}
          </div>
        )}

        {current && (
          <div className='mb-4'>
            <video
              ref={videoRef}
              controls
              autoPlay
              playsInline
              className='aspect-video w-full rounded-xl bg-black'
            />
            <div className='mt-2 text-sm font-medium'>
              正在播放：{current.name}
              <span className='ml-2 text-gray-500'>{current.group}</span>
            </div>
          </div>
        )}

        {channels.length > 0 && (
          <>
            <div className='mb-3 flex flex-col gap-2 sm:flex-row sm:items-center'>
              <div className='relative flex-1'>
                <Search className='absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400' />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='搜索频道'
                  className='w-full rounded-lg border border-gray-300 bg-transparent py-2 pl-8 pr-3 text-sm outline-none focus:border-green-500 dark:border-gray-700'
                />
              </div>
              <button
                onClick={() => setShowFavorites((v) => !v)}
                className={`rounded-lg px-3 py-2 text-sm ${
                  showFavorites
                    ? 'bg-green-600 text-white'
                    : 'border border-gray-300 dark:border-gray-700'
                }`}
              >
                只看收藏（{favorites.length}）
              </button>
            </div>

            <div className='mb-3 flex flex-wrap gap-2'>
              {groups.map((g) => (
                <button
                  key={g}
                  onClick={() => setGroup(g)}
                  className={`rounded-full px-3 py-1 text-sm ${
                    group === g
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <p className='mb-2 text-xs text-gray-500'>
              共 {channels.length} 个频道，当前显示 {visible.length} 个
            </p>
            <div className='grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4'>
              {visible.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center gap-2 rounded-lg border p-2 ${
                    current?.id === c.id
                      ? 'border-green-500 bg-green-50 dark:bg-green-900/20'
                      : 'border-gray-200 dark:border-gray-800'
                  }`}
                >
                  <button
                    onClick={() => {
                      setError('');
                      setCurrent(c);
                    }}
                    className='flex min-w-0 flex-1 items-center gap-2 text-left'
                  >
                    {c.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={c.logo}
                        alt=''
                        className='h-8 w-8 shrink-0 rounded object-contain'
                        loading='lazy'
                      />
                    ) : (
                      <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded bg-gray-100 dark:bg-gray-800'>
                        <Radio className='h-4 w-4 text-gray-400' />
                      </span>
                    )}
                    <span className='min-w-0'>
                      <span className='block truncate text-sm font-medium'>
                        {c.name}
                      </span>
                      <span className='block truncate text-xs text-gray-500'>
                        {c.group}
                      </span>
                    </span>
                  </button>
                  <button
                    onClick={() => toggleFavorite(c.id)}
                    aria-label='收藏频道'
                    className='shrink-0 p-1'
                  >
                    <Star
                      className={`h-4 w-4 ${
                        favorites.includes(c.id)
                          ? 'fill-yellow-400 text-yellow-400'
                          : 'text-gray-400'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
            {visible.length === 0 && (
              <p className='py-8 text-center text-sm text-gray-500'>
                没有符合条件的频道
              </p>
            )}
          </>
        )}

        {channels.length === 0 && !loading && (
          <div className='rounded-xl border border-dashed border-gray-300 py-12 text-center text-sm text-gray-500 dark:border-gray-700'>
            还没有频道。粘贴你的 M3U 直播源链接，点「导入直播源」开始。
          </div>
        )}
      </div>
    </PageLayout>
  );
}

export default function LivePage() {
  return (
    <Suspense>
      <LivePageClient />
    </Suspense>
  );
}
