/**
 * Christmas photoshoot styles.
 * `prompt` is what a real reference-image provider will receive later.
 * Never add fashion-brand names, logos, or brand mascots to these prompts.
 */
const KEEP_FACE =
  "Keep the person's face, facial features, skin tone, hair and age exactly the same as in the reference selfie. One person only. No text, no logos, no watermarks, no brand marks.";

const STYLES = {
  film: {
    id: "film",
    label: "90s Film / Nostalgic Christmas",
    samples: ["/assets/img/photoshoot/film-1.jpg", "/assets/img/photoshoot/film-2.jpg", "/assets/img/photoshoot/film-3.jpg", "/assets/img/photoshoot/film-4.jpg"],
    scenes: [
      "sitting on a carpeted living-room floor on Christmas morning in the 1990s, torn wrapping paper around, a tree with big multicolored vintage bulbs and tinsel behind",
      "laughing at a cozy 1990s holiday party at home, chunky knit Christmas sweater, retro string lights in the background",
      "hanging an ornament on a tinsel-covered tree by a frosty window at night, holding a mug of cocoa",
      "in a retro kitchen with a ceramic light-up Christmas tree and a plate of frosted cookies",
      "on a patterned couch wrapped in a knit blanket, vintage colored lights strung behind",
      "by the front door in a puffy winter coat and knit hat, snow outside, porch lights glowing",
    ],
    look: "Shot on a disposable film camera with harsh direct on-camera flash, warm film grain, slight color shift, candid snapshot feel, nostalgic 1990s Christmas.",
  },
  tartan: {
    id: "tartan",
    label: "Old Money / Tartan Christmas",
    samples: ["/assets/img/photoshoot/tartan-1.jpg", "/assets/img/photoshoot/tartan-2.jpg", "/assets/img/photoshoot/tartan-3.jpg", "/assets/img/photoshoot/tartan-4.jpg"],
    scenes: [
      "seated in a leather armchair draped with a navy-and-green tartan throw beside a roaring stone fireplace, a cream teddy bear on the armrest",
      "standing in a wood-paneled library by a classic tree with warm white lights and red velvet ribbons, cream cable-knit sweater and tartan wool scarf",
      "at a candlelit dining table with a tartan runner, silver candlesticks and evergreen garland",
      "by a tall window with falling snow outside, deep forest-green walls, holding a wrapped gift tied with tartan ribbon",
      "on a heritage sofa with a vintage teddy bear, brass lamp glow, classic garland on the mantel",
      "outside a snowy countryside manor door with a wreath, wearing a camel wool coat and tartan scarf",
    ],
    look: "Editorial heritage portrait, deep green and navy palette with tartan accents, warm fireplace and candle light, rich muted tones, 35mm film look.",
  },
};

function buildPrompt(styleId, index) {
  const s = STYLES[styleId];
  const scene = s.scenes[index % s.scenes.length];
  return `Create a high-resolution Christmas portrait photograph of the person in the reference selfie, ${scene}. ${s.look} ${KEEP_FACE}`;
}

module.exports = { STYLES, buildPrompt };
