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
    ["dryer", "드라이어", "젖은 머리카락을 골고루 말려 줘"]
  ].map(([id, label, hint]) => ({ id, label, hint, image: asset(id) }));
  const brushTool = { id: "brush", label: "헤어 브러시", image: asset("brush") };
  const colors = [
    ["흑단", "#353044"], ["코코아", "#815044"], ["샴페인", "#edcb93"],
    ["코랄", "#df7858"], ["로즈", "#ef98ad"], ["라벤더", "#ac93da"], ["민트", "#62bcb3"]
  ];
  // Each transparent overlay is centered on x=329. Offsets include hair volume.
  const starter = { id: "bedhead", y: 389, image: asset("bedhead") };
  const lather = { id: "foam", y: 379, image: asset("foam") };
  const soaked = { id: "wet", y: 430, image: asset("wet") };
  const styles = [
    ["bob", "별핀 단발", 439], ["buns", "트윈 번", 405],
    ["hime", "히메컷", 438], ["waves", "허니 웨이브", 427],
    ["braids", "땋은 양갈래", 437],
    ["pixie","실버 픽시",403],
    ["twin-flip","리본 트윈",429],
    ["daisy","꽃 땋은 머리",398],
    ["drills","로즈 롤",431],
    ["pearl-bun","진주 번",321],
    ["rose-long","로즈 롱",434],
    ["curly","구름 단발",427],
    ["jelly","젤리피시",433],
    ["wolf","울프컷",421],
    ["bubble","버블 양갈래",429]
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

  let rig, shape, inverse, stroke, frame;
  let shineUntil = 0;
  let step, coverage, style, color, brushPasses, customerId, error = false;
  const finished = () => step === tools.length;
  const brushing = () => finished() && brushPasses < 2;
  const styling = () => finished() && !brushing();
  const currentTool = () => brushing() ? brushTool : tools[step];
  const inSalon = () => window.DressLabRooms?.current === "care" &&
    window.DressLabCareRoom?.currentTab === "hair";
  const progress = () => coverage.reduce((a, b) => a + b, 0) / locks.length;
  const validColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  function initialHair() {
    const arrival = rig?.arrival;
    return arrival && (arrival.preview || (arrival.id === customerId && step === 0 && !progress()))
      ? arrival : null;
  }
  function currentHair() {
    const arrival = initialHair();
    if (arrival) {
      return art.get(arrival.hair)?.item || styles.find(s => s.id === arrival.hair) || starter;
    }
    if (finished()) return styles.find(s => s.id === style);
    if (step === 2) return soaked;
    return step === 1 || progress() >= .55 ? lather : starter;
  }
  const active = () => Boolean(rig && inverse && inSalon() && !styling() && art.has(currentHair().id));
  function getState() {
    return { customerId, phase: styling() ? "style" : brushing() ? "brush" : "care",
      step, style, color: initialHair() ? initialHair().hairColor ?? null : color, appearance: currentHair().id,
      selectedTool: styling() ? style : currentTool().id,
      overallProgress: brushing() ? brushPasses / 2 : (step + progress()) / tools.length,
      hint: error ? "헤어 이미지를 불러오지 못했어. 새로고침해 줘." :
        brushing() ? (brushPasses ? "한 번 더 아래로 빗어 줘" : "머리를 위에서 아래로 두 번 빗어 줘") :
        styling() ? "헤어스타일과 색을 골라 줘" : currentTool().hint };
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
      localStorage.setItem(storageKey(customerId), JSON.stringify({ step, coverage, style, color, brushPasses }));
    } catch (_) { /* Keep playing when storage is unavailable. */ }
  }
  function restore(id) {
    shineUntil = 0;
    customerId = id;
    step = 0;
    coverage = locks.map(() => 0);
    style = null;
    color = null;
    brushPasses = 0;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(id)));
      if (!Number.isInteger(saved?.step) || saved.step < 0 || saved.step > tools.length) return;
      if (saved.step === tools.length) {
        if (!styles.some(s => s.id === saved.style)) return;
        style = saved.style;
        color = validColor(saved.color) ? saved.color.toLowerCase() : null;
        // Loading a finished customer counts as a visit. Keep a half-done brush.
        brushPasses = saved.brushPasses === 1 ? 1 : 0;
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
  function setColor(value) {
    if (!inSalon() || !styling() || (value !== null && !validColor(value))) return false;
    color = value === null ? null : value.toLowerCase();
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
      if (finished()) {
        brushPasses = 2;
        style = styles[0].id;
        shine();
      }
      if (stroke) return endStroke();
    }
    update();
  }
  function completeBrush() {
    brushPasses++;
    shine();
    if (styling() && stroke) return endStroke();
    save();
    update();
  }
  function onHair(item, x, y) {
    const sprite = art.get(item.id);
    if (!sprite) return false;
    const ix = Math.floor(x - sprite.x), iy = Math.floor(y - item.y);
    return ix >= 0 && iy >= 0 && ix < sprite.img.width && iy < sprite.img.height &&
      sprite.pixels.data[(iy * sprite.img.width + ix) * 4 + 3] >= 48;
  }
  function treat(x, y, amount) {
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
    const item = currentHair();
    if (previous) {
      const dx = point.x - previous.x, dy = point.y - previous.y;
      const distance = Math.hypot(dx, dy);
      const count = Math.ceil(distance / 12);
      for (let i = 1; i <= count; i++) {
        const x = previous.x + dx * i / count, y = previous.y + dy * i / count;
        if (brushing()) {
          // A second pass needs a new stroke or a deliberate upward return.
          if (dy < 0) {
            stroke.rise -= dy / count;
            if (stroke.rise >= 52) stroke.combed = 0;
          } else if (dy > 0 && onHair(item, x, y) && stroke.combed < 85) {
            stroke.rise = 0;
            stroke.combed += dy / count;
            if (stroke.combed >= 85) {
              completeBrush();
              if (!stroke) return;
            }
          }
        } else if (onHair(item, x, y) || (step === 1 && onHair(soaked, x, y))) {
          treat(x, y, distance / count / 108);
        }
      }
    } else if (!brushing() && onHair(item, point.x, point.y)) {
      treat(point.x, point.y, .5);
    }
    stroke.point = point;
    if (brushing()) repaint();
    else finishPass();
  }
  function begin(event, shelf) {
    if (!active() || stroke) return;
    stroke = { id: event.pointerId, shelf, point: null, combed: 0, rise: 0 };
    cursor.src = currentTool().image;
    cursor.dataset.tool = currentTool().id;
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
    if (!active() || detail.tool !== currentTool().id) return;
    if (detail.phase === "start") begin(detail, true);
    else if (stroke?.shelf && stroke.id === detail.pointerId) {
      if (detail.phase === "move") move(detail);
      else endStroke();
    }
  });
  window.addEventListener("dresslab:hair-tool-key", ({ detail }) => {
    if (!active() || stroke || detail.tool !== currentTool().id) return;
    if (brushing()) return completeBrush();
    const [x, y] = locks[coverage.indexOf(Math.min(...coverage))];
    treat(x, y, 1);
    finishPass();
    save();
  });
  window.addEventListener("dresslab:visit-end", ({ detail }) => {
    if (detail.id !== customerId && detail.id.startsWith("guest-")) {
      try { localStorage.removeItem(storageKey(detail.id)); } catch (_) {}
    }
  });
  window.addEventListener("dresslab:facial-state", ({ detail }) => {
    if (!detail?.customerId || detail.customerId === customerId) return;
    endStroke();
    restore(detail.customerId);
    update();
  });
  for (const type of ["dresslab:room-change", "dresslab:care-tab-change"]) {
    window.addEventListener(type, () => {
      endStroke();
      if (!inSalon() && styling()) {
        brushPasses = 0;
        save();
        update();
      }
    });
  }
  for (const type of ["blur", "pagehide", "resize"]) {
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
    const guide = step !== 2 && progress() > .38;
    const suds = currentHair() === starter;
    for (let i = 0; i < locks.length; i++) {
      const [x, y] = locks[i], value = coverage[i], drift = Math.sin(time + i * 5);
      const variation = Math.sin(i * 7.8);
      if (guide && value < .55) sparkle(ctx, x, y, 14 + 3 * drift);
      if (step === 2 && value > .5) sparkle(ctx, x, y, 9 + 2 * drift);
      if (suds && value > .04) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(i * 2.4 + drift * .12);
        const r = Math.sqrt(value) * (30 + 6 * variation);
        bubble(ctx, -23, 6, r * .73);
        bubble(ctx, 6, drift * 2, r);
        bubble(ctx, -12, -20 + drift * 3, r * .53);
        bubble(ctx, 21, -32 + drift * 4, r * .23);
        bubble(ctx, -31, -20 + drift * 2, r * .19);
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

  function surface(width, height) {
    const layer = document.createElement("canvas");
    layer.width = width;
    layer.height = height;
    return layer.getContext("2d");
  }

  // The rinse mask reveals the flatter, wet silhouette under the shower.
  // Use complementary masks because the two hairstyles have different edges.
  let rinse, reveal, lastRinse;
  function drawRinse(ctx) {
    const key = coverage.join();
    const foam = art.get(lather.id), wet = art.get(soaked.id);
    if (key !== lastRinse) {
      lastRinse = key;
      rinse ||= surface(658, 610);
      reveal ||= surface(658, 610);
      rinse.globalCompositeOperation = "source-over";
      rinse.clearRect(0, 0, 658, 610);
      locks.forEach(([x, ly], i) => {
        if (!coverage[i]) return;
        const y = ly - lather.y;
        // Extend the outer locks all the way to the crown and the loose ends.
        const edge = ly < 530 || ly > 825;
        const gradient = rinse.createRadialGradient(x, y, edge ? 111 : 52, x, y, edge ? 156 : 132);
        gradient.addColorStop(0, "#fff");
        gradient.addColorStop(1, "#ffffff00");
        rinse.fillStyle = gradient;
        rinse.globalAlpha = coverage[i];
        rinse.fillRect(x - 156, y - 156, 312, 312);
      });
      rinse.globalAlpha = 1;
      reveal.globalCompositeOperation = "copy";
      reveal.drawImage(rinse.canvas, 0, 0);
      reveal.globalCompositeOperation = "source-in";
      reveal.drawImage(wet.img, wet.x, soaked.y - lather.y);
      rinse.globalCompositeOperation = "source-out";
      rinse.drawImage(foam.img, foam.x, 0);
      rinse.globalCompositeOperation = "lighter";
      rinse.drawImage(reveal.canvas, 0, 0);
    }
    ctx.drawImage(rinse.canvas, 0, lather.y);
  }

  // Source luminance at the outline, midtone and glossy highlights. Normalize
  // these separately so black hair can go blonde and blonde can go black.
  const tones = {
    bob: [24, 71, 208], buns: [36, 149, 246], hime: [26, 70, 193],
    waves: [62, 168, 247], braids: [43, 147, 241],
    "pixie": [77,167,247],
    "twin-flip": [50,111,223],
    "daisy": [32,81,249],
    "drills": [37,158,231],
    "pearl-bun": [45,85,230],
    "rose-long": [21,52,195],
    "curly": [99,185,250],
    "jelly": [92,172,244],
    "wolf": [49,93,202],
    "bubble": [62,123,228]
  };
  // Pin and ribbon outlines in each WebP's own pixel coordinates.
  const accessories = {
    "twin-flip": "M85 79Q92 23 131 34Q159 36 165 87L151 110L159 202L127 199L100 308L89 279L70 284L106 191L86 183Q95 143 140 95L128 84Z " +
      "M553 79Q546 23 507 34Q479 36 473 87L487 110L479 202L511 199L538 308L549 279L568 284L532 191L552 183Q543 143 498 95L510 84Z",
    daisy: "M26 209a24 24 0 1 0 48 0a24 24 0 1 0 -48 0Z M108 95a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z " +
      "M240 49a27 27 0 1 0 54 0a27 27 0 1 0 -54 0Z M404 121a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z M481 242a24 24 0 1 0 48 0a24 24 0 1 0 -48 0Z",
    drills: "M50 114Q74 91 111 97Q95 64 136 4Q171 23 186 52L141 88L118 108L126 232L98 214L62 224L80 167Z " +
      "M596 114Q572 91 535 97Q551 64 510 4Q475 23 460 52L505 88L528 108L520 232L548 214L584 224L566 167Z",
    "pearl-bun": "M158 120Q262 54 375 119L366 131Q262 80 167 132Z",
    "rose-long": "M69 276Q65 237 102 212Q131 196 143 230Q149 263 118 281L139 302L123 319L105 301L106 352L93 343L86 358L83 321L61 366L53 348L43 351L52 301Z " +
      "M506 276Q510 237 473 212Q444 196 432 230Q426 263 457 281L436 302L452 319L470 301L469 352L482 343L489 358L492 321L514 366L522 348L532 351L523 301Z",
    bubble: "M74 378L84 392L98 393L89 407L91 423L74 416L57 423L60 406L50 393L68 392Z " +
      "M473 378L483 392L497 393L488 407L490 423L473 416L456 423L459 406L449 393L467 392Z",
    bob: "M442 168L455 183L471 181L464 199L470 217L454 214L440 227L437 206L421 197L438 188Z " +
      "M466 218L473 228L483 229L478 240L480 255L469 251L459 259L458 245L450 235L461 231Z",
    buns: "M23 234Q37 209 58 187Q48 174 44 155Q59 132 87 130L103 119Q130 86 163 88Q175 88 169 128Q163 142 105 144Q97 181 95 226L71 239L83 174Q52 221 39 260Z " +
      "M538 234Q525 209 504 187Q515 174 518 155Q502 132 476 130L460 119Q433 86 402 88Q391 88 396 128Q402 142 459 144Q467 181 468 226L491 239L479 174Q510 221 523 260Z",
    braids: "M6 543Q22 534 48 552L63 552Q81 537 106 550L95 593L75 587Q90 603 97 629L77 648Q70 609 58 578H49Q31 613 24 648L7 628Q15 604 30 587L6 591Z " +
      "M555 543Q539 534 515 552L499 552Q478 537 456 551L467 593L486 587Q472 603 466 630L486 648Q491 609 505 578H514Q531 613 538 648L554 627Q547 604 531 587L554 591Z"
  };
  function tinted(sprite, color) {
    const { item, img, pixels } = sprite;
    if (!tones[item.id]) return img;
    if (sprite.color === color) return sprite.paint.canvas;
    const [dark, mid, high] = tones[item.id];
    const paint = sprite.paint ||= surface(img.width, img.height);
    const result = paint.createImageData(img.width, img.height);
    // Reserve some tonal range for highlights and outlines even at white/black.
    const rgb = [1, 3, 5].map(i => Math.max(14, Math.min(238, parseInt(color.slice(i, i + 2), 16))));
    const table = new Uint8ClampedArray(256 * 3);
    for (let l = 0; l < 256; l++) {
      const shade = clamp((l - dark) / (mid - dark));
      const gloss = clamp((l - mid) / (high - mid));
      rgb.forEach((channel, i) => {
        const shadow = 10 + channel * .22;
        table[l * 3 + i] = shadow + (channel - shadow) * shade +
          (255 - channel) * (.35 * gloss + .52 * gloss * gloss);
      });
    }
    const src = pixels.data, dst = result.data;
    for (let i = 0; i < src.length; i += 4) {
      if (!src[i+3]) continue;
      const k = 3 * Math.round(.25 * src[i] + .6 * src[i+1] + .15 * src[i+2]);
      dst[i] = table[k];
      dst[i+1] = table[k+1];
      dst[i+2] = table[k+2];
      dst[i+3] = src[i+3];
    }
    paint.putImageData(result, 0, 0);
    if (accessories[item.id]) {
      paint.save();
      paint.clip(new Path2D(accessories[item.id]));
      paint.globalCompositeOperation = "copy";
      paint.drawImage(img, 0, 0);
      paint.restore();
    }
    sprite.color = color;
    return paint.canvas;
  }

  // Sweep the fringe behind the seam just above the care area (y=583)
  // without modifying the hairstyle, dye cache, foam or saved wash coverage.
  function bandArc(ctx) {
    ctx.moveTo(113, 724);
    ctx.ellipse(329, 724, 216, 163, 0, Math.PI, 2 * Math.PI);
  }
  function headband(ctx) {
    ctx.save();
    ctx.beginPath();
    bandArc(ctx);
    ctx.lineCap = "round";
    const cloth = ctx.createLinearGradient(0, 538, 0, 745);
    cloth.addColorStop(0, "#ffeddd");
    cloth.addColorStop(.35, "#ffd3c8");
    cloth.addColorStop(1, "#da8892");
    for (const [width, color] of [[48, "#874851"], [42, cloth], [29, "#fff6e6"], [24, "#f6a6a3"]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    ctx.setLineDash([5, 8]);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#fff3db";
    ctx.stroke();
    ctx.setLineDash([]);
    // Offset flower stitched to the band.
    ctx.translate(179, 606);
    ctx.strokeStyle = "#a45f56";
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.ellipse(0, -23, 12, 22, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#fffbeb";
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#ffc05a";
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-4, -6, 6, 4, -.5, 0, Math.PI * 2);
    ctx.fillStyle = "#fff5bf";
    ctx.fill();
    ctx.restore();
  }

  function draw(ctx) {
    const item = currentHair();
    const sprite = art.get(item.id) || art.get(starter.id);
    if (!sprite) return;
    const scale = (shape?.head || 100) / 100;
    const { x, jawY } = shape?.headNeckAnchors || { x: 329, jawY: 926 };
    const shift = shape?.neckOffsetY() || 0;
    ctx.translate(x, jawY + shift);
    ctx.scale(scale, scale);
    ctx.translate(-x, -jawY);
    const cleansing = rig.facialCare?.active;
    if (cleansing) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-500, 0, 1800, 2000);
      bandArc(ctx);
      ctx.bezierCurveTo(524, 989, 134, 989, 113, 724);
      ctx.clip("evenodd");
    }
    const arrival = initialHair();
    if (!arrival && step === 1 && progress() && art.has(soaked.id) && art.has(lather.id)) {
      drawRinse(ctx);
    } else {
      const dye = arrival ? arrival.hairColor : color;
      ctx.drawImage(validColor(dye) ? tinted(sprite, dye) : sprite.img, sprite.x, sprite.item.y);
    }
    if (cleansing) {
      ctx.restore();
      headband(ctx);
    }
    if (!inSalon()) return;
    // Keep all styles in view even after changing head size and neck length.
    const zoom = 1.83 / scale;
    const crown = Math.min(389, item.y + 38);
    const top = 530 - zoom * (jawY + shift + (crown - jawY) * scale);
    const camera = "translate(" + (canvas.width / 2 - x * zoom) * 100 / canvas.width +
      "%, " + top * 100 / canvas.height + "%) scale(" + zoom + ")";
    if (canvas.style.getPropertyValue("--hair-camera") !== camera) {
      canvas.style.setProperty("--hair-camera", camera);
    }
    inverse = ctx.getTransform().inverse();
    if (finished()) {
      if (brushing() && stroke?.point && stroke.combed > 0) {
        const {x, y} = stroke.point;
        sparkle(ctx, x - 18, y - 38, 14);
        sparkle(ctx, x + 15, y - 58, 10);
      }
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
    drawCare(ctx);
  }

  function bind(renderer, bodyShape) {
    rig = renderer;
    shape = bodyShape;
    rig.hair = { draw };
    const loading = [starter, lather, soaked, ...styles].map(item => new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const ctx = surface(img.width, img.height);
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, img.width, img.height);
        art.set(item.id, { item, img, x: 329 - img.width / 2, pixels });
        update();
        resolve(item.id);
      };
      img.onerror = () => { error = true; update(); resolve(null); };
      img.src = item.image;
    }));
    window.DressLabHairCare.ready = Promise.all(loading);
  }
  window.DressLabHairCare = { bind, getState, selectStyle, setColor, tools, styles, brushTool, colors };
})();
