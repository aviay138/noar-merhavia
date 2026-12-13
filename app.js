/* נוער מרחביה · אפליקציית נוכחות */
(() => {
'use strict';

const CFG = window.APP_CONFIG || {firebase:{}};
const DEMO = !(CFG.firebase && CFG.firebase.apiKey);
const COORD = CFG.coordinatorName || 'נעמה';
const FB_V = '10.12.2';
const ACTIVITIES = ['פעולה', 'פעולת שמו״צ', 'טיול', 'אחר'];
const $app = document.getElementById('app');

/* ---------- helpers ---------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const todayISO = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Asia/Jerusalem'});
const dObj = iso => new Date(iso + 'T12:00:00');
const heDay = iso => dObj(iso).toLocaleDateString('he-IL', {weekday: 'long'});
const heDate = iso => dObj(iso).toLocaleDateString('he-IL', {day: 'numeric', month: 'long'});
const heFull = iso => dObj(iso).toLocaleDateString('he-IL', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
const shortDate = iso => { const d = dObj(iso); return d.getDate() + '.' + (d.getMonth() + 1); };
const kidName = k => k.first + (k.last ? ' ' + k.last : '');
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const intersects = (a, b) => (a || []).some(x => (b || []).includes(x));
const uid = () => Math.random().toString(36).slice(2, 9);
function toast(msg, ms = 2600) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function gradeOrder(g) { const o = ['ד','ה','ו','ז','ח','ט','י','יא','יב']; const i = o.indexOf(g); return i < 0 ? 99 : i; }

/* ---------- roster decryption ---------- */
async function decryptRoster(code) {
  const E = window.ROSTER_ENC; if (!E) throw new Error('no roster');
  const b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.trim()), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: b(E.s), iterations: E.n, hash: 'SHA-256'},
    km, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b(E.i)}, key, b(E.c));
  return JSON.parse(new TextDecoder().decode(pt));
}
function newOrg(roster) {
  return {name: 'נוער מרחביה', groups: roster.groups, kids: roster.kids, settings: {whatsapp: ''}, created: new Date().toISOString()};
}

/* ---------- data layer: demo (this device) ---------- */
const DemoDB = {
  async getOrg(code) {
    const org = LS.get('demo_org', null);
    if (org && org.code === code) return org;
    try { const r = await decryptRoster(code); const o = {...newOrg(r), code}; LS.set('demo_org', o); seedDemo(o); return o; }
    catch (e) { return null; }
  },
  async findAdminOrg() { return LS.get('demo_org', null); },
  async saveOrg(code, org) { LS.set('demo_org', {...org, code}); },
  async addReport(code, id, r) {
    const all = LS.get('demo_reports', {});
    if (all[id]) { const e = new Error('dup'); e.code = 'permission-denied'; throw e; }
    all[id] = {...r, createdAt: new Date().toISOString()}; LS.set('demo_reports', all);
  },
  async listReports() { const all = LS.get('demo_reports', {}); return Object.entries(all).map(([id, r]) => ({id, ...r})).sort((a, b) => b.date.localeCompare(a.date)); },
  async updateReport(code, id, patch) { const all = LS.get('demo_reports', {}); if (all[id]) { Object.assign(all[id], patch); LS.set('demo_reports', all); } },
  async deleteReport(code, id) { const all = LS.get('demo_reports', {}); delete all[id]; LS.set('demo_reports', all); },
  async moveOrg(oldCode, newCode, org) { LS.set('demo_org', {...org, code: newCode}); },
  async login() { LS.set('demo_admin', true); return true; },
  async logout() { LS.del('demo_admin'); },
  onAuth(cb) { cb(LS.get('demo_admin', false) ? {email: 'demo'} : null); },
  async resetPw() {}
};
function seedDemo(org) {
  if (LS.get('demo_seeded', false)) return;
  const all = {};
  const types = ['פעולה', 'פעולה', 'פעולת שמו״צ', 'פעולה', 'טיול'];
  const now = dObj(todayISO());
  for (let w = 1; w <= 9; w++) {
    org.groups.forEach((g, gi) => {
      if (Math.random() < 0.25) return;
      const d = new Date(now); d.setDate(d.getDate() - (w - 1) * 7 - 1 - (gi % 4));
      const iso = d.toLocaleDateString('sv-SE');
      const kids = org.kids.filter(k => k.groups.includes(g));
      const att = kids.filter((k, i) => Math.random() < (0.45 + (i % 5) * 0.1)).map(k => k.id);
      const type = types[(w + gi) % types.length];
      const id = `${iso}_${g}_${type}`;
      all[id] = {date: iso, groups: [g], instructor: ['שירה', 'עומר', 'נועה', 'איתי'][gi % 4], activity: {type, other: ''},
        attendees: att, expected: kids.length, newKids: [], special: w === 2 && gi === 1 ? {happened: true, followUp: true, text: 'שני חניכים התווכחו בסוף הפעולה, דיברנו איתם. כדאי לעקוב.'} : {happened: false},
        createdAt: d.toISOString()};
    });
  }
  LS.set('demo_reports', all); LS.set('demo_seeded', true);
}

