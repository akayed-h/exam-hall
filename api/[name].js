const crypto = require('crypto'), { Pool } = require('pg');
const PASS = process.env.ADMIN_PASSWORD;
const pool = new Pool({ connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL, max: 3 });
let ready;
const id = () => crypto.randomBytes(16).toString('hex');
const fail = (m, s = 400) => { throw Object.assign(new Error(m), { status: s }); };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const low = s => String(s || '').trim().toLowerCase();

// signed logins: nothing is kept in server memory
const mac = s => crypto.createHmac('sha256', PASS).update(s).digest('hex');
const eq = (a, b) => crypto.timingSafeEqual(Buffer.from(mac(String(a))), Buffer.from(mac(String(b))));
const sign = (o, hours) => { const p = Buffer.from(JSON.stringify({ ...o, exp: Date.now() + hours * 3600000 })).toString('base64url'); return p + '.' + mac(p); };
const read = t => { const [p, m] = String(t || '').split('.'); if (!p || !m || !eq(m, mac(p))) return null; const o = JSON.parse(Buffer.from(p, 'base64url')); return o.exp > Date.now() ? o : null; };

// database helpers: kind is 'exam', 'student', 'attempt' or 'fail'
const rows = async (c, where, args) => (await c.query(`select data from docs where ${where}`, args)).rows.map(r => r.data);
const one = async (c, kind, key) => (await rows(c, 'kind=$1 and id=$2', [kind, key]))[0];
const put = (c, kind, key, data, ref = null, exam = null) => c.query('insert into docs(kind,id,ref,exam,data) values($1,$2,$3,$4,$5) on conflict(kind,id) do update set data=excluded.data', [kind, key, ref, exam, JSON.stringify(data)]);
const putA = (c, a) => put(c, 'attempt', a.token, a, low(a.roll), a.exam);
const lock = (c, key) => c.query('select pg_advisory_xact_lock(hashtext($1))', [key]);
const banks = async c => (await rows(c, "kind='bank'", [])).sort((a, b) => a.created - b.created);
const exams = async c => {
  const list = (await rows(c, "kind='exam'", [])).sort((a, b) => a.created - b.created);
  for (const e of list) if (!e.banks) { // older data: each exam's questions become a question bank
    e.banks = [];
    if (e.questions?.length) { const k = { id: 'b' + e.id, name: e.settings.title, created: e.created, questions: e.questions }; await put(c, 'bank', k.id, k); e.banks = [k.id]; }
    delete e.questions; await put(c, 'exam', e.id, e);
  }
  return list;
};
const qkey = q => q.text + '|' + [...q.options].sort().join('|');
const poolOf = (e, all) => [...new Map(all.filter(k => e.banks.includes(k.id)).flatMap(k => k.questions).map(q => [qkey(q), q])).values()];
const blank = (title, s) => ({ id: id(), created: Date.now(), banks: [], settings: { minutes: 30, count: 10, pass: 40, marks: 1, negative: 0, code: '', shuffleQ: true, shuffleO: true, review: false, ...s, title: String(title || 'Class test').slice(0, 120), open: false } });

function grade(a) {
  if (a.done) return;
  let right = 0, wrong = 0;
  a.paper.forEach((q, i) => { const c = [].concat(a.answers[i] ?? []); if (!c.length) return; String([...c].sort()) === String([...q.answer].sort()) ? right++ : wrong++; });
  const s = a.rules, total = a.paper.length * s.marks, score = +(right * s.marks - wrong * s.negative).toFixed(2);
  Object.assign(a, { done: Date.now(), right, wrong, score, total, passed: score / total * 100 >= s.pass });
}
const late = a => Date.now() > a.deadline + 10000;
const settle = async (c, list) => { for (const a of list) if (!a.done && late(a)) { grade(a); await putA(c, a); } return list; };
const view = async (c, a) => a.done
  ? { done: true, n: a.paper.length, name: a.name, score: a.score, total: a.total, right: a.right, wrong: a.wrong, passed: a.passed,
      review: (await one(c, 'exam', a.exam))?.settings.review ? a.paper.map((q, i) => ({ ...q, chosen: a.answers[i] })) : null }
  : { token: a.token, name: a.name, title: a.rules.title, left: Math.max(0, a.deadline - Date.now()), answers: a.answers,
      paper: a.paper.map(q => ({ text: q.text, options: q.options, multi: q.multi })) };
