(function () {
  "use strict";
  /* preload every example still so slider / first-row switches never flash empty */
  ["a","b","c","d"].forEach(function (p) {
    ["selfie","film","tartan"].forEach(function (k) {
      var im = new Image();
      im.src = "/assets/img/examples/" + (k === "selfie" ? "selfie-" : k + "-") + p + ".jpg";
    });
  });

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- analytics ---------- */
  function track(name, data) {
    data = data || {};
    try { if (window.va) window.va("event", { name: name, data: data }); } catch (e) {}
    try {
      var body = JSON.stringify({ name: name, data: data });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([body], { type: "text/plain" }));
      else fetch("/api/track", { method: "POST", body: body, keepalive: true });
    } catch (e) {}
  }

  /* ---------- before/after slider ---------- */
  var cmp = $("cmp"), frame = $("cmp-frame"), range = $("cmp-range");
  var before = $("cmp-before"), after = $("cmp-after");
  var styleNames = { film: "90s film", tartan: "old money tartan" };
  var touched = false;
  function setPos(v) { frame.style.setProperty("--pos", v + "%"); range.value = v; }
  function renderCmp() {
    var st = cmp.getAttribute("data-style"), p = cmp.getAttribute("data-person");
    before.src = "/assets/img/examples/selfie-" + p + ".jpg";
    after.src = "/assets/img/examples/" + st + "-" + p + ".jpg";
    before.alt = "Before: casual selfie of fictional sample model " + p.toUpperCase();
    after.alt = "After: " + styleNames[st] + " Christmas portrait of the same fictional sample model";
  }
  range.addEventListener("input", function () {
    setPos(range.value);
    if (!touched) { touched = true; track("compare_interacted", { style: cmp.getAttribute("data-style") }); }
  });
  Array.prototype.forEach.call(document.querySelectorAll(".sw"), function (b) {
    b.addEventListener("click", function () {
      cmp.setAttribute("data-style", b.getAttribute("data-style"));
      Array.prototype.forEach.call(document.querySelectorAll(".sw"), function (o) { o.setAttribute("aria-selected", o === b ? "true" : "false"); });
      renderCmp(); setPos(50);
      track("example_style_toggled", { style: b.getAttribute("data-style") });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll(".pp"), function (b) {
    b.addEventListener("click", function () {
      cmp.setAttribute("data-person", b.getAttribute("data-person"));
      Array.prototype.forEach.call(document.querySelectorAll(".pp"), function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      renderCmp(); setPos(50);
    });
  });
  // gentle intro sweep so visitors see it is draggable
  setPos(88);
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) setPos(50);
  else setTimeout(function () {
    var t0 = null, from = 88, to = 50, dur = 1100;
    function step(ts) {
      if (touched) return;
      if (!t0) t0 = ts;
      var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      setPos(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }, 600);

  /* ---------- generator (preview stage; selfie never leaves the device) ---------- */
  var input = $("ps-photo"), drop = $("ps-drop"), thumb = $("ps-thumb");
  var go = $("ps-generate"), status = $("ps-status");
  var empty = $("ps-empty"), loading = $("ps-loading"), output = $("ps-output"), grid = $("ps-grid");
  var looks = Array.prototype.slice.call(document.querySelectorAll(".look"));
  var state = { file: null, style: "", output: "photos", busy: false, config: { mode: "preview", needsSelfie: false } };
  var thumbUrl = null;

  function setStatus(msg, isErr) { status.textContent = msg || ""; status.className = "status" + (isErr ? " err" : ""); }
  function refresh() { go.disabled = state.busy || !state.file || !state.style; }

  fetch("/api/photoshoot", { cache: "no-store" }).then(function (r) { return r.json(); })
    .then(function (c) { if (c && c.mode) state.config = c; }).catch(function () {});

  function pick(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setStatus("Please choose a JPG, PNG or WebP photo.", true); return; }
    if (file.size > 15 * 1024 * 1024) { setStatus("That photo is very large. Please use one under 15 MB.", true); return; }
    state.file = file;
    if (thumbUrl) URL.revokeObjectURL(thumbUrl);
    thumbUrl = URL.createObjectURL(file); // local only
    thumb.src = thumbUrl; thumb.hidden = false; drop.classList.add("has-photo");
    setStatus("");
    track("upload_selected", { type: file.type });
    refresh();
  }
  input.addEventListener("change", function () { pick(input.files && input.files[0]); });
  ["dragover", "dragenter"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("drag"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove("drag"); }); });
  drop.addEventListener("drop", function (e) { e.preventDefault(); pick(e.dataTransfer.files && e.dataTransfer.files[0]); });

  looks.forEach(function (b) {
    b.addEventListener("click", function () {
      state.style = b.getAttribute("data-style");
      looks.forEach(function (o) { o.setAttribute("aria-checked", o === b ? "true" : "false"); });
      track("style_selected", { style: state.style });
      refresh();
    });
  });


  var outs = Array.prototype.slice.call(document.querySelectorAll(".out"));
  outs.forEach(function (b) {
    b.addEventListener("click", function () {
      state.output = b.getAttribute("data-output");
      outs.forEach(function (o) { o.setAttribute("aria-checked", o === b ? "true" : "false"); });
      track("output_selected", { output_type: state.output });
      $("ps-generate").textContent = state.output === "video" ? "Generate video preview" : "Generate style preview";
    });
  });

  function downscale(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, 1536 / Math.max(img.width, img.height));
        var c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error("resize")); }, "image/jpeg", 0.9);
      };
      img.onerror = reject;
      img.src = thumbUrl;
    });
  }

  function show(which) { empty.hidden = which !== "empty"; loading.hidden = which !== "loading"; output.hidden = which !== "output"; }

  function render(data) {
    grid.innerHTML = "";
    var live = data.mode === "live";
    var isVideo = data.output === "video";
    $("ps-results-title").textContent = live
      ? (isVideo ? "Your fireside video" : "Your " + data.styleLabel + " portraits")
      : (isVideo ? "Style preview: fireside video" : "Style preview: " + data.styleLabel);
    output.querySelector(".ps-badge-line").hidden = live;
    var badge = output.querySelector(".ps-badge");
    if (badge) badge.textContent = isVideo
      ? "STYLE SAMPLE · personalized video coming soon"
      : "Style preview — personalized AI generation coming soon";
    var disc = output.querySelector(".ps-disclaimer");
    disc.hidden = live;
    disc.textContent = isVideo
      ? "This is a sample fireside clip, not made from your selfie. Personalized video from your photo is coming soon."
      : "Sample images of the look you picked. They are not made from your selfie, and nothing about your photo was changed.";
    if (isVideo) {
      (data.videos || []).forEach(function (vid, i) {
        var card = document.createElement("figure"); card.className = "ps-video";
        var v = document.createElement("video");
        v.setAttribute("controls", "");
        v.setAttribute("playsinline", "");
        v.setAttribute("preload", "metadata");
        if (vid.poster) v.poster = vid.poster;
        v.src = vid.url;
        v.setAttribute("aria-label", live ? "Your fireside Christmas video" : "Style sample fireside clip (not made from your selfie)");
        card.appendChild(v);
        if (!live) {
          var tag = document.createElement("span"); tag.className = "ps-tag";
          tag.textContent = "STYLE SAMPLE · personalized video coming soon";
          card.appendChild(tag);
        }
        var foot = document.createElement("figcaption"); foot.className = "ps-card-foot";
        var label = document.createElement("span");
        label.textContent = live ? "Fireside clip" : "Style preview — personalized video coming soon";
        var a = document.createElement("a");
        a.href = vid.url;
        a.setAttribute("download", "tinsel-tartan-" + (live ? "fireside" : "style-sample-fireside") + ".mp4");
        a.textContent = live ? "Download" : "Download sample";
        a.addEventListener("click", function () { track(live ? "portrait_downloaded" : "sample_downloaded", { style: data.style, output_type: "video", index: i + 1 }); });
        foot.appendChild(label); foot.appendChild(a); card.appendChild(foot);
        grid.appendChild(card);
      });
    } else {
      data.images.forEach(function (im, i) {
        var card = document.createElement("figure"); card.className = "ps-card";
        var img = document.createElement("img");
        img.src = im.url; img.loading = "lazy";
        img.alt = live ? "AI Christmas portrait " + (i + 1) : "Style sample " + (i + 1) + " of the " + data.styleLabel + " look (not your photo)";
        card.appendChild(img);
        if (!live) { var tag = document.createElement("span"); tag.className = "ps-tag"; tag.textContent = "STYLE SAMPLE · 示例效果"; card.appendChild(tag); }
        var foot = document.createElement("figcaption"); foot.className = "ps-card-foot";
        var label = document.createElement("span");
        label.textContent = live ? "Portrait " + (i + 1) : "Style preview — personalized AI generation coming soon";
        var a = document.createElement("a");
        a.href = im.url;
        a.setAttribute("download", "tinsel-tartan-" + (live ? "portrait" : "style-sample") + "-" + data.style + "-" + (i + 1) + ".jpg");
        a.textContent = live ? "Download" : "Download sample";
        a.addEventListener("click", function () { track(live ? "portrait_downloaded" : "sample_downloaded", { style: data.style, output_type: "photos", index: i + 1 }); });
        foot.appendChild(label); foot.appendChild(a); card.appendChild(foot);
        grid.appendChild(card);
      });
    }
    show("output");
  }

  go.addEventListener("click", function () {
    if (go.disabled) return;
    state.busy = true; refresh(); setStatus(""); show("loading");
    track("generate_clicked", { style: state.style, mode: state.config.mode, output_type: state.output });
    var live = state.config.needsSelfie, req;
    if (live) {
      req = downscale(state.file).then(function (blob) {
        var fd = new FormData(); fd.append("style", state.style); fd.append("output", state.output); fd.append("image", blob, "selfie.jpg");
        return fetch("/api/photoshoot", { method: "POST", body: fd });
      });
    } else {
      // Preview mode: only the style name is sent. The selfie never leaves this device.
      req = fetch("/api/photoshoot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ style: state.style, output: state.output }) });
    }
    Promise.all([req, new Promise(function (r) { setTimeout(r, 1100); })]).then(function (arr) {
      var r = arr[0];
      return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; });
    }).then(function (res) {
      var hasOut = res.d && ((res.d.output === "video" ? (res.d.videos && res.d.videos.length) : (res.d.images && res.d.images.length)));
      if (!res.ok || !hasOut) {
        show("empty"); setStatus(res.d.error || "Something went wrong. Nothing was generated.", true);
        track("generate_result", { ok: false, style: state.style, output_type: state.output }); return;
      }
      render(res.d);
      track("generate_result", { ok: true, style: state.style, mode: res.d.mode, output_type: res.d.output || state.output });
      if (!live) setStatus(state.output === "video"
        ? "Showing a sample fireside clip. Personalized video from your selfie is coming soon."
        : "Showing style samples. Personalized AI portraits from your selfie are coming soon.");
    }).catch(function () {
      show("empty"); setStatus("Could not reach the server. Nothing was generated.", true);
    }).then(function () { state.busy = false; refresh(); });
  });
})();
