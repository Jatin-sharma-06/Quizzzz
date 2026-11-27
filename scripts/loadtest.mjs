// Load test: simulates N players against a running Quizzzz server. No extra tools needed (Node 18+).
//
//   node scripts/loadtest.mjs --url http://localhost:3000 --code ABC234 --players 100 [--join-seconds 20] [--think 2-12]
//
// 1. Host creates a session (lobby open) and gives you the join code.
// 2. Run this script: bots join, then wait.
// 3. Host presses "Start quiz". Bots answer every question like real players (random think time),
//    poll /api/sync as a fallback (real browsers get events via Ably), and ask /api/standing after each reveal.
// Each bot sends a distinct X-Forwarded-For so the per-IP join rate limit behaves like 100 different phones.
// Works against local dev. Against Vercel the platform overwrites X-Forwarded-For, so joins are rate limited per real IP (use --join-seconds 120 or run from several machines).
import { argv } from "node:process";

const arg = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i > -1 ? argv[i + 1] : def;
};
const base = arg("url", "http://localhost:3000").replace(/\/$/, "");
const code = arg("code");
const players = Number(arg("players", "100"));
const joinSeconds = Number(arg("join-seconds", "20"));
const [thinkMin, thinkMax] = arg("think", "2-12").split("-").map(Number);
if (!code) {
  console.error("Missing --code");
  process.exit(1);
}

const stats = {};
const rec = (name, ms, ok) => {
  const s = (stats[name] ??= { lat: [], ok: 0, fail: 0, codes: {} });
  s.lat.push(ms);
  ok ? s.ok++ : s.fail++;
};
const recCode = (name, code) => {
  const s = (stats[name] ??= { lat: [], ok: 0, fail: 0, codes: {} });
  s.codes[code] = (s.codes[code] ?? 0) + 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor((a.length * p) / 100))] : 0);

async function call(bot, name, path, body) {
  const t = performance.now();
  try {
    const res = await fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": bot.ip, ...(bot.cookie ? { Cookie: bot.cookie } : {}) },
      body: JSON.stringify(body ?? {}),
    });
    const sc = res.headers.get("set-cookie");
    if (sc) bot.cookie = sc.split(";")[0];
    const json = await res.json().catch(() => null);
    rec(name, performance.now() - t, res.ok);
    recCode(name, res.status);
    return { res, json };
  } catch {
    rec(name, performance.now() - t, false);
    recCode(name, "network");
    return { res: null, json: null };
  }
}

let finished = 0;
async function bot(i) {
  const b = { ip: `10.${(i >> 8) & 255}.${i & 255}.${1 + (i % 250)}`, cookie: "" };
  await sleep((i / players) * joinSeconds * 1000);
  const { json } = await call(b, "join", "/api/join", { code, name: `Bot ${String(i + 1).padStart(3, "0")}` });
  if (!json?.ok) return;

  let lastQ = null;
  let idle = 0;
  while (idle < 600) {
    const { json: st } = await call(b, "sync", "/api/sync");
    if (st?.status === "COMPLETED") break;
    if (st?.status === "CANCELLED") break;
    const q = st?.phase?.question;
    if (q && q.id !== lastQ && !st.phase.reveal && st.phase.pausedRemainingMs == null) {
      lastQ = q.id;
      idle = 0;
      const think = (thinkMin + Math.random() * (thinkMax - thinkMin)) * 1000;
      const left = st.phase.deadline - st.phase.serverNow;
      await sleep(Math.min(think, Math.max(0, left - 1500)));
      const opt = q.options[Math.floor(Math.random() * q.options.length)];
      await call(b, "answer", "/api/answer", { questionId: q.id, optionId: opt.id });
    } else if (q && st.phase.reveal && q.id === lastQ && !b.askedStanding?.has(q.id)) {
      (b.askedStanding ??= new Set()).add(q.id);
      await call(b, "standing", "/api/standing", { questionId: q.id });
    } else idle++;
    await sleep(1000 + Math.random() * 1500);
  }
  await call(b, "standing-final", "/api/standing", {});
  finished++;
}

console.log(`Starting ${players} bots against ${base} (code ${code}). Press "Start quiz" as host once they have joined.`);
const t0 = Date.now();
const timer = setInterval(() => {
  const j = stats.join;
  console.log(`[${Math.round((Date.now() - t0) / 1000)}s] joined ${j?.ok ?? 0}/${players}, join fails ${j?.fail ?? 0}, answers ${stats.answer?.ok ?? 0}, finished ${finished}`);
}, 5000);
await Promise.all(Array.from({ length: players }, (_, i) => bot(i)));
clearInterval(timer);

console.log("\nEndpoint        ok   fail   p50ms   p95ms   max ms   status codes");
for (const [name, s] of Object.entries(stats)) {
  console.log(`${name.padEnd(14)} ${String(s.ok).padStart(4)} ${String(s.fail).padStart(6)} ${String(Math.round(pct(s.lat, 50))).padStart(7)} ${String(Math.round(pct(s.lat, 95))).padStart(7)} ${String(Math.round(Math.max(...s.lat))).padStart(8)}   ${JSON.stringify(s.codes)}`);
}
const a = stats.answer;
console.log(
  a && a.fail === 0 && pct(a.lat, 95) < 1500
    ? "\nPASS: no answer failures and answer p95 under 1.5s."
    : "\nCHECK: some answers failed or were slow. 409 'closed' near the deadline is expected; 5xx or network errors are not.",
);
