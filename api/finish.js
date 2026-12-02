// POST /api/finish {date, ver, legs} – za dohranou denní hru připíše přihlášenému hráči body: 10 / n (n = počet spojů).
// Trasu ověří stejně jako žebříček a za každý den se body připíšou nejvýš jednou (idempotentní, lze volat opakovaně).
// Body se ukládají v setinách (celé číslo), aby se při sčítání nehromadily chyby zaokrouhlení.
const L = require("./_lib");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (L.crossSite(req)) return res.status(403).json({ error: "origin" });
  const sub = L.session(req); if (!sub) return res.status(401).json({ error: "login" });
  const b = L.body(req), date = String(b.date || "");
  if (![L.pragueDate(0), L.pragueDate(1)].includes(date)) return res.status(400).json({ error: "bad" });
  let g, pz; try { g = L.read("graph.json"); pz = L.read("puzzles.json"); } catch (e) { return res.status(500).json({ error: "data" }); }
  if (b.ver !== g.ver) return res.status(409).json({ error: "stale" });
  const p = pz[date]; if (!p) return res.status(404).json({ error: "no-puzzle" });
  if (!L.validate(g, p[0], p[1], b.legs)) return res.status(400).json({ error: "invalid" });
  const n = b.legs.length; if (n > 999) return res.status(400).json({ error: "invalid" });
  const pts = Math.round(1000 / n);                                   // 10 / n v setinách
  try {
    if (!(await L.getUser(sub))) return res.status(401).json({ error: "login" });
    const [first] = await L.redis([["SET", `fin:${sub}:${date}`, String(pts), "NX", "EX", "7776000"]]);
    if (first) await L.redis([["HINCRBY", "u:" + sub, "score", String(pts)], ["HINCRBY", "u:" + sub, "games", "1"]]);
    const u = await L.getUser(sub);
    // celkové žebříčky (api/totals.js): vždy se zapíše aktuální součet, takže se doplní i hráči s body z doby před žebříčky
    await L.redis([["ZADD", "rank:score", String(Math.round(u.score * 100)), sub], ["ZADD", "rank:games", String(u.games), sub]]);
    res.status(200).json({ ok: true, added: first ? pts / 100 : 0, already: !first, points: pts / 100, total: u.score, games: u.games });
  } catch (e) { res.status(503).json({ error: "storage" }); }
};