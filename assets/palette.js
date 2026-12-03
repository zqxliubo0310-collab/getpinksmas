/* Pink Christmas palette generator — vanilla, no deps. */
(function () {
  "use strict";

  var BASES = {
    blush:   { h: 345, s: 62, l: 88 },
    rose:    { h: 340, s: 78, l: 78 },
    hot:     { h: 337, s: 76, l: 58 },
    fuchsia: { h: 330, s: 72, l: 44 },
    peach:   { h: 20,  s: 72, l: 84 }
  };
  var INTENSITY = { soft: 0.72, balanced: 1, bold: 1.22 };
  var FINISH = {
    matte:  { dl: -5, ds: -5 },
    velvet: { dl: 0,  ds: 0  },
    glossy: { dl: 5,  ds: 6  }
  };

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function wrapHue(h) { return ((h % 360) + 360) % 360; }

  function hslToRgb(h, s, l) {
    h = wrapHue(h) / 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    if (s === 0) { var v = Math.round(l * 255); return [v, v, v]; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    function hue(t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    return [Math.round(hue(h + 1 / 3) * 255), Math.round(hue(h) * 255), Math.round(hue(h - 1 / 3) * 255)];
  }

  function toHex(rgb) {
    return "#" + rgb.map(function (v) {
      return ("0" + v.toString(16)).slice(-2);
    }).join("").toUpperCase();
  }

  function luminance(rgb) {
    var a = rgb.map(function (v) {
      v = v / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }

  function build() {
    var base = BASES[document.getElementById("base").value];
    var k = INTENSITY[document.getElementById("intensity").value];
    var f = FINISH[document.getElementById("finish").value];

    var s0 = clamp(base.s * k + f.ds, 8, 94);
    var l0 = clamp(base.l + f.dl, 20, 94);

    var spec = [
      { role: "Dominant",   h: base.h,       s: s0,              l: l0 },
      { role: "Wall / base", h: base.h,      s: s0 * 0.24,       l: 95 },
      { role: "Tree tone",  h: base.h,       s: clamp(s0 * 1.06, 8, 94), l: clamp(l0 - 22, 18, 72) },
      { role: "Accent",     h: base.h - 16,  s: clamp(s0 + 12, 8, 96),   l: clamp(l0 - 34, 16, 60) },
      { role: "Metal",      h: 0,            s: 0,                l: 0 }
    ];

    var glossy = document.getElementById("finish").value === "glossy";
    if (glossy) { spec[4].h = 220; spec[4].s = 6; spec[4].l = 82; }
    else { spec[4].h = 42; spec[4].s = 38; spec[4].l = 62; }

    return spec.map(function (item) {
      var rgb = hslToRgb(item.h, item.s, item.l);
      return {
        role: item.role,
        hex: toHex(rgb),
        rgb: rgb,
        ink: luminance(rgb) > 0.55 ? "#2b1b22" : "#ffffff"
      };
    });
  }

  function render() {
    var pal = build();
    var height = parseFloat(document.getElementById("height").value);
    var sw = document.getElementById("swatches");
    sw.innerHTML = "";

    pal.forEach(function (c) {
      var cell = document.createElement("div");
      cell.className = "cell";
      cell.style.background = c.hex;
      cell.style.color = c.ink;

      var b = document.createElement("b");
      b.textContent = c.role;
      var s = document.createElement("span");
      s.textContent = c.hex;

      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Copy";
      btn.addEventListener("click", function () { copy(c.hex, btn); });

      cell.appendChild(b);
      cell.appendChild(s);
      cell.appendChild(btn);
      sw.appendChild(cell);
    });

    var lights = Math.round(height * 100 / 50) * 50;
    var ornaments = Math.round(height * 10);
    var spools = Math.max(1, Math.round(height / 3));

    var list = document.getElementById("list");
    list.innerHTML = "";
    var h4 = document.createElement("h4");
    h4.textContent = "Shopping checklist · " + height + " ft tree";
    list.appendChild(h4);
    var ul = document.createElement("ul");
    [
      "Lights: about " + lights + " warm white (2700K) — 100 per foot",
      "Ornaments: about " + ornaments + " — 10 per foot",
      "Ribbon: " + spools + " spool" + (spools > 1 ? "s" : "") + " of 10cm velvet",
      "Palette: " + pal.map(function (c) { return c.hex; }).join(" · ")
    ].forEach(function (t) {
      var li = document.createElement("li");
      li.textContent = t;
      ul.appendChild(li);
    });
    list.appendChild(ul);
    var note = document.createElement("p");
    note.className = "small muted";
    note.style.margin = ".6em 0 0";
    note.textContent = "Quantities are planning estimates. A sparse tree needs less; a dense one needs more.";
    list.appendChild(note);

    window.__palette = { pal: pal, height: height };
  }

  function copy(text, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(function () { btn.textContent = old; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
    } else {
      fallback(text, done);
    }
  }

  function fallback(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
    done();
  }

  function checklistText() {
    var height = parseFloat(document.getElementById("height").value);
    var pal = build();
    var lines = [];
    lines.push("PINKSMAS TREE CHECKLIST");
    lines.push("getpinksmas.com/tools/pink-palette");
    lines.push("");
    lines.push("Tree height: " + height + " ft");
    lines.push("");
    lines.push("PALETTE");
    pal.forEach(function (c) { lines.push("  " + c.role + ": " + c.hex); });
    lines.push("");
    lines.push("BUY");
    lines.push("  [ ] Lights: about " + (Math.round(height * 2) * 50) + " warm white (2700K)");
    lines.push("  [ ] Ornaments: about " + Math.round(height * 10) + ", in three sizes");
    lines.push("  [ ] Ribbon: " + Math.max(1, Math.round(height / 3)) + " spool(s) of 10cm velvet");
    lines.push("  [ ] Neutral anchor: cream tree skirt, white flock or bare wood");
    lines.push("");
    lines.push("BEFORE YOU DECORATE");
    lines.push("  [ ] One dominant pink only");
    lines.push("  [ ] Neutral surface confirmed");
    lines.push("  [ ] Lights tested at 2700K");
    lines.push("");
    lines.push("Estimates assume a full tree. Adjust to taste.");
    return lines.join("\n");
  }

  function download() {
    var text = checklistText();
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "pinksmas-checklist.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function init() {
    ["base", "intensity", "finish", "height"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("change", render);
    });
    var c = document.getElementById("copy");
    if (c) c.addEventListener("click", function () {
      var pal = build();
      var txt = pal.map(function (x) { return x.hex; }).join(", ");
      copy(txt, c);
    });
    var d = document.getElementById("download");
    if (d) d.addEventListener("click", download);
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
