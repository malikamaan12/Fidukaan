// Some players request just the first two bytes before allowing playback.
// The static asset service sends the entire small launch film even for ranges.
export async function serveLaunchVideo(request, assets) {
  const url = new URL('/site/first-print.mp4', request.url);
  const file = await assets.fetch(url.href, {method: request.method});
  if (file.status !== 200) return file;
  const headers = new Headers(file.headers);
  headers.set('Accept-Ranges', 'bytes');
  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range') ?? '');
  const validator = request.headers.get('If-Range');
  if (request.method === 'HEAD' || !range || !(range[1] || range[2]) ||
      (validator && validator !== headers.get('ETag'))) {
    return new Response(file.body, {headers});
  }
  const bytes = await file.arrayBuffer();
  const size = bytes.byteLength;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  if (start > end) {
    return new Response(null, {status:416, headers:{'Content-Range':'bytes */' + size}});
  }
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), {status:206, headers});
}
