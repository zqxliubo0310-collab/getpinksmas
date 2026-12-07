/**
 * Stub provider: returns pre-made STYLE SAMPLE images for the chosen style.
 * It never receives or looks at the visitor's selfie, and it never claims
 * the samples are personalized. Used to measure demand before a real model is wired.
 */
const { STYLES } = require("../styles");

module.exports = {
  id: "stub",
  mode: "preview", // "preview" = style samples only; real providers return "live"
  needsSelfie: false,
  async generate({ style, count }) {
    const s = STYLES[style];
    const images = [];
    for (let i = 0; i < count; i++) {
      images.push({ url: s.samples[i % s.samples.length], kind: "style-sample" });
    }
    return { images };
  },
};
