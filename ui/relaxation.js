/* A first spa visit has three independent treatments. Only their coverage
 * belongs to the customer. Touches, expressions and scent last one visit. */
(() => {
  "use strict";
  const canvas = document.getElementById("character");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const tool = (id, label, hint, file = id) => ({
    id, label, hint, image: "./assets/care/relaxation/" + file + ".webp"
  });
  const towel = tool("spa-towel", "따뜻한 타월", "양 볼에 잠시 대기", "towel");
  const oil = tool("oil", "마사지 오일", "양 볼을 둥글게 문지르기");
  const stones = tool("stones", "온열 스톤", "양쪽 관자놀이에 잠시 대기");
  const candle = tool("candle", "아로마 캔들", "향기 켜기 또는 끄기");
  const first = [towel, oil, stones], free = [candle, oil, towel];
  const art = new Map(), sessions = new Map();
  const points = id => id === "stones" ? [[171, 740], [487, 740]] : [[216, 856], [442, 856]];
  const key = id => "dresslab-v2:relaxation:v1:" + encodeURIComponent(id);
  const inside = () => window.DressLabRooms?.current === "care" &&
    window.DressLabCareRoom?.currentTab === "relaxation";
  let rig, shape, customerId, work, phase, selected, stroke, effect, frame, aroma = false;
  const done = id => work[id].every(n => n >= 1);
  const nextTool = () => first.find(t => !done(t.id))?.id;
  const tools = () => phase === "free" ? free : first;
  const active = () => Boolean(rig && inside() && !document.hidden);
  const resting = () => active() && Boolean(aroma || effect || !nextTool());
  function getState() {
    return {
      customerId, phase, tools: tools(), selectedTool: selected, aroma, volume,
      complete: !nextTool(), completedTools: first.filter(t => done(t.id)).map(t => t.id),
      overallProgress: first.reduce((n, t) => n + work[t.id][0] + work[t.id][1], 0) / 6,
      reaction: effect?.message || (aroma ? "라벤더 향이 은은해…" : "")
    };
  }
  function publish() {
    window.dispatchEvent(new CustomEvent("dresslab:relaxation-state", { detail: getState() }));
    repaint();
  }
  function save() {
    if (phase !== "initial") return;
    sessions.set(customerId, work);
    try { localStorage.setItem(key(customerId), JSON.stringify(work)); } catch (_) { /* session only */ }
  }
  function restore(id) {
    customerId = id;
    let data = sessions.get(id);
    if (!data) {
      try { data = JSON.parse(localStorage.getItem(key(id))); } catch (_) { /* new visit */ }
    }
    work = Object.fromEntries(first.map(t => {
      const sides = data?.[t.id];
      return [t.id, Array.isArray(sides) && sides.length === 2 &&
        sides.every(n => Number.isFinite(n) && n >= 0 && n <= 1) ? sides : [0, 0]];
    }));
    phase = nextTool() ? "initial" : "free";
    selected = nextTool() || null;
  }
  restore(window.DressLabFacialCare?.customerId || "temporary-customer");

  // One short audio sprite. Decode only on opt-in, keep silent play available.
  const cues = { "spa-towel": [4.94, 1.4], oil: [0, 1.3], stones: [2, 1], candle: [7.2, 1.7] };
  let volume = 0, audio, buffer, source, loading;
  function quiet() {
    if (source) source.stop();
    source = null;
  }
  function sound(id) {
    if (!volume || !buffer || !active()) return;
    quiet();
    const gain = audio.createGain();
    gain.gain.value = volume === 1 ? .32 : .9;
    source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(gain).connect(audio.destination);
    source.start(0, ...cues[id]);
  }
  async function changeVolume() {
    volume = (volume + 1) % 3;
    quiet();
    publish();
    if (!volume) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      await audio.resume();
      loading ||= fetch("./assets/care/relaxation/spa.mp3")
        .then(response => response.arrayBuffer()).then(bytes => audio.decodeAudioData(bytes));
      buffer = await loading;
      sound("oil");
    } catch (_) {
      loading = null;
      volume = 0;
      publish();
    }
  }

  function select(id) {
    if (!inside() || !tools().some(t => t.id === id)) return false;
    if (stroke) stop(true);
    effect = null;
    if (id === candle.id) {
      aroma = !aroma;
      selected = aroma ? id : null;
      if (aroma) sound(id);
    } else {
      selected = id;
    }
    publish();
    return true;
  }
  function contact(point, id) {
    if (!point) return -1;
    const i = point.x < 329 ? 0 : 1;
    const [x, y] = points(id)[i];
    return Math.hypot(point.x - x, point.y - y) < 100 ? i : -1;
  }
  function apply(id, side, amount, point, now) {
    const initial = phase === "initial";
    const prev = work[id][side];
    if (initial && prev < 1) work[id][side] = Math.min(1, prev + amount);
    const finished = initial && prev < 1 && work[id][side] === 1;
    if (finished) save();
    const message = finished && !nextTool() ? "이제 몸이 한결 가벼워!" :
      id === oil.id ? "볼이 보들보들해졌어." :
      id === stones.id ? "눈이 사르르 감겨…" : "아, 따뜻하다…";
    effect = { id, side, point, message, until: now + (finished ? 1650 : 820), finished };
    if ((amount > 0 && initial && prev < 1) || !stroke?.touched) publish();
    if (stroke) stroke.touched = true;
  }
  function advance(id) {
    if (phase === "initial" && done(id)) selected = nextTool() || id;
  }
  function stop(cancelled = false) {
    if (!stroke) return;
    if (stroke.touched) {
      save();
      advance(stroke.tool);
    }
    stroke = null;
    if (cancelled) { effect = null; quiet(); }
    publish();
  }
  function move(event) {
    if (!stroke || stroke.id !== event.pointerId || !active()) return;
    const now = performance.now();
    const point = rig.facialCare.clientToFace(event.clientX, event.clientY);
    const { tool, point: last, side: previous } = stroke;
    const side = contact(point, tool);
    stroke.point = point;
    stroke.side = side;
    if (side !== previous) {
      stroke.time = now;
      if (side >= 0) sound(tool);
    }
    if (side >= 0) {
      // Only real travel on a cheek counts for oil. A jump across the face
      // cannot paint the second side or earn credit for crossing empty space.
      const distance = side === previous && last ? Math.hypot(point.x - last.x, point.y - last.y) : 0;
      const amount = tool === oil.id ? Math.min(80, distance) / 215 : 0;
      if (side !== previous || amount > 0) apply(tool, side, amount, point, now);
    }
    repaint();
  }
  function begin(event, shelf) {
    if (!active() || stroke || !selected || selected === candle.id) return;
    stroke = { id: event.pointerId, shelf, tool: selected, side: -1, time: performance.now() };
    if (!shelf) {
      try { canvas.setPointerCapture(event.pointerId); } catch (_) { /* capture already lost */ }
    }
    move(event);
  }
  function repaint() {
    if (rig && !frame) frame = requestAnimationFrame(tick);
  }
  function tick() {
    frame = 0;
    const now = performance.now();
    if (active()) {
      if (stroke && stroke.side >= 0 && stroke.tool !== oil.id) {
        const { tool, side, time, point } = stroke;
        const delta = Math.min(100, now - time);
        stroke.time = now;
        if (phase === "free" || work[tool][side] < 1) {
          apply(tool, side, delta / (tool === stones.id ? 1100 : 850), point, now);
        }
      }
      if (effect && now >= effect.until && !(stroke && stroke.side >= 0)) {
        effect = null;
        publish();
      }
      if (stroke || effect || (aroma && !reduced.matches && !window.dressLabMotion?.enabled)) repaint();
    }
    // The normal idle animation already redraws the character at 30 fps.
    if (!window.dressLabMotion?.enabled) rig.render();
  }
  canvas.addEventListener("pointerdown", event => {
    if (event.isPrimary === false || event.button !== 0 || !active()) return;
    event.preventDefault();
    begin(event, false);
  });
  canvas.addEventListener("pointermove", event => { if (!stroke?.shelf) move(event); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, event => {
      if (stroke && !stroke.shelf && event.pointerId === stroke.id) stop(type !== "pointerup");
    });
  }
  window.addEventListener("dresslab:relaxation-tool-drag", ({ detail }) => {
    if (detail.phase === "start" && detail.tool === selected) begin(detail, true);
    else if (stroke?.shelf && stroke.id === detail.pointerId) {
      if (detail.phase === "move") move(detail);
      else stop(detail.phase !== "end");
    }
  });
  window.addEventListener("dresslab:relaxation-tool-key", ({ detail: { tool } }) => {
    if (!active() || stroke || selected !== tool || tool === candle.id) return;
    const side = work[tool][0] <= work[tool][1] ? 0 : 1;
    const [x, y] = points(tool)[side];
    sound(tool);
    apply(tool, side, 1, { x, y }, performance.now());
    advance(tool);
    publish();
  });
  function leave() {
    stop(true);
    aroma = false;
    effect = null;
    quiet();
    if (!nextTool()) { phase = "free"; selected = null; }
  }
  window.addEventListener("dresslab:visit-end", ({ detail }) => {
    if (detail.id !== customerId && detail.id.startsWith("guest-")) {
      sessions.delete(detail.id);
      try { localStorage.removeItem(key(detail.id)); } catch (_) {}
    }
  });
  window.addEventListener("dresslab:facial-state", ({ detail }) => {
    if (!detail?.customerId || detail.customerId === customerId) return;
    leave();
    restore(detail.customerId);
    publish();
  });
  for (const event of ["dresslab:care-tab-change", "dresslab:room-change"]) {
    window.addEventListener(event, () => {
      if (!inside()) leave();
      publish();
    });
  }
  for (const event of ["resize", "blur", "pagehide"]) {
    window.addEventListener(event, () => { stop(true); quiet(); });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { stop(true); quiet(); }
    if (inside()) repaint();
  });

  // Everything below is rendered in the original head coordinate space.
  const tau = Math.PI * 2;
  function glow(ctx, x, y, radius, tint) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, tint + "99");
    light.addColorStop(1, tint + "00");
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  function steam(ctx, x, y, t) {
    for (let i = -1; i <= 1; i++) {
      ctx.save();
      ctx.translate(x + i * 25, y - (t * 32 + (i + 1) * 13) % 45);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(21, -26, -23, -31, 1, -57);
      for (const [width, color] of [[10, "#e6b7b13b"], [5, "#fff8efbc"]]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  function glints(ctx, x, y, t) {
    ctx.fillStyle = "#fffbea";
    ctx.strokeStyle = "#df9855";
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const a = tau * i / 4 + .45;
      const r = 7 + 3 * Math.sin(t * 5 + i * 2);
      ctx.save();
      ctx.translate(x + 55 * Math.cos(a), y + 46 * Math.sin(a) - 8);
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.4);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.quadraticCurveTo(0, 0, 0, r * 1.4);
      ctx.quadraticCurveTo(0, 0, -r, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r * 1.4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  function target(ctx, x, y, amount, rub) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, tau);
    ctx.fillStyle = "#fff2d349";
    ctx.fill();
    ctx.strokeStyle = "#fffaf0";
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 38, -Math.PI / 2, tau * (amount || 1) - Math.PI / 2);
    ctx.strokeStyle = amount ? "#4c9781" : "#ba7061";
    ctx.lineWidth = amount ? 5 : 2.5;
    if (!amount) ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#9c524af2";
    if (rub) {
      ctx.arc(0, 0, 16, .8, 6.2);
      ctx.lineTo(5, -6);
      ctx.moveTo(16, -1);
      ctx.lineTo(20, -12);
    } else {
      ctx.arc(0, 0, 9, 0, tau);
    }
    ctx.stroke();
    ctx.restore();
  }
  function prop(ctx, id, x, y, width, angle = 0) {
    const image = art.get(id);
    if (!image) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const h = image.height / image.width * width;
    ctx.drawImage(image, -width / 2, -h / 2, width, h);
    ctx.restore();
  }
  function draw(ctx) {
    const scale = (shape?.head || 100) / 100;
    const { x, jawY } = shape?.headNeckAnchors || { x: 329, jawY: 926 };
    const jaw = jawY + (shape?.neckOffsetY() || 0);
    ctx.translate(x, jaw);
    ctx.scale(scale, scale);
    ctx.translate(-x, -jawY);
    ctx.lineCap = "round";
    const t = reduced.matches ? 0 : performance.now() / 1000;
    if (aroma) {
      glow(ctx, 95, 966, 125 + Math.sin(t * 2) * 15, "#ffda92");
      prop(ctx, candle.id, 95, 998, 112);
      steam(ctx, 95, 939, t);
      glints(ctx, 558, 644, t);
    }
    if (effect) {
      const { id, point: p, finished } = effect;
      glow(ctx, p.x, p.y, 78, id === oil.id ? "#ffc760" : "#ffad87");
      if (id !== oil.id) steam(ctx, p.x, p.y - 26, t);
      if (finished || id === oil.id) glints(ctx, p.x, p.y, t);
    }
    const point = stroke?.point || effect?.point;
    const id = stroke?.tool || effect?.id;
    if (point && id) {
      const sign = point.x < 329 ? -1 : 1;
      if (id === oil.id) prop(ctx, id, point.x + sign * 52, point.y - 58, 86, sign * .4);
      else prop(ctx, id, point.x + sign * 32, point.y - 21, 108, sign * .17);
    }
    if (selected && selected !== candle.id && (phase === "initial" || !stroke)) {
      points(selected).forEach(([px, py], side) => {
        if (phase === "initial" && work[selected][side] === 1) return;
        target(ctx, px, py, phase === "free" ? 0 : work[selected][side], selected === oil.id);
      });
    }
    if (phase === "initial" && !nextTool()) {
      glints(ctx, 114, 650, t);
      glints(ctx, 544, 650, t);
    }
  }
  function bind(renderer, bodyShape) {
    rig = renderer;
    shape = bodyShape;
    rig.relaxation = { draw, get active() { return active(); }, get resting() { return resting(); } };
    for (const item of [...first, candle]) {
      const img = new Image();
      img.onload = () => { art.set(item.id, img); if (active()) repaint(); };
      img.src = item.image;
    }
    publish();
  }
  window.DressLabRelaxation = { bind, getState, select, changeVolume };
})();