/* ---------- data layer: Firebase ---------- */
let FB = null;
async function fbInit() {
  const base = `https://www.gstatic.com/firebasejs/${FB_V}/`;
  const [{initializeApp}, fs, au] = await Promise.all([
    import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js'), import(base + 'firebase-auth.js')]);
  const app = initializeApp(CFG.firebase);
  let db;
  try { db = fs.initializeFirestore(app, {localCache: fs.persistentLocalCache({tabManager: fs.persistentMultipleTabManager()})}); }
  catch (e) { db = fs.getFirestore(app); }
  const auth = au.getAuth(app);
  const orgRef = code => fs.doc(db, 'org', code);
  const repCol = code => fs.collection(db, 'org', code, 'reports');
  FB = {
    async getOrg(code) {
      try { const s = await fs.getDoc(orgRef(code)); return s.exists() ? {...s.data(), code} : null; }
      catch (e) { if (e.code === 'permission-denied') return null; throw e; }
    },
    async findAdminOrg() { const q = await fs.getDocs(fs.collection(db, 'org')); if (q.empty) return null; const d = q.docs[0]; return {...d.data(), code: d.id}; },
    async saveOrg(code, org) { const o = {...org}; delete o.code; await fs.setDoc(orgRef(code), o); },
    addReport(code, id, r) { return fs.setDoc(fs.doc(repCol(code), id), {...r, createdAt: fs.serverTimestamp()}); },
    async listReports(code) {
      const q = await fs.getDocs(fs.query(repCol(code), fs.orderBy('date', 'desc')));
      return q.docs.map(d => { const x = d.data(); if (x.createdAt && x.createdAt.toDate) x.createdAt = x.createdAt.toDate().toISOString(); return {id: d.id, ...x}; });
    },
    watchReports(code, cb) {
      return fs.onSnapshot(fs.query(repCol(code), fs.orderBy('date', 'desc')), {includeMetadataChanges: true},
        q => cb(q.docs.map(d => { const x = d.data(); if (x.createdAt && x.createdAt.toDate) x.createdAt = x.createdAt.toDate().toISOString(); return {id: d.id, ...x, pending: d.metadata.hasPendingWrites}; })),
        e => { console.error(e); toast('העדכון האוטומטי נעצר. סגרו ופתחו את האפליקציה.'); });
    },
    updateReport(code, id, patch) { return fs.updateDoc(fs.doc(repCol(code), id), patch); },
    deleteReport(code, id) { return fs.deleteDoc(fs.doc(repCol(code), id)); },
    async moveOrg(oldCode, newCode, org, reports) {
      const o = {...org}; delete o.code;
      await fs.setDoc(orgRef(newCode), o);
      for (const r of reports) { const {id, pending, ...data} = r; await fs.setDoc(fs.doc(repCol(newCode), id), data); }
      for (const r of reports) await fs.deleteDoc(fs.doc(repCol(oldCode), r.id));
      await fs.deleteDoc(orgRef(oldCode));
    },
    login() {
      // called synchronously from the click so mobile browsers allow the popup
      const p = new au.GoogleAuthProvider(); p.setCustomParameters({prompt: 'select_account'});
      return au.signInWithPopup(auth, p);
    },
    async sendLink(email) {
      const url = location.origin + location.pathname.replace(/index\.html$/, '') + '?admin=1';
      await au.sendSignInLinkToEmail(auth, email, {url, handleCodeInApp: true});
      LS.set('link_email', email);
    },
    isLink(href) { return au.isSignInWithEmailLink(auth, href); },
    async finishLink(email, href) { await au.signInWithEmailLink(auth, email, href); LS.del('link_email'); },
    currentEmail() { return auth.currentUser && auth.currentUser.email; },
    logout() { return au.signOut(auth); },
    onAuth(cb) { au.onAuthStateChanged(auth, cb); },
    resetPw(email) { return au.sendPasswordResetEmail(auth, email); }
  };
  return FB;
}
let DB = null;
async function getDB() { if (DB) return DB; DB = DEMO ? DemoDB : await fbInit(); return DB; }

/* ---------- PDF + share ---------- */
let libsP = null;
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
function loadLibs() {
  if (!libsP) libsP = Promise.all([
    loadScript('vendor/html2canvas.min.js'),
    loadScript('vendor/jspdf.umd.min.js')]);
  return libsP;
}
async function makePdf(html) {
  await loadLibs();
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const node = document.getElementById('sheet'); node.innerHTML = html;
  const canvas = await window.html2canvas(node, {scale: 2, backgroundColor: '#F4EFE6', useCORS: true, windowWidth: 794});
  node.innerHTML = '';
  const {jsPDF} = window.jspdf; const pdf = new jsPDF({unit: 'pt', format: 'a4'});
  const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
  const ratio = pw / canvas.width, pageH = Math.floor(ph / ratio);
  for (let y = 0, i = 0; y < canvas.height; y += pageH, i++) {
    const c = document.createElement('canvas'); c.width = canvas.width; c.height = Math.min(pageH, canvas.height - y);
    const cx = c.getContext('2d'); cx.fillStyle = '#F4EFE6'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(canvas, 0, -y);
    if (i) pdf.addPage();
    pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, pw, c.height * ratio);
  }
  return pdf.output('blob');
}
function waNumber(org) {
  let n = ((org && org.settings && org.settings.whatsapp) || '').replace(/\D/g, '');
  if (n.startsWith('0')) n = '972' + n.slice(1);
  return n;
}
async function shareFile(blob, filename, text, org) {
  const file = new File([blob], filename, {type: 'application/pdf'});
  if (navigator.canShare && navigator.canShare({files: [file]})) {
    try { await navigator.share({files: [file], title: filename, text}); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  const n = waNumber(org);
  setTimeout(() => window.open(`https://wa.me/${n}?text=${encodeURIComponent(text + '\n(הקובץ ירד למכשיר — צרפו אותו להודעה)')}`, '_blank'), 600);
}
function sheetHead(kicker) {
  return `<div class="sh-top"><div class="b">נוער מרחביה</div><div class="k"><img src="logo-light.png" alt="">${esc(kicker)}</div></div><div class="sh-band"></div>`;
}
function namesByGrade(kids) {
  const by = {};
  kids.forEach(k => { (by[k.grade] = by[k.grade] || []).push(k); });
  return Object.keys(by).sort((a, b) => gradeOrder(a) - gradeOrder(b))
    .map(g => `<div class="sh-g">שכבת ${esc(g)}</div>` + by[g].map(k => `<div>${esc(kidName(k))}</div>`).join('')).join('');
}
function reportSheet(r, org) {
  const kidsById = Object.fromEntries(org.kids.map(k => [k.id, k]));
  const expectedKids = org.kids.filter(k => intersects(k.groups, r.groups));
  const came = r.attendees.map(id => kidsById[id]).filter(Boolean);
  const absent = expectedKids.filter(k => !r.attendees.includes(k.id));
  const total = expectedKids.length || r.expected || 0;
  const act = r.activity.type === 'אחר' && r.activity.other ? r.activity.other : r.activity.type;
  return sheetHead('דיווח נוכחות') + `<div class="sh-body">
    <div class="sh-title">${esc(heFull(r.date))}</div>
    <div class="sh-meta"><b>${esc(act)}</b> · ${r.groups.map(g => 'שכבת ' + esc(g)).join(', ')} · מדריך/ה: ${esc(r.instructor)}</div>
    <div class="sh-kpis"><div class="r"><b>${came.length + (r.newKids || []).length}</b>הגיעו</div><div><b>${total}</b>ברשימה</div><div><b>${pct(came.length, total)}%</b>נוכחות</div></div>
    ${r.special && r.special.happened ? `<div class="sh-h">${r.special.followUp ? '⚑ דורש מעקב · ' : ''}קרה משהו מיוחד</div><div class="sh-sp">${esc(r.special.text)}</div>` : ''}
    <div class="sh-h">הגיעו (${came.length})</div><div class="sh-cols">${namesByGrade(came) || '<div>—</div>'}</div>
    ${(r.newKids || []).length ? `<div class="sh-h">חניכים חדשים (${r.newKids.length})</div><div class="sh-cols">${r.newKids.map(k => `<div>${esc(k.first + ' ' + (k.last || ''))} · ${esc(k.grade)}</div>`).join('')}</div>` : ''}
    <div class="sh-h">לא הגיעו (${absent.length})</div><div class="sh-cols">${namesByGrade(absent) || '<div>—</div>'}</div>
    <div class="sh-foot">הופק באפליקציית הנוכחות של נוער מרחביה · ${esc(new Date().toLocaleString('he-IL'))}</div></div>`;
}
function reportText(r) {
  const act = r.activity.type === 'אחר' && r.activity.other ? r.activity.other : r.activity.type;
  return `נוער מרחביה · דיווח נוכחות\n${heFull(r.date)}\n${act} · ${r.groups.map(g => 'שכבת ' + g).join(', ')}\nמדריך/ה: ${r.instructor}\nהגיעו: ${r.attendees.length + (r.newKids || []).length}` +
    (r.special && r.special.happened ? `\n${r.special.followUp ? '⚑ דורש מעקב: ' : 'קרה משהו מיוחד: '}${r.special.text}` : '');
}
const pdfName = (prefix, iso) => `${prefix} ${shortDate(iso).replace('.', '-')}.pdf`;

/* ---------- install prompt ---------- */
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; showInstall(); });
function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone; }
function showInstall() {
  if (isStandalone() || LS.get('install_dismissed', false) || document.querySelector('.install')) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (!ios && !deferredInstall) return;
  const el = document.createElement('div'); el.className = 'install';
  el.innerHTML = ios ? `<span>להוספה למסך הבית: לחצו על <b>שיתוף</b> ⬆︎ ואז <b>"הוסף למסך הבית"</b></span><button class="x" aria-label="סגירה">×</button>`
    : `<span>להתקין את האפליקציה במסך הבית?</span><button class="btn ink small" data-i>התקנה</button><button class="x" aria-label="סגירה">×</button>`;
  el.querySelector('.x').onclick = () => { LS.set('install_dismissed', true); el.remove(); };
  const b = el.querySelector('[data-i]'); if (b) b.onclick = async () => { el.remove(); deferredInstall.prompt(); deferredInstall = null; };
  document.body.appendChild(el);
}

/* ---------- shared UI ---------- */
function mast(sub) {
  const t = todayISO();
  return `<header class="mast"><div class="wrap"><div class="top">
    <h1 class="brand">נוער<br>מרחביה<small>${esc(sub)}</small></h1>
    </div>
    ${DEMO ? `<div class="demo">מצב הדגמה — הנתונים נשמרים רק במכשיר הזה עד שנחבר את מסד הנתונים.</div>` : ''}
    </div><div class="band"><div class="today">${esc(heDay(t))}<b>${shortDate(t)}</b></div><div class="sun"></div><img class="sky" src="skyline.png" alt="קן מרחביה"><div class="s s1"></div><div class="s s2"></div><div class="s s3"></div></div></header>`;
}

/* ================= INSTRUCTOR ================= */
const S = {org: null, code: null, form: null};

function freshForm() {
  return {instructor: LS.get('instructor', ''), date: todayISO(), groups: [], type: '', other: '',
    present: new Set(), newKids: [], special: {happened: false, text: '', followUp: false}, q: ''};
}

