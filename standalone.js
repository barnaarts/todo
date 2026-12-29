// Lets the app run outside Claude: sends its Notion calls to the go-between (worker.js), with a passcode kept on this device.
(() => {
  const API = 'https://todo.crimson-shadow-231d.workers.dev/'; // address of the Cloudflare Worker
  const KEY = 'todo-passcode', SEND = { method: 'POST' };
  let code = '', gate = null;
  try { code = localStorage.getItem(KEY) || '' } catch {}
  const call = async (body, pass) => {
    let r, j;
    try { r = await fetch(API, { ...SEND, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + encodeURIComponent(pass) }, body: JSON.stringify(body) }); j = await r.json() }
    catch { throw { code: 'offline', message: 'could not be reached. Check your internet connection.' } }
    if (!r.ok) throw j.error || { message: 'unknown error' };
    return j;
  };
  const ask = () => gate ??= new Promise(done => {
    const d = document.createElement('div');
    d.id = 'gate';
    d.innerHTML = `<style>#gate{position:fixed;inset:0;z-index:9;background:#fff;color:#10183a;color-scheme:light;display:grid;place-content:center;justify-items:center;padding:24px}
#gate img{width:150px;height:150px}#gate form{display:grid;gap:12px;width:min(320px,86vw);margin-top:18px}
#gate input{border:1px solid #8a93b5;padding:0 14px;width:100%}#gate button{background:#ffd83d;border:0;font-weight:700}#gate p{margin:0;text-align:center;min-height:1.5em}</style>
<img src="apple-touch-icon.png" alt="To do"><form><input id="gate-code" type="password" autocomplete="current-password" aria-label="Passcode" placeholder="Passcode"><button>Open</button><p role="alert"></p></form>`;
    document.body.append(d);
    const f = d.querySelector('form'), i = d.querySelector('input'), b = d.querySelector('button'), p = d.querySelector('p');
    f.onsubmit = async e => {
      e.preventDefault(); const v = i.value.trim(); if (!v || b.disabled) return;
      b.disabled = true; p.textContent = 'Checking';
      try {
        await call({ tool: 'notion-query-data-sources', input: {} }, v);
        code = v; try { localStorage.setItem(KEY, v) } catch {}
        d.remove(); gate = null; done();
      } catch (x) { p.textContent = x.code === 'passcode' ? 'Wrong passcode. Try again.' : 'Not working yet: ' + x.message; b.disabled = false }
    };
    i.focus();
  });
  const callTool = async (server, tool, input) => {
    if (!API) throw { message: 'the app is not connected yet.' };
    if (!code) await ask();
    try { return await call({ tool, input }, code) }
    catch (e) {
      if (e.code !== 'passcode') throw e; // refused before anything ran, so sending it again is safe
      code = ''; try { localStorage.removeItem(KEY) } catch {}
      await ask(); return call({ tool, input }, code);
    }
  };
  window.claude = { use: async name => name === 'mcp' ? { callTool } : null };
})();
