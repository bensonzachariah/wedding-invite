const maxBytes = 8192;
export const listWishesSql = 'SELECT name, message FROM wishes ORDER BY id DESC';
export const addWishSql = 'INSERT INTO wishes (name, message) VALUES (?, ?)';

function json(body, status, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export async function guestbookResponse({ method, contentType, body }, store) {
  if (method === 'GET') return json(await store.list(), 200);
  if (method !== 'POST') return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, POST' });
  if (contentType?.split(';')[0].trim() !== 'application/json') {
    return json({ error: 'Send the wish as JSON' }, 415);
  }

  const bytes = new Uint8Array(maxBytes);
  let length = 0;
  for await (const chunk of body ?? []) {
    if (chunk.length > maxBytes - length) return json({ error: 'Wish is too large' }, 413);
    bytes.set(chunk, length);
    length += chunk.length;
  }

  let wish;
  try {
    wish = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length)));
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const name = typeof wish?.name === 'string' ? wish.name.trim() : '';
  const message = typeof wish?.message === 'string' ? wish.message.trim() : '';
  if (!name || name.length > 60 || !message || message.length > 400) {
    return json({ error: 'Enter a name and a blessing within the character limits' }, 400);
  }
  return json(await store.add(name, message), 201);
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/wishes') return env.ASSETS.fetch(request);
    if (!env.WISHES) return json({ error: 'Guestbook database is unavailable' }, 503);

    const store = {
      async list() {
        return (await env.WISHES.prepare(listWishesSql).all()).results;
      },
      async add(name, message) {
        const [, list] = await env.WISHES.batch([
          env.WISHES.prepare(addWishSql).bind(name, message),
          env.WISHES.prepare(listWishesSql),
        ]);
        return list.results;
      },
    };

    try {
      return await guestbookResponse({
        method: request.method,
        contentType: request.headers.get('content-type'),
        body: request.body,
      }, store);
    } catch (error) {
      console.error(error);
      return json({ error: 'Guestbook is temporarily unavailable' }, 503);
    }
  },
};
