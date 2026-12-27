// Standalone mode: when the page is not inside claude.ai, provide the same `claude.use('sample')`
// interface the app uses, backed by the Anthropic SDK and the user's own API key (kept in this browser only).
(function () {
  if (window.claude) return;               // inside claude.ai: the platform provides it
  window.__standalone = true;
  const KEY = 'jtrip.apikey';
  const SDK = 'https://esm.sh/@anthropic-ai/sdk@1.25.0';
  let sdkP = null;
  const getSDK = () => sdkP || (sdkP = import(SDK).then(m => m.default || m.Anthropic));

  // ---- key dialog (plain DOM so it works before React mounts) ----
  function keyDialog(note) {
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.className = 'keymodal';
      wrap.innerHTML = `<div class="keybox" role="dialog" aria-modal="true" aria-labelledby="kt">
        <h3 id="kt">Connect Claude</h3>
        <p class="note"></p>
        <p>Paste an Anthropic API key. It stays in this browser on this device and is sent only to Anthropic.</p>
        <p class="fb">Get one at <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com → API keys</a>. Calls use pay-as-you-go credit, usually a few cents each.</p>
        <input type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" aria-label="API key" />
        <div class="row"><button class="btn red" data-k="save">Save key</button><button class="btn" data-k="cancel">Not now</button>
        ${localStorage.getItem(KEY) ? '<button class="btn" data-k="forget">Forget saved key</button>' : ''}</div></div>`;
      wrap.querySelector('.note').textContent = note || '';
      document.body.appendChild(wrap);
      const inp = wrap.querySelector('input'); setTimeout(() => inp.focus(), 30);
      const done = v => { wrap.remove(); resolve(v); };
      wrap.addEventListener('click', e => {
        const k = e.target?.dataset?.k;
        if (k === 'save') { const v = inp.value.trim(); if (v) { localStorage.setItem(KEY, v); done(v); } else inp.focus(); }
        else if (k === 'cancel' || e.target === wrap) done(null);
        else if (k === 'forget') { localStorage.removeItem(KEY); done(null); }
      });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') wrap.querySelector('[data-k="save"]').click(); if (e.key === 'Escape') done(null); });
    });
  }
  window.__claudeKeyDialog = () => keyDialog();

  async function ensureKey() {
    let k = localStorage.getItem(KEY);
    if (!k) k = await keyDialog('The Claude buttons need an API key when the planner runs outside claude.ai.');
    if (!k) throw { code: 'no_key', message: 'No Claude API key yet: tap the button again to add one.' };
    return k;
  }

  function mapErr(e) {
    if (e && e.code && !e.status) return e;
    const st = e?.status;
    const msg = String(e?.error?.error?.message || e?.message || '');
    if (e?.name === 'AbortError' || /abort/i.test(e?.constructor?.name || '')) return { code: 'cancelled', message: 'Stopped' };
    if (st === 401 || st === 403) { localStorage.removeItem(KEY); return { code: 'bad_key', message: 'That API key was rejected. Tap again to enter a new one.' }; }
    if (st === 429) return { code: 'rate_limited', message: 'Too many requests, try again in a minute.' };
    if (/credit balance/i.test(msg)) return { code: 'no_credit', message: 'The API account is out of credit (add some under Billing).' };
    if (st === 400) return { code: 'invalid_request', message: msg.slice(0, 160) };
    return { code: 'upstream_error', message: msg.slice(0, 160) || 'Connection problem' };
  }

  // The reply's final text: what Claude wrote after its last web search.
  function finalText(content) {
    let last = -1;
    content.forEach((b, i) => { if (/tool_result$/.test(b.type)) last = i; });
    return content.slice(last + 1).filter(b => b.type === 'text').map(b => b.text).join('');
  }

  async function run(input, opts = {}) {
    const key = await ensureKey();
    const Anthropic = await getSDK();
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    const messages = typeof input === 'string' ? [{ role: 'user', content: input }] : input.map(m => ({ role: m.role, content: m.content }));
    const params = {
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: opts.modelTier === 'quick' ? 'low' : 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    };
    if (opts.webSearch) params.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 }];
    const conv = [...messages]; let resp, container;
    for (let i = 0; i < 4; i++) {
      try { resp = await client.beta.messages.create({ ...params, messages: conv, ...(container ? { container } : {}) }, { signal: opts.signal }); }
      catch (e) { throw mapErr(e); }
      if (resp.container?.id) container = resp.container.id;
      if (resp.stop_reason !== 'pause_turn') break;
      conv.push({ role: 'assistant', content: resp.content });
    }
    if (resp.stop_reason === 'refusal') throw { code: 'refused', message: 'Claude declined this one.' };
    const sources = [];
    for (const b of resp.content) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (r.url) sources.push({ url: r.url, title: r.title || '' });
    const text = finalText(resp.content);
    if (!text.trim()) throw { code: 'empty_completion', message: 'Claude returned nothing.' };
    return { text, truncated: resp.stop_reason === 'max_tokens', sources };
  }

  function parseJSON(t) {
    const tries = [t, (t.match(/```(?:json)?\s*([\s\S]*?)```/) || [])[1]];
    const a = t.search(/[\[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (a >= 0 && b > a) tries.push(t.slice(a, b + 1));
    for (const x of tries) { if (!x) continue; try { return JSON.parse(x); } catch (e) {} }
    throw { code: 'invalid_json', message: 'Claude’s answer wasn’t in the expected format.', text: t };
  }

  const sample = (input, opts) => run(input, opts);
  sample.json = async (input, opts) => parseJSON((await run(input, opts)).text);
  sample.limits = async () => ({ maxPromptBytes: 262144, webSearch: { maxSearches: 5 } });
  Object.freeze(sample);

  window.claude = Object.freeze({ use: async name => (name === 'sample' ? sample : null) });
})();
