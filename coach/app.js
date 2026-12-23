(() => {
'use strict';
const P = window.PROGRAM;
const $ = id => document.getElementById(id);
const view = $('view');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const r0 = v => Math.round(num(v));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseDay = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return iso(d); };
const frDay = s => parseDay(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o || {}));

const DEFAULT_PROFILE = { height: 175, startWeight: 80, age: 30, startDate: iso(new Date()), goalDate: addDays(iso(new Date()), 270), kcal: 2300, protein: 150, fat: 70, carbs: 265, steps: 9000, budget: 50, schedule: {} };

/* ---------- état ---------- */
const data = { days: {}, workouts: {}, receipts: {}, checkins: {}, app: {} };
const ui = { tab: 'today', date: iso(new Date()), session: '', busy: {}, drafts: {} };
let db = null, assets = null, sample = null, downloads = null, limits = null, ready = false;

const SLOTS = [['pdj', 'Petit-déjeuner', 0], ['collation', 'Collation', 2], ['dej', 'Déjeuner', 3], ['snack', 'Snack', 5], ['shaker', 'Shaker pré-séance', 6], ['diner', 'Dîner', 7], ['nuit', 'Avant de dormir', 8]];
const slotNow = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 10 ? 'pdj' : h < 12 ? 'collation' : h < 15 ? 'dej' : h < 18 ? 'snack' : h < 20.5 ? 'shaker' : h < 22.5 ? 'diner' : 'nuit'; };
const baseline = () => data.app.baseline || {};
const profile = () => ({ ...DEFAULT_PROFILE, ...(data.app.profile || {}) });
const pantry = () => (data.app.pantry && data.app.pantry.items) || [];
const chat = () => ({ msgs: [], notes: [], ...(data.app.chat || {}) });
const typeOf = date => P.week[parseDay(date).getDay()];

function toast(msg) { $('toast').textContent = msg; clearTimeout(toast.t); toast.t = setTimeout(() => { $('toast').textContent = ''; }, 3500); }

/* ---------- stockage : une file d'écriture par document ---------- */
const queues = {}, unsaved = {};
function save(col, id, mutate) {
  if (!ready) { toast('Données pas encore chargées, réessaie dans un instant.'); return Promise.resolve(false); }
  const doc = clone(data[col][id]);
  mutate(doc);
  data[col][id] = doc;
  render();
  if (!db) return Promise.resolve(true);
  const key = col + '/' + id;
  const body = clone(doc);
  unsaved[key] = { n: ((unsaved[key] || {}).n || 0) + 1, body };
  queues[key] = (queues[key] || Promise.resolve()).then(() => db.collection(col).doc(id).set(body))
    .then(() => true, e => { toast('Enregistrement impossible (' + (e.code || 'erreur') + '). Réessaie.'); return false; })
    .then(ok => { if (--unsaved[key].n === 0) delete unsaved[key]; return ok; });
  return queues[key];
}
function remove(col, id) {
  delete data[col][id];
  render();
  if (db) db.collection(col).doc(id).delete().catch(() => toast('Suppression impossible.'));
}

async function boot() {
  const c = window.claude;
  const use = async n => { try { return c ? await c.use(n) : null; } catch { return null; } };
  use('sample').then(async s => { sample = s; if (s) limits = await s.limits().catch(() => null); render(); });
  use('assets').then(a => { assets = a; render(); });
  use('downloads').then(d => { downloads = d; render(); });
  db = await use('db');
  if (!db) {
    ready = true;
    $('status').textContent = 'Aperçu sans base de données : rien ne sera conservé. Ouvre l’application depuis claude.ai.';
    return render();
  }
  const waiting = new Set(Object.keys(data));
  const slow = setTimeout(() => { if (!ready) $('status').textContent = 'Les données ne répondent pas encore. La saisie est bloquée pour ne rien écraser.'; }, 10000);
  Object.keys(data).forEach(col => db.collection(col).onSnapshot(snap => {
    const next = {};
    snap.docs.forEach(d => { next[d.id] = clone(d.data()); });
    // une écriture encore en file prime sur ce que la base vient de renvoyer
    Object.keys(unsaved).forEach(k => { const [c, id] = k.split('/'); if (c === col) next[id] = clone(unsaved[k].body); });
    data[col] = next;
    if (!snap.metadata.fromCache) waiting.delete(col);
    const first = !waiting.size && !ready;
    if (first) { ready = true; clearTimeout(slow); $('status').textContent = ''; }
    render();
    if (first) autoPop();
  }, e => { $('status').textContent = 'Base de données indisponible (' + e.code + '). Recharge la page plus tard.'; }));
}

