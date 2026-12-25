/* Hair care and styles share the doll's native head coordinates. */
(() => {
  "use strict";
  const canvas = document.getElementById("character");
  const board = document.getElementById("artboard");
  if (!canvas || !board) return;
  const asset = id => "./assets/care/hair/" + id + ".webp";
  const tools = [
    ["shampoo", "샴푸", "머리카락을 문질러 거품을 내 줘"],
    ["rinse", "헹구기", "거품을 따라 움직여서 헹궈 줘"],
    ["dryer", "드라이어", "물방울이 남은 곳을 말려 줘"]
  ].map(([id, label, hint]) => ({ id, label, hint, image: asset(id) }));
  // Each transparent overlay is centered on x=329. Offsets include hair volume.
  const starter = { id: "bedhead", y: 389, image: asset("bedhead") };
  const styles = [
    ["bob", "별핀 단발", 439], ["buns", "트윈 번", 405],
    ["hime", "히메컷", 438], ["waves", "허니 웨이브", 427],
    ["braids", "땋은 양갈래", 437]
  ].map(([id, label, y]) => ({ id, label, y, image: asset(id) }));

  // Coverage samples are on the crown, bangs and both sides, never the face.
  const locks = [
    [250,503], [327,497], [405,509],
    [174,562], [249,569], [326,562], [401,575], [475,564],
    [122,637], [191,636], [267,633], [341,645], [435,640], [504,638],
    [112,718], [538,715], [117,792], [534,787], [142,862], [514,857]
  ];
  const clamp = n => Math.max(0, Math.min(1, n));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const storageKey = id => "dresslab-v2:hair-care:v1:" + encodeURIComponent(id);
  const art = new Map();
  const cursor = document.createElement("img");
  cursor.className = "ui-facial-cursor ui-hair-cursor";
  cursor.hidden = true;
  cursor.alt = "";
  cursor.draggable = false;
  board.appendChild(cursor);

  let rig, shape, inverse, mask, wetHair, stroke, frame;
  let shineUntil = 0;
  let step, coverage, style, customerId, error = false;
  const styling = () => step === tools.length;
  const inSalon = () => window.DressLabRooms?.current === "care" &&
    window.DressLabCareRoom?.currentTab === "hair";
  const active = () => Boolean(rig && mask && inverse && inSalon() && !styling());
  const progress = () => coverage.reduce((a, b) => a + b, 0) / locks.length;
  function getState() {
    return { customerId, phase: styling() ? "style" : "care", step, style,
      selectedTool: styling() ? style : tools[step].id,
      overallProgress: (step + progress()) / tools.length,
      hint: error ? "헤어 이미지를 불러오지 못했어. 새로고침해 줘." :
        styling() ? "원하는 헤어스타일을 골라 줘" : tools[step].hint };
  }
  function repaint() {
    if (rig && !frame) frame = requestAnimationFrame(() => { frame = 0; rig.render(); });
  }
  function update() {
    window.dispatchEvent(new CustomEvent("dresslab:hair-state", { detail: getState() }));
    repaint();
  }
  function shine() {
    shineUntil = reduced.matches ? 0 : performance.now() + 650;
  }
  function save() {
    try {
      localStorage.setItem(storageKey(customerId), JSON.stringify({ step, coverage, style }));
    } catch (_) { /* Keep playing when storage is unavailable. */ }
  }
  function restore(id) {
    shineUntil = 0;
    customerId = id;
    step = 0;
    coverage = locks.map(() => 0);
    style = null;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(id)));
      if (!Number.isInteger(saved?.step) || saved.step < 0 || saved.step > tools.length) return;
      if (saved.step === tools.length) {
        if (!styles.some(s => s.id === saved.style)) return;
        style = saved.style;
      } else {
        if (!Array.isArray(saved.coverage) || saved.coverage.length !== locks.length ||
            !saved.coverage.every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return;
        coverage = saved.coverage;
      }
      step = saved.step;
    } catch (_) { /* New customer or unreadable save. */ }
  }
  restore(window.DressLabFacialCare?.customerId || "temporary-customer");

  function selectStyle(id) {
    if (!inSalon() || !styling() || !styles.some(item => item.id === id)) return false;
    if (style !== id) shine();
    style = id;
    save();
    update();
    return true;
  }
  function endStroke() {
    if (!stroke) return;
    // Native pointerup releases capture for both the hair and gaze listeners.
    stroke = null;
    cursor.hidden = true;
    save();
    update();
  }

  // Count the area touched, not elapsed time or the number of pointer events.
  // Finish the small remaining fringe with the last pass so no isolated pixel
  // can block the next tool. One stroke can only work on one stage.
  function finishPass() {
    if (progress() >= .88) {
      step++;
      coverage.fill(0);
      if (styling()) {
        style = styles[0].id;
        shine();
      }
      if (stroke) return endStroke();
    }
    update();
  }
  function brush(x, y, amount) {
    const ix = Math.floor(x - mask.x), iy = Math.floor(y - starter.y);
    if (ix < 0 || iy < 0 || ix >= mask.width || iy >= mask.height ||
        mask.data[(iy * mask.width + ix) * 4 + 3] < 48) return;
    locks.forEach(([lx, ly], i) => {
      const weight = clamp((112 - Math.hypot(x - lx, y - ly)) / 66);
      coverage[i] = clamp(coverage[i] + amount * weight);
    });
  }
  function move(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const point = inverse.transformPoint({
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height
    });
    const box = board.getBoundingClientRect();
    cursor.style.left = (event.clientX - box.left) + "px";
    cursor.style.top = (event.clientY - box.top) + "px";
    cursor.hidden = false;
    const previous = stroke.point;
    if (previous) {
      const dx = point.x - previous.x, dy = point.y - previous.y;
      const distance = Math.hypot(dx, dy);
      const count = Math.ceil(distance / 12);
      for (let i = 1; i <= count; i++) {
        brush(previous.x + dx * i / count, previous.y + dy * i / count, distance / count / 108);
      }
    } else {
      brush(point.x, point.y, .5);
    }
    stroke.point = point;
    finishPass();
  }
  function begin(event, shelf) {
    if (!active() || stroke) return;
    stroke = { id: event.pointerId, shelf, point: null };
    cursor.src = tools[step].image;
    cursor.dataset.tool = tools[step].id;
    if (!shelf) {
      try { canvas.setPointerCapture(event.pointerId); } catch (_) { /* Pointer already ended. */ }
    }
    move(event);
  }
  canvas.addEventListener("pointerdown", event => {
    if (event.isPrimary === false || event.button !== 0 || !active()) return;
    event.preventDefault();
    begin(event, false);
  });
  canvas.addEventListener("pointermove", event => {
    if (stroke && !stroke.shelf && stroke.id === event.pointerId) move(event);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, event => {
      if (stroke && !stroke.shelf && stroke.id === event.pointerId) endStroke();
    });
  }
  window.addEventListener("dresslab:hair-tool-drag", ({ detail }) => {
    if (!active() || detail.tool !== tools[step].id) return;
    if (detail.phase === "start") begin(detail, true);
    else if (stroke?.shelf && stroke.id === detail.pointerId) {
      if (detail.phase === "move") move(detail);
      else endStroke();
    }
  });
  window.addEventListener("dresslab:hair-tool-key", ({ detail }) => {
    if (!active() || stroke || detail.tool !== tools[step].id) return;
    const [x, y] = locks[coverage.indexOf(Math.min(...coverage))];
    brush(x, y, 1);
    finishPass();
    save();
  });
  window.addEventListener("dresslab:facial-state", ({ detail }) => {
    if (!detail?.customerId || detail.customerId === customerId) return;
    endStroke();
    restore(detail.customerId);
    update();
  });
  for (const type of ["blur", "pagehide", "resize", "dresslab:room-change", "dresslab:care-tab-change"]) {
    window.addEventListener(type, endStroke);
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) endStroke(); });

  // Foam, water and the dryer are rendered in the same coordinates as the wig.
  function bubble(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#edfaffde";
    ctx.fill();
    ctx.strokeStyle = "#adcedde6";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * .69, 3.6, 4.8);
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  function sparkle(ctx, x, y, r) {
    ctx.fillStyle = "#fff6ca";
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    for (const [dx, dy] of [[.72, 0], [0, 1], [-.72, 0], [0, -1]]) {
      ctx.quadraticCurveTo(x, y, x + dx * r, y + dy * r);
    }
    ctx.fill();
  }
  function drawCare(ctx) {
    const time = reduced.matches ? 0 : performance.now() / 330;
    const guide = step === 0 && progress() > .45;
    for (let i = 0; i < locks.length; i++) {
      const [x, y] = locks[i], value = coverage[i], drift = Math.sin(time + i * 5);
      const variation = Math.sin(i * 7.8);
      const foam = step === 0 ? value : step === 1 ? 1 - value : 0;
      const water = step === 1 ? value : step === 2 ? 1 - value : 0;
      if (guide && value < .55) sparkle(ctx, x, y, 14 + 3 * drift);
      if (foam > .04) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(i * 2.4 + drift * .12);
        const r = Math.sqrt(foam) * (30 + 6 * variation);
        bubble(ctx, -23, 6, r * .73);
        bubble(ctx, 6, drift * 2, r);
        bubble(ctx, -12, -20 + drift * 3, r * .53);
        bubble(ctx, 21, -32 + drift * 4, r * .23);
        bubble(ctx, -31, -20 + drift * 2, r * .19);
        ctx.restore();
      }
      if (water > .04) {
        ctx.save();
        ctx.translate(x, y + drift * 4);
        const size = Math.sqrt(water) * (1 + .22 * variation);
        ctx.scale(size, size);
        ctx.rotate(variation * .16);
        ctx.beginPath();
        ctx.moveTo(0, -17);
        ctx.bezierCurveTo(-4, -7, -18, 5, -8, 13);
        ctx.bezierCurveTo(6, 23, 20, 9, 6, -6);
        ctx.closePath();
        ctx.fillStyle = "#98e1ffe6";
        ctx.fill();
        ctx.strokeStyle = "#e4f9ff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-3, 6, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = "white";
        ctx.fill();
        ctx.restore();
      }
    }
    if (!stroke?.point || step === 0) return;
    const { x, y } = stroke.point;
    ctx.lineCap = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = step === 1 ? "#aaddffdb" : "#ffe9b6e6";
    for (let i = -1; i <= 1; i++) {
      const d = 6 * Math.sin(time * 4 + i);
      ctx.beginPath();
      if (step === 1) {
        ctx.moveTo(x + 9 * i, y - 20 + d);
        ctx.lineTo(x + 20 * i - 10, y + 27 + d);
      } else {
        ctx.moveTo(x + 8, y + 9 * i);
        ctx.quadraticCurveTo(x - 31, y + 19 * i + d, x - 60 + d, y + 16 * i);
      }
      ctx.stroke();
    }
  }

  function draw(ctx) {
    if (rig.facialCare?.active) return; // Leave the forehead clear for cleansing.
    const item = styling() ? styles.find(s => s.id === style) : starter;
    const image = art.get(item.id);
    if (!image) return;
    const scale = (shape?.head || 100) / 100;
    const { x, jawY } = shape?.headNeckAnchors || { x: 329, jawY: 926 };
    const shift = shape?.neckOffsetY() || 0;
    ctx.translate(x, jawY + shift);
    ctx.scale(scale, scale);
    ctx.translate(-x, -jawY);
    ctx.drawImage(image, 329 - image.width / 2, item.y);
    if (!inSalon()) return;
    // Keep all styles in view even after changing head size and neck length.
    const zoom = 1.83 / scale;
    const top = 530 - zoom * (jawY + shift + (389 - jawY) * scale);
    const camera = "translate(" + (canvas.width / 2 - x * zoom) * 100 / canvas.width +
      "%, " + top * 100 / canvas.height + "%) scale(" + zoom + ")";
    if (canvas.style.getPropertyValue("--hair-camera") !== camera) {
      canvas.style.setProperty("--hair-camera", camera);
    }
    if (styling()) {
      const left = (shineUntil - performance.now()) / 650;
      if (left > 0) {
        ctx.globalAlpha = Math.sin(left * Math.PI);
        for (const [sx, sy] of [[185,591], [482,534], [534,745], [106,692]]) {
          sparkle(ctx, sx, sy + 48 * left, 22);
        }
        repaint();
      }
      return;
    }
    // Wet gloss stays inside the sprite alpha and fades as the hair dries.
    if (step > 0 && wetHair) {
      ctx.globalAlpha = step === 1 ? progress() : 1 - progress();
      ctx.drawImage(wetHair, mask.x, starter.y);
      ctx.globalAlpha = 1;
    }
    inverse = ctx.getTransform().inverse();
    drawCare(ctx);
  }

  function bind(renderer, bodyShape) {
    rig = renderer;
    shape = bodyShape;
    rig.hair = { draw };
    for (const item of [starter, ...styles]) {
      const img = new Image();
      img.onload = () => {
        art.set(item.id, img);
        if (item === starter) {
          const surface = document.createElement("canvas");
          surface.width = img.width; surface.height = img.height;
          const ctx = surface.getContext("2d");
          ctx.drawImage(img, 0, 0);
          mask = { x: 329 - img.width / 2, width: img.width, height: img.height,
            data: ctx.getImageData(0, 0, img.width, img.height).data };
          ctx.globalCompositeOperation = "source-atop";
          ctx.fillStyle = "#22264558";
          ctx.fillRect(0, 0, img.width, img.height);
          wetHair = surface;
        }
        update();
      };
      img.onerror = () => { error = true; update(); };
      img.src = item.image;
    }
  }
  window.DressLabHairCare = { bind, getState, selectStyle, tools, styles };
})();
