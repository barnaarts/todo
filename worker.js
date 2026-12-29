// My to-dos: the go-between that runs on Cloudflare Workers.
// The app sends it a passcode; it talks to Notion with a key that never leaves Cloudflare.
// Secrets to set in Cloudflare (Settings > Variables and Secrets): NOTION_KEY and PASSCODE.
const ALLOWED = 'https://barnaarts.github.io';
const TASKS = '96c7f605-300d-48f6-8f9a-37b6e32a4b21'; // the Tasks data source
const SELECTS = ['Status', 'Owner', 'Area', 'Action', 'Project'];

class Fail extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code } }

async function notion(env, method, path, body) {
  let r;
  try {
    r = await fetch('https://api.notion.com/v1/' + path, {
      method, body: body && JSON.stringify(body),
      headers: { Authorization: 'Bearer ' + env.NOTION_KEY.trim(), 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
    });
  } catch { throw new Fail(502, 'server_unavailable', 'Notion is not answering') }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  if (r.status === 401) throw new Fail(502, 'setup', 'the Notion key in Cloudflare is not valid. Check NOTION_KEY');
  if (r.status === 404) throw new Fail(502, 'setup', 'the Notion key cannot see the Tasks database. Add the connection to Tasks in Notion');
  if (r.status === 429) throw new Fail(429, 'rate_limited', 'Too many requests');
  if (r.status >= 500) throw new Fail(502, 'server_unavailable', 'Notion is not answering');
  throw new Fail(400, 'notion', j.message || 'request refused');
}

// Notion text <-> text with [label](link)
const toText = rich => (rich || []).map(t => t.href && /^https?:/.test(t.href) ? `[${t.plain_text}](${t.href})` : t.plain_text).join('');
function toRich(s) {
  const out = [], add = (content, url) => { for (let i = 0; i < content.length; i += 2000) out.push({ type: 'text', text: { content: content.slice(i, i + 2000), ...(url && { link: { url } }) } }) };
  let last = 0;
  for (const m of s.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) { add(s.slice(last, m.index)); add(m[1], m[2]); last = m.index + m[0].length }
  add(s.slice(last));
  return out;
}

function row(page) {
  const p = page.properties, d = p.Due?.date, o = { url: page.url, created: page.created_time, Name: toText(p.Name?.title) };
  for (const k of SELECTS) if (p[k]?.select) o[k] = p[k].select.name;
  if (d) { o['date:Due:start'] = d.start; o['date:Due:end'] = d.end; o['date:Due:is_datetime'] = d.start.includes('T') ? 1 : 0 }
  return o;
}

function props(p, keepStart) {
  const o = {}, text = v => { if (v != null && (typeof v !== 'string' || v.length > 5000)) throw new Fail(400, 'bad_request', 'that value is not valid'); return v };
  if (text(p.Name)) o.Name = { title: toRich(p.Name) };
  for (const k of SELECTS) if (k in p) o[k] = { select: text(p[k]) ? { name: p[k] } : null };
  if ('date:Due:start' in p || 'date:Due:end' in p) {
    const start = 'date:Due:start' in p ? text(p['date:Due:start']) : keepStart;
    o.Due = { date: start ? { start, end: text(p['date:Due:end']) || null } : null };
  }
  return o;
}

const is = (property, names) => names.map(equals => ({ property, select: { equals } }));
const tools = {
  async 'notion-query-data-sources'(env, input) {
    const r = await notion(env, 'POST', `data_sources/${TASKS}/query`, {
      page_size: 100, ...(input.data?.start_cursor && { start_cursor: String(input.data.start_cursor) }),
      sorts: [{ property: 'Due', direction: 'ascending' }],
      filter: { and: [{ or: is('Owner', ['Albert', 'K&A']) }, { or: [...is('Status', ['To do', 'Doing', 'Waiting']), { property: 'Status', select: { is_empty: true } }] }] },
    });
    return { results: r.results.map(row), has_more: r.has_more, next_cursor: r.next_cursor };
  },
  async 'notion-update-page'(env, input) {
    const id = String(input.page_id || '').split('?')[0].replace(/-/g, '').match(/[0-9a-f]{32}$/i)?.[0], p = input.properties || {};
    if (!id) throw new Fail(400, 'bad_request', 'that task was not recognised');
    const page = await notion(env, 'GET', 'pages/' + id);
    if ((page.parent?.data_source_id || '').replace(/-/g, '') !== TASKS.replace(/-/g, '')) throw new Fail(403, 'bad_request', 'that page is not a task');
    await notion(env, 'PATCH', 'pages/' + id, { properties: props(p, page.properties.Due?.date?.start) });
    return { ok: true };
  },
  async 'notion-create-pages'(env, input) {
    const p = input.pages?.[0]?.properties;
    if (!p?.Name) throw new Fail(400, 'bad_request', 'the task has no name');
    const r = await notion(env, 'POST', 'pages', { parent: { type: 'data_source_id', data_source_id: TASKS }, properties: props(p) });
    return { url: r.url };
  },
};

const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function passes(given, real) {
  const [a, b] = await Promise.all([hash(given), hash(real)]);
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export default {
  async fetch(req, env) {
    const cors = { 'Access-Control-Allow-Origin': ALLOWED, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store' };
    const send = (status, body) => Response.json(body, { status, headers: cors });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return new Response('My to-dos: the go-between is running.', { headers: cors });
    try {
      if (!env.NOTION_KEY || !env.PASSCODE) throw new Fail(500, 'setup', 'NOTION_KEY or PASSCODE is missing in Cloudflare');
      if (env.PASSCODE.trim().length < 12) throw new Fail(500, 'setup', 'PASSCODE in Cloudflare is too short. Use at least 12 characters');
      let given = ''; try { given = decodeURIComponent((req.headers.get('Authorization') || '').replace(/^Bearer /, '')) } catch {}
      if (!await passes(given.trim(), env.PASSCODE.trim())) { await new Promise(r => setTimeout(r, 1000)); throw new Fail(401, 'passcode', 'Wrong passcode') }
      const { tool, input } = await req.json().catch(() => ({}));
      if (!Object.hasOwn(tools, tool)) throw new Fail(400, 'bad_request', 'unknown request');
      return send(200, { payload: await tools[tool](env, input || {}) });
    } catch (e) {
      return e instanceof Fail ? send(e.status, { error: { code: e.code, message: e.message } }) : send(500, { error: { code: 'server_unavailable', message: 'Something went wrong' } });
    }
  },
};