/* ---------- calculs ---------- */
function totals(date) {
  const meals = (data.days[date] && data.days[date].meals) || [];
  return meals.reduce((t, m) => ({ kcal: t.kcal + num(m.kcal), p: t.p + num(m.p), c: t.c + num(m.c), f: t.f + num(m.f) }), { kcal: 0, p: 0, c: 0, f: 0 });
}
function weights() {
  const w = {};
  Object.entries(data.days).forEach(([d, v]) => { if (num(v.weight) > 0) w[d] = num(v.weight); });
  Object.entries(data.checkins).forEach(([d, v]) => { if (num(v.weight) > 0) w[d] = num(v.weight); });
  return Object.entries(w).sort();
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
function trend() {
  const w = weights(), today = iso(new Date());
  const between = (a, b) => w.filter(([d]) => d > addDays(today, -a) && d <= addDays(today, -b)).map(x => x[1]);
  const now = avg(between(7, 0)), prev = avg(between(21, 14));
  if (now === null || prev === null) return { now, rate: null };
  return { now, rate: (now - prev) / 2 };
}
function advice() {
  const t = trend();
  if (t.rate === null) return null;
  const pct = t.rate / t.now * 100;
  if (pct > -0.2) return { delta: -150, text: `Ton poids moyen ne descend presque pas (${t.rate.toFixed(2)} kg/semaine). Retire 150 kcal, plutôt sur les féculents ou les amandes.` };
  if (pct < -1) return { delta: 150, text: `Tu perds trop vite (${t.rate.toFixed(2)} kg/semaine), tu risques de perdre du muscle. Ajoute 150 kcal.` };
  return { delta: 0, text: `Bon rythme : ${t.rate.toFixed(2)} kg/semaine. Ne change rien.` };
}
function lastPerf(exId, before) {
  const d = Object.keys(data.workouts).filter(k => k < before).sort().reverse()
    .find(k => ((data.workouts[k].ex || {})[exId] || []).some(s => s && (s.kg || s.reps)));
  return d ? { date: d, sets: data.workouts[d].ex[exId] } : null;
}
// répétitions visées série par série : « 20, 15, 12 » ou fourchette « 8-12 » (le haut)
function targets(reps, n) {
  if (/min| s|max/.test(reps)) return null;
  const v = String(reps).match(/\d+/g).map(Number);
  if (reps.includes(',')) return Array.from({ length: n }, (_, i) => v[Math.min(i, v.length - 1)]);
  return Array(n).fill(v[v.length - 1]);
}
function suggestion(e, last) {
  const b = baseline()[e.id];
  if (!last && b && !num(b.kg) && b.reps) return `Avant : ${b.reps} (poids du corps). Reprends sans aller à l’échec la première semaine.`;
  if (!last && b && num(b.kg) && !b.reps) return `Avant : ${b.kg} kg. Après une pause, reprends vers ${Math.round(num(b.kg) * .7 / 2.5) * 2.5} kg.`;
  if (!last && b && num(b.kg)) return `Avant : ${b.kg} kg × ${b.reps || '?'}. Après une pause, reprends vers ${Math.round(num(b.kg) * .7 / 2.5) * 2.5} kg et remonte chaque semaine.`;
  if (!last) return 'Première fois : trouve une charge avec 2-3 répétitions en réserve.';
  const sets = last.sets.filter(s => s && (s.kg || s.reps));
  const txt = sets.map(s => `${s.kg || 0}×${s.reps || '?'}`).join(' · ');
  const goal = targets(e.reps, e.sets);
  if (goal && sets.length >= e.sets && goal.every((t, i) => num(sets[i].reps) >= t) && sets.some(s => num(s.kg) > 0))
    return `Dernière fois ${txt}. Tu as tout validé : monte de 2,5 kg.`;
  return `Dernière fois ${txt}. Vise 1 répétition de plus.`;
}

/* ---------- composants ---------- */
const meter = (label, val, goal, unit) => `<div class="meter"><span class="mute">${label}</span><b>${r0(val)} <span class="mute">/ ${r0(goal)} ${unit}</span></b><div class="bar"><i class="${val > goal * 1.07 ? 'over' : ''}" style="width:${Math.min(100, goal ? val / goal * 100 : 0)}%"></i></div></div>`;
const macros = date => { const t = totals(date), p = profile(); return `<div class="meters">${meter('Calories', t.kcal, p.kcal, 'kcal')}${meter('Protéines', t.p, p.protein, 'g')}${meter('Glucides', t.c, p.carbs, 'g')}${meter('Lipides', t.f, p.fat, 'g')}</div>`; };
const dateNav = () => `<div class="row between wide"><button data-act="day" data-n="-1" aria-label="Jour précédent">‹</button><h2>${esc(frDay(ui.date))}</h2><button data-act="day" data-n="1" aria-label="Jour suivant">›</button></div>`;
const draft = id => esc(ui.drafts[id] || '');
const aiBtn = (act, label, key) => sample
  ? `<button class="primary" data-act="${act}" ${ui.busy[key || act] ? 'disabled' : ''}>${ui.busy[key || act] ? 'Analyse en cours…' : label}</button>`
  : '<span class="mute">Analyse IA indisponible dans cette vue.</span>';

const mealLine = m => `<li><span class="grow">${esc(m.label)}<br><span class="mute">${r0(m.kcal)} kcal, ${r0(m.p)} g prot${m.note ? '. ' + esc(m.note) : ''}</span></span><button class="ghost" data-act="delMeal" data-id="${esc(m.id)}">Retirer</button></li>`;
// photos de l'utilisateur : le premier point et le plus récent, de face et de dos
function comparatif() {
  const pts = Object.entries(data.checkins).filter(([, c]) => c.photos && (c.photos.face || c.photos.dos)).sort((x, y) => x[0].localeCompare(y[0]));
  if (!pts.length) return '';
  const first = pts[0], last = pts.length > 1 ? pts[pts.length - 1] : null;
  const vue = (pt, k, titre) => pt && pt[1].photos[k] ? `<figure><img src="/_blob/${esc(pt[1].photos[k])}" alt="${titre}, ${k}"><figcaption><b>${titre}</b>${esc(frDay(pt[0]))}${pt[1].weight ? `, ${esc(pt[1].weight)} kg` : ''}</figcaption></figure>` : `<figure><div class="vide">Ta prochaine photo de ${k}</div><figcaption><b>${titre}</b>Point de la semaine</figcaption></figure>`;
  return `<section class="card wide"><h3>Avant et maintenant</h3><div class="compare">${['face', 'dos'].map(k => vue(first, k, 'Départ') + vue(last, k, 'Maintenant')).join('')}</div></section>`;
}

// autocollants de motivation : forme découpée, bord blanc
function stickers() {
  const t = (y, size, txt, fill = '#fff', x = 100) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle">${txt}</text>`;
  const cut = 'stroke="#fff" stroke-width="9" stroke-linejoin="round"';
  const burst = Array.from({ length: 32 }, (_, i) => { const r = i % 2 ? 80 : 94, g = i * Math.PI / 16; return `${(100 + r * Math.cos(g)).toFixed(1)},${(100 + r * Math.sin(g)).toFixed(1)}`; }).join(' ');
  return `<div class="stickers" aria-label="Autocollants de motivation">
    <svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="#22252c" ${cut}/><circle cx="100" cy="100" r="66" fill="none" stroke="var(--push)" stroke-width="20"/><circle cx="100" cy="100" r="17" fill="#c9ced8"/>${t(68, 26, 'PAS DE')}${t(148, 26, 'PAUSE')}</svg>
    <svg viewBox="0 0 200 200"><polygon points="${burst}" fill="var(--push)" ${cut}/>${t(98, 58, 'J1')}${t(132, 27, 'on y va')}</svg>
    <svg viewBox="0 0 200 200"><path d="M100 8C112 52 170 68 170 126a70 66 0 0 1-140 0c0-30 18-46 30-62 2 20 10 28 20 32C68 62 84 30 100 8Z" fill="#fff" ${cut}/>${t(138, 34, 'BRÛLE', '#e11d1d')}${t(166, 22, 'le gras', '#000')}</svg>
    <svg viewBox="0 0 200 200"><path d="M100 8 182 40v62c0 46-36 74-82 90-46-16-82-44-82-90V40Z" fill="#000" ${cut}/>${t(82, 30, 'DISCIPLINE')}${t(114, 22, 'avant')}${t(146, 28, 'l’envie')}</svg>
    <svg viewBox="0 0 200 200"><rect x="10" y="44" width="180" height="112" rx="56" fill="#e11d1d" ${cut}/>${t(96, 34, 'ATHLÈTE')}${t(132, 34, 'HYBRIDE')}</svg>
    <svg viewBox="0 0 200 200"><path d="M18 30h164v108H112l-42 40 8-40H18Z" fill="#fff" ${cut}/>${t(76, 30, 'UNE SÉRIE', '#000')}${t(116, 30, 'DE PLUS', '#e11d1d')}</svg>
  </div>`;
}

function mealsCard(meals) {
  const known = SLOTS.map(s => s[0]);
  const other = meals.filter(m => !known.includes(m.slot));
  const p = profile(), sum = k => meals.reduce((s, m) => s + num(m[k]), 0);
  const day = [['Calories', sum('kcal'), p.kcal, 'kcal'], ['Protéines', sum('p'), p.protein, 'g']];
  return `<section class="card wide" id="meals"><h3>Mes repas</h3><div class="daysum">${day.map(([l, v, m, u]) => `<div class="meter"><div class="row between"><span>${l} du jour</span><span><b>${r0(v)}</b> <span class="mute">/ ${r0(m)} ${u}</span></span></div><div class="bar"><i style="width:${Math.min(100, m ? v / m * 100 : 0)}%"></i></div><span class="mute">${v <= m ? `Reste ${r0(m - v)} ${u}` : `${r0(v - m)} ${u} en plus`}</span></div>`).join('')}</div><div class="slots">${SLOTS.map(([k, label, i]) => {
    const list = meals.filter(m => m.slot === k), open = ui.slot === k;
    return `<div class="slot"><div class="row between"><b>${label}</b><div class="row">${list.length ? `<span class="mute">${r0(list.reduce((s, m) => s + num(m.kcal), 0))} kcal, ${r0(list.reduce((s, m) => s + num(m.p), 0))} g prot</span>` : ''}<button data-act="ideas" data-s="${k}">Idées</button><button data-act="openSlot" data-s="${k}" aria-expanded="${open}">${open ? 'Fermer' : 'Ajouter'}</button></div></div>
    ${list.length ? `<ul class="list">${list.map(mealLine).join('')}</ul>` : ''}
    ${open ? `<div class="adder"><textarea id="slot-text" data-draft aria-label="Ce que tu as mangé (${label})" placeholder="Ex : 200 g de poulet, riz, haricots verts, 1 c. à soupe d’huile">${draft('slot-text')}</textarea>
      <label class="f">Photo de l’assiette (facultatif)<input type="file" id="slot-photo" accept="image/jpeg,image/png,image/webp"></label>
      <div class="row">${aiBtn('slotMeal', 'Calculer et ajouter', 'meal')}</div></div>` : ''}</div>`;
  }).join('')}${other.length ? `<div class="slot"><b>Autres</b><ul class="list">${other.map(mealLine).join('')}</ul></div>` : ''}</div></section>`;
}
function howto(e) {
  const h = window.HOWTO[e.id], b = baseline()[e.id] || {};
  const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(e.name.replace(/\(.*\)/, '') + ' exécution musculation');
  return `<details><summary>Comment faire</summary>${h ? `<div class="how"><p><b>Muscles :</b> ${h.muscles}</p><ol>${h.steps.map(s => `<li>${s}</li>`).join('')}</ol><p class="warn">À éviter : ${h.avoid}</p><p class="mute">Repos entre les séries : ${h.rest}</p></div>` : ''}${h ? `<p><a href="${url}" target="_blank" rel="noopener">Voir des vidéos sur YouTube</a></p>` : '<p class="mute">Pas encore de fiche pour cet exercice.</p>'}</details>
    <div class="row base"><span class="mute">Ma dernière charge avant le programme</span><label class="f">kg<input id="b-${e.id}-kg" inputmode="decimal" data-chg="base" data-ex="${e.id}" data-k="kg" value="${esc(b.kg || '')}"></label><label class="f">reps<input id="b-${e.id}-r" inputmode="numeric" data-chg="base" data-ex="${e.id}" data-k="reps" value="${esc(b.reps || '')}"></label></div>`;
}

function renderPop() {
  const p = profile(), t = totals(ui.date), left = p.kcal - t.kcal, leftP = p.protein - t.p;
  const label = SLOTS.find(x => x[0] === ui.popSlot)[1];
  const row = (m, i, src) => `<li><span class="grow">${esc(m.label)}<br><span class="mute">${r0(m.kcal)} kcal, ${r0(m.p)} g prot${m.kcal > left ? ' <b class="warn">dépasse ton reste</b>' : ''}</span></span><button data-act="pick" data-src="${src}" data-i="${i}">J’ai mangé ça</button></li>`;
  $('pop').innerHTML = `<div class="row between"><h2>Idées : ${label.toLowerCase()}</h2><button class="ghost" data-act="closePop" aria-label="Fermer">Fermer</button></div>
    <p class="mute">${left > 0 ? `Il te reste ${r0(left)} kcal` : 'Tu as atteint tes calories'}${leftP > 0 ? ` et ${r0(leftP)} g de protéines à trouver.` : ', protéines atteintes.'}</p>
    ${ui.popAI.length ? `<ul class="list">${ui.popAI.map((m, i) => row(m, i, 'ai')).join('')}</ul>` : ''}
    <ul class="list">${P.ideas[ui.popSlot].map((m, i) => row(m, i, 'fixed')).join('')}</ul>
    <div class="row">${sample ? `<button class="primary" data-act="popAI" ${ui.busy.popAI ? 'disabled' : ''}>${ui.busy.popAI ? 'Je cherche…' : 'Idées avec mon placard'}</button>` : ''}<button data-act="popOther">J’ai mangé autre chose</button></div>`;
}
function openPop(slot) {
  ui.popSlot = slot; ui.popAI = [];
  renderPop();
  if (!$('pop').open) $('pop').showModal();
}
/* Une seule proposition automatique par repas et par jour, si rien n'est noté. */
function autoPop() {
  const date = iso(new Date()), slot = slotNow(), key = 'pop-' + date + '-' + slot;
  if (!db || ui.tab !== 'today' || ui.date !== date || date < profile().startDate || $('pop').open) return;
  if (((data.days[date] || {}).meals || []).some(m => m.slot === slot)) return;
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch { /* stockage indisponible */ }
  openPop(slot);
}

const runStage = date => P.runs[Math.min(P.runs.length - 1, Object.keys(data.days).filter(k => k < date && (data.days[k].checks || {}).course).length)];
function runCard(date, d) {
  const [session, min] = runStage(date);
  return `<section class="card wide stripe" style="--c:var(--legs)"><h3>Course du jour (≈ ${min} min)</h3>
    <p><b>${session}</b></p><p class="mute">5 min de marche avant et après. Sans t’arrêter : allure lente, où tu peux parler. Chaussures de running avec amorti. Stop si la fesse ou la jambe tire.</p>
    <div class="row"><label class="f">Distance (km)<input id="d-runKm" inputmode="decimal" data-chg="dayField" data-k="runKm" value="${esc(d.runKm || '')}"></label><label class="f">Durée (min)<input id="d-runMin" inputmode="decimal" data-chg="dayField" data-k="runMin" value="${esc(d.runMin || '')}"></label></div></section>`;
}

/* ---------- vues ---------- */
const views = {
  today() {
    const meals = (data.days[ui.date] || {}).meals || [];
    const p = profile(), date = ui.date, d = data.days[date] || {}, type = typeOf(date), t = P.types[type];
    const checks = d.checks || {};
    const items = [['creatine', 'Créatine 3 g'], ['zma', 'ZMA']];
    if (t.train) items.unshift(['cardio', 'Cardio 12/3/30'], ['shaker', 'Shaker pré-séance'], ['seance', 'Séance faite']);
    if (t.pompes) items.push(['pompes', '50 pompes']);
    if (!t.train) items.push(['etir', 'Étirements'], t.run ? ['course', 'Course faite'] : ['marche', 'Marche 30-45 min']);
    const done = items.filter(([k]) => checks[k]).length;
    const sched = (p.schedule[type] || P.schedule[type]).split('\n').map(l => l.split('|').map(x => x.trim()));
    const tot = totals(date), left = p.kcal - tot.kcal, leftP = p.protein - tot.p;
    const monday = addDays(date, -((parseDay(date).getDay() + 6) % 7));
    const strip = Array.from({ length: 7 }, (_, i) => {
      const x = addDays(monday, i), ty = P.types[typeOf(x)], v = data.days[x] || {};
      const logged = (v.meals || []).length || Object.values(v.checks || {}).some(Boolean);
      return `<button class="day ${x === date ? 'on' : ''}" style="--c:var(--${ty.color})" data-act="goto" data-d="${x}" aria-label="${esc(frDay(x))}, ${ty.label}${logged ? ', noté' : ''}"><span>${parseDay(x).toLocaleDateString('fr-FR', { weekday: 'short' })}</span><b>${parseDay(x).getDate()}</b><small>${ty.label.replace(' actif', '')}</small>${logged ? '<i></i>' : ''}</button>`;
    }).join('');
    const w = weights(), now = w.length ? w[w.length - 1][1] : p.startWeight, goal = 75;
    const pct = Math.max(0, Math.min(100, (p.startWeight - now) / ((p.startWeight - goal) || 1) * 100));
    const s = P.sessions[type];
    const ring = (r, val, max, col) => { const c = 2 * Math.PI * r, k = Math.min(1, max ? val / max : 0); return `<circle cx="80" cy="80" r="${r}" class="track"/>${k > 0 ? `<circle cx="80" cy="80" r="${r}" class="arc" stroke="var(--${col})" stroke-dasharray="${c * k} ${c}" transform="rotate(-90 80 80)"/>` : ''}`; };
    const first = s && s.ex.find(e => e.id !== 'velo' && e.id !== 'velo-l');
    const logged = (data.workouts[date] || {}).ex || {};
    const plates = s ? s.ex.map(e => [e.name, (logged[e.id] || []).some(x => x && (x.kg || x.reps))]) : items.map(([k, l]) => [l, !!checks[k]]);
    const stat = (v, unit, note, val) => `<div class="stat"><p><b>${v}</b> ${unit}</p><small>${note}</small><div class="bar"><i style="width:${Math.max(0, Math.min(100, val || 0))}%"></i></div></div>`;
    const before = date < p.startDate ? `<p class="notice wide">Le programme démarre ${esc(frDay(p.startDate))}. <button data-act="goto" data-d="${esc(p.startDate)}">Voir le jour 1</button></p>` : '';
    return `${dateNav()}<div class="week wide">${strip}</div>${before}
    <section class="hero wide" style="--c:var(--${t.color})">
      <div class="hero-text">
        <h2>${t.label}</h2>
        <p class="sub">${s ? `${s.sub}. ${s.ex.length} exercices.` : t.run ? `Athlète hybride : ${runStage(date)[0]}` : 'Marche, étirements, sommeil.'}</p>
        <div class="row">${t.train ? '<button class="light" data-act="tab" data-t="train">Noter ma séance</button>' : ''}<button class="outline" data-act="addNow">Ajouter un repas</button>${sample ? '<button class="outline" data-act="heroVerdict">Bilan du jour</button>' : ''}</div>
      </div>
      ${first ? `<figure>${window.DEMO(first.id, first.name).split('<p class="muscles">')[0]}<figcaption>Pour commencer : ${esc(first.mine || first.name)}</figcaption></figure>` : ''}
      <div class="load">
        <div class="bar-steel" role="img" aria-label="${plates.filter(x => x[1]).length} sur ${plates.length} ${s ? 'exercices notés' : 'habitudes cochées'}"><span>${plates.map(([name, ok], i) => `<i class="p${i % 4} ${ok ? 'on' : ''}" title="${esc(name)}"></i>`).join('')}</span></div>
        <p>${plates.filter(x => x[1]).length} sur ${plates.length} ${s ? 'exercices notés. Un disque par exercice.' : 'habitudes cochées. Un disque par habitude.'}</p>
      </div></section>
    <div class="stats wide">${stat(now, 'kg', `objectif ${goal} kg`, pct)}${stat(r0(tot.kcal), 'kcal', `sur ${p.kcal}`, tot.kcal / p.kcal * 100)}${stat(r0(tot.p), 'g de protéines', `sur ${p.protein} g`, tot.p / p.protein * 100)}${stat(`${done}/${items.length}`, 'habitudes', 'du jour', done / items.length * 100)}</div>
    ${t.run ? runCard(date, d) : ''}
    ${mealsCard(meals)}
    <section class="card span7"><h3>Nutrition</h3><div class="plate">
        <svg viewBox="0 0 160 160" role="img" aria-label="${r0(tot.kcal)} kcal et ${r0(tot.p)} g de protéines">${ring(68, tot.kcal, p.kcal, left < -p.kcal * .07 ? 'warn' : 'accent')}${ring(50, tot.p, p.protein, 'legs')}
          <text x="80" y="80" class="big">${r0(Math.abs(left))}</text><text x="80" y="98" class="small">${left >= 0 ? 'kcal restantes' : 'kcal en trop'}</text></svg>
        <div class="legend">${[['Calories', tot.kcal, p.kcal, 'kcal', 'accent'], ['Protéines', tot.p, p.protein, 'g', 'legs'], ['Glucides', tot.c, p.carbs, 'g', 'upper'], ['Lipides', tot.f, p.fat, 'g', 'lower']].map(([l, v, m, u, col]) => `<div class="meter"><div class="row between"><span><i class="dot" style="background:var(--${col})"></i>${l}</span><span><b>${r0(v)}</b> <span class="mute">/ ${r0(m)} ${u}</span></span></div><div class="bar"><i style="width:${Math.min(100, m ? v / m * 100 : 0)}%;background:var(--${col})"></i></div></div>`).join('')}</div></div>
      <p class="mute">${leftP > 0 ? `Il te manque ${r0(leftP)} g de protéines pour ce jour.` : 'Objectif protéines atteint.'}</p></section>
    <section class="card span5"><div class="row between"><h3>Habitudes</h3><span class="pill">${done} sur ${items.length}</span></div>
      <div class="habits">${items.map(([k, l]) => `<label class="chk"><input type="checkbox" id="chk-${k}" data-chg="check" data-k="${k}" ${checks[k] ? 'checked' : ''}> ${l}</label>`).join('')}</div></section>
    <section class="card wide"><h3>Mesures du jour</h3><div class="row">
        <label class="f">Poids à jeun (kg)<input id="d-weight" inputmode="decimal" data-chg="dayField" data-k="weight" value="${esc(d.weight || '')}"></label>
        <label class="f">Pas (objectif ${p.steps})<input id="d-steps" inputmode="numeric" data-chg="dayField" data-k="steps" value="${esc(d.steps || '')}"></label>
        <label class="f">Eau (litres)<input id="d-water" inputmode="decimal" data-chg="dayField" data-k="water" value="${esc(d.water || '')}"></label>
        <label class="f">Sommeil (heures)<input id="d-sleep" inputmode="decimal" data-chg="dayField" data-k="sleep" value="${esc(d.sleep || '')}"></label>
      </div></section>
    <section class="card span7"><h3>Planning</h3><ol class="timeline">${sched.map(([h, a, b]) => `<li><span class="time">${esc(h)}</span><span class="grow"><b>${esc(a)}</b><br><span class="mute">${esc(b || '')}</span></span></li>`).join('')}</ol></section>
    <section class="card span5" id="bilan"><h3>Bilan du coach</h3>${d.verdict ? `<div class="ai">${esc(d.verdict)}</div>` : '<p class="mute">Note ta journée, puis demande le bilan : ce qui va, ce qu’il faut ajouter ou réduire.</p>'}<div class="row">${aiBtn('verdict', d.verdict ? 'Refaire le bilan' : 'Faire mon bilan')}</div></section>`;
  },

  train() {
    const date = ui.date, type = typeOf(date), w = data.workouts[date] || {};
    const sid = ui.session || w.type || (P.sessions[type] ? type : 'push');
    const s = P.sessions[sid];
    return `${dateNav()}
    <section class="card wide stripe" style="--c:var(--${sid})"><div class="row">${Object.entries(P.sessions).map(([k, v]) => `<button data-act="session" data-s="${k}" class="${k === sid ? 'primary' : ''}">${v.name}</button>`).join('')}</div>
      <p class="mute">${s.sub}${P.sessions[type] ? '' : '. Aujourd’hui c’est repos : ne note une séance que si tu la déplaces.'}</p>${s.warn ? `<p class="warn">${s.warn}</p>` : ''}</section>
    ${s.ex.map((e, n) => {
      const sets = (w.ex || {})[e.id] || [];
      const count = Math.max(e.sets, sets.length);
      const num = sid === 'pull' ? Math.max(1, n) : sid === 'upper' ? n + 1 : n + 1;
      return `<section class="card ex"><div class="row between"><h3>${num}. ${e.mine || e.name}${e.mine && e.mine !== e.name ? ` <small class="mute">${e.name}</small>` : ''}</h3><span class="pill">${e.reps.includes(',') ? `${e.sets} séries : ${e.reps}` : `${e.sets} × ${e.reps}`}</span></div>
      <p class="mute">${esc(suggestion(e, lastPerf(e.id, date)))}${e.tip ? '<br>' + e.tip : ''}</p>
      <div class="ex-body"><div>${window.DEMO(e.id, e.name)}</div><div class="ex-work">${howto(e)}
      <div class="sets">${Array.from({ length: count }, (_, i) => `<span class="mute">S${i + 1}</span>
        <input id="s-${e.id}-${i}-kg" inputmode="decimal" placeholder="kg" aria-label="${e.name} série ${i + 1} kg" data-chg="set" data-ex="${e.id}" data-i="${i}" data-k="kg" value="${esc((sets[i] || {}).kg || '')}">
        <input id="s-${e.id}-${i}-r" inputmode="numeric" placeholder="reps" aria-label="${e.name} série ${i + 1} répétitions" data-chg="set" data-ex="${e.id}" data-i="${i}" data-k="reps" value="${esc((sets[i] || {}).reps || '')}">`).join('')}</div></div></div></section>`;
    }).join('')}
    <section class="card wide"><label class="f">Ressenti, douleurs, énergie<input id="w-note" data-chg="wnote" value="${esc(w.note || '')}"></label></section>`;
  },

  food() {
    const date = ui.date, meals = (data.days[date] || {}).meals || [];
    return `${dateNav()}
    <section class="card"><h3>Qu’est-ce que tu as mangé ?</h3>
      <textarea id="meal-text" data-draft placeholder="Ex : ce midi 200 g de poulet, une assiette de riz, haricots verts, 1 c. à soupe d’huile. À 16h un skyr et une banane.">${draft('meal-text')}</textarea>
      <label class="f">Photo de l’assiette (facultatif)<input type="file" id="meal-photo" accept="image/jpeg,image/png,image/webp"></label>
      <div class="row">${aiBtn('meal', 'Calculer et ajouter')}</div>
      <details><summary>Ajout rapide (sans IA)</summary><ul class="list">${P.quick.map((q, i) => `<li><span class="grow">${q.label}<br><span class="mute">≈ ${q.kcal} kcal · ${q.p} g prot</span></span><button data-act="quick" data-i="${i}">Ajouter</button></li>`).join('')}</ul></details>
      <details><summary>Saisie manuelle</summary><div class="row">
        <label class="f">Aliment<input id="m-label" data-draft value="${draft('m-label')}"></label><label class="f">kcal<input id="m-kcal" inputmode="decimal" data-draft value="${draft('m-kcal')}"></label><label class="f">Protéines g<input id="m-p" inputmode="decimal" data-draft value="${draft('m-p')}"></label><button data-act="manual">Ajouter</button></div></details>
    </section>
    <section class="card"><h3>Total</h3>${macros(date)}
      <ul class="list">${meals.length ? meals.map(m => `<li><span class="grow">${esc(m.label)}<br><span class="mute">${r0(m.kcal)} kcal · P ${r0(m.p)} · G ${r0(m.c)} · L ${r0(m.f)}${m.note ? ' · ' + esc(m.note) : ''}</span></span><button class="ghost" data-act="delMeal" data-id="${esc(m.id)}">Retirer</button></li>`).join('') : '<li class="mute">Rien de noté pour ce jour.</li>'}</ul>
    </section>`;
  },

  shop() {
    const list = Object.entries(data.receipts).sort((a, b) => b[1].date.localeCompare(a[1].date));
    const items = pantry(), month = iso(new Date()).slice(0, 7);
    const spent = list.filter(([, r]) => r.date.startsWith(month)).reduce((s, [, r]) => s + num(r.total), 0);
    const cats = [...new Set(items.map(i => i.cat || 'autre'))].sort();
    const today = iso(new Date()), monday = addDays(today, -((parseDay(today).getDay() + 6) % 7)), budget = profile().budget;
    const week = list.filter(([, r]) => r.date >= monday && r.date <= addDays(monday, 6)).reduce((s, [, r]) => s + num(r.total), 0);
    const total = P.shopping.reduce((s, x) => s + x[2], 0);
    const aisles = [...new Set(P.shopping.map(x => x[0]))];
    return `<section class="card wide"><div class="row between"><h3>Budget de la semaine</h3><label class="f" style="flex:0 1 150px">Mon budget (€)<input id="pf-budget" inputmode="decimal" data-chg="profile" data-k="budget" value="${budget}"></label></div>
      <div class="meter"><b>${week.toFixed(2)} € <span class="mute">sur ${budget} €</span></b><div class="bar"><i class="${week > budget ? 'over' : ''}" style="width:${Math.min(100, week / budget * 100)}%"></i></div></div>
      <p class="${week > budget ? 'warn' : 'mute'}">${week > budget ? `Tu dépasses de ${(week - budget).toFixed(2)} €.` : `Il te reste ${(budget - week).toFixed(2)} € cette semaine.`}</p>
      <details><summary>Ma liste économique (≈ ${total.toFixed(0)} €)</summary><div class="slots">${aisles.map(c => `<div><h3>${c}</h3><ul class="list">${P.shopping.filter(x => x[0] === c).map(x => `<li><span class="grow">${x[1]}</span><span class="mute">≈ ${x[2].toFixed(2)} €</span></li>`).join('')}</ul></div>`).join('')}</div>
        <p class="mute">Environ 190 g de protéines par jour. Prix estimés, à corriger avec tes tickets. Whey et créatine à part, environ 5 € par semaine.</p></details></section>
    <section class="card"><h3>Envoie ton ticket</h3><p class="mute">Lidl, Carrefour, Intermarché : photo du ticket ou capture du ticket dématérialisé. Ticket long : choisis plusieurs photos.</p>
      <label class="f">Photos du ticket<input type="file" id="rc-files" accept="image/jpeg,image/png,image/webp" multiple></label>
      <textarea id="rc-text" data-draft placeholder="Ou colle ici le texte du ticket">${draft('rc-text')}</textarea>
      <div class="row">${aiBtn('receipt', 'Lire mon ticket')}</div></section>
    <section class="card"><div class="row between"><h3>Mon placard</h3><span class="pill">${spent.toFixed(2)} € ce mois-ci</span></div>
      ${items.length ? cats.map(c => `<div><h3 class="mute">${esc(c)}</h3><ul class="list">${items.filter(i => (i.cat || 'autre') === c).map(i => `<li><span class="grow">${esc(i.name)} <span class="mute">${esc(i.qty || '')}${num(i.p100) ? ` · ${r0(i.p100)} g prot, ${r0(i.kcal100)} kcal /100 g` : ''}</span></span><button class="ghost" data-act="gone" data-id="${esc(i.id)}">Fini</button></li>`).join('')}</ul></div>`).join('') : '<p class="mute">Vide pour le moment. Tes produits apparaîtront ici après le premier ticket.</p>'}
      ${items.length ? aiBtn('menu', 'Que manger avec ça ?') : ''}${data.app.menu ? `<div class="ai">${esc(data.app.menu.text)}</div>` : ''}</section>
    <section class="card wide"><h3>Tickets</h3><ul class="list">${list.length ? list.map(([id, r]) => `<li><span class="grow"><details><summary>${esc(r.store)} · ${esc(r.date)} · ${num(r.total).toFixed(2)} €</summary>${(r.items || []).map(i => `<div class="mute">${esc(i.name)} ${esc(i.qty || '')} : ${num(i.price).toFixed(2)} €</div>`).join('')}</details>${r.comment ? `<span class="mute">${esc(r.comment)}</span>` : ''}</span><button class="ghost" data-act="delReceipt" data-id="${esc(id)}">Supprimer</button></li>`).join('') : '<li class="mute">Aucun ticket.</li>'}</ul></section>`;
  },

  body() {
    const p = profile(), w = weights(), t = trend(), a = advice();
    const list = Object.entries(data.checkins).sort((x, y) => y[0].localeCompare(x[0]));
    const last = w.length ? w[w.length - 1][1] : p.startWeight;
    return `${comparatif()}<div class="pile"><section class="card"><h3>Poids</h3><div class="meters"><div class="meter"><span class="mute">Actuel</span><b>${last} kg</b></div><div class="meter"><span class="mute">Depuis le départ</span><b>${(last - p.startWeight).toFixed(1)} kg</b></div></div>
      ${chart(w, p)}<p class="mute">${a ? esc(a.text) : 'Pèse-toi le matin à jeun. Après 3 semaines de pesées, je compare les moyennes et je te dis s’il faut ajuster.'}</p>
      ${a && a.delta ? `<button class="primary" data-act="applyKcal" data-n="${a.delta}">Passer à ${p.kcal + a.delta} kcal</button>` : ''}
      ${t.now ? `<p class="mute">Moyenne 7 jours : ${t.now.toFixed(1)} kg</p>` : ''}</section>${stickers()}</div>
    <section class="card"><h3>Point de la semaine</h3><p class="mute">Une fois par semaine, même lumière, même heure, même distance. Les photos ne sont visibles que par toi.</p>
      <div class="row"><label class="f">Poids (kg)<input id="ck-weight" inputmode="decimal" data-draft value="${draft('ck-weight')}"></label></div>
      ${assets ? ['face', 'profil', 'dos'].map(k => `<label class="f">Photo de ${k}<input type="file" id="ph-${k}" accept="image/jpeg,image/png,image/webp"></label>`).join('') : '<p class="mute">Envoi de photos indisponible dans cette vue.</p>'}
      <button class="primary" data-act="checkin" ${ui.busy.checkin ? 'disabled' : ''}>${ui.busy.checkin ? 'Envoi…' : 'Enregistrer mon point'}</button></section>
    ${list.map(([d, c], i) => `<section class="card wide"><div class="row between"><h3>${esc(frDay(d))}</h3><span class="mute">${c.weight ? esc(c.weight) + ' kg' : ''} ${c.waist ? '· taille ' + esc(c.waist) + ' cm' : ''} ${c.arm ? '· bras ' + esc(c.arm) + ' cm' : ''}</span></div>
      <div class="photos">${['face', 'profil', 'dos'].map(k => (c.photos || {})[k] ? `<img src="/_blob/${esc(c.photos[k])}" alt="Photo ${k} du ${esc(d)}">` : '').join('')}${(c.autres || []).map(id => `<img src="/_blob/${esc(id)}" alt="Autre photo du ${esc(d)}">`).join('')}</div>
      ${c.analysis ? `<div class="ai">${esc(c.analysis)}</div>` : ''}
      <div class="row">${Object.keys(c.photos || {}).length && limits && limits.images ? `<button data-act="analyse" data-d="${esc(d)}" ${ui.busy['an' + d] ? 'disabled' : ''}>${ui.busy['an' + d] ? 'Analyse…' : (i < list.length - 1 ? 'Comparer avec la semaine précédente' : 'Analyser mes photos')}</button>` : ''}<button class="ghost" data-act="delCheckin" data-d="${esc(d)}">Supprimer ce point</button></div></section>`).join('')}`;
  },

  plan() {
    const p = profile();
    const table = (head, rows) => `<div class="tbl"><table>${head ? `<tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>` : ''}${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
    return `<section class="card wide"><h3>Mon chemin</h3>${table(['Phase', 'Quand', 'Objectif', 'Priorité'], [['1. Installer le rythme', 'semaines 1 à 6', 'environ 78 kg', 'Ne rater aucune séance, tout noter'], ['2. Sécher', 'mois 2 à 6', '74-76 kg', 'Régularité, protéines, pas'], ['3. Construire', 'ensuite', 'plus de force', 'Manger un peu plus, prendre du muscle']])}
      <p><b>Chaque jour :</b> environ ${p.kcal} kcal, ${p.protein} g de protéines, ${p.steps} pas et 7 h de sommeil.</p>
      <p><b>Chaque semaine :</b> les 5 séances, la course du dimanche, les pompes, et une répétition ou un peu de poids en plus quand c’est possible.</p>
      <p><b>Pour le V :</b> Lat pulldowns, Pull ups, Shoulder Press et Shoulder flys. Mets-y ton meilleur effort.</p></section>
    <section class="card wide"><h3>Corriger la trajectoire</h3><p class="mute">Tous les 15 jours, sur la moyenne de ton poids.</p>${table(['Ce que tu vois', 'Ce qu’on fait'], [['Environ 0,5 kg perdu par semaine', 'On ne change rien'], ['Le poids ne bouge plus pendant 3 semaines', 'Environ 150 kcal en moins'], ['Plus de 0,8 kg par semaine après le 1er mois, ou charges en chute', 'Environ 150 kcal en plus']])}<p class="mute">Un bilan avec photos et charges tous les trois mois.</p></section>
    <section class="card wide"><h3>Ce qui est réaliste</h3><p>Départ ${p.startWeight} kg pour ${p.height / 100} m. Fourchettes estimées, pas des promesses.</p>
      <p class="mute">La régularité compte plus que la perfection : la tendance du poids sur plusieurs semaines reste le vrai juge.</p></section>
    <section class="card wide"><h3>Semaine type</h3>${table(['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'], [[1, 2, 3, 4, 5, 6, 0].map(i => { const t = P.types[P.week[i]]; return `<b style="color:var(--${t.color})">${t.label}</b>`; })])}</section>
    <section class="card wide"><h3>Course du dimanche</h3>${table(['Sortie', 'Séance'], P.runs.map((r, i) => [i + 1, r[0]]))}<p class="mute">Tu passes à la sortie suivante seulement quand la précédente est cochée. Si elle a été trop dure, dis-le au coach avant la suivante.</p></section>
    <section class="card wide"><h3>Repas et alternatives</h3>${table(['Repas', 'A', 'B', 'C'], P.alternatives)}<p class="mute">Thon 2-3 fois par semaine maximum, jaunes d’œufs 6-7 par semaine, zéro sucre ajouté, sauce huile d’olive + citron + moutarde. Un repas libre toutes les 2 semaines, sans rattrapage.</p></section>
    <section class="card"><h3>7 jours de déjeuners</h3>${table(null, P.week7)}</section>
    <section class="card"><h3>Courses de la semaine (≈ ${P.shopping.reduce((s, x) => s + x[2], 0).toFixed(0)} €)</h3>${table(null, P.shopping.map(x => [x[1], `${x[2].toFixed(2)} €`]))}<p class="mute">Liste économique en magasin discount, prix estimés.</p></section>
    <section class="card"><h3>Suppléments</h3>${table(null, [['Créatine 3 g', 'Tous les matins, repos compris'], ['Whey 23 g', '45 min avant la séance, avec une banane'], ['ZMA', 'Avant de dormir'], ['Café noir', 'Facultatif, évite après 17 h']])}</section>
    <section class="card"><h3>Posture et mobilité</h3>${table(null, [['Piriforme', '3-4 fois par jour, 45 s par côté'], ['Psoas', 'Tous les jours, 45 s par côté'], ['Planche', '3 × 30 s'], ['Dead bug', '3 × 10']])}<p class="warn">Douleur qui dure plus d’une semaine : kiné ou médecin avant de reprendre.</p></section>
    <section class="card wide"><h3>Mes objectifs chiffrés</h3><div class="row">${[['age', 'Âge'], ['height', 'Taille cm'], ['startWeight', 'Poids départ'], ['kcal', 'kcal / jour'], ['protein', 'Protéines g'], ['carbs', 'Glucides g'], ['fat', 'Lipides g'], ['steps', 'Pas / jour']].map(([k, l]) => `<label class="f">${l}<input id="pf-${k}" inputmode="decimal" data-chg="profile" data-k="${k}" value="${p[k]}"></label>`).join('')}</div>
      <p class="mute">Maintenance estimée ≈ ${r0((10 * p.startWeight + 6.25 * p.height - 5 * p.age + 5) * 1.5)} kcal (Mifflin, activité 1,5). Vérifie ton âge. La tendance de ton poids reste le vrai juge.</p>
      <details><summary>Modifier un planning journalier</summary><label class="f">Jour<select id="sch-type" data-draft>${Object.entries(P.types).map(([k, t]) => `<option value="${k}" ${ui.drafts['sch-type'] === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select></label>
        <textarea id="sch-text" rows="12" data-draft aria-label="Planning, une ligne par étape : heure | titre | détail">${esc(ui.drafts['sch-text'] ?? (p.schedule[ui.drafts['sch-type'] || 'push'] || P.schedule[ui.drafts['sch-type'] || 'push']))}</textarea>
        <div class="row"><button data-act="saveSchedule">Enregistrer ce planning</button></div></details>
      ${downloads ? '<div class="row"><button data-act="export">Télécharger une sauvegarde</button></div>' : ''}</section>`;
  },

  coach() {
    const c = chat();
    return `<section class="card wide"><h3>Ton coach</h3><p class="mute">Il lit tes repas, séances, pesées et ton placard. Il peut ajouter un repas, changer tes objectifs ou ton planning, et retient ce que tu lui dis.</p>
      <div class="chat" id="chatbox">${c.msgs.map(m => `<div class="msg ${m.role === 'user' ? 'me' : ''}">${esc(m.content)}</div>`).join('')}<div class="msg" id="live" ${ui.busy.ask ? '' : 'hidden'}>${esc(ui.live || 'Je réfléchis…')}</div></div>
      <textarea id="ask" data-draft placeholder="Ex : j’ai mal au genou sur la presse, je fais quoi ?">${draft('ask')}</textarea>
      <div class="row between">${aiBtn('ask', 'Envoyer')}${c.msgs.length ? '<button class="ghost" data-act="clearChat">Effacer la conversation</button>' : ''}</div>
      ${c.notes.length ? `<details><summary>Ce que le coach a retenu</summary><ul class="list">${c.notes.map((n, i) => `<li><span class="grow">${esc(n)}</span><button class="ghost" data-act="delNote" data-i="${i}">Oublier</button></li>`).join('')}</ul></details>` : ''}</section>`;
  }
};

function chart(w, p) {
  if (w.length < 2) return '';
  const t0 = +parseDay(w[0][0]), t1 = +parseDay(w[w.length - 1][0]);
  const vals = w.map(x => x[1]), lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
  const x = d => 36 + (+parseDay(d) - t0) / (t1 - t0 || 1) * 312, y = v => 10 + (hi - v) / (hi - lo) * 100;
  return `<svg viewBox="0 0 360 132" role="img" aria-label="Courbe de poids de ${vals[0]} à ${vals[vals.length - 1]} kg">
    ${[hi, (hi + lo) / 2, lo].map(v => `<line x1="36" x2="348" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="0" y="${y(v) + 4}" font-size="11" fill="var(--mute)">${v}</text>`).join('')}
    <polyline fill="none" stroke="var(--accent)" stroke-width="2.5" points="${w.map(([d, v]) => `${x(d)},${y(v)}`).join(' ')}"/>
    <circle cx="${x(w[w.length - 1][0])}" cy="${y(vals[vals.length - 1])}" r="4" fill="var(--accent)"/>
    <text x="36" y="128" font-size="11" fill="var(--mute)">${w[0][0].slice(5)}</text><text x="348" y="128" font-size="11" text-anchor="end" fill="var(--mute)">${w[w.length - 1][0].slice(5)}</text></svg>`;
}

/* ---------- rendu : ne jamais redessiner sous les doigts ---------- */
const TABS = [['today', 'Aujourd’hui'], ['train', 'Séance'], ['food', 'Repas'], ['shop', 'Courses'], ['body', 'Corps'], ['plan', 'Plan'], ['coach', 'Coach']];
const ICONS = {
  today: 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5',
  train: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
  food: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 3c-2 1-3 4-3 7v3h3v8',
  shop: 'M3 4h2l2 12h11l2-8H6M9 20h.01M17 20h.01',
  body: 'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 9l7 2 7-2M12 11v4l-3 6M12 15l3 6',
  plan: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
  coach: 'M4 5h16v11H9l-5 4z'
};
let pending = false;
const typing = () => { const a = document.activeElement; return a && view.contains(a) && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && !['checkbox', 'file'].includes(a.type))); };
function render(force) {
  if (!force && typing()) { pending = true; return; }
  pending = false;
  const files = [...view.querySelectorAll('input[type=file]')].filter(i => i.files.length);
  const open = [...view.querySelectorAll('details')].map(d => d.open);
  $('tabs').innerHTML = TABS.map(([k, l]) => `<button data-act="tab" data-t="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg><span>${l}</span></button>`).join('');
  view.dataset.tab = ui.tab;
  const days = Math.floor((parseDay(ui.date) - parseDay(profile().startDate)) / 864e5);
  $('weekno').textContent = days < 0 ? `J-${-days}` : `Semaine ${Math.floor(days / 7) + 1} · J${days + 1}`;
  const scene = ui.tab + ui.date, same = scene === ui.scene;
  const gauges = () => [...view.querySelectorAll('.bar i, .barbell i')].map(e => [e, 'width']).concat([...view.querySelectorAll('.plate .arc')].map(e => [e, 'strokeDasharray']));
  const before = same ? gauges().map(([e, k]) => k === 'width' ? e.style.width : e.getAttribute('stroke-dasharray')) : [];
  view.innerHTML = views[ui.tab]();
  view.classList.toggle('enter', !same);
  ui.scene = scene;
  const after = gauges().map(([e, k], i) => {
    const target = k === 'width' ? e.style.width : e.getAttribute('stroke-dasharray');
    const from = before[i] || (k === 'width' ? '0%' : '0 999');
    e.style[k] = from;
    return [e, k, target];
  });
  if (after.length) { void view.offsetWidth; after.forEach(([e, k, v]) => { e.style[k] = v; }); }
  files.forEach(f => { const n = $(f.id); if (n) n.replaceWith(f); });
  view.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; });
  const box = $('chatbox'); if (box) box.scrollTop = box.scrollHeight;
}
view.addEventListener('focusout', () => setTimeout(() => { if (pending) render(); }, 150));

