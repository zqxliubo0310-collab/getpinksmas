/**
 * Pinksmas room restyle API.
 * Sends the uploaded photo plus a style prompt to Vercel AI Gateway.
 * Auth: AI_GATEWAY_API_KEY if set, otherwise VERCEL_OIDC_TOKEN on Vercel.
 */
const ALLOWED_VIBES = {
  blush: {
    label: "Classic Blush Pink",
    style:
      "a soft classic blush-pink Christmas. Use pale blush, dusty rose, and cream decorations: matte blush ornaments, blush velvet or satin ribbon, soft white or warm fairy lights, and gentle pink tree accents. Keep the overall look calm and elegant, not neon.",
  },
  barbiecore: {
    label: "Barbiecore Hot Pink",
    style:
      "a bold Barbiecore hot-pink Christmas. Use vivid hot pink, magenta, and gloss-finish ornaments, bright pink tinsel or ribbon, and playful saturated pink holiday styling. One strong hot pink story, still tasteful enough for a real room.",
  },
  kitsch: {
    label: "1950s Vintage Kitsch",
    style:
      "a 1950s vintage kitsch Christmas. Think mid-century pastel pink, candy-pink baubles, slightly retro ornaments, bottle-brush or aluminum-tree energy, mint or champagne accents, and charming old-Hollywood holiday kitsch. Not modern minimal.",
  },
  coquette: {
    label: "Coquette Velvet",
    style:
      "a romantic coquette Christmas. Use blush velvet bows, pearl and satin ribbon, soft feminine tree accents, dainty ornaments, and a tender, boudoir-adjacent holiday mood. Velvet, lace-like ribbon, and powder pink — not loud neon.",
  },
};

const INTENSITY = {
  soft: "Apply the pink holiday look lightly. Change ornaments, ribbon, tree accents, and small decor. Leave most of the existing color story intact. Subtle, believable.",
  medium:
    "Apply a clear pink holiday restyle. Recolor the tree, ornaments, garlands, stockings, candles, and wrapping so the room clearly reads as this pink Christmas vibe, while furniture, walls, and architecture stay the same.",
  bold: "Commit to the pink holiday vibe. The tree and all Christmas decor should fully belong to this palette. Other seasonal objects (garlands, table styling, pillows that are clearly holiday) may shift into the palette too. Still keep furniture, walls, windows, flooring, and layout identical.",
};

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PRIMARY_MODEL = "bfl/flux-kontext-pro";
const FALLBACK_MODEL = "google/gemini-2.5-flash-image";

function headerVal(value) {
  if (!value) return "";
  return String(Array.isArray(value) ? value[0] : value).trim();
}

function gatewayToken(req) {
  const header = headerVal(req && (req.headers["x-vercel-oidc-token"] || req.headers["X-Vercel-Oidc-Token"]));
  return (process.env.AI_GATEWAY_API_KEY || header || process.env.VERCEL_OIDC_TOKEN || "").trim();
}

function publicDetail(payload) {
  if (!payload) return "";
  if (typeof payload === "string") return payload.slice(0, 240);
  const msg =
    (payload.error && payload.error.message) ||
    payload.message ||
    (typeof payload.error === "string" ? payload.error : "") ||
    payload.error_description ||
    "";
  if (msg) return String(msg).slice(0, 240);
  try {
    return JSON.stringify(payload).slice(0, 240);
  } catch {
    return "";
  }
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function buildPrompt(vibe, intensity) {
  const v = ALLOWED_VIBES[vibe];
  const i = INTENSITY[intensity] || INTENSITY.medium;
  return [
    "Edit this photograph of a real room.",
    "Restyle only the Christmas tree and holiday decorations into " + v.style,
    i,
    "CRITICAL: Preserve the camera angle, furniture, layout, architecture, windows, flooring, wall color (unless a wall is clearly a temporary holiday backdrop), people, pets, and all non-holiday objects exactly as they appear. Do not rearrange furniture. Do not invent a different room. Do not add text, logos, watermarks, or captions.",
    "The result must look like a photograph of the same room after a decorating change, not a new illustration.",
  ].join(" ");
}

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BYTES + 64 * 1024) {
        reject(Object.assign(new Error("Image is too large. Please use a photo under 4 MB."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("error", reject);
    req.on("end", async () => {
      try {
        const buf = Buffer.concat(chunks);
        const contentType = req.headers["content-type"] || "";
        const res = new Response(buf, { headers: { "content-type": contentType } });
        const form = await res.formData();
        resolve(form);
      } catch (err) {
        reject(err);
      }
    });
  });
}

function friendlyGatewayError(status, raw) {
  const text = (typeof raw === "string" ? raw : JSON.stringify(raw || "")).slice(0, 800);
  const lower = text.toLowerCase();
  if (
    status === 402 ||
    lower.includes("credit card") ||
    lower.includes("credit") ||
    lower.includes("billing") ||
    lower.includes("payment") ||
    lower.includes("insufficient") ||
    lower.includes("budget")
  ) {
    return "The studio is connected to the image model, but AI Gateway credits are not available on this Vercel team yet. A payment method is required to use the free credit grant. Nothing was generated.";
  }
  if (status === 401 || status === 403 || lower.includes("unauthorized") || lower.includes("oidc") || lower.includes("api key") || lower.includes("authentication")) {
    return "The studio could not authenticate with the image model. This deployment needs Vercel OIDC or an AI Gateway key.";
  }
  if (status === 429 || lower.includes("rate")) {
    return "The image model is rate-limited right now. Please wait a moment and try again.";
  }
  if (status >= 500) {
    return "The image model is temporarily unavailable. Please try again in a minute.";
  }
  return "The image model declined this request. No fake preview was created.";
}

function extractImage(payload) {
  if (!payload || typeof payload !== "object") return null;
  const data = payload.data;
  if (Array.isArray(data) && data[0]) {
    const first = data[0];
    if (first.b64_json) {
      const mime = first.mime_type || first.media_type || "image/png";
      return `data:${mime};base64,${first.b64_json}`;
    }
    if (typeof first.url === "string" && first.url.startsWith("data:")) return first.url;
    if (typeof first.url === "string" && /^https?:/.test(first.url)) return first.url;
  }
  const images =
    payload.choices?.[0]?.message?.images ||
    payload.choices?.[0]?.message?.content;
  if (Array.isArray(images)) {
    for (const item of images) {
      const url = item?.image_url?.url || (item?.type === "image_url" && item?.url);
      if (typeof url === "string" && (url.startsWith("data:") || /^https?:/.test(url))) return url;
    }
  }
  if (typeof payload.choices?.[0]?.message?.content === "string") {
    const m = payload.choices[0].message.content.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/);
    if (m) return m[0].replace(/\s+/g, "");
  }
  return null;
}

