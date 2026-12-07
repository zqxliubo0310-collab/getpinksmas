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

  /* ---------- optional selfie + style, pricing modal (no generation, no payment) ---------- */
  var input = $("ps-photo"), drop = $("ps-drop"), thumb = $("ps-thumb");
  var status = $("ps-status");
  var looks = Array.prototype.slice.call(document.querySelectorAll(".look"));
  var state = { file: null, style: "" };
  var thumbUrl = null;

  function setStatus(msg, isErr) { if (!status) return; status.textContent = msg || ""; status.className = "status" + (isErr ? " err" : ""); }

  function pick(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setStatus("Please choose a JPG, PNG or WebP photo.", true); return; }
    if (file.size > 15 * 1024 * 1024) { setStatus("That photo is very large. Please use one under 15 MB.", true); return; }
    state.file = file;
    if (thumbUrl) URL.revokeObjectURL(thumbUrl);
    thumbUrl = URL.createObjectURL(file); // local only — never uploaded
    thumb.src = thumbUrl; thumb.hidden = false; drop.classList.add("has-photo");
    setStatus("");
    track("upload_selected", { type: file.type });
  }
  if (input) input.addEventListener("change", function () { pick(input.files && input.files[0]); });
  if (drop) {
    ["dragover", "dragenter"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("drag"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove("drag"); }); });
    drop.addEventListener("drop", function (e) { e.preventDefault(); pick(e.dataTransfer.files && e.dataTransfer.files[0]); });
  }

  looks.forEach(function (b) {
    b.addEventListener("click", function () {
      state.style = b.getAttribute("data-style");
      looks.forEach(function (o) { o.setAttribute("aria-checked", o === b ? "true" : "false"); });
      track("style_selected", { style: state.style });
      setStatus("");
    });
  });

  var modal = $("pay-modal"), choice = $("pay-choice"), closeBtn = $("pay-close");
  var labels = {
    one_look: "You chose One look — $4.99 (6 HD portraits in one style).",
    both_looks: "You chose Both looks — $9.99 (12 HD portraits, 6 per style).",
    fireside_video: "You chose Fireside video — $29.90 (one personalized fireside video clip)."
  };
  function openModal(tier) {
    if (!modal) return;
    var extra = "";
    if (tier === "one_look" && state.style) {
      extra = " Style: " + (state.style === "film" ? "90s Film / Nostalgic Christmas." : "Old Money / Tartan Christmas.");
    }
    choice.textContent = (labels[tier] || "") + extra;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    if (closeBtn) closeBtn.focus();
  }
  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = "";
  }
  if (closeBtn) closeBtn.addEventListener("click", closeModal);
  if (modal) modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal && !modal.hidden) closeModal(); });

  Array.prototype.forEach.call(document.querySelectorAll(".plan-buy"), function (btn) {
    btn.addEventListener("click", function () {
      var tier = btn.getAttribute("data-tier");
      if (tier === "one_look" && !state.style) {
        setStatus("Please pick a look first — 90s Film or Old Money.", true);
        var looksEl = document.querySelector(".looks");
        if (looksEl) looksEl.scrollIntoView({ block: "center" });
        track("pricing_clicked", { tier: tier, style: "" });
        return;
      }
      setStatus("");
      track("pricing_clicked", { tier: tier, style: state.style || "" });
      openModal(tier);
    });
  });
})();