/* ---------- images ---------- */
function shrink(source, max = 1400) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = typeof source === 'string' ? source : URL.createObjectURL(source);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      if (typeof source !== 'string') URL.revokeObjectURL(url);
      c.toBlob(b => b ? resolve(b) : reject(new Error('image')), 'image/jpeg', 0.85);
    };
    img.onerror = () => reject(new Error('image'));
    img.src = url;
  });
}
const filesOf = id => [...(($(id) && $(id).files) || [])];
const needImages = files => { if (files.length && !(limits && limits.images)) { toast('L’envoi d’images à l’IA n’est pas disponible ici.'); return false; } return true; };

/* ---------- IA ---------- */
function context() {
  const p = profile(), today = iso(new Date());
  const days = Array.from({ length: 10 }, (_, i) => addDays(today, -i)).filter(d => data.days[d]).map(d => {
    const v = data.days[d], t = totals(d);
    return { date: d, type: P.types[typeOf(d)].label, kcal: r0(t.kcal), proteines: r0(t.p), poids: v.weight, pas: v.steps, course_km: v.runKm, course_min: v.runMin, sommeil: v.sleep, coches: Object.keys(v.checks || {}).filter(k => v.checks[k]), repas: d >= addDays(today, -1) ? (v.meals || []).map(m => m.label) : undefined };
  });
  const workouts = Object.keys(data.workouts).sort().slice(-4).map(d => ({ date: d, ...data.workouts[d] }));
  return JSON.stringify({ aujourdhui: today, jour_selectionne: ui.date, profil: { ...p, schedule: undefined }, jours: days, seances: workouts, tendance_kg_semaine: trend().rate, pesees: weights().slice(-10), placard: pantry().slice(0, 60).map(i => i.name + ' ' + (i.qty || '')), points_hebdo: Object.entries(data.checkins).sort().slice(-3).map(([d, c]) => ({ date: d, poids: c.weight, taille_cm: c.waist, bras_cm: c.arm })), memoire: chat().notes, charges_avant_programme: baseline() });
}
const ROLE = 'Tu es le coach personnel de transformation physique de l’utilisateur (recomposition corporelle, débutant-intermédiaire, split Push/Pull/Legs/repos/Upper/Lower/course le dimanche). Réponds en français, tutoie, sois direct et honnête, sans flatterie. Propose des alternatives concrètes plutôt que des interdictions. Budget courses serré (champ budget, euros par semaine) : propose toujours l’option la moins chère qui couvre les besoins. N’invente aucune donnée absente. Texte simple, sans markdown. Pour une douleur qui persiste, renvoie vers un kiné ou un médecin.';

