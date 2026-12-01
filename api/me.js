// GET /api/me – kdo jsem (+ Google client ID pro tlačítko); POST /api/me {name?, mapMode?} – změna jména a nastavení mapy.
const L = require("./_lib");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const clientId = (L.CLIENT() && L.SECRET()) ? L.CLIENT() : null, sub = L.session(req);
  if (req.method === "GET") {
    let user = null;
    if (sub) { try { user = await L.getUser(sub); } catch (e) {} }
    return res.status(200).json({ clientId, user });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (L.crossSite(req)) return res.status(403).json({ error: "origin" });
  if (!sub) return res.status(401).json({ error: "login" });
  try {
    const b = L.body(req);
    if (b.mapMode !== undefined) {
      if (!L.MAP_MODES.includes(b.mapMode)) return res.status(400).json({ error: "bad" });
      if (!(await L.getUser(sub))) return res.status(401).json({ error: "login" });
      await L.redis([["HSET", "u:" + sub, "mapmode", b.mapMode]]);
    }
    if (b.autoUpload !== undefined) {   // automatické nahrání výsledku na žebříček (výchozí zapnuto)
      if (typeof b.autoUpload !== "boolean") return res.status(400).json({ error: "bad" });
      if (!(await L.getUser(sub))) return res.status(401).json({ error: "login" });
      await L.redis([["HSET", "u:" + sub, "autoup", b.autoUpload ? "1" : "0"]]);
    }
    if (b.name !== undefined) await L.rename(sub, b.name);
    res.status(200).json({ user: await L.getUser(sub) });
  }
  catch (e) { const m = { badname: 400, taken: 409, login: 401 }[e.message]; res.status(m || 503).json({ error: m ? e.message : "storage" }); }
};