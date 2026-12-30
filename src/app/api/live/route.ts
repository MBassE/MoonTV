import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

/**
 * Fetch a user-supplied M3U playlist server-side to avoid browser CORS.
 * Only http(s) URLs, with timeout and size cap. No sources are bundled.
 */
export async function GET(request: NextRequest) {
  const target = request.nextUrl.searchParams.get('url') || '';
  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return NextResponse.json({ error: '无效的直播源链接' }, { status: 400 });
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return NextResponse.json(
      { error: '只支持 http/https 直播源链接' },
      { status: 400 }
    );
  }
  // Block obvious private/loopback hosts to reduce SSRF surface.
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host === '::1'
  ) {
    return NextResponse.json(
      { error: '不允许内网地址' },
      { status: 400 }
    );
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: { 'User-Agent': 'MoonTV-Live/1.0' },
      redirect: 'follow',
    });
    clearTimeout(timer);
    if (!res.ok) {
      return NextResponse.json(
        { error: `直播源请求失败（${res.status}）` },
        { status: 502 }
      );
    }
    const text = await res.text();
    if (text.length > 5 * 1024 * 1024) {
      return NextResponse.json({ error: '直播源文件过大' }, { status: 413 });
    }
    return new NextResponse(text, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  } catch {
    return NextResponse.json(
      { error: '获取直播源失败，请检查链接是否可访问' },
      { status: 502 }
    );
  }
}