const rank = async (c, a) => {
  const all = (await c.query("select distinct on (ref) (data->>'score')::float s from docs where kind='attempt' and exam=$1 and data ? 'done' order by ref, (data->>'started')::bigint", [a.exam])).rows;
  return `${1 + all.filter(x => x.s > a.score).length} of ${all.length}`;
};
const hash = (p, salt) => crypto.scryptSync(String(p), salt, 32).toString('hex');
const setPw = (u, p) => { if (String(p || '').length < 6) fail('Password needs at least 6 characters.'); u.salt = id(); u.hash = hash(p, u.salt); };
const me = async (c, b) => { const t = read(b.user), u = t?.roll && await one(c, 'student', t.roll); return u && !u.terminated && u.salt === t.v ? u : fail('Please log in again.', 401); };
const signIn = u => ({ user: sign({ roll: low(u.roll), v: u.salt }, 24 * 7) });
// returns { error } instead of throwing, so the failed-try count is saved
const guess = async (c, key, ok, message) => {
  await lock(c, key);
  const f = await one(c, 'fail', key) || { n: 0, until: 0 };
  if (f.until > Date.now()) return { error: 'Too many tries. Wait 5 minutes.' };
  if (ok) { await put(c, 'fail', key, { n: 0, until: 0 }); return null; }
  if (++f.n >= 8) { f.n = 0; f.until = Date.now() + 300000; }
  await put(c, 'fail', key, f); return { error: message };
};

