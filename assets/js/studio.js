(function () {
  const form = document.getElementById("studio-form");
  if (!form) return;

  const fileInput = document.getElementById("photo");
  const drop = document.getElementById("drop");
  const thumb = document.getElementById("thumb");
  const statusEl = document.getElementById("status");
  const generateBtn = document.getElementById("generate");
  const stage = document.getElementById("stage");
  const placeholder = document.getElementById("stage-placeholder");
  const compare = document.getElementById("compare");
  const beforeImg = document.getElementById("before-img");
  const afterImg = document.getElementById("after-img");
  const afterWrap = document.getElementById("after-wrap");
  const slider = document.getElementById("compare-slider");
  const downloadBtn = document.getElementById("download");
  const meta = document.getElementById("stage-meta");
  const intensity = document.getElementById("intensity");
  const intensityLabel = document.getElementById("intensity-label");
  const vibeButtons = Array.from(document.querySelectorAll("[data-vibe]"));
  const sampleButtons = Array.from(document.querySelectorAll("[data-sample]"));

  const INTENSITY = { 1: "soft", 2: "medium", 3: "bold" };
  const INTENSITY_LABEL = { 1: "Soft", 2: "Medium", 3: "Bold" };

  let vibe = "blush";
  let sourceBlob = null;
  let sourceName = "room.jpg";
  let sourceUrl = "";
  let resultUrl = "";

  function setStatus(msg, isError) {
    statusEl.textContent = msg || "";
    statusEl.className = "status" + (isError ? " err" : "");
  }

  function intensityKey() {
    return INTENSITY[intensity.value] || "medium";
  }

  intensity.addEventListener("input", function () {
    intensityLabel.textContent = INTENSITY_LABEL[intensity.value] || "Medium";
  });

  vibeButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      vibe = btn.getAttribute("data-vibe");
      vibeButtons.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
    });
  });

  function revokeSource() {
    if (sourceUrl && sourceUrl.startsWith("blob:")) URL.revokeObjectURL(sourceUrl);
  }

  function showSource(blob, name) {
    revokeSource();
    sourceBlob = blob;
    sourceName = name || "room.jpg";
    sourceUrl = URL.createObjectURL(blob);
    thumb.src = sourceUrl;
    thumb.classList.add("on");
    beforeImg.src = sourceUrl;
    placeholder.hidden = true;
    compare.hidden = false;
    afterImg.removeAttribute("src");
    slider.value = 0;
    setCompare(0);
    slider.disabled = true;
    downloadBtn.hidden = true;
    resultUrl = "";
    meta.hidden = true;
    sampleButtons.forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
  }

  async function useSample(btn) {
    const src = btn.getAttribute("data-sample");
    const name = btn.getAttribute("data-name") || "sample.jpg";
    setStatus("Loading sample…");
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error("Could not load that sample room.");
      const blob = await res.blob();
      showSource(blob, name);
      btn.setAttribute("aria-pressed", "true");
      setStatus("Sample loaded. Pick a vibe and generate.");
    } catch (err) {
      setStatus(err.message || "Could not load that sample room.", true);
    }
  }

  sampleButtons.forEach(function (btn) {
    btn.addEventListener("click", function () { useSample(btn); });
  });

  drop.addEventListener("click", function () { fileInput.click(); });
  drop.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
  ["dragenter", "dragover"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) {
      e.preventDefault();
      drop.classList.add("drag");
    });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) {
      e.preventDefault();
      drop.classList.remove("drag");
    });
  });
  drop.addEventListener("drop", function (e) {
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) acceptFile(file);
  });
  fileInput.addEventListener("change", function () {
    if (fileInput.files && fileInput.files[0]) acceptFile(fileInput.files[0]);
  });

  function acceptFile(file) {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name || "")) {
      setStatus("Please use a JPEG, PNG, or WebP photo.", true);
      return;
    }
    setStatus("Preparing your photo…");
    resizeImage(file)
      .then(function (blob) {
        showSource(blob, file.name || "room.jpg");
        setStatus("Photo ready. Pick a vibe and generate.");
      })
      .catch(function () {
        setStatus("That photo could not be read. Try another JPEG or PNG.", true);
      });
  }

  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        const max = 1280;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w < 32 || h < 32) {
          URL.revokeObjectURL(url);
          reject(new Error("too small"));
          return;
        }
        const scale = Math.min(1, max / Math.max(w, h));
        w = Math.round(w * scale);
        h = Math.round(h * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        canvas.toBlob(
          function (blob) {
            if (!blob) reject(new Error("encode"));
            else resolve(blob);
          },
          "image/jpeg",
          0.86
        );
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("decode"));
      };
      img.src = url;
    });
  }

  function setCompare(pct) {
    const p = Math.max(0, Math.min(100, Number(pct)));
    // Reveal the after image from the right: slider 0 = all before, 100 = all after.
    afterWrap.style.width = "100%";
    afterWrap.style.clipPath = "inset(0 0 0 " + (100 - p) + "%)";
    const handle = document.getElementById("handle");
    if (handle) handle.style.left = p + "%";
  }
  slider.addEventListener("input", function () { setCompare(slider.value); });

  generateBtn.addEventListener("click", function () { generate(); });

  async function generate() {
    if (!sourceBlob) {
      setStatus("Upload a room photo, or tap one of the sample rooms first.", true);
      return;
    }
    generateBtn.disabled = true;
    stage.classList.add("busy");
    setStatus("Restyling your room. This can take up to a minute — a real model is running, not a color filter.");
    const data = new FormData();
    data.append("image", sourceBlob, sourceName.replace(/\.[^.]+$/, "") + ".jpg");
    data.append("vibe", vibe);
    data.append("intensity", intensityKey());
    try {
      const res = await fetch("/api/generate", { method: "POST", body: data });
      let payload = null;
      try {
        payload = await res.json();
      } catch (e) {
        payload = null;
      }
      if (!res.ok || !payload || !payload.image) {
        const msg = (payload && payload.error) || "Generation failed. No preview was invented.";
        setStatus(msg, true);
        return;
      }
      if (resultUrl && resultUrl.startsWith("blob:")) URL.revokeObjectURL(resultUrl);
      resultUrl = payload.image;
      afterImg.src = resultUrl;
      slider.disabled = false;
      slider.value = 50;
      setCompare(50);
      downloadBtn.hidden = false;
      meta.hidden = false;
      document.getElementById("meta-vibe").textContent = document.querySelector('[data-vibe="' + vibe + '"] b').textContent;
      document.getElementById("meta-intensity").textContent = INTENSITY_LABEL[intensity.value];
      document.getElementById("meta-model").textContent = payload.model || "image model";
      setStatus("Done. Drag the slider to compare before and after.");
    } catch (err) {
      setStatus("The studio could not reach the generator. Check your connection and try again.", true);
    } finally {
      generateBtn.disabled = false;
      stage.classList.remove("busy");
    }
  }

  downloadBtn.addEventListener("click", function () {
    if (!resultUrl) return;
    const a = document.createElement("a");
    a.href = resultUrl;
    a.download = "pinksmas-room.jpg";
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  // Preloaded demo before/after (homepage mockup). Keep the slider usable
  // at a 50/50 split, but do not treat the demo as an uploaded source.
  if (beforeImg.getAttribute("src") && afterImg.getAttribute("src")) {
    if (placeholder) placeholder.hidden = true;
    compare.hidden = false;
    slider.disabled = false;
    slider.value = 50;
    setCompare(50);
  }
})();
