# getpinksmas

Independent site. The homepage is **Tinsel & Tartan**, a standalone vintage / old-money AI Christmas photoshoot page built around before/after comparisons (own CSS/JS in `assets/ps/`, no dependency on the legacy pink theme). The pink-Christmas guides, free wallpapers, palette tool and shop page keep their old look and URLs and are linked lightly from the homepage footer.

- Live host: https://getpinksmas.vercel.app/ (no custom domain; getpinksmas.com is not purchased).
- Guide pages, wallpapers, palette tool and shop keep their URLs.

## Christmas photoshoot (homepage)

Flow: add one selfie → choose a style (90s Film / Nostalgic Christmas, Old Money / Tartan Christmas) → Generate → results grid with per-image download.

**Current mode: `stub` (preview stage).** Generate returns pre-made, clearly labeled STYLE SAMPLE images
(`assets/img/photoshoot/*.jpg`, each with a burned-in "STYLE SAMPLE · not your photo" strip). The selfie is only
shown back in the browser via an object URL; in stub mode it is never sent to the server.

### Files
- `api/photoshoot.js` — `GET` config, `POST` run (rate limited).
- `api/_lib/styles.js` — style definitions, scene list, and the prompt builder for a future real model (no brand names).
- `api/_lib/providers/index.js` — provider registry; `PHOTOSHOOT_PROVIDER` picks one (default `stub`).
- `api/_lib/providers/stub.js` — the sample-image provider.
- `api/_lib/rate-limit.js` — per-IP daily limit.
- `api/track.js` — demand beacon (logs one JSON line per event to Vercel runtime logs).
- `index.html`, `assets/ps/site.css`, `assets/ps/app.js` — the homepage (before/after slider, example pairs, generator flow).
- `assets/img/examples/` — 4 fictional sample models × (selfie + 90s film portrait + tartan portrait), generated with an image model using each selfie as reference. Labeled as examples, not customer results.
- `assets/img/photoshoot/` — the 8 generic STYLE SAMPLE images returned by the stub.
- `assets/video/fireside-tartan-a.mp4` — one 6s web-compressed H.264 sample fireside clip (plus poster JPG). Shown on the homepage and returned when the stub generator is set to Video.

### Env vars
| Var | Default | Meaning |
|---|---|---|
| `PHOTOSHOOT_PROVIDER` | `stub` | Which provider module to use. |
| `PHOTOSHOOT_RUNS_PER_DAY` | 10 for stub, 1 for live | Runs per visitor (IP) per UTC day. |
| `PHOTOSHOOT_IMAGES_PER_RUN` | 4 | Clamped to 4–6. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL` / `KV_REST_API_TOKEN`) | unset | Optional shared counter. Without it, counts are per warm function instance (best effort). |

### Swapping in a real reference-image model
1. Add `api/_lib/providers/<name>.js` exporting `{ id, mode: "live", needsSelfie: true, async generate({ style, count, selfie, prompts }) }`
   returning `{ images: [{ url }] }`. `selfie` is `{ bytes, mime }` held in memory for that request only; do not persist it.
   Return provider-hosted URLs (not large base64) to stay under Vercel's ~4.5 MB response limit.
2. Register it in `api/_lib/providers/index.js`.
3. On Vercel set `PHOTOSHOOT_PROVIDER=<name>` and the provider's API key env var.
The frontend reads `GET /api/photoshoot`; when `mode === "live"` it downsizes the selfie to ≤1536 px, sends it as multipart,
and drops the "style sample" labels. Update the privacy copy on the homepage at the same time.

### Demand events
Sent from the browser to Vercel Web Analytics custom events (`window.va("event", …)`) and to `/api/track`:
`upload_selected`, `style_selected`, `output_selected`, `generate_clicked`, `generate_result`, `sample_downloaded`, plus `compare_interacted` / `example_style_toggled` for the before/after slider. `generate_clicked` and `generate_result` include `output_type` (`photos` or `video`).
Note: Web Analytics custom events are shown only on Vercel Pro/Enterprise; `/api/track` lines are in runtime logs
(`"t":"photoshoot_event"`), which have short retention on Hobby.

## Legacy
`api/generate.js` (room restyle via AI Gateway) is no longer linked from the homepage; it is left in place unchanged.
The shop wallpaper pack links to a Waffo checkout ($6); paying there does not unlock a download yet.