async function ai(key, fn) {
  if (ui.busy[key]) return;
  if (!ready) return toast('Données pas encore chargées.');
  ui.busy[key] = true; render(true);
  try { await fn(); }
  catch (e) {
    const m = { not_granted: 'Autorise l’application à utiliser Claude pour cette fonction.', rate_limited: 'Limite d’utilisation atteinte, réessaie plus tard.', image_rejected: 'Image refusée : envoie une photo JPEG ou PNG.', invalid_json: 'Réponse illisible, réessaie.', refused: 'Le coach ne peut pas analyser ça.' };
    toast(m[e.code] || 'Ça n’a pas marché, réessaie.');
  }
  ui.busy[key] = false; ui.live = ''; render(true);
}

function addMeals(date, meals) {
  return save('days', date, d => { d.meals = (d.meals || []).concat(meals.map(m => ({ id: uid(), slot: String(m.slot || ''), label: String(m.label || 'Repas').slice(0, 200), kcal: r0(m.kcal), p: r0(m.p), c: r0(m.c), f: r0(m.f), note: m.note ? String(m.note).slice(0, 160) : '' }))); });
}

function readMeal(textId, photoId, slot) {
  const text = (ui.drafts[textId] || '').trim(), files = filesOf(photoId), date = ui.date;
  if (!text && !files.length) return toast('Écris ce que tu as mangé ou ajoute une photo.');
  if (!needImages(files)) return;
  ai('meal', async () => {
    const images = await Promise.all(files.map(f => shrink(f)));
    const res = await sample.json(`Estime les valeurs nutritionnelles de ce que l'utilisateur a mangé. Portions réalistes françaises si la quantité manque (dis-le dans note). Compte l'huile de cuisson probable. Une entrée par repas ou prise. slot parmi ${SLOTS.map(x => x[0]).join(', ')}. Produits achetés connus : ${pantry().slice(0, 60).map(i => `${i.name} (${i.kcal100 || '?'} kcal, ${i.p100 || '?'} g prot /100g)`).join('; ')}
Réponds uniquement avec un tableau JSON [{"slot":"","label":"aliments et quantités","kcal":0,"p":0,"c":0,"f":0,"note":"hypothèse courte"}].
Description : ${text || '(voir la photo)'}`, images.length ? { images, cache: false } : { cache: false });
    if (!Array.isArray(res) || !res.length) throw { code: 'invalid_json' };
    await addMeals(date, slot ? res.map(m => ({ ...m, slot })) : res);
    delete ui.drafts[textId];
    const f = $(photoId); if (f) f.value = '';
    if (slot) ui.slot = '';
    toast('Repas ajouté. Vérifie les quantités supposées.');
  });
}

