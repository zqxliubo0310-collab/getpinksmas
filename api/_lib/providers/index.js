/**
 * Provider registry. Pick with env PHOTOSHOOT_PROVIDER (default "stub").
 *
 * To add a real reference-image model later:
 *   1. Create api/_lib/providers/<name>.js exporting
 *      { id, mode: "live", needsSelfie: true,
 *        async generate({ style, count, selfie: { bytes, mime }, prompts }) -> { images: [{ url }] } }
 *      `url` may be an https URL or a data: URL. Keep each response under ~4 MB total
 *      (Vercel response limit), e.g. return provider-hosted URLs, not base64.
 *   2. Register it in PROVIDERS below.
 *   3. Set PHOTOSHOOT_PROVIDER=<name> plus that provider's key env var on Vercel.
 * The frontend reads GET /api/photoshoot and switches to sending the selfie
 * (multipart) and to "your photos" copy only when mode === "live".
 */
const PROVIDERS = {
  stub: require("./stub"),
};

function getProvider() {
  const name = (process.env.PHOTOSHOOT_PROVIDER || "stub").trim().toLowerCase();
  return PROVIDERS[name] || PROVIDERS.stub;
}

module.exports = { getProvider, PROVIDERS };
