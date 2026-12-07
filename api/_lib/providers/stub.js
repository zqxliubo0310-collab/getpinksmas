/**
 * Stub provider: returns pre-made STYLE SAMPLE stills or one fireside clip.
 * It never receives or looks at the visitor's selfie, and it never claims
 * the samples are personalized. Used to measure demand before a real model is wired.
 */
const { STYLES } = require("../styles");

const SAMPLE_VIDEO = {
  url: "/assets/video/fireside-tartan-a.mp4",
  poster: "/assets/video/fireside-tartan-a-poster.jpg",
  kind: "style-sample",
};

module.exports = {
  id: "stub",
  mode: "preview", // "preview" = style samples only; real providers return "live"
  needsSelfie: false,
  outputs: ["photos", "video"],
  async generate({ style, count, output }) {
    if (output === "video") {
      return { output: "video", videos: [SAMPLE_VIDEO], images: [] };
    }
    const s = STYLES[style];
    const images = [];
    for (let i = 0; i < count; i++) {
      images.push({ url: s.samples[i % s.samples.length], kind: "style-sample" });
    }
    return { output: "photos", images, videos: [] };
  },
};