const actions = {
  tab: el => { ui.tab = el.dataset.t; ui.session = ''; render(true); window.scrollTo(0, 0); },
  day: el => { ui.date = addDays(ui.date, +el.dataset.n); ui.session = ''; render(true); },
  goto: el => { ui.date = el.dataset.d; render(true); },
  session: el => { ui.session = el.dataset.s; render(true); },
  quick: el => { const s = SLOTS.find(x => x[2] === +el.dataset.i); addMeals(ui.date, [{ ...P.quick[+el.dataset.i], slot: s ? s[0] : 'pdj' }]); toast('Ajouté.'); },
  manual: () => {
    const label = ui.drafts['m-label'], kcal = num(ui.drafts['m-kcal']);
    if (!label || !kcal) return toast('Indique au moins un aliment et ses kcal.');
    addMeals(ui.date, [{ label, kcal, p: num(ui.drafts['m-p']) }]);
    ['m-label', 'm-kcal', 'm-p'].forEach(k => delete ui.drafts[k]); render(true);
  },
  delMeal: el => save('days', ui.date, d => { d.meals = (d.meals || []).filter(m => m.id !== el.dataset.id); }),
  meal: () => readMeal('meal-text', 'meal-photo', ''),
  slotMeal: () => readMeal('slot-text', 'slot-photo', ui.slot),
  openSlot: el => { ui.slot = ui.slot === el.dataset.s ? '' : el.dataset.s; delete ui.drafts['slot-text']; render(true); },
  addNow: () => { ui.slot = slotNow(); render(true); $('meals').scrollIntoView({ behavior: 'smooth' }); },
  ideas: el => openPop(el.dataset.s),
  closePop: () => $('pop').close(),
  pick: el => { const m = (el.dataset.src === 'ai' ? ui.popAI : P.ideas[ui.popSlot])[+el.dataset.i]; $('pop').close(); addMeals(ui.date, [{ ...m, slot: ui.popSlot }]); toast('Ajouté.'); },
  popOther: () => { $('pop').close(); ui.tab = 'today'; ui.slot = ui.popSlot; delete ui.drafts['slot-text']; render(true); $('slot-text').scrollIntoView({ block: 'center' }); $('slot-text').focus(); },
  popAI: () => {
    const slot = ui.popSlot, label = SLOTS.find(x => x[0] === slot)[1];
    ai('popAI', async () => {
      renderPop();
      try {
        const res = await sample.json(`${ROLE}\nPropose 3 idées pour « ${label} » : simples, rapides, avec le placard si possible, réalistes pour quelqu'un qui suit rarement un menu imposé. Réponds uniquement avec un tableau JSON [{"label":"aliments et quantités","kcal":0,"p":0,"c":0,"f":0}].\nDonnées : ${context()}`, { cache: false });
        ui.popAI = Array.isArray(res) ? res.slice(0, 4).map(m => ({ label: String(m.label), kcal: r0(m.kcal), p: r0(m.p), c: r0(m.c), f: r0(m.f) })) : [];
      } finally { ui.busy.popAI = false; renderPop(); }
    });
  },
  heroVerdict: () => { actions.verdict(); $('bilan').scrollIntoView({ behavior: 'smooth', block: 'center' }); },
  verdict: () => {
    const date = ui.date;
    ai('verdict', async () => {
      const t = totals(date);
      const { text } = await sample(`${ROLE}\nFais le bilan de la journée du ${date} (${P.types[typeOf(date)].label}). Totaux : ${r0(t.kcal)} kcal, ${r0(t.p)} g de protéines. En 6 lignes maximum : ce qui est bien, ce qu'il faut ajouter ou diminuer ce soir avec des quantités précises (utilise le placard si possible), et une priorité pour demain. Si la journée est à peine notée, dis-le au lieu de conclure.\nDonnées : ${context()}`, { cache: false });
      await save('days', date, d => { d.verdict = text; });
    });
  },
  menu: () => ai('menu', async () => {
    const { text } = await sample(`${ROLE}\nAvec les produits du placard, propose les repas des 2 prochains jours qui respectent les objectifs, avec quantités. Termine par ce qu'il manque à acheter, au moins cher, sans dépasser le budget hebdomadaire (champ budget, en euros).\nDonnées : ${context()}`, { cache: false });
    await save('app', 'menu', m => { m.text = text; });
  }),
  receipt: () => {
    const text = (ui.drafts['rc-text'] || '').trim(), files = filesOf('rc-files');
    if (!text && !files.length) return toast('Ajoute une photo du ticket ou colle son texte.');
    if (!needImages(files)) return;
    if (files.length && files.length > limits.images.maxCount) return toast(`${limits.images.maxCount} photos maximum à la fois.`);
    ai('receipt', async () => {
      const images = await Promise.all(files.map(f => shrink(f, 2000)));
      const r = await sample.json(`Lis ce ticket de caisse français. Développe les abréviations en noms de produits clairs. Garde tous les produits alimentaires, ignore le reste. p100 et kcal100 = protéines et kcal pour 100 g (estimation habituelle). cat parmi : protéines, laitages, féculents, légumes et fruits, épicerie, plaisir.
Réponds uniquement avec {"store":"","date":"AAAA-MM-JJ ou vide","total":0,"comment":"une phrase franche sur ce panier : protéines, et quel produit remplacer par moins cher (budget ${profile().budget} € par semaine)","items":[{"name":"","qty":"","price":0,"cat":"","p100":0,"kcal100":0}]}.
${text ? 'Texte du ticket : ' + text : 'Voir les photos.'}`, images.length ? { images, cache: false } : { cache: false });
      if (!r || !Array.isArray(r.items) || !r.items.length) return toast('Aucun produit lu. Reprends la photo bien à plat, avec de la lumière.');
      const id = uid(), date = /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : iso(new Date());
      const items = r.items.slice(0, 120).map(i => ({ name: String(i.name || '').slice(0, 80), qty: String(i.qty || '').slice(0, 30), price: num(i.price), cat: String(i.cat || 'épicerie').slice(0, 30), p100: num(i.p100), kcal100: num(i.kcal100) }));
      await save('receipts', id, d => Object.assign(d, { store: String(r.store || 'Magasin').slice(0, 40), date, total: num(r.total), comment: String(r.comment || '').slice(0, 300), items }));
      await save('app', 'pantry', d => { d.items = items.map((i, n) => ({ ...i, id: id + '-' + n, receipt: id })).concat(d.items || []).slice(0, 300); });
      delete ui.drafts['rc-text']; const f = $('rc-files'); if (f) f.value = '';
      toast(`${items.length} produits ajoutés au placard.`);
    });
  },
  gone: el => save('app', 'pantry', d => { d.items = (d.items || []).filter(i => i.id !== el.dataset.id); }),
  delReceipt: el => {
    if (!confirmTwice(el)) return;
    const id = el.dataset.id;
    save('app', 'pantry', d => { d.items = (d.items || []).filter(i => i.receipt !== id); });
    remove('receipts', id);
  },
  checkin: () => {
    const files = ['face', 'profil', 'dos'].map(k => [k, filesOf('ph-' + k)[0]]).filter(x => x[1]);
    const w = num(ui.drafts['ck-weight']), waist = num(ui.drafts['ck-waist']), arm = num(ui.drafts['ck-arm']);
    if (!files.length && !w && !waist && !arm) return toast('Ajoute au moins une mesure ou une photo.');
    const date = iso(new Date());
    ai('checkin', async () => {
      const photos = {};
      for (const [k, f] of files) {
        try { photos[k] = (await assets.upload(await shrink(f))).id; }
        catch { toast(`La photo de ${k} n’a pas pu être envoyée.`); throw { code: 'upload' }; }
      }
      await save('checkins', date, c => { if (w) c.weight = w; if (waist) c.waist = waist; if (arm) c.arm = arm; c.photos = { ...(c.photos || {}), ...photos }; });
      ['ck-weight', 'ck-waist', 'ck-arm'].forEach(k => delete ui.drafts[k]);
      ['face', 'profil', 'dos'].forEach(k => { const f = $('ph-' + k); if (f) f.value = ''; });
      toast('Point enregistré.');
    });
  },
  analyse: el => {
    const date = el.dataset.d;
    ai('an' + date, async () => {
      const prevDate = Object.keys(data.checkins).filter(d => d < date && Object.keys(data.checkins[d].photos || {}).length).sort().pop();
      const cur = data.checkins[date], prev = prevDate && data.checkins[prevDate];
      const max = limits.images.maxCount, keys = ['face', 'profil', 'dos'].filter(k => cur.photos[k]);
      const shared = prev ? keys.filter(k => prev.photos[k]).slice(0, Math.floor(max / 2)) : [];
      const refs = shared.length ? [...shared.map(k => [prevDate, k]), ...shared.map(k => [date, k])] : keys.slice(0, max).map(k => [date, k]);
      const images = await Promise.all(refs.map(([d, k]) => shrink('/_blob/' + data.checkins[d].photos[k])));
      const { text } = await sample(`${ROLE}\nL'utilisateur demande un suivi de SA propre progression sportive. Images dans l'ordre : ${refs.map(([d, k], i) => `${i + 1}) ${k} du ${d}`).join(', ')}. Décris ce que tu observes (posture, répartition, évolution visible ou non), sans inventer : en une semaine le changement visible est souvent nul, dis-le. Pas de pourcentage de gras précis, seulement une fourchette large si utile. Termine par 2 priorités d'entraînement.\nDonnées : ${context()}`, { images, cache: false });
      await save('checkins', date, c => { c.analysis = text; });
    });
  },
  delCheckin: el => {
    if (!confirmTwice(el)) return;
    const c = data.checkins[el.dataset.d] || {};
    if (assets) Object.values(c.photos || {}).forEach(id => assets.delete(id).catch(() => {}));
    remove('checkins', el.dataset.d);
  },
  applyKcal: el => save('app', 'profile', p => { p.kcal = profile().kcal + +el.dataset.n; p.carbs = profile().carbs + Math.round(+el.dataset.n / 4); }),
  saveSchedule: () => {
    const type = $('sch-type').value, text = $('sch-text').value.trim();
    save('app', 'profile', p => { p.schedule = { ...(p.schedule || {}), [type]: text }; if (!text) delete p.schedule[type]; });
    delete ui.drafts['sch-text']; toast(text ? 'Planning enregistré.' : 'Planning d’origine rétabli.');
  },
  export: async () => { try { await downloads.save({ filename: `coach-${iso(new Date())}.json`, data: JSON.stringify(data, null, 1) }); } catch { toast('Sauvegarde annulée.'); } },
  clearChat: el => { if (confirmTwice(el)) save('app', 'chat', c => { c.msgs = []; }); },
  delNote: el => save('app', 'chat', c => { c.notes.splice(+el.dataset.i, 1); }),
  ask: () => {
    const q = (ui.drafts.ask || '').trim();
    if (!q) return;
    ai('ask', async () => {
      delete ui.drafts.ask;
      await save('app', 'chat', c => { c.msgs = (c.msgs || []).concat({ role: 'user', content: q }).slice(-30); c.notes = c.notes || []; });
      const tools = [
        { name: 'ajouter_repas', description: 'Ajoute un repas mangé au journal. date AAAA-MM-JJ.', inputSchema: { type: 'object', properties: { date: { type: 'string' }, label: { type: 'string' }, kcal: { type: 'number' }, p: { type: 'number' }, c: { type: 'number' }, f: { type: 'number' } }, required: ['label', 'kcal', 'p'] },
          execute: async i => { await addMeals(/^\d{4}-\d{2}-\d{2}$/.test(i.date) ? i.date : ui.date, [i]); return 'ajouté'; } },
        { name: 'changer_objectifs', description: 'Change les objectifs quotidiens (seulement les champs fournis). À utiliser si l’utilisateur est d’accord.', inputSchema: { type: 'object', properties: { kcal: { type: 'number' }, protein: { type: 'number' }, carbs: { type: 'number' }, fat: { type: 'number' }, steps: { type: 'number' }, age: { type: 'number' } } },
          execute: async i => { await save('app', 'profile', p => { ['kcal', 'protein', 'carbs', 'fat', 'steps', 'age'].forEach(k => { if (num(i[k]) > 0) p[k] = num(i[k]); }); }); return 'objectifs mis à jour'; } },
        { name: 'lire_planning', description: 'Lit le planning d’un type de jour : push, pull, legs, rest4, upper, lower, rest7.', inputSchema: { type: 'object', properties: { type: { type: 'string' } }, required: ['type'] },
          execute: i => profile().schedule[i.type] || P.schedule[i.type] || 'type inconnu' },
        { name: 'changer_planning', description: 'Remplace le planning d’un type de jour. Une ligne par étape : HH:MM | titre | détail.', inputSchema: { type: 'object', properties: { type: { type: 'string' }, texte: { type: 'string' } }, required: ['type', 'texte'] },
          execute: async i => { if (!P.schedule[i.type]) throw new Error('type inconnu'); await save('app', 'profile', p => { p.schedule = { ...(p.schedule || {}), [i.type]: String(i.texte).slice(0, 4000) }; }); return 'planning mis à jour'; } },
        { name: 'retenir', description: 'Mémorise un fait durable sur l’utilisateur (goût, contrainte, douleur, horaire).', inputSchema: { type: 'object', properties: { fait: { type: 'string' } }, required: ['fait'] },
          execute: async i => { await save('app', 'chat', c => { c.notes = (c.notes || []).concat(String(i.fait).slice(0, 200)).slice(-40); }); return 'retenu'; } }
      ];
      const turns = [{ role: 'user', content: `${ROLE}\nTu peux agir sur l'application avec les outils. Pose une question plutôt que de supposer.\nDonnées actuelles : ${context()}` }, ...chat().msgs.slice(-12)];
      const opts = { cache: false, onText: ({ text }) => { ui.live = text; const l = $('live'); if (l) l.textContent = text; } };
      if (limits && limits.tools) opts.tools = tools;
      const { text } = await sample(turns, opts);
      await save('app', 'chat', c => { c.msgs = (c.msgs || []).concat({ role: 'assistant', content: text }).slice(-30); });
    });
  }
};

