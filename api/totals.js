// GET /api/totals – celkové žebříčky (celkové body, odehrané hry): prvních 20 + pozice přihlášeného hráče.
// Veřejné jsou jen jména ve hře a hodnoty; interní identifikátory účtů se klientům nikdy neposílají.
const L = require("./_lib");
const N = 20;
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const sub = L.session(req) || null;               // přihlášení je nepovinné (slouží jen ke zvýraznění vlastního řádku)
  try {
    const out = {};
    for (const [k, key, div] of [["score", "rank:score", 100], ["games", "rank:games", 1]]) {
      const [total, flat] = await L.redis([["ZCARD", key], ["ZREVRANGE", key, "0", String(N - 1), "WITHSCORES"]]);
      const ids = flat.filter((_, i) => i % 2 === 0), vals = flat.filter((_, i) => i % 2 === 1).map(v => Number(v) / div);
      const names = ids.length ? await L.redis(ids.map(id => ["HGET", "u:" + id, "name"])) : [];
      let me = null;
      if (sub) {
        const [rank, sc, nm] = await L.redis([["ZREVRANK", key, sub], ["ZSCORE", key, sub], ["HGET", "u:" + sub, "name"]]);
        if (rank !== null && rank !== undefined) me = { rank: rank + 1, value: Number(sc) / div, name: nm || "" };
      }
      out[k] = { total, top: ids.map((id, i) => ({ name: names[i] || "", value: vals[i], me: id === sub })), me };
    }
    res.status(200).json(out);
  } catch (e) { res.status(503).json({ error: "storage" }); }
};