const routes = {
  info: async c => {
    const list = await exams(c), all = await banks(c);
    return list.filter(e => !e.archived && e.settings.open && poolOf(e, all).length).reverse().map(e => ({ id: e.id, title: e.settings.title, minutes: e.settings.minutes, count: Math.min(e.settings.count, poolOf(e, all).length), needCode: !!e.settings.code, negative: e.settings.negative }));
  },
  reset: async (c, b) => {
    const u = await one(c, 'student', low(b.roll)), bad = 'Wrong roll number or recovery code.';
    if (!u || !u.rhash || u.terminated) fail(bad + ' If you have no code, ask your teacher.');
    const err = await guess(c, 'r:' + low(u.roll), hash(String(b.code || '').trim().toUpperCase(), u.rsalt) === u.rhash, bad);
    if (err) return err;
    setPw(u, b.password); await put(c, 'student', low(u.roll), u); return {};
  },
  register: async (c, b) => {
    const name = String(b.name || '').trim().slice(0, 80);
    if (!name) fail('Enter your full name.');
    await lock(c, 'new-roll'); // one at a time, so two students never get the same number
    const last = (await c.query("select coalesce(max(id::bigint), 0) n from docs where kind='student' and id ~ '^[0-9]{1,12}$'")).rows[0].n;
    const roll = String(Number(last) + 1);
    const u = { roll, name, joined: Date.now() }; setPw(u, b.password);
    const code = crypto.randomBytes(4).toString('hex').toUpperCase(); u.rsalt = id(); u.rhash = hash(code, u.rsalt); await put(c, 'student', low(roll), u); return { ...signIn(u), roll, code };
  },
  signin: async (c, b) => {
    const u = await one(c, 'student', low(b.roll));
    if (!u) fail('Wrong roll number or password.');
    return await guess(c, 's:' + low(u.roll), hash(b.password, u.salt) === u.hash, 'Wrong roll number or password.') || (u.terminated ? { error: 'This account has been closed. Ask your teacher.' } : signIn(u));
  },
  profile: async (c, b) => {
    const u = await me(c, b), mine = await settle(c, await rows(c, "kind='attempt' and ref=$1", [low(u.roll)]));
    const history = [];
    for (const a of mine.sort((x, y) => y.started - x.started)) history.push({ token: a.token, exam: a.exam, retake: !!a.retakeAllowed, title: a.rules.title, started: a.started, done: !!a.done, score: a.score, total: a.total, rank: a.done ? await rank(c, a) : '' });
    return { name: u.name, roll: u.roll, history };
  },
  password: async (c, b) => { const u = await me(c, b); if (hash(b.old, u.salt) !== u.hash) fail('Current password is wrong.'); setPw(u, b.password); await put(c, 'student', low(u.roll), u); return signIn(u); },
  start: async (c, b) => {
    const { name, roll } = await me(c, b), e = await one(c, 'exam', String(b.exam));
    const source = e?.banks ? poolOf(e, await banks(c)) : [];
    if (!e || e.archived || !e.settings.open || !source.length) fail('This exam is not open right now.');
    const s = e.settings;
    if (s.code && b.code !== s.code) fail('Wrong exam code.');
    await lock(c, 'start:' + low(roll));
    const prior = await rows(c, "kind='attempt' and ref=$1 and exam=$2", [low(roll), e.id]);
    const running = prior.find(a => !a.done && !late(a)); if (running) return view(c, running);
    await settle(c, prior);
    if (prior.some(a => !a.retakeAllowed)) fail('You have already taken this exam. Ask your teacher for a retake.');
    // Smart retake: exclude previously mastered questions, always include incorrect/skipped, fill rest with shuffled unseen
    const asked = new Set(), mastered = new Set(), wrongOrSkipped = new Set();
    [...prior].sort((x, y) => (x.started || 0) - (y.started || 0)).forEach(a => {
      a.paper.forEach((q, i) => {
        const k = qkey(q); asked.add(k);
        const chosen = [].concat(a.answers?.[i] ?? []).sort();
        const isCorrect = chosen.length > 0 && String(chosen) === String([...q.answer].sort());
        if (isCorrect) { mastered.add(k); wrongOrSkipped.delete(k); }
        else if (!mastered.has(k)) wrongOrSkipped.add(k);
      });
    });
    const isMultiQ = q => (q.answer || []).length > 1;
    const mustMulti = shuffle(source.filter(q => wrongOrSkipped.has(qkey(q)) && isMultiQ(q)));
    const mustSingle = shuffle(source.filter(q => wrongOrSkipped.has(qkey(q)) && !isMultiQ(q)));
    const freshMulti = shuffle(source.filter(q => !asked.has(qkey(q)) && isMultiQ(q)));
    const freshSingle = shuffle(source.filter(q => !asked.has(qkey(q)) && !isMultiQ(q)));

    // 50/50 split: half multi-answer (>1 correct), half single-answer (1 correct)
    const multiPool = [...mustMulti, ...freshMulti];
    const singlePool = [...mustSingle, ...freshSingle];
    const wantMulti = Math.floor(s.count / 2);
    const wantSingle = s.count - wantMulti;

    const pickedMulti = multiPool.slice(0, wantMulti);
    const pickedSingle = singlePool.slice(0, wantSingle);
    const picked = [...pickedMulti, ...pickedSingle];

    // If one type ran short, top up from the remaining unused questions of the other type
    if (picked.length < s.count) {
      const usedKeys = new Set(picked.map(qkey));
      const leftovers = [...multiPool.slice(pickedMulti.length), ...singlePool.slice(pickedSingle.length)].filter(q => !usedKeys.has(qkey(q)));
      picked.push(...leftovers.slice(0, s.count - picked.length));
    }
    if (!picked.length) fail('You have already mastered all questions in the selected bank(s).');
    if (s.shuffleQ) shuffle(picked); else picked.sort((x, y) => source.indexOf(x) - source.indexOf(y));
    const paper = picked.map(q => {
      const o = q.options.map((t, i) => [t, q.answer.includes(i)]); if (s.shuffleO) shuffle(o);
      return { text: q.text, options: o.map(x => x[0]), answer: o.flatMap((x, i) => x[1] ? [i] : []), multi: q.answer.length > 1 };
    });
    const a = { token: id(), exam: e.id, name, roll, paper, rules: { ...s }, answers: {}, started: Date.now(), deadline: Date.now() + s.minutes * 60000 };
    await putA(c, a); return view(c, a);
  },
  attempt: async (c, b) => {
    await lock(c, 'a:' + b.token);
    const a = await one(c, 'attempt', String(b.token)) || fail('Attempt not found.', 404);
    if (!a.done) {
      if (b.answers && !late(a)) a.answers = b.answers;
      if (b.submit || late(a)) grade(a);
      await putA(c, a);
    }
    return view(c, a);
  },
  login: async (c, b, ip) => await guess(c, 'admin:' + ip, eq(b.password, PASS), 'Wrong password.') || { session: sign({ admin: 1 }, 8) },
  admin: async (c, b) => {
    if (!read(b.session)?.admin) fail('Please log in again.', 401);
    if (b.do === 'backup') {
      const r = (await c.query("select kind,id,data from docs where kind<>'fail' order by kind,id limit 100 offset $1", [b.offset | 0])).rows;
      return { rows: r, next: r.length === 100 ? (b.offset | 0) + 100 : null };
    }
    await lock(c, 'admin');
    let list = await exams(c);
    if (!list.length) { list = [blank()]; await put(c, 'exam', list[0].id, list[0]); }
    let e = list.find(x => x.id === b.exam) || list.at(-1);
    let all = await banks(c), k = all.find(x => x.id === b.bank) || all.at(-1);
    if (b.do === 'bank-new' || b.do === 'bank-rename') {
      const name = String(b.name || '').trim().slice(0, 80) || fail('Enter a name.');
      if (b.do === 'bank-new') { k = { id: id(), created: Date.now(), questions: [] }; all.push(k); }
      k.name = name; await put(c, 'bank', k.id, k);
    }
    if (b.do === 'bank-delete' && k) {
      await c.query("delete from docs where kind='bank' and id=$1", [k.id]);
      for (const x of list) if (x.banks.includes(k.id)) { x.banks = x.banks.filter(i => i !== k.id); await put(c, 'exam', x.id, x); }
      all = all.filter(x => x !== k); k = all.at(-1);
    }
    if (b.do === 'new') { e = blank(b.title, e.settings); list.push(e); }
    if (b.do === 'archive') e.archived = !e.archived;
    if (b.do === 'settings') {
      const n = b.settings, num = (v, min) => Math.max(min, Number(v) || 0);
      e.settings = { title: String(n.title).slice(0, 120), code: String(n.code).trim(), minutes: num(n.minutes, 1), count: Math.floor(num(n.count, 1)), pass: num(n.pass, 0), marks: num(n.marks, 0.25), negative: num(n.negative, 0), open: !!n.open, shuffleQ: !!n.shuffleQ, shuffleO: !!n.shuffleO, review: !!n.review };
      e.banks = all.map(x => x.id).filter(i => [].concat(b.banks || []).includes(i));
    }
    if ((b.do === 'add' || b.do === 'delete') && !k) fail('Create a question bank first.');
    if (b.do === 'add') for (const q of b.questions) {
      const answer = [].concat(q.answer);
      if (!q.text || q.options.length < 2 || !answer.length || !answer.every(i => i >= 0 && i < q.options.length)) fail('Each question needs text, 2 or more options and at least one correct answer.');
      const item = { id: q.id || id(), text: q.text, options: q.options, answer }, i = k.questions.findIndex(x => x.id === item.id);
      i < 0 ? k.questions.push(item) : k.questions[i] = item;
    }
    if (b.do === 'delete') {
      const drop = new Set(Array.isArray(b.ids) ? b.ids : [b.id]);
      k.questions = k.questions.filter(q => !drop.has(q.id));
    }
    if (b.do === 'add' || b.do === 'delete') await put(c, 'bank', k.id, k);
    if (['new', 'archive', 'settings'].includes(b.do)) await put(c, 'exam', e.id, e);
    if (b.do === 'terminate') {
      const u = await one(c, 'student', low(b.roll)) || fail('Student not found.');
      u.terminated = !u.terminated; await put(c, 'student', low(u.roll), u);
      if (u.terminated) for (const a of await rows(c, "kind='attempt' and ref=$1", [low(u.roll)])) if (!a.done) { grade(a); await putA(c, a); }
    }
    if (b.do === 'password') { const u = await one(c, 'student', low(b.roll)) || fail('Student not found.'); setPw(u, b.password); await put(c, 'student', low(u.roll), u); }
    if (b.do === 'retake') { const a = await one(c, 'attempt', String(b.token)) || fail('Not found.'); grade(a); a.retakeAllowed = true; await putA(c, a); }
    const results = await settle(c, await rows(c, "kind='attempt' and exam=$1", [e.id]));
    const students = (await c.query("select s.data->>'roll' roll, s.data->>'name' name, count(a.id)::int taken, coalesce((s.data->>'terminated')::boolean, false) closed from docs s left join docs a on a.kind='attempt' and a.ref=s.id where s.kind='student' group by s.id, s.data order by (s.data->>'joined')::bigint")).rows;
    return { exams: list.map(x => ({ id: x.id, title: x.settings.title + (x.archived ? ' (archived)' : '') })), exam: e.id, archived: !!e.archived, settings: e.settings, questions: k?.questions || [], bank: k?.id, banks: all.map(x => ({ id: x.id, name: x.name, n: x.questions.length })), selected: e.banks, available: poolOf(e, all).length, students,
      results: results.map(({ paper, rules, answers, ...r }) => r) };
  }
};

module.exports = async (req, res) => {
  let c;
  try {
    const name = req.url.split('?')[0].split('/').pop();
    if (req.method !== 'POST' || !Object.hasOwn(routes, name)) fail('Not found', 404);
    if (!PASS || PASS.length < 8) fail('Set ADMIN_PASSWORD (8 or more characters) in Vercel, then redeploy.', 500);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    ready ||= pool.query('create table if not exists docs(kind text, id text, ref text, exam text, data jsonb not null, primary key(kind,id)); create index if not exists docs_ref on docs(kind,ref); create index if not exists docs_exam on docs(kind,exam)').catch(e => { ready = null; throw e; });
    await ready;
    c = await pool.connect(); await c.query('begin');
    const out = await routes[name](c, body, String(req.headers['x-forwarded-for'] || '').split(',')[0]);
    await c.query('commit');
    res.status(out.error ? 400 : 200).json(out);
  } catch (e) {
    await c?.query('rollback').catch(() => {});
    if (!e.status) console.error(e);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Server error. Check the database setup.' });
  } finally { c?.release(); }
};