/* Les fenêtres confirm() sont bloquées : un second clic confirme. */
function confirmTwice(el) {
  if (ui.armed === el.dataset.act + (el.dataset.id || el.dataset.d || '')) { ui.armed = ''; return true; }
  ui.armed = el.dataset.act + (el.dataset.id || el.dataset.d || '');
  el.textContent = 'Toucher encore pour confirmer';
  return false;
}

document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && !el.disabled) actions[el.dataset.act](el); });
view.addEventListener('input', e => {
  if (!e.target.hasAttribute('data-draft')) return;
  ui.drafts[e.target.id] = e.target.value;
  if (e.target.id === 'sch-type') { delete ui.drafts['sch-text']; e.target.blur(); render(true); }
});
const changes = {
  check: el => save('days', ui.date, d => { d.checks = { ...(d.checks || {}), [el.dataset.k]: el.checked }; }),
  dayField: el => save('days', ui.date, d => { const v = num(el.value); if (v > 0) d[el.dataset.k] = v; else delete d[el.dataset.k]; }),
  set: el => {
    const w = data.workouts[ui.date] || {};
    const sid = ui.session || w.type || (P.sessions[typeOf(ui.date)] ? typeOf(ui.date) : 'push');
    save('workouts', ui.date, d => {
      d.type = sid; d.ex = d.ex || {};
      const list = d.ex[el.dataset.ex] || [];
      const i = +el.dataset.i;
      for (let n = 0; n <= i; n++) list[n] = list[n] || {};
      list[i][el.dataset.k] = el.value.trim().slice(0, 10);
      d.ex[el.dataset.ex] = list;
    });
  },
  base: el => save('app', 'baseline', d => { d[el.dataset.ex] = { ...(d[el.dataset.ex] || {}), [el.dataset.k]: el.value.trim().slice(0, 30) }; }),
  wnote: el => save('workouts', ui.date, d => { d.note = el.value.slice(0, 300); }),
  profile: el => { const v = num(el.value); if (v > 0) save('app', 'profile', p => { p[el.dataset.k] = v; }); }
};
view.addEventListener('change', e => { const k = e.target.dataset.chg; if (k) changes[k](e.target); });

/* thème clair ou sombre, mémorisé sur ce Mac */
const darkNow = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
const themeLabel = () => { if ($('theme')) $('theme').textContent = darkNow() ? 'Mode clair' : 'Mode sombre'; };
try { document.documentElement.dataset.theme = localStorage.getItem('theme2') || 'dark'; } catch { /* stockage indisponible */ }
themeLabel();
if ($('theme')) $('theme').addEventListener('click', () => {
  const t = darkNow() ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; themeLabel();
  try { localStorage.setItem('theme2', t); } catch { /* stockage indisponible */ }
});

/* garde l'onglet et les brouillons lors d'une mise à jour de la page */
const hot = window.claude && window.claude.hot;
if (hot) hot.snapshot(() => ({ tab: ui.tab, drafts: ui.drafts }));
const start = saved => { if (saved && saved.tab) { ui.tab = saved.tab; ui.drafts = saved.drafts || {}; } render(true); boot(); };
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})();
