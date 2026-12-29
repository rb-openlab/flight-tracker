/* The first page of Live a life: your parents at their door with the pram between them, and one sentence about you. Every underlined part of it can be changed.
   The family on the page is already the real one: being born only takes the page away. A life you had before waits untouched until then. */
import { hash, an, dice } from '../lives/life.js';
import { DEFAULT, kinLook, childLook } from '../people.js';

export function createBirth(c) {
  const { set, esc, toast } = c, KEEPS = ['path', 'folk', 'coins', 'needs', 'ahead', 'look', 'at', 'me', 'self', 'others', 'aim']; let was = null, sex = 'f', name = '', seed = '', job = 0, waits = false;
  document.getElementById('app').insertAdjacentHTML('beforeend', `<section class="birth" id="birth" hidden><a class="all glass" href="../"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>All games</a>
  <div class="told glass"><h1 class="title" id="told"></h1><p class="label" id="toldMore"></p><div class="rowb"><button class="go" id="bGo"></button><button class="quiet" id="bOther"></button><button class="quiet" id="bBack">Back to your life</button></div></div>
  <button class="round glass" id="bSaves" data-saves aria-label="Your saves"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/></svg></button>
  <button class="round glass" id="bWorld" aria-label="Settings: light, weather, adult stories and credits"><svg viewBox="0 0 24 24"><path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/></svg></button>
</section>`);
  const $ = c.$, P = () => set.path, where = () => [set.at.street, set.at.town && set.at.town !== set.at.street ? set.at.town : ''].filter(Boolean).join(', ') || set.at.name, work = k => { const K = set.folk[k.id], L = K?.spec && c.folk().lifeFor(K); return L?.retired ? 'retired' : L?.job ? L.job[0] === 'student' ? 'still a student' : an(L.job[0]) : ''; };
  const parent = role => { const k = P().kin.find(k => k.role === role && k.alive), w = k && work(k); return k ? `${esc(k.first)}${w ? `, ${esc(w)}` : ''}` : ''; };

  /* a new family. The same seed gives the same people, so that a girl can become a boy without anybody else changing */
  function draft(again) {
    if (again || !seed) seed = `${Date.now().toString(36)}.${Math.floor(Math.random() * 1e6).toString(36)}`; const kind = c.kind(hash(seed + '/kind')); set.look = { ...DEFAULT, ...kinLook(kind, sex, dice(hash(seed + '/me'))), name, height: sex === 'f' ? 1.66 : 1.78 }; c.vita().begin(0, true, { sex, first: name || undefined, kind, seed }); { const Q = P(), of = r => Q.kin.find(k => k.role === r), ma = of('mother'), pa = of('father'); Q.like = 1; if (ma && pa) { const a = c.folk().face(ma), b = c.folk().face(pa); set.look = childLook({ ...set.look, ...kinLook(kind, sex, dice(hash(seed + '/me')), [a.person, b.person]) }, a, b, dice(hash(seed + '/like'))); } } c.becomes(set.look); c.child().reset(); paint();
  }
  function paint() {
    const Q = P(), mine = !c.draft(); $('birth').classList.toggle('busy', waits); $('bBack').hidden = mine || !was?.path; $('bOther').textContent = mine ? 'A new life' : 'Another family'; $('bGo').textContent = mine ? 'Go on' : 'Be born'; $('bGo').disabled = $('bOther').disabled = waits; $('toldMore').hidden = !mine;
    if (mine) { const G = c.vita().life, town = set.at.town ?? set.at.name, small = Q.m < 216; $('told').textContent = Q.dead ? `${Q.first} ${Q.last} lived to be ${Q.dead.age}.` : `${Q.first} ${Q.last} is ${Q.m < 24 ? `${Q.m} ${Q.m === 1 ? 'month' : 'months'} old` : G.age}${small ? '' : `, ${G.title().replace(/^./, s => s.toLowerCase())}`}.`; $('toldMore').textContent = Q.dead ? 'See what is left, and who carries on' : `Waiting in ${town}, where you left ${Q.sex === 'f' ? 'her' : 'him'}`; return; }
    const ma = parent('mother'), pa = parent('father'), [a, b] = [ma, pa].map(t => t.split(', ')), same = a[1] && a[1] === b[1], to = !same ? [ma, pa].filter(Boolean).join(', and ') : `${a[0]} and ${b[0]}, both ${a[1] === 'still a student' ? 'still students' : a[1] === 'retired' ? 'retired' : `working as ${a[1]}`}`;
    $('told').innerHTML = `A <button class="say" id="bSex" aria-label="${sex === 'f' ? 'Girl' : 'Boy'}. Change">${sex === 'f' ? 'girl' : 'boy'}</button> named <input class="say" id="bName" maxlength="24" value="${esc(Q.first)}" size="${Math.max(3, Q.first.length)}" aria-label="First name" autocomplete="off" spellcheck="false"> is born on <span class="say" id="bPlace" role="button" tabindex="0" aria-label="${esc(where())}. Choose another place">${esc(where())}</span>${to ? `, to ${to}` : ''}.`;
  }
  $('told').onclick = e => { const b = e.target.closest('.say'); if (!b || waits) return; if (b.id === 'bName') return; if (b.id === 'bSex') { sex = sex === 'f' ? 'm' : 'f'; name = ''; draft(); $('bSex').focus({ preventScroll: true }); } else c.travel(); };
  $('told').oninput = e => { const v = e.target.value.trim(); e.target.size = Math.max(3, e.target.value.length); if (!v) return; name = v; P().first = P().spec.fix.first = set.look.name = v; };
  $('told').addEventListener('focusout', e => { if (e.target.id === 'bName' && !e.target.value.trim()) paint(); }); $('told').onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'bName') { e.preventDefault(); e.target.blur(); } /* a long street name has to break across lines, which a real button cannot do */ if (e.target.id === 'bPlace' && /^(Enter| )$/.test(e.key)) { e.preventDefault(); c.travel(); } };
  $('bOther').onclick = () => { if (!c.draft()) { fresh(); return; } name = ''; sex = Math.random() < .5 ? 'f' : 'm'; draft(true); };
  $('bGo').onclick = () => { if (waits) return; if (c.draft()) { was = null; c.draft(false); const Q = P(), k = r => Q.kin.find(k => k.role === r)?.first; Q.log.push([0, `You were born ${set.at.street ? `on ${set.at.street}` : `in ${set.at.town ?? set.at.name}`}. ${k('mother') ?? 'Your mother'} cried, ${k('father') ?? 'your father'} dropped the flowers.`]); c.born(); } else { $('birth').hidden = true; c.play(); } };
  $('bBack').onclick = async () => { if (!was) return; const o = JSON.parse(was.all), to = o.at; for (const k of KEEPS) if (o[k] === undefined) delete set[k]; else set[k] = o[k]; was = null; seed = ''; c.draft(false); c.vita().load(); c.folk().refresh(0, P()); await c.becomes(set.look); if (to.lat !== c.here().lat || to.lon !== c.here().lon) await c.arrive(to, true); c.child().reset(); paint(); };
  $('bWorld').onclick = () => { $('birth').hidden = true; c.world(); };

  /* names, faces and customs come from the country, so the family waits for the address, but never longer than three seconds */
  async function meet() { const mine = ++job; waits = true; $('told').textContent = 'Finding out where you are'; $('birth').classList.add('busy'); $('bGo').disabled = $('bOther').disabled = true; $('toldMore').hidden = $('bBack').hidden = true; await Promise.race([c.address(), new Promise(ok => setTimeout(ok, 3000))]); if (mine !== job) return; waits = false; draft(!seed); if (document.activeElement === document.body) $('bGo').focus({ preventScroll: true }); }
  function fresh() { if (!c.draft() && $('app').classList.contains('on')) c.door(); if (!c.draft()) { was = set.path ? { path: true, all: JSON.stringify(set) } : null; c.draft(true); } name = ''; seed = ''; sex = Math.random() < .5 ? 'f' : 'm'; set.ahead = 0; set.me = null; return meet(); }
  /* back on this page: a life goes on where it was, otherwise somebody is about to be born. anew: straight to the next one */
  function open(anew) { c.stage(); $('birth').hidden = false; $('bGo').focus({ preventScroll: true }); if (c.draft()) { paint(); return; } if (anew || !set.path) return fresh(); paint(); }
  return { open, /* after a journey the family is from the new place */ moved: () => { if (c.draft()) { seed = ''; name = ''; meet(); } else if (!$('birth').hidden && set.path) paint(); }, paint };
}
