// Version Mac : remplace les services de claude.ai par le serveur local.
(() => {
  const api = async (method, url, body) => {
    const r = await fetch(url, { method, body, headers: { 'X-Coach': '1' } });
    if (!r.ok) throw { code: 'unavailable' };
    return r.json();
  };
  let base = null;
  const subs = {}, loading = () => base || (base = api('GET', '/api/db'));
  const emit = (col, all) => subs[col] && subs[col]({ docs: Object.entries(all[col] || {}).map(([id, v]) => ({ id, data: () => v })), metadata: { fromCache: false, hasPendingWrites: false } });
  const db = { collection: col => ({
    onSnapshot: (next, error) => { subs[col] = next; loading().then(all => emit(col, all), error); },
    doc: id => ({
      set: async v => { await api('PUT', `/api/db/${col}/${id}`, JSON.stringify(v)); const all = await loading(); (all[col] = all[col] || {})[id] = v; emit(col, all); },
      delete: async () => { await api('DELETE', `/api/db/${col}/${id}`); const all = await loading(); delete (all[col] || {})[id]; emit(col, all); }
    })
  }) };

  const b64 = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(blob); });
  const parseJSON = t => {
    for (const c of [t, (t.match(/```(?:json)?\s*([\s\S]*?)```/) || [])[1], t.slice(t.search(/[[{]/), Math.max(t.lastIndexOf(']'), t.lastIndexOf('}')) + 1)]) {
      try { if (c) return JSON.parse(c); } catch { /* essai suivant */ }
    }
    throw { code: 'invalid_json' };
  };
  const ask = async (prompt, images = []) => (await api('POST', '/api/sample', JSON.stringify({ prompt, images: await Promise.all(images.map(b64)) }))).text;
  const sample = async (input, o = {}) => {
    let prompt = typeof input === 'string' ? input : input.map(m => `${m.role === 'user' ? 'UTILISATEUR' : 'COACH'} : ${m.content}`).join('\n\n');
    if (o.tools) prompt += `\n\nActions possibles dans l'application : ${JSON.stringify(o.tools.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })))}\nSi une action est utile et voulue par l'utilisateur, termine par une dernière ligne « ACTIONS: » suivie d'un tableau JSON [{"name":"","input":{}}]. Sinon n'écris pas cette ligne.`;
    let text = await ask(prompt, o.images);
    const i = o.tools ? text.lastIndexOf('ACTIONS:') : -1;
    if (i >= 0) {
      let actions = [];
      try { actions = parseJSON(text.slice(i + 8)); } catch { /* réponse sans action exploitable */ }
      text = text.slice(0, i).trim() || 'C’est fait.';
      for (const a of actions) {
        const tool = o.tools.find(t => t.name === a.name && t.name !== 'lire_planning');
        if (tool) await tool.execute(a.input || {});
      }
    }
    if (o.onText) o.onText({ text });
    return { text };
  };
  sample.json = async (prompt, o = {}) => parseJSON(await ask(prompt, o.images));
  sample.limits = async () => ({ images: { maxCount: 6 }, tools: {} });

  const assets = {
    upload: async blob => api('POST', '/api/asset', blob),
    delete: async id => api('DELETE', `/api/asset/${id}`)
  };
  const downloads = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); } };
  window.claude = { use: async n => ({ db, sample, assets, downloads }[n] || null) };
})();