async function startInstructor() {
  const params = new URLSearchParams(location.search);
  const k = params.get('k');
  if (k) { LS.set('code', k.trim()); history.replaceState(null, '', location.pathname + location.hash); }
  S.code = LS.get('code', null);
  if (!S.code) return codeScreen();
  $app.innerHTML = mast('נוכחות') + `<div class="wrap center" style="min-height:30vh"><p class="lead"><span class="spin"></span> טוען רשימות…</p></div>`;
  try {
    const db = await getDB();
    const org = await db.getOrg(S.code);
    if (!org) { LS.del('code'); return codeScreen('הקוד לא נמצא. בדקו אותו מול ' + COORD + '.'); }
    S.org = org; LS.set('org_cache', org);
  } catch (e) {
    const cached = LS.get('org_cache', null);
    if (!cached) return codeScreen('אין חיבור לאינטרנט. נסו שוב כשיש קליטה.');
    S.org = cached; toast('אין קליטה — עובדים עם הרשימה השמורה');
  }
  S.form = freshForm();
  renderForm();
  setTimeout(showInstall, 1500);
}

function codeScreen(err) {
  $app.innerHTML = mast('נוכחות') + `<div class="wrap center">
    <div class="big">שלום<br>מדריכים.</div>
    <p class="lead">הכניסו את קוד המדריכים שקיבלתם מ${esc(COORD)}. צריך לעשות את זה רק פעם אחת.</p>
    <input class="field" id="code" placeholder="noar-xxxxxxxx" autocapitalize="off" autocomplete="off" spellcheck="false" dir="ltr">
    <div class="stack"><button class="btn ink" id="go">כניסה</button></div>
    ${err ? `<div class="err">${esc(err)}</div>` : ''}
    <p class="note" style="margin-top:28px"><a href="#admin" style="color:inherit">כניסת רכזת ←</a></p></div>`;
  const go = () => { const v = document.getElementById('code').value.trim(); if (!v) return; LS.set('code', v); startInstructor(); };
  document.getElementById('go').onclick = go;
  document.getElementById('code').onkeydown = e => { if (e.key === 'Enter') go(); };
}

function visibleKids() {
  const f = S.form;
  return S.org.kids.filter(k => intersects(k.groups, f.groups));
}

function renderForm() {
  const f = S.form, org = S.org;
  const groupChips = org.groups.map(g => `<button class="chip grade${g.length > 2 ? ' wide' : ''}${f.groups.includes(g) ? ' on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('');
  const actChips = ACTIVITIES.map(a => `<button class="chip${f.type === a ? ' on' : ''}" data-a="${esc(a)}">${esc(a)}</button>`).join('');
  $app.innerHTML = mast('דיווח נוכחות') + `<main class="wrap">
    ${S.fromAdmin ? `<div class="toolbar"><button class="btn" id="backAdmin">→ חזרה לממשק הרכזת</button></div>` : ''}
    <section class="sec"><h2><span class="n">01</span>מי מדריך/ה?</h2>
      <input class="field" id="inst" placeholder="השם שלך" value="${esc(f.instructor)}" autocomplete="name">
    </section>
    <section class="sec"><h2><span class="n">02</span>מתי? <span class="opt">אפשר לשנות אם שכחתם לדווח</span></h2>
      <input class="field" type="date" id="date" value="${esc(f.date)}" max="${todayISO()}">
    </section>
    <section class="sec"><h2><span class="n">03</span>איזו שכבה? <span class="opt">אפשר לבחור כמה</span></h2>
      <div class="chips" id="groups">${groupChips}</div>
    </section>
    <section class="sec"><h2><span class="n">04</span>מה הייתה הפעילות?</h2>
      <div class="chips" id="acts">${actChips}</div>
      <input class="field${f.type === 'אחר' ? '' : ' hidden'}" id="other" style="margin-top:14px" placeholder="מה זה היה?" value="${esc(f.other)}">
    </section>
    <section class="sec"><h2><span class="n">05</span>מי הגיע?</h2><div id="kidsBox"></div></section>
    <section class="sec"><h2><span class="n">06</span>קרה משהו מיוחד?</h2>
      <div class="toggle" id="sp"><button data-v="0" class="${f.special.happened ? '' : 'on'}">לא</button><button data-v="1" class="${f.special.happened ? 'on' : ''}">כן</button></div>
      <div id="spBox" class="${f.special.happened ? '' : 'hidden'}" style="margin-top:16px">
        <textarea class="field" id="spText" placeholder="ספרו בחופשיות מה היה…">${esc(f.special.text)}</textarea>
        <label class="check"><input type="checkbox" id="spFollow" ${f.special.followUp ? 'checked' : ''}> חשוב ש${esc(COORD)} תעקוב אחרי זה</label>
      </div>
    </section>
    ${S.fromAdmin ? '' : '<p class="note"><a href="#admin" style="color:inherit">כניסת רכזת ←</a></p>'}
    <div class="spacer"></div></main>
    <div class="bar"><div class="wrap"><div class="count" id="cnt"></div><button class="send" id="send">שליחה</button></div></div>`;

  const inst = document.getElementById('inst');
  inst.oninput = () => { f.instructor = inst.value; };
  document.getElementById('date').onchange = e => { f.date = e.target.value || todayISO(); };
  document.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
    const g = b.dataset.g; f.groups = f.groups.includes(g) ? f.groups.filter(x => x !== g) : [...f.groups, g];
    b.classList.toggle('on');
    const vis = new Set(visibleKids().map(k => k.id)); f.present.forEach(id => { if (!vis.has(id)) f.present.delete(id); });
    renderKids();
  });
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    f.type = b.dataset.a;
    document.querySelectorAll('[data-a]').forEach(x => x.classList.toggle('on', x === b));
    document.getElementById('other').classList.toggle('hidden', f.type !== 'אחר');
    updateCount();
  });
  document.getElementById('other').oninput = e => { f.other = e.target.value; };
  document.querySelectorAll('#sp button').forEach(b => b.onclick = () => {
    f.special.happened = b.dataset.v === '1';
    document.querySelectorAll('#sp button').forEach(x => x.classList.toggle('on', x === b));
    document.getElementById('spBox').classList.toggle('hidden', !f.special.happened);
  });
  document.getElementById('spText').oninput = e => { f.special.text = e.target.value; };
  document.getElementById('spFollow').onchange = e => { f.special.followUp = e.target.checked; };
  document.getElementById('send').onclick = submit;
  const ba = document.getElementById('backAdmin'); if (ba) ba.onclick = backToAdmin;
  renderKids();
}

function renderKids() {
  const f = S.form, box = document.getElementById('kidsBox');
  if (!f.groups.length) { box.innerHTML = `<div class="empty">בחרו שכבה בשלב 03 והרשימה תופיע כאן</div>`; updateCount(); return; }
  const kids = visibleKids();
  const q = f.q.trim();
  const shown = q ? kids.filter(k => kidName(k).includes(q)) : kids;
  const by = {};
  shown.forEach(k => (by[k.grade] = by[k.grade] || []).push(k));
  const grades = Object.keys(by).sort((a, b) => gradeOrder(a) - gradeOrder(b));
  const allOn = kids.length && kids.every(k => f.present.has(k.id));
  box.innerHTML = `<div class="kidtools"><input class="field" id="q" placeholder="חיפוש שם…" value="${esc(f.q)}"><button class="btn" id="all">${allOn ? 'נקה הכל' : 'כולם הגיעו'}</button></div>
    ${grades.map(g => `<div class="gradehead">שכבת ${esc(g)} <span>${by[g].filter(k => f.present.has(k.id)).length}/${by[g].length}</span></div>
      <div class="kids">${by[g].map(k => `<button class="kid${f.present.has(k.id) ? ' on' : ''}" data-k="${k.id}"><b>${esc(k.first)}</b><i>${esc(k.last)}</i></button>`).join('')}</div>`).join('')}
    ${f.newKids.length ? `<div class="gradehead">חדשים <span>יאושרו ע״י ${esc(COORD)}</span></div><div class="kids">${f.newKids.map((k, i) => `<button class="kid on new" data-nk="${i}"><b>${esc(k.first)}</b><i>${esc(k.last)} · ${esc(k.grade)} · הסרה ×</i></button>`).join('')}</div>` : ''}
    ${!shown.length && q ? `<div class="empty">לא נמצא "${esc(q)}". אפשר להוסיף כחניך חדש ↓</div>` : ''}
    <div class="addkid"><b>+ הגיע מישהו שלא ברשימה?</b>
      <div class="row" style="margin-top:10px"><input class="field" id="nkF" placeholder="שם פרטי" value="${q && !shown.length ? esc(q) : ''}"><input class="field" id="nkL" placeholder="שם משפחה">
      <select class="field" id="nkG" style="flex:0 0 84px;min-width:84px">${S.org.groups.filter(g => g.length <= 2).map(g => `<option ${f.groups[0] === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <button class="btn ink" id="nkAdd">הוספה</button></div></div>`;
  const qi = document.getElementById('q');
  qi.oninput = () => { f.q = qi.value; const pos = qi.selectionStart; renderKids(); const n = document.getElementById('q'); n.focus(); n.setSelectionRange(pos, pos); };
  document.getElementById('all').onclick = () => { if (allOn) kids.forEach(k => f.present.delete(k.id)); else kids.forEach(k => f.present.add(k.id)); renderKids(); };
  box.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    const id = b.dataset.k; f.present.has(id) ? f.present.delete(id) : f.present.add(id);
    b.classList.toggle('on'); if (navigator.vibrate) navigator.vibrate(8);
    const head = b.closest('.kids').previousElementSibling; const g = S.org.kids.find(k => k.id === id).grade;
    if (head) head.querySelector('span').textContent = `${(by[g] || []).filter(k => f.present.has(k.id)).length}/${(by[g] || []).length}`;
    updateCount();
  });
  box.querySelectorAll('[data-nk]').forEach(b => b.onclick = () => { f.newKids.splice(+b.dataset.nk, 1); renderKids(); });
  document.getElementById('nkAdd').onclick = () => {
    const first = document.getElementById('nkF').value.trim(), last = document.getElementById('nkL').value.trim(), grade = document.getElementById('nkG').value;
    if (!first) return toast('צריך לפחות שם פרטי');
    f.newKids.push({first, last, grade, status: 'pending'}); f.q = ''; renderKids();
  };
  updateCount();
}

function updateCount() {
  const f = S.form, el = document.getElementById('cnt'); if (!el) return;
  const total = f.groups.length ? visibleKids().length : 0;
  const n = f.present.size + f.newKids.length;
  el.innerHTML = `${n}<small>${total ? `הגיעו מתוך ${total}` : 'הגיעו'}</small>`;
}

async function submit() {
  const f = S.form;
  f.instructor = f.instructor.trim();
  if (!f.instructor) return toast('מה השם שלך? (שלב 01)');
  if (!f.groups.length) return toast('בחרו שכבה (שלב 03)');
  if (!f.type) return toast('בחרו סוג פעילות (שלב 04)');
  if (f.type === 'אחר' && !f.other.trim()) return toast('כתבו מה הייתה הפעילות');
  if (!f.present.size && !f.newKids.length && !confirm('לא סימנתם אף אחד. לשלוח בכל זאת?')) return;
  if (f.special.happened && !f.special.text.trim()) return toast('ספרו בקצרה מה קרה (שלב 06)');
  LS.set('instructor', f.instructor);
  const groups = [...f.groups].sort((a, b) => gradeOrder(a) - gradeOrder(b));
  const r = {
    date: f.date, groups, instructor: f.instructor,
    activity: {type: f.type, other: f.type === 'אחר' ? f.other.trim() : ''},
    attendees: [...f.present], expected: visibleKids().length,
    newKids: f.newKids, special: f.special.happened ? {happened: true, text: f.special.text.trim(), followUp: f.special.followUp} : {happened: false}
  };
  const id = `${r.date}_${groups.join('+')}_${r.activity.type}${r.activity.other ? '_' + r.activity.other.slice(0, 20) : ''}`.replace(/\//g, '-');
  const btn = document.getElementById('send'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
  const db = await getDB();
  let queued = false;
  try {
    if (!DEMO && !navigator.onLine) {
      queued = true;
      db.addReport(S.code, id, r).catch(e => console.warn('queued report failed', e));
    } else {
      await Promise.race([db.addReport(S.code, id, r), new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), {code: 'timeout'})), 12000))]);
    }
  } catch (e) {
    if (e.code === 'timeout') { queued = true; }
    else {
      btn.disabled = false; btn.textContent = 'שליחה';
      if (e.code === 'permission-denied') return toast('הפעילות הזו כבר דווחה לתאריך הזה. אם זו פעילות נוספת — בחרו סוג אחר או "אחר".', 5000);
      return toast('השליחה נכשלה. נסו שוב.');
    }
  }
  doneScreen(r, queued);
}

