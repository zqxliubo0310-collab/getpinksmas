(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var input = $("ps-photo"), drop = $("ps-drop"), thumb = $("ps-thumb");
  var go = $("ps-generate"), status = $("ps-status");
  var empty = $("ps-empty"), loading = $("ps-loading"), output = $("ps-output"), grid = $("ps-grid");
  var styleBtns = Array.prototype.slice.call(document.querySelectorAll(".ps-style"));
  var state = { file: null, style: "", busy: false, config: { mode: "preview", needsSelfie: false } };
  var thumbUrl = null;

  function track(name, data) {
    data = data || {};
    try { if (window.va) window.va("event", { name: name, data: data }); } catch (e) {}
    try {
      var body = JSON.stringify({ name: name, data: data });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([body], { type: "text/plain" }));
      else fetch("/api/track", { method: "POST", body: body, keepalive: true });
    } catch (e) {}
  }

  function setStatus(msg, isErr) {
    status.textContent = msg || "";
    status.className = "status" + (isErr ? " err" : "");
  }
  function refresh() { go.disabled = state.busy || !state.file || !state.style; }

  fetch("/api/photoshoot", { cache: "no-store" }).then(function (r) { return r.json(); })
    .then(function (c) { if (c && c.mode) state.config = c; }).catch(function () {});

  function pick(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setStatus("Please choose a JPG, PNG or WebP photo.", true); return; }
    if (file.size > 15 * 1024 * 1024) { setStatus("That photo is very large. Please use one under 15 MB.", true); return; }
    state.file = file;
    if (thumbUrl) URL.revokeObjectURL(thumbUrl);
    thumbUrl = URL.createObjectURL(file); // local only, never uploaded in preview mode
    thumb.src = thumbUrl; thumb.hidden = false; drop.classList.add("has-photo");
    setStatus("");
    track("upload_selected", { type: file.type });
    refresh();
  }
  input.addEventListener("change", function () { pick(input.files && input.files[0]); });
  ["dragover", "dragenter"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("drag"); }); });
  ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove("drag"); }); });
  drop.addEventListener("drop", function (e) { e.preventDefault(); pick(e.dataTransfer.files && e.dataTransfer.files[0]); });

  styleBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      state.style = b.getAttribute("data-style");
      styleBtns.forEach(function (o) { o.setAttribute("aria-checked", o === b ? "true" : "false"); });
      track("style_selected", { style: state.style });
      refresh();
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

  function show(which) {
    empty.hidden = which !== "empty"; loading.hidden = which !== "loading"; output.hidden = which !== "output";
  }

  function render(data) {
    grid.innerHTML = "";
    var live = data.mode === "live";
    $("ps-results-title").textContent = live ? "Your " + data.styleLabel + " portraits" : "Style preview: " + data.styleLabel;
    output.querySelector(".ps-badge-line").hidden = live;
    output.querySelector(".ps-results-head .small").hidden = live;
    data.images.forEach(function (im, i) {
      var card = document.createElement("figure");
      card.className = "ps-card"; card.style.margin = "0";
      var img = document.createElement("img");
      img.src = im.url; img.loading = "lazy";
      img.alt = live ? "AI Christmas portrait " + (i + 1) : "Style sample " + (i + 1) + " of the " + data.styleLabel + " look (not your photo)";
      card.appendChild(img);
      if (!live) {
        var tag = document.createElement("span");
        tag.className = "ps-tag"; tag.textContent = "STYLE SAMPLE · 示例效果";
        card.appendChild(tag);
      }
      var foot = document.createElement("figcaption");
      foot.className = "ps-card-foot";
      var label = document.createElement("span");
      label.textContent = live ? "Portrait " + (i + 1) : "Style preview — personalized AI generation coming soon";
      var a = document.createElement("a");
      a.className = "btn small ghost"; a.href = im.url;
      a.setAttribute("download", "pinksmas-" + (live ? "portrait" : "style-sample") + "-" + data.style + "-" + (i + 1) + ".jpg");
      a.textContent = live ? "Download" : "Download sample";
      a.addEventListener("click", function () { track(live ? "portrait_downloaded" : "sample_downloaded", { style: data.style, index: i + 1 }); });
      foot.appendChild(label); foot.appendChild(a);
      card.appendChild(foot);
      grid.appendChild(card);
    });
    show("output");
  }

  go.addEventListener("click", function () {
    if (go.disabled) return;
    state.busy = true; refresh(); setStatus(""); show("loading");
    track("generate_clicked", { style: state.style, mode: state.config.mode });
    var live = state.config.needsSelfie;
    var req;
    if (live) {
      req = downscale(state.file).then(function (blob) {
        var fd = new FormData(); fd.append("style", state.style); fd.append("image", blob, "selfie.jpg");
        return fetch("/api/photoshoot", { method: "POST", body: fd });
      });
    } else {
      // Preview mode: only the style is sent. The selfie never leaves this device.
      req = fetch("/api/photoshoot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ style: state.style }) });
    }
    var minWait = new Promise(function (r) { setTimeout(r, 900); });
    Promise.all([req, minWait]).then(function (arr) {
      var r = arr[0];
      return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; });
    }).then(function (res) {
      if (!res.ok || !res.d.images) {
        show("empty");
        setStatus(res.d.error || "Something went wrong. Nothing was generated.", true);
        track("generate_result", { ok: false, style: state.style });
        return;
      }
      render(res.d);
      track("generate_result", { ok: true, style: state.style, mode: res.d.mode });
      if (!live) setStatus("Showing style samples. Personalized AI portraits from your selfie are coming soon.");
    }).catch(function () {
      show("empty");
      setStatus("Could not reach the server. Nothing was generated.", true);
    }).then(function () { state.busy = false; refresh(); });
  });
})();
