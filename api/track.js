/**
 * Minimal demand beacon. Logs one JSON line per event to Vercel runtime logs
 * (in addition to Vercel Web Analytics custom events sent from the browser).
 * No IPs, no photos, no personal data are logged.
 */
const ALLOWED = new Set(["compare_interacted", "example_style_toggled", "upload_selected", "style_selected", "generate_clicked", "sample_downloaded", "portrait_downloaded", "generate_result", "output_selected", "pricing_clicked"]);

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end();
    return;
  }
  let raw = "";
  req.on("data", (c) => {
    raw += c;
    if (raw.length > 2048) req.destroy();
  });
  req.on("end", () => {
    try {
      const ev = JSON.parse(raw || "{}");
      if (ALLOWED.has(ev.name)) {
        const data = {};
        for (const [k, v] of Object.entries(ev.data || {}).slice(0, 6)) {
          if (["string", "number", "boolean"].includes(typeof v)) data[k] = String(v).slice(0, 60);
        }
        console.log(JSON.stringify({ t: "photoshoot_event", name: ev.name, data, at: new Date().toISOString() }));
      }
    } catch {}
    res.statusCode = 204;
    res.end();
  });
};