function doneScreen(r, queued) {
  const act = r.activity.type === 'אחר' ? r.activity.other : r.activity.type;
  $app.innerHTML = `<div class="wrap"><div class="done center" style="min-height:100vh">
    <div class="big">נשלח.<br>תודה ${esc(r.instructor)}!</div>
    <p class="lead">${esc(act)} · ${r.groups.map(g => 'שכבת ' + esc(g)).join(', ')} · ${esc(heFull(r.date))}<br><b>${r.attendees.length + r.newKids.length}</b> חניכים הגיעו.</p>
    ${queued ? `<p class="lead" style="background:var(--wheat);color:var(--ink);padding:10px">אין קליטה כרגע — הדיווח שמור ויישלח אוטומטית כשתחזור קליטה.</p>` : ''}
    <p class="lead">${S.fromAdmin ? 'הדיווח נשמר ביומן.' : `הדיווח כבר מחכה ל${esc(COORD)} באפליקציה.`}</p>
    <div class="stack"><button class="btn wa" id="wa">שליחת הדיווח כמסמך PDF בווצאפ ↗</button>
    <button class="btn" id="again" style="background:var(--paper)">דיווח נוסף</button>
    ${S.fromAdmin ? `<button class="btn ink" id="toAdmin">→ חזרה לממשק הרכזת</button>` : ''}</div></div></div>`;
  const ta = document.getElementById('toAdmin'); if (ta) ta.onclick = backToAdmin;
  document.getElementById('again').onclick = () => { S.form = freshForm(); renderForm(); window.scrollTo(0, 0); };
  document.getElementById('wa').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; const t = b.textContent; b.innerHTML = '<span class="spin"></span> מכין מסמך…';
    try { const blob = await makePdf(reportSheet(r, S.org)); await shareFile(blob, pdfName('נוכחות', r.date), reportText(r), S.org); }
    catch (err) { console.error(err); toast('לא הצלחתי להכין את המסמך'); }
    b.disabled = false; b.textContent = t;
  };
}

/* ================= ADMIN (Naama) ================= */
const A = {org: null, code: null, reports: [], tab: 'feed', open: null, month: todayISO().slice(0, 7), range: 'month', group: ''};

let stopWatch = null;
function unwatchReports() { if (stopWatch) stopWatch(); stopWatch = null; }
// live updates: a new report shows up without reopening the app
function watchReports(db) {
  unwatchReports();
  if (!db.watchReports) return;
  stopWatch = db.watchReports(A.code, list => {
    A.reports = list;
    // don't redraw while the report form or a text input is in use
    if (S.fromAdmin || (A.tab !== 'feed' && A.tab !== 'stats') || !document.querySelector('.tabs')) return;
    const y = window.scrollY; renderAdmin(); window.scrollTo(0, y);
  });
}
async function startAdmin() {
  $app.innerHTML = mast('ממשק רכזת') + `<div class="wrap center" style="min-height:30vh"><p class="lead"><span class="spin"></span> מתחבר…</p></div>`;
  let db;
  try { db = await getDB(); } catch (e) { $app.innerHTML = mast('ממשק רכזת') + `<div class="wrap"><p class="err">אין חיבור. נסו שוב.</p></div>`; return; }
  if (!DEMO && db.isLink(location.href)) {
    let em = LS.get('link_email', '');
    if (!em) em = (prompt('לאישור, כתבי שוב את המייל שלך:') || '').trim().toLowerCase();
    try { await db.finishLink(em, location.href); } catch (e) { console.error(e); history.replaceState(null, '', location.pathname + '#admin'); return loginScreen(authMsg(e)); }
    history.replaceState(null, '', location.pathname + '#admin');
  }
  db.onAuth(async user => {
    if (!user) { unwatchReports(); LS.del('coord_device'); return loginScreen(); }
    try {
      const org = await db.findAdminOrg();
      if (!org) return setupScreen();
      A.org = org; A.code = org.code;
      await loadReports();
      LS.set('coord_device', true);
      renderAdmin();
      watchReports(db);
    } catch (e) {
      console.error(e);
      if (e.code === 'permission-denied') { $app.innerHTML = mast('ממשק רכזת') + `<div class="wrap center"><div class="big">אין הרשאה.</div><p class="lead">החשבון ${esc((db.currentEmail && db.currentEmail()) || '')} לא מוגדר כרכזת. צאי ונסי עם החשבון הנכון.</p><div class="stack"><button class="btn" id="lo">יציאה</button></div></div>`; document.getElementById('lo').onclick = () => db.logout().then(() => loginScreen()); }
      else toast('שגיאה בטעינה: ' + (e.message || e));
    }
  });
}
async function loadReports() { A.reports = await (await getDB()).listReports(A.code); }

