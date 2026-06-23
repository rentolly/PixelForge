const INTERNAL_API_BASE_URL =
  process.env.INTERNAL_API_BASE_URL?.replace(/\/$/, '') ?? 'http://localhost:8000';

const hopByHopHeaders = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

type RouteContext = {
  params: Promise<{
    path: string[];
  }>;
};

function forwardedHeaders(request: Request) {
  const headers = new Headers(request.headers);
  headers.delete('host');
  return headers;
}

async function proxyBackend(request: Request, context: RouteContext) {
  const { path } = await context.params;
  const requestUrl = new URL(request.url);
  const targetUrl = new URL(path.join('/'), `${INTERNAL_API_BASE_URL}/`);
  if (targetUrl.pathname.startsWith('/api/') && !targetUrl.pathname.endsWith('/')) {
    targetUrl.pathname = `${targetUrl.pathname}/`;
  }
  targetUrl.search = requestUrl.search;

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const upstream = await fetch(targetUrl, {
    method: request.method,
    headers: forwardedHeaders(request),
    body: hasBody ? await request.text() : undefined,
    cache: 'no-store',
  });

  const responseHeaders = new Headers(upstream.headers);
  for (const header of hopByHopHeaders) {
    responseHeaders.delete(header);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export {
  proxyBackend as DELETE,
  proxyBackend as GET,
  proxyBackend as HEAD,
  proxyBackend as OPTIONS,
  proxyBackend as PATCH,
  proxyBackend as POST,
  proxyBackend as PUT,
};
