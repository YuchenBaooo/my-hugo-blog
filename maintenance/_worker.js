export default {
  fetch(request) {
    return new Response(request.method === 'HEAD' ? null : '网站暂时关闭。', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
      },
    });
  },
};