const AUTH_ERR = {
  'auth/popup-blocked': 'הדפדפן חסם את חלון הכניסה של Google.',
  'auth/operation-not-supported-in-this-environment': 'כניסה עם Google לא נתמכת כאן.',
  'auth/unauthorized-domain': 'האתר לא מאושר לכניסה (unauthorized-domain).',
  'auth/network-request-failed': 'אין חיבור לאינטרנט.',
  'auth/invalid-email': 'כתובת המייל לא תקינה.',
  'auth/invalid-action-code': 'קישור הכניסה כבר שומש או פג תוקף. שלחי קישור חדש.',
  'auth/expired-action-code': 'קישור הכניסה פג תוקף. שלחי קישור חדש.'
};
const inApp = () => /FBAN|FBAV|Instagram|WhatsApp|Line\/|; wv\)|GSA\//i.test(navigator.userAgent);
const authMsg = e => (AUTH_ERR[e.code] || 'הכניסה לא הצליחה.') + (e.code ? ` (${e.code})` : '');

function loginScreen(err, info) {
  $app.innerHTML = mast('ממשק רכזת') + `<div class="wrap center">
    <div class="big">שלום<br>${esc(COORD)}.</div>
    ${DEMO ? `<p class="lead">במצב הדגמה אין סיסמה — פשוט לוחצים כניסה.</p><div class="stack"><button class="btn ink" id="li">כניסה</button></div>` : `
    <p class="lead">כניסה עם חשבון ה-Google (Gmail) שלך.</p>
    <div class="stack"><button class="btn ink" id="li">כניסה עם Google</button></div>
    ${inApp() ? `<div class="alert"><b>האתר נפתח בתוך ווצאפ/אינסטגרם.</b> Google לא מאפשרת להתחבר מכאן. לחצי על ⋮ או ⋯ למעלה ובחרי <b>"פתיחה בדפדפן"</b> (כרום או ספארי), ושם תתחברי.</div>` : ''}`}
    ${info ? `<p class="lead" style="background:var(--wheat);padding:10px;margin-top:16px">${esc(info)}</p>` : ''}
    ${err ? `<div class="err">${esc(err)}</div>` : ''}
    <p class="note" style="margin-top:28px"><a href="./" style="color:inherit">← לדיווח מדריכים</a></p></div>`;
  document.getElementById('li').onclick = () => {
    if (DEMO) { DemoDB.login().then(startAdmin); return; }
    DB.login().catch(e => { console.error(e); if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') loginScreen(authMsg(e) + (e.code === 'auth/popup-blocked' ? ' אפשרי חלונות קופצים לאתר ונסי שוב.' : '')); });
  };
  const sl = document.getElementById('sl');
  if (sl) sl.onclick = async () => {
    const em = document.getElementById('em').value.trim().toLowerCase();
    if (!em.includes('@')) return toast('כתבי את המייל שלך');
    sl.disabled = true; sl.innerHTML = '<span class="spin"></span>';
    try { await DB.sendLink(em); loginScreen(null, `שלחנו קישור כניסה ל-${em}. פתחי את המייל (בדקי גם ב"ספאם") ולחצי על הקישור.`); }
    catch (e) { console.error(e); loginScreen(authMsg(e)); }
  };
}

function setupScreen(err) {
  $app.innerHTML = mast('הקמה ראשונה') + `<div class="wrap center">
    <div class="big">הקמה<br>ראשונה.</div>
    <p class="lead">הכניסי את קוד המדריכים. הוא יטען את רשימות החניכים למערכת. צריך לעשות את זה פעם אחת בלבד.</p>
    <input class="field" id="code" placeholder="noar-xxxxxxxx" dir="ltr" autocapitalize="off">
    <div class="stack"><button class="btn ink" id="go">טעינת הרשימות</button></div>
    ${err ? `<div class="err">${esc(err)}</div>` : ''}</div>`;
  document.getElementById('go').onclick = async () => {
    const code = document.getElementById('code').value.trim();
    try {
      const roster = await decryptRoster(code);
      const db = await getDB();
      const org = newOrg(roster);
      if (DEMO) { await db.getOrg(code); } else { await db.saveOrg(code, org); }
      startAdmin();
    } catch (e) { console.error(e); setupScreen(e.code === 'permission-denied' ? 'אין הרשאה — בדקו שהמייל שלך מופיע בכללי האבטחה.' : 'הקוד לא נכון.'); }
  };
}

function inRange(r) {
  if (A.range === 'month') return r.date.slice(0, 7) === A.month;
  if (A.range === 'year') { const y = +A.month.slice(0, 4), m = +A.month.slice(5, 7); const sy = m >= 9 ? y : y - 1; return r.date >= `${sy}-09-01` && r.date <= `${sy + 1}-08-31`; }
  return true;
}
function rangeLabel() {
  if (A.range === 'month') return dObj(A.month + '-15').toLocaleDateString('he-IL', {month: 'long', year: 'numeric'});
  if (A.range === 'year') { const y = +A.month.slice(0, 4), m = +A.month.slice(5, 7); const sy = m >= 9 ? y : y - 1; return `שנת פעילות ${sy}–${sy + 1}`; }
  return 'כל הזמן';
}
function rangeTools() {
  return `<div class="toolbar">
    <select class="field" id="rg"><option value="month" ${A.range === 'month' ? 'selected' : ''}>חודש</option><option value="year" ${A.range === 'year' ? 'selected' : ''}>שנת פעילות</option><option value="all" ${A.range === 'all' ? 'selected' : ''}>הכל</option></select>
    <input class="field" type="month" id="mo" value="${A.month}" ${A.range === 'all' ? 'disabled' : ''}>
    <select class="field" id="gf"><option value="">כל השכבות</option>${A.org.groups.map(g => `<option ${A.group === g ? 'selected' : ''} value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>`;
}
function bindRange() {
  const rg = document.getElementById('rg'); if (!rg) return;
  rg.onchange = e => { A.range = e.target.value; renderAdmin(); };
  document.getElementById('mo').onchange = e => { if (e.target.value) { A.month = e.target.value; renderAdmin(); } };
  document.getElementById('gf').onchange = e => { A.group = e.target.value; renderAdmin(); };
}
function filtered() { return A.reports.filter(r => inRange(r) && (!A.group || r.groups.includes(A.group))); }

function renderAdmin() {
  const tabs = [['feed', 'יומן', '◐'], ['report', 'דיווח', '✚'], ['kids', 'חניכים', '◉'], ['stats', 'נתונים', '▤'], ['lists', 'רשימות', '☰']];
  let body = '';
  if (A.tab === 'feed') body = viewFeed();
  if (A.tab === 'kids') body = viewKids();
  if (A.tab === 'stats') body = viewStats();
  if (A.tab === 'lists') body = viewLists();
  $app.innerHTML = mast('ממשק רכזת · ' + COORD) + `<main class="wrap">${body}<div class="spacer"></div></main>
    <nav class="tabs">${tabs.map(([k, l, i]) => `<button data-t="${k}" class="${A.tab === k ? 'on' : ''}"><b>${i}</b>${l}</button>`).join('')}</nav>`;
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { if (b.dataset.t === 'report') return openReportFromAdmin(); A.tab = b.dataset.t; A.open = null; renderAdmin(); window.scrollTo(0, 0); });
  bindRange();
  if (A.tab === 'feed') bindFeed();
  if (A.tab === 'stats') bindStats();
  if (A.tab === 'lists') bindLists();
  if (A.tab === 'kids') bindKids();
}

function openReportFromAdmin() {
  S.org = A.org; S.code = A.code; S.fromAdmin = true;
  LS.set('code', A.code); LS.set('org_cache', A.org);
  S.form = freshForm(); if (!S.form.instructor) S.form.instructor = COORD;
  renderForm(); window.scrollTo(0, 0);
}
async function backToAdmin() {
  S.fromAdmin = false; A.tab = 'feed';
  try { await loadReports(); } catch (e) {}
  renderAdmin(); window.scrollTo(0, 0);
}

/* ---- feed ---- */
function reportStats(r) {
  const expected = A.org.kids.filter(k => intersects(k.groups, r.groups)).length || r.expected || 0;
  return {came: r.attendees.length + (r.newKids || []).length, expected, p: pct(r.attendees.length, expected)};
}
function viewFeed() {
  const list = filtered();
  const flagged = A.reports.filter(r => r.special && r.special.followUp && !r.special.handled);
  const t = todayISO(); const todays = A.reports.filter(r => r.date === t);
  const kidsById = Object.fromEntries(A.org.kids.map(k => [k.id, k]));
  return `
  ${flagged.length ? `<div class="alert"><b class="h">${flagged.length} דורשים מעקב</b>${flagged.map(r => `<div style="margin-top:8px"><b>${shortDate(r.date)} · ${r.groups.join(', ')}</b> — ${esc(r.special.text.slice(0, 90))}${r.special.text.length > 90 ? '…' : ''} <button class="btn small" data-handle="${esc(r.id)}">טופל ✓</button></div>`).join('')}</div>` : ''}
  <h3 class="t">היום · ${shortDate(t)}</h3>
  ${todays.length ? `<p class="lead" style="margin:0">${todays.length} פעילויות דווחו היום · ${todays.reduce((s, r) => s + reportStats(r).came, 0)} חניכים הגיעו</p>
    <div class="toolbar"><button class="btn wa" id="dayPdf">דוח יומי PDF לווצאפ ↗</button></div>` : `<p class="note">עוד לא דווחו פעילויות היום.</p>`}
  <h3 class="t">כל הדיווחים</h3>${rangeTools()}
  ${list.length ? list.map(r => {
    const s = reportStats(r); const flag = r.special && r.special.happened;
    const act = r.activity.type === 'אחר' && r.activity.other ? r.activity.other : r.activity.type;
    const open = A.open === r.id;
    const came = r.attendees.map(id => kidsById[id]).filter(Boolean);
    const absent = A.org.kids.filter(k => intersects(k.groups, r.groups) && !r.attendees.includes(k.id));
    return `<div class="card${flag ? ' flag' : ''}"><div class="hd" data-open="${esc(r.id)}">
      <div class="dt">${shortDate(r.date)}<small>${esc(heDay(r.date))}</small></div>
      <div class="mid"><b>${esc(act)}</b><span>${r.groups.map(g => `<span class="tag">${esc(g)}</span>`).join('')}${flag ? '<span class="tag r">מיוחד</span>' : ''}${r.pending ? '<span class="tag r">ממתין לשליחה</span>' : ''} ${esc(r.instructor)}</span></div>
      <div class="pct">${s.came}<small>מתוך ${s.expected}</small></div></div>
      ${open ? `<div class="bd">
        ${flag ? `<div class="special">${r.special.followUp ? '<b>⚑ דורש מעקב · </b>' : ''}${esc(r.special.text)}</div>` : ''}
        <b>הגיעו (${came.length}):</b><div class="names">${came.map(k => `<span>${esc(kidName(k))}</span>`).join('') || '—'}</div>
        ${(r.newKids || []).length ? `<b>חדשים:</b><div class="names">${r.newKids.map(k => `<span>${esc(k.first + ' ' + (k.last || ''))} (${esc(k.grade)})</span>`).join('')}</div>` : ''}
        <b>לא הגיעו (${absent.length}):</b><div class="names" style="color:var(--muted)">${absent.map(k => `<span>${esc(kidName(k))}</span>`).join('') || '—'}</div>
        <div class="toolbar"><button class="btn wa small" data-pdf="${esc(r.id)}">PDF לווצאפ ↗</button><button class="btn small" data-del="${esc(r.id)}" style="color:var(--red)">מחיקה</button></div></div>` : ''}
    </div>`; }).join('') : `<div class="empty">אין דיווחים בטווח הזה</div>`}`;
}
function daySheet(iso, reps) {
  const kidsById = Object.fromEntries(A.org.kids.map(k => [k.id, k]));
  return sheetHead('דוח יומי') + `<div class="sh-body"><div class="sh-title">${esc(heFull(iso))}</div>
    <div class="sh-kpis"><div class="r"><b>${reps.length}</b>פעילויות</div><div><b>${reps.reduce((s, r) => s + reportStats(r).came, 0)}</b>חניכים הגיעו</div></div>
    ${reps.map(r => { const act = r.activity.type === 'אחר' && r.activity.other ? r.activity.other : r.activity.type; const s = reportStats(r);
      return `<div class="sh-h">${esc(act)} · ${r.groups.map(g => 'שכבת ' + esc(g)).join(', ')} · ${esc(r.instructor)} — ${s.came}/${s.expected}</div>
      ${r.special && r.special.happened ? `<div class="sh-sp">${r.special.followUp ? '⚑ ' : ''}${esc(r.special.text)}</div>` : ''}
      <div class="sh-cols">${namesByGrade(r.attendees.map(id => kidsById[id]).filter(Boolean))}${(r.newKids || []).map(k => `<div>${esc(k.first + ' ' + (k.last || ''))} (חדש/ה)</div>`).join('')}</div>`; }).join('')}
    <div class="sh-foot">נוער מרחביה · הופק ${esc(new Date().toLocaleString('he-IL'))}</div></div>`;
}
async function withBusy(btn, fn) { const t = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>'; try { await fn(); } catch (e) { console.error(e); toast('משהו השתבש'); } btn.disabled = false; btn.innerHTML = t; }
function bindFeed() {
  document.querySelectorAll('[data-open]').forEach(h => h.onclick = () => { A.open = A.open === h.dataset.open ? null : h.dataset.open; const y = window.scrollY; renderAdmin(); window.scrollTo(0, y); });
  document.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => withBusy(b, async () => {
    const r = A.reports.find(x => x.id === b.dataset.pdf); const blob = await makePdf(reportSheet(r, A.org)); await shareFile(blob, pdfName('נוכחות', r.date), reportText(r), A.org); }));
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('למחוק את הדיווח הזה לגמרי? אי אפשר לבטל.')) return;
    await (await getDB()).deleteReport(A.code, b.dataset.del); await loadReports(); renderAdmin(); toast('נמחק'); });
  document.querySelectorAll('[data-handle]').forEach(b => b.onclick = async () => {
    const r = A.reports.find(x => x.id === b.dataset.handle);
    await (await getDB()).updateReport(A.code, r.id, {special: {...r.special, handled: true}}); await loadReports(); renderAdmin(); });
  const dp = document.getElementById('dayPdf');
  if (dp) dp.onclick = () => withBusy(dp, async () => { const t = todayISO(); const reps = A.reports.filter(r => r.date === t);
    const blob = await makePdf(daySheet(t, reps)); await shareFile(blob, pdfName('דוח יומי', t), `נוער מרחביה · דוח יומי ${heFull(t)}`, A.org); });
}

/* ---- kids ---- */
function kidStats(reps) {
  return A.org.kids.filter(k => !A.group || k.groups.includes(A.group)).map(k => {
    const mine = reps.filter(r => intersects(r.groups, k.groups));
    const came = mine.filter(r => r.attendees.includes(k.id));
    const last = A.reports.filter(r => r.attendees.includes(k.id)).map(r => r.date).sort().pop() || null;
    return {k, possible: mine.length, came: came.length, p: pct(came.length, mine.length), last};
  });
}
function missing() {
  const since = new Date(dObj(todayISO())); since.setDate(since.getDate() - 21);
  const sinceISO = since.toLocaleDateString('sv-SE');
  const recent = A.reports.filter(r => r.date >= sinceISO);
  return A.org.kids.filter(k => {
    const mine = recent.filter(r => intersects(r.groups, k.groups));
    return mine.length >= 2 && !mine.some(r => r.attendees.includes(k.id));
  });
}
function viewKids() {
  const st = kidStats(filtered()).sort((a, b) => (gradeOrder(a.k.grade) - gradeOrder(b.k.grade)) || (b.p - a.p));
  const miss = missing().filter(k => !A.group || k.groups.includes(A.group));
  return `${miss.length ? `<div class="alert"><b class="h">לא הגיעו 3 שבועות</b><div style="margin-top:6px">${miss.map(k => `<span class="tag">${esc(k.grade)}</span>${esc(kidName(k))}`).join(' · ')}</div><p class="note" style="margin:8px 0 0">חניכים שהיו לקבוצה שלהם לפחות 2 פעילויות ב-21 הימים האחרונים והם לא הגיעו לאף אחת. אולי שווה טלפון.</p></div>` : ''}
  <h3 class="t">נוכחות לפי חניך</h3>${rangeTools()}
  <input class="field" id="kq" placeholder="חיפוש חניך…" style="box-shadow:none;padding:10px;margin-bottom:8px">
  <div id="kl">${st.map(s => `<div class="kidrow" data-n="${esc(kidName(s.k))}"><div><b>${esc(kidName(s.k))}</b><small>שכבת ${esc(s.k.grade)}${s.last ? ' · נראה לאחרונה ' + shortDate(s.last) : ' · עוד לא הגיע'}</small></div>
    <div><div class="track"><div class="fill${s.p < 40 ? ' low' : ''}" style="width:${s.p}%"></div></div><small>${s.came}/${s.possible}</small></div><b style="text-align:left">${s.possible ? s.p + '%' : '—'}</b></div>`).join('')}</div>`;
}
function bindKids() {
  const q = document.getElementById('kq'); if (!q) return;
  q.oninput = () => document.querySelectorAll('#kl .kidrow').forEach(r => r.classList.toggle('hidden', !r.dataset.n.includes(q.value.trim())));
}

/* ---- stats ---- */
function computeStats(reps) {
  const att = reps.reduce((s, r) => s + reportStats(r).came, 0);
  const avg = reps.length ? Math.round(reps.reduce((s, r) => s + reportStats(r).p, 0) / reps.length) : 0;
  const uniq = new Set(); reps.forEach(r => r.attendees.forEach(id => uniq.add(id)));
  const byType = {}; reps.forEach(r => { byType[r.activity.type] = (byType[r.activity.type] || 0) + 1; });
  const byGroup = A.org.groups.map(g => { const rs = reps.filter(r => r.groups.includes(g)); return {g, n: rs.length, avg: rs.length ? Math.round(rs.reduce((s, r) => s + reportStats(r).p, 0) / rs.length) : 0}; });
  const byMonth = {}; reps.forEach(r => { const m = r.date.slice(0, 7); byMonth[m] = (byMonth[m] || 0) + reportStats(r).came; });
  return {att, avg, uniq: uniq.size, specials: reps.filter(r => r.special && r.special.happened).length, byType, byGroup, byMonth, n: reps.length};
}
function bars(rows, max, fmt = v => v) {
  return `<div class="bars">${rows.map(([l, v]) => `<div class="barrow"><span>${esc(l)}</span><div class="track"><div class="fill" style="width:${max ? v / max * 100 : 0}%"></div></div><span class="v">${fmt(v)}</span></div>`).join('')}</div>`;
}
function viewStats() {
  const st = computeStats(filtered());
  const months = Object.keys(st.byMonth).sort();
  return `<h3 class="t">נתונים · ${esc(rangeLabel())}</h3>${rangeTools()}
  <div class="kpis"><div class="kpi r"><b>${st.n}</b><span>פעילויות</span></div><div class="kpi g"><b>${st.avg}%</b><span>נוכחות ממוצעת</span></div>
  <div class="kpi w"><b>${st.uniq}</b><span>חניכים שונים הגיעו</span></div><div class="kpi"><b>${st.att}</b><span>סה״כ הגעות</span></div></div>
  ${months.length > 1 ? `<h3 class="t">הגעות לפי חודש</h3>${bars(months.map(m => [dObj(m + '-15').toLocaleDateString('he-IL', {month: 'short', year: '2-digit'}), st.byMonth[m]]), Math.max(...months.map(m => st.byMonth[m])))}` : ''}
  <h3 class="t">נוכחות ממוצעת לפי שכבה</h3>${bars(st.byGroup.filter(x => x.n).map(x => ['שכבת ' + x.g, x.avg]), 100, v => v + '%')}
  <h3 class="t">סוגי פעילות</h3>${bars(Object.entries(st.byType).sort((a, b) => b[1] - a[1]), Math.max(1, ...Object.values(st.byType)))}
  <div class="stack"><button class="btn wa" id="sumPdf">דוח ${A.range === 'month' ? 'חודשי' : A.range === 'year' ? 'שנתי' : 'מסכם'} PDF ↗</button><button class="btn" id="csv">ייצוא לאקסל (CSV)</button></div>`;
}
function summarySheet() {
  const reps = filtered(); const st = computeStats(reps);
  const ks = kidStats(reps).sort((a, b) => (gradeOrder(a.k.grade) - gradeOrder(b.k.grade)) || (b.p - a.p));
  return sheetHead('דוח נוכחות') + `<div class="sh-body"><div class="sh-title">${esc(rangeLabel())}${A.group ? ' · ' + esc(A.group) : ''}</div>
    <div class="sh-kpis"><div class="r"><b>${st.n}</b>פעילויות</div><div><b>${st.avg}%</b>נוכחות ממוצעת</div><div><b>${st.uniq}</b>חניכים שונים</div><div><b>${st.specials}</b>אירועים מיוחדים</div></div>
    <div class="sh-h">לפי שכבה</div><table class="sh-table"><tr><th>שכבה</th><th>פעילויות</th><th>נוכחות ממוצעת</th></tr>${st.byGroup.filter(x => x.n).map(x => `<tr><td>${esc(x.g)}</td><td>${x.n}</td><td>${x.avg}%</td></tr>`).join('')}</table>
    <div class="sh-h">לפי סוג פעילות</div><table class="sh-table"><tr><th>סוג</th><th>כמות</th></tr>${Object.entries(st.byType).map(([t, n]) => `<tr><td>${esc(t)}</td><td>${n}</td></tr>`).join('')}</table>
    <div class="sh-h">לפי חניך</div><table class="sh-table"><tr><th>שם</th><th>שכבה</th><th>הגיע</th><th>מתוך</th><th>%</th></tr>${ks.map(s => `<tr><td>${esc(kidName(s.k))}</td><td>${esc(s.k.grade)}</td><td>${s.came}</td><td>${s.possible}</td><td>${s.possible ? s.p + '%' : '—'}</td></tr>`).join('')}</table>
    <div class="sh-foot">נוער מרחביה · הופק ${esc(new Date().toLocaleString('he-IL'))}</div></div>`;
}
function bindStats() {
  const sp = document.getElementById('sumPdf');
  sp.onclick = () => withBusy(sp, async () => { const blob = await makePdf(summarySheet()); await shareFile(blob, `דוח נוכחות ${rangeLabel()}.pdf`, `נוער מרחביה · דוח נוכחות · ${rangeLabel()}`, A.org); });
  document.getElementById('csv').onclick = () => {
    const reps = filtered().slice().sort((a, b) => a.date.localeCompare(b.date));
    const kids = A.org.kids.filter(k => !A.group || k.groups.includes(A.group));
    const head = ['שם', 'שכבה', ...reps.map(r => `${shortDate(r.date)} ${r.groups.join('+')} ${r.activity.type}`), 'סה״כ'];
    const rows = kids.map(k => { const cells = reps.map(r => intersects(r.groups, k.groups) ? (r.attendees.includes(k.id) ? '1' : '0') : ''); return [kidName(k), k.grade, ...cells, cells.filter(c => c === '1').length]; });
    const csv = '﻿' + [head, ...rows].map(row => row.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})); a.download = `נוכחות ${rangeLabel()}.csv`; a.click();
  };
}

/* ---- lists ---- */
function pendingNew() {
  const out = [];
  A.reports.forEach(r => (r.newKids || []).forEach((k, i) => { if (k.status === 'pending') out.push({r, k, i}); }));
  return out;
}
function viewLists() {
  const pend = pendingNew();
  const link = location.origin + location.pathname.replace(/index\.html$/, '') + '?k=' + encodeURIComponent(A.code);
  return `${pend.length ? `<div class="alert"><b class="h">חניכים חדשים לאישור</b>${pend.map(p => `<div class="listrow"><span class="nm"><b>${esc(p.k.first + ' ' + (p.k.last || ''))}</b> · שכבת ${esc(p.k.grade)} <span class="note">(${shortDate(p.r.date)}, ${esc(p.r.instructor)})</span></span>
    <button class="btn small ink" data-ok="${esc(p.r.id)}|${p.i}">אישור</button><button class="xbtn" data-no="${esc(p.r.id)}|${p.i}">×</button></div>`).join('')}</div>` : ''}
  <h3 class="t">קישור למדריכים</h3>
  <p class="note">שלחי את הקישור הזה למדריכים בווצאפ. הוא נכנס ישר בלי להקליד קוד. קוד המדריכים: <b dir="ltr">${esc(A.code)}</b></p>
  <div class="toolbar"><button class="btn ink" id="cpLink">העתקת קישור</button><a class="btn wa" style="text-decoration:none" target="_blank" href="https://wa.me/?text=${encodeURIComponent('דיווח נוכחות נוער מרחביה 👇\n' + link)}">שליחה בווצאפ ↗</a></div>
  <h3 class="t">שינוי קוד המדריכים</h3>
  <p class="note">אחרי שינוי הקוד, הקישור הישן יפסיק לעבוד ויהיה צריך לשלוח למדריכים את הקישור החדש. כל הדיווחים נשמרים.</p>
  <div class="toolbar"><input class="field" id="newCode" placeholder="קוד חדש" autocapitalize="off" autocomplete="off"><button class="btn ink" id="chCode">שינוי</button></div>
  <h3 class="t">הווצאפ של ${esc(COORD)}</h3>
  <p class="note">המספר שאליו יישלחו דוחות כשמכשיר לא תומך בשיתוף קובץ ישיר.</p>
  <div class="toolbar"><input class="field" id="wa" type="tel" dir="ltr" placeholder="050-0000000" value="${esc((A.org.settings || {}).whatsapp || '')}"><button class="btn ink" id="saveWa">שמירה</button></div>
  <h3 class="t">רשימות חניכים</h3>
  <div class="toolbar"><select class="field" id="lg">${A.org.groups.map(g => `<option ${A.group === g ? 'selected' : ''} value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
  <div id="lst"></div>
  <div class="addkid"><b>+ הוספת חניך</b><div class="row" style="margin-top:10px">
    <input class="field" id="aF" placeholder="שם פרטי"><input class="field" id="aL" placeholder="שם משפחה">
    <select class="field" id="aG" style="flex:0 0 84px;min-width:84px">${A.org.groups.filter(g => g.length <= 2).map(g => `<option>${esc(g)}</option>`).join('')}</select></div>
    ${A.org.groups.filter(g => g.length > 2).map(g => `<label class="check"><input type="checkbox" data-xg="${esc(g)}"> גם ב${esc(g)}</label>`).join('')}
    <div class="stack"><button class="btn ink" id="aAdd">הוספה לרשימה</button></div></div>
  <div class="stack" style="margin-top:34px"><button class="btn" id="lo">יציאה מהחשבון</button></div>`;
}
async function saveOrg() { await (await getDB()).saveOrg(A.code, A.org); }
function bindLists() {
  const lg = document.getElementById('lg');
  const drawList = () => {
    const g = lg.value; const kids = A.org.kids.filter(k => k.groups.includes(g));
    document.getElementById('lst').innerHTML = `<p class="note">${kids.length} חניכים</p>` + kids.map(k => `<div class="listrow"><span class="nm">${esc(kidName(k))} <span class="note">${esc(k.grade)}${k.groups.filter(x => x !== k.grade).map(x => ' · ' + esc(x)).join('')}</span></span><button class="xbtn" data-rm="${k.id}" aria-label="הסרה">×</button></div>`).join('');
    document.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
      const k = A.org.kids.find(x => x.id === b.dataset.rm);
      if (!confirm(`להסיר את ${kidName(k)} מהרשימות? (דיווחי עבר נשארים)`)) return;
      A.org.kids = A.org.kids.filter(x => x.id !== k.id); await saveOrg(); drawList(); toast('הוסר'); });
  };
  if (!A.group) lg.value = A.org.groups[0];
  lg.onchange = drawList; drawList();
  document.getElementById('aAdd').onclick = async () => {
    const first = document.getElementById('aF').value.trim(), last = document.getElementById('aL').value.trim(), grade = document.getElementById('aG').value;
    if (!first) return toast('צריך שם פרטי');
    const groups = [grade, ...[...document.querySelectorAll('[data-xg]:checked')].map(c => c.dataset.xg)];
    A.org.kids.push({id: 'k' + uid(), first, last, grade, groups}); await saveOrg(); toast(`${first} נוסף/ה`); renderAdmin();
  };
  document.getElementById('chCode').onclick = async e => {
    const nc = document.getElementById('newCode').value.trim().replace(/\s+/g, '-');
    if (nc.length < 4 || /[\/]/.test(nc)) return toast('קוד צריך לפחות 4 תווים, בלי /');
    if (nc === A.code) return toast('זה כבר הקוד');
    if (!confirm(`לשנות את קוד המדריכים ל-"${nc}"? הקישור הישן יפסיק לעבוד.`)) return;
    await withBusy(e.currentTarget, async () => {
      const db = await getDB();
      if (await db.getOrg(nc)) { toast('הקוד הזה כבר תפוס'); return; }
      await db.moveOrg(A.code, nc, A.org, A.reports);
      A.code = nc; A.org.code = nc; watchReports(db); await loadReports(); renderAdmin(); toast('הקוד שונה ✓');
    });
  };
  document.getElementById('saveWa').onclick = async () => { A.org.settings = {...(A.org.settings || {}), whatsapp: document.getElementById('wa').value.trim()}; await saveOrg(); toast('נשמר'); };
  document.getElementById('cpLink').onclick = async () => { const link = location.origin + location.pathname.replace(/index\.html$/, '') + '?k=' + encodeURIComponent(A.code); try { await navigator.clipboard.writeText(link); toast('הקישור הועתק'); } catch (e) { prompt('העתיקי את הקישור:', link); } };
  const decide = async (val, ok) => {
    const [rid, i] = val.split('|'); const r = A.reports.find(x => x.id === rid);
    const nk = r.newKids.map((k, j) => j === +i ? {...k, status: ok ? 'approved' : 'dismissed'} : k);
    const db = await getDB();
    if (ok) {
      const k = r.newKids[+i]; const id = 'k' + uid();
      A.org.kids.push({id, first: k.first, last: k.last || '', grade: k.grade, groups: [k.grade]}); await saveOrg();
      await db.updateReport(A.code, rid, {newKids: nk, attendees: [...r.attendees, id]});
    } else await db.updateReport(A.code, rid, {newKids: nk});
    await loadReports(); renderAdmin(); toast(ok ? 'נוסף לרשימה' : 'הוסר');
  };
  document.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => decide(b.dataset.ok, true));
  document.querySelectorAll('[data-no]').forEach(b => b.onclick = () => decide(b.dataset.no, false));
  document.getElementById('lo').onclick = async () => { unwatchReports(); LS.del('coord_device'); await (await getDB()).logout(); loginScreen(); };
}

/* ---------- boot ---------- */
function route(e) { const p = new URLSearchParams(location.search);
  const coordStart = !e && !location.hash && !location.search && LS.get('coord_device', false);
  if (coordStart || location.hash.startsWith('#admin') || p.has('admin') || p.get('mode') === 'signIn') startAdmin(); else startInstructor(); }
window.addEventListener('hashchange', route);
if ('serviceWorker' in navigator && location.protocol === 'https:' && !DEMO) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
route();
})();