async function editWithKontext(token, prompt, imageBytes, mime) {
  const form = new FormData();
  form.append("model", PRIMARY_MODEL);
  form.append("prompt", prompt);
  form.append("image", new Blob([imageBytes], { type: mime }), mime === "image/png" ? "room.png" : mime === "image/webp" ? "room.webp" : "room.jpg");

  const res = await fetch("https://ai-gateway.vercel.sh/v1/images/edits", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const rawText = await res.text();
  let payload = null;
  try {
    payload = JSON.parse(rawText);
  } catch {
    payload = rawText;
  }
  return { ok: res.ok, status: res.status, payload };
}

async function editWithGemini(token, prompt, imageBytes, mime) {
  const dataUrl = `data:${mime};base64,${Buffer.from(imageBytes).toString("base64")}`;
  const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: FALLBACK_MODEL,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });
  const rawText = await res.text();
  let payload = null;
  try {
    payload = JSON.parse(rawText);
  } catch {
    payload = rawText;
  }
  return { ok: res.ok, status: res.status, payload };
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    json(res, 405, { error: "Use POST to generate a restyle." });
    return;
  }

  const token = gatewayToken(req);
  if (!token) {
    json(res, 503, {
      error:
        "The studio is not connected to an image model yet. This deployment has no AI Gateway credentials (no VERCEL_OIDC_TOKEN or AI_GATEWAY_API_KEY), so nothing was generated.",
    });
    return;
  }

  let form;
  try {
    form = await parseMultipart(req);
  } catch (err) {
    json(res, err.status || 400, { error: err.message || "Could not read the uploaded photo." });
    return;
  }

  const vibe = String(form.get("vibe") || "");
  const intensity = String(form.get("intensity") || "medium");
  if (!ALLOWED_VIBES[vibe]) {
    json(res, 400, { error: "Pick one of the four Pinksmas vibes." });
    return;
  }
  if (!INTENSITY[intensity]) {
    json(res, 400, { error: "Pick a soft, medium, or bold intensity." });
    return;
  }

  const file = form.get("image");
  if (!file || typeof file === "string") {
    json(res, 400, { error: "Please upload a photo of a room, or choose a sample." });
    return;
  }
  const mime = file.type || "image/jpeg";
  if (!ALLOWED_TYPES.has(mime)) {
    json(res, 400, { error: "Please use a JPEG, PNG, or WebP photo." });
    return;
  }
  const imageBytes = new Uint8Array(await file.arrayBuffer());
  if (!imageBytes.byteLength) {
    json(res, 400, { error: "The photo file was empty." });
    return;
  }
  if (imageBytes.byteLength > MAX_BYTES) {
    json(res, 413, { error: "Image is too large. Please use a photo under 4 MB." });
    return;
  }

  const prompt = buildPrompt(vibe, intensity);

  try {
    let result = await editWithKontext(token, prompt, imageBytes, mime);
    let model = PRIMARY_MODEL;
    if (!result.ok || !extractImage(result.payload)) {
      const fallback = await editWithGemini(token, prompt, imageBytes, mime);
      if (fallback.ok && extractImage(fallback.payload)) {
        result = fallback;
        model = FALLBACK_MODEL;
      } else if (!result.ok) {
        const detail = publicDetail(result.payload);
        console.error("gateway primary", result.status, detail);
        json(res, result.status >= 400 ? result.status : 502, {
          error: friendlyGatewayError(result.status, result.payload),
        });
        return;
      } else {
        const detail = publicDetail(fallback.payload);
        console.error("gateway fallback", fallback.status, detail);
        json(res, fallback.status >= 400 ? fallback.status : 502, {
          error: friendlyGatewayError(fallback.status, fallback.payload),
        });
        return;
      }
    }

    const image = extractImage(result.payload);
    if (!image) {
      json(res, 502, {
        error: "The image model responded, but no edited photo came back. Nothing was faked.",
      });
      return;
    }
    json(res, 200, { image, model, vibe, intensity });
  } catch (err) {
    json(res, 502, {
      error: "The studio could not reach the image model. Please try again.",
    });
  }
};
