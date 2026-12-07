/**
 * Christmas photoshoot API.
 * GET  -> { provider, mode, needsSelfie, imagesPerRun, runsPerDay, styles }
 * POST -> runs one photoshoot. Stub mode: JSON { style } only (no selfie is sent or stored).
 *         Live mode (future provider): multipart with `style` and `image`.
 */
const { STYLES, buildPrompt } = require("./_lib/styles");
const { getProvider } = require("./_lib/providers");
const { consume, limitFor } = require("./_lib/rate-limit");

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function imagesPerRun() {
  const n = parseInt(process.env.PHOTOSHOOT_IMAGES_PER_RUN || "4", 10);
  return Math.min(6, Math.max(4, Number.isFinite(n) ? n : 4));
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BYTES + 64 * 1024) {
        reject(Object.assign(new Error("Photo is too large. Please use one under 4 MB."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

module.exports = async function handler(req, res) {
  const provider = getProvider();

  if (req.method === "GET") {
    json(res, 200, {
      provider: provider.id,
      mode: provider.mode,
      needsSelfie: provider.needsSelfie,
      imagesPerRun: imagesPerRun(),
      runsPerDay: limitFor(provider.mode),
      styles: Object.values(STYLES).map((s) => ({ id: s.id, label: s.label })),
    });
    return;
  }
  if (req.method !== "POST") {
    json(res, 405, { error: "Use POST to start a photoshoot." });
    return;
  }

  let style = "";
  let selfie = null;
  try {
    const body = await readBody(req);
    const type = String(req.headers["content-type"] || "");
    if (type.startsWith("multipart/form-data")) {
      const form = await new Response(body, { headers: { "content-type": type } }).formData();
      style = String(form.get("style") || "");
      const file = form.get("image");
      if (provider.needsSelfie && file && typeof file !== "string") {
        const mime = file.type || "image/jpeg";
        if (!ALLOWED_TYPES.has(mime)) {
          json(res, 400, { error: "Please use a JPEG, PNG, or WebP photo." });
          return;
        }
        // Held in memory for this request only; never written to disk or storage.
        selfie = { bytes: new Uint8Array(await file.arrayBuffer()), mime };
      }
    } else {
      const parsed = JSON.parse(body.toString("utf8") || "{}");
      style = String(parsed.style || "");
    }
  } catch (err) {
    json(res, err.status || 400, { error: err.message || "Could not read the request." });
    return;
  }

  if (!STYLES[style]) {
    json(res, 400, { error: "Pick one of the two styles." });
    return;
  }
  if (provider.needsSelfie && !selfie) {
    json(res, 400, { error: "Please add one clear selfie first." });
    return;
  }

  const rl = await consume(req, provider.mode);
  res.setHeader("X-RateLimit-Limit", String(rl.limit));
  res.setHeader("X-RateLimit-Remaining", String(Math.max(0, rl.limit - rl.used)));
  if (!rl.allowed) {
    json(res, 429, {
      error: `You've used today's free photoshoots (${rl.limit} per visitor per day). Please come back tomorrow.`,
      limit: rl.limit,
    });
    return;
  }

  const count = imagesPerRun();
  try {
    const prompts = Array.from({ length: count }, (_, i) => buildPrompt(style, i));
    const out = await provider.generate({ style, count, selfie, prompts });
    selfie = null;
    if (!out || !Array.isArray(out.images) || !out.images.length) {
      json(res, 502, { error: "No images came back. Nothing was faked; please try again later." });
      return;
    }
    json(res, 200, {
      mode: provider.mode,
      provider: provider.id,
      style,
      styleLabel: STYLES[style].label,
      remaining: Math.max(0, rl.limit - rl.used),
      images: out.images,
    });
  } catch (err) {
    console.error("photoshoot provider error", provider.id, err && err.message);
    json(res, 502, { error: "The photoshoot service is unavailable right now. Nothing was generated." });
  }
};
