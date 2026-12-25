/* Dress Lab V2 – shapes are local to the mouth or to one eye, in head pixels.
 * The same paths draw the character and the two sets of selector icons. */
(() => {
  "use strict";

  const mouths = [
    ["smile", "미소"], ["flat", "일자"], ["cat", "고양이"],
    ["laugh", "활짝"], ["grin", "이 보이기"], ["round", "동그랗게"],
    ["pout", "삐죽"], ["frown", "시무룩"], ["worry", "울먹"]
  ].map(([id, label]) => ({ id, label }));

  const expressions = [
    { id: "natural", label: "기본", mouth: "smile", line: "안녕! 오늘은 어떤 옷을 입어 볼까?" },
    { id: "happy", label: "기쁨", mouth: "laugh", line: "우와, 이거 진짜 마음에 들어!", closed: "both", blush: 0.6 },
    { id: "wink", label: "윙크", mouth: "cat", line: "쉿, 우리 둘만의 비밀이야.", closed: "left", blush: 0.5 },
    { id: "shy", label: "수줍음", mouth: "smile", line: "정말… 나한테 잘 어울려?", opening: 0.88, blush: 1 },
    { id: "surprised", label: "놀람", mouth: "round", line: "어? 이게 전부 내 옷이라고?", opening: 1.06 },
    { id: "flustered", label: "당황", mouth: "worry", line: "어, 잠깐만! 뭔가 이상한데?" },
    { id: "sad", label: "슬픔", mouth: "frown", line: "아… 그 리본, 정말 좋아했는데.", opening: 0.87, tilt: -0.09 },
    { id: "sulky", label: "삐침", mouth: "pout", line: "흥, 나도 고르고 싶었단 말이야.", opening: 0.68, blush: 0.75 },
    { id: "angry", label: "화남", mouth: "frown", line: "누가 내 옷장을 이렇게 만든 거야!", opening: 0.81, tilt: 0.15, blush: 0.4 }
  ];
  const ink = "#793B4A";
  const lash = "#582F3A";
  const mix = (a, b, t) => a + (b - a) * t;
  function ease(ratio) {
    const t = Math.max(0, Math.min(1, ratio));
    return t * t * (3 - 2 * t);
  }
  function blend(from, to, t) {
    const pose = {};
    for (const key of Object.keys(to)) pose[key] = mix(from[key], to[key], t);
    return pose;
  }

  function oval(c, x, y, w, h, color) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }

  // Each side of the lip uses the same two cubic curves, including during
  // speech. Their control points can move without ever drawing a second lip.
  function lip(w, corner, outer, inner, middle, { wave = 0, pout = 0, shine = 1 } = {}) {
    return { w, corner, outer, inner, middle, wave, pout, shine, h: 0, teeth: 0 };
  }
  function openLip(w, h, curve, teeth) {
    return { ...lip(w, -h * curve, -h * 0.71, -h * 0.88, -h * 0.88,
      { shine: 0.32 }), h, teeth };
  }
  const lipShapes = {
    smile: lip(26, -6.5, -0.7, 1.7, 1.7),
    flat: lip(20, -1, -1.6, -1.5, -1.5),
    cat: lip(25, -4, 4, 6, -4, { shine: 0.5 }),
    laugh: openLip(31, 16, 0.92, 0.49),
    grin: openLip(32, 9, 0.85, 2),
    round: openLip(10, 13, 0, 0),
    pout: lip(16, -2, -0.5, 0.8, -3, { pout: 1, shine: 0 }),
    frown: lip(23, 6, -0.6, -5, -5, { shine: 0.72 }),
    worry: lip(24, 0, -3, 1, -2, { wave: 12, shine: 0.58 })
  };
  function speechLip([w, h, curve, teeth]) {
    const amount = ease(h / 4);
    return blend(lip(w, -1, -0.8, 0, 0, { shine: 0.6 }),
      openLip(w * 0.93, h * 0.9, curve, teeth), amount);
  }

  function drawMouth(c, shape, lipstick, opacity = 0) {
    const p = typeof shape === "string" ? lipShapes[shape] : shape;
    // Preserve the original neutral doll, down to its asymmetric corners.
    if (p === lipShapes.smile && !opacity) {
      c.save();
      c.beginPath();
      c.moveTo(-26, -6);
      c.bezierCurveTo(-11, 4, 8, 5, 26, -7);
      c.bezierCurveTo(18, 9, -16, 10, -26, -6);
      c.fillStyle = ink;
      c.fill();
      c.beginPath();
      c.moveTo(-10, 10);
      c.quadraticCurveTo(1, 12, 12, 8.5);
      c.quadraticCurveTo(1, 17, -10, 10);
      c.fillStyle = "#E19B9D";
      c.fill();
      c.beginPath();
      c.moveTo(-3, 10);
      c.lineTo(3, 9.7);
      c.lineCap = "round";
      c.lineWidth = 2.2;
      c.strokeStyle = "#FFFBF9";
      c.stroke();
      c.restore();
      return;
    }
    const { w, h, middle, inner, outer, corner, wave } = p;
    const open = ease(h / 8);
    const edge = w * mix(0.68, 0.94, open);
    const center = w * mix(0.36, 0.54, open);
    const bottom = middle + 3.75 + h * 1.8;
    const left = corner + wave * 0.2, right = corner - wave * 0.2;
    c.save();
    if (p.pout) {
      c.save();
      c.globalAlpha *= p.pout * (1 - opacity);
      c.beginPath();
      c.moveTo(-15, -2);
      c.quadraticCurveTo(-8, -10, 0, -5);
      c.quadraticCurveTo(8, -10, 15, -2);
      c.quadraticCurveTo(0, 19, -15, -2);
      c.fillStyle = "#DF858D";
      c.fill();
      oval(c, 1, 5, 4, 1.2, "#FFF2EA");
      c.restore();
    }
    const lowOuter = mix(outer + 4.2, h * 0.32, open);
    const lowInner = mix(inner + 3.9, bottom, open);
    if (opacity) {
      // Follow the same animated upper and lower contours as speech. Keep the
      // mouth cavity, tongue and teeth in front of the colour.
      const { shape, color } = lipstick;
      const thickness = [7, 11, 9][shape] * Math.min(1, w / 18);
      c.save();
      c.globalAlpha *= opacity;
      c.beginPath();
      c.moveTo(-w, left);
      c.bezierCurveTo(-edge, outer - wave - 2, -center, inner + wave - thickness * 1.6, 0, middle - thickness * .7);
      c.bezierCurveTo(center, inner - wave - thickness * 1.6, edge, outer + wave - 2, w, right);
      c.bezierCurveTo(edge, lowOuter + wave + 6, center, lowInner - wave + thickness, 0, bottom + thickness);
      c.bezierCurveTo(-center, lowInner + wave + thickness, -edge, lowOuter - wave + 6, -w, left);
      c.closePath();
      const tint = c.createLinearGradient(-w, 0, w, 0);
      tint.addColorStop(0, color + (shape === 0 ? "00" : "BA"));
      tint.addColorStop(.5, color);
      tint.addColorStop(1, color + (shape === 0 ? "00" : "BA"));
      c.fillStyle = tint;
      c.fill();
      c.clip();
      if (shape === 2) {
        oval(c, -w * .18, bottom + thickness * .44, w * .21, 1.65, "#FFFAEF");
        oval(c, w * .16, bottom + thickness * .41, 1.6, 1.4, "#FFFAEF");
        oval(c, w * .19, middle - thickness * .59, w * .12, 1, "#FFE7F4CE");
      }
      c.restore();
    }
    c.beginPath();
    c.moveTo(-w, left);
    c.bezierCurveTo(-edge, outer - wave, -center, inner + wave, 0, middle);
    c.bezierCurveTo(center, inner - wave, edge, outer + wave, w, right);
    c.bezierCurveTo(edge, lowOuter + wave, center, lowInner - wave, 0, bottom);
    c.bezierCurveTo(-center, lowInner + wave, -edge, lowOuter - wave, -w, left);
    c.closePath();
    c.fillStyle = ink;
    c.fill();
    if (h > 0) {
      c.strokeStyle = ink;
      c.lineWidth = 2.5 * open;
      c.stroke();
      c.save();
      c.clip();
      c.globalAlpha *= ease(h / 5);
      const cavity = c.createLinearGradient(0, middle, 0, bottom);
      cavity.addColorStop(0, "#542339");
      cavity.addColorStop(1, "#B64E64");
      c.fillStyle = cavity;
      c.fill();
      oval(c, 0, bottom, w * 0.83, h * 0.83, "#EF8791");
      oval(c, -w * 0.2, bottom - h * 0.57, w * 0.23, h * 0.11, "#FFBEC0");
      if (p.teeth > 0) oval(c, 0, -h, w * 1.36, h * p.teeth, "#FFF8F1");
      c.restore();
    }
    c.globalAlpha *= p.shine * (1 - opacity);
    const y = mix(8 + (middle + 1) * 0.5, bottom + 3, open);
    c.beginPath();
    c.moveTo(-10, y);
    c.quadraticCurveTo(1, y + 2, 12, y - 1.5);
    c.quadraticCurveTo(1, y + 7, -10, y);
    c.fillStyle = "#E19B9D";
    c.fill();
    oval(c, 0, y, 3.6, 1, "#FFFBF9");
    c.restore();
  }

  // A pose contains only continuous values. Retargeting can start from any
  // intermediate frame, even partway through changing which eye is closed.
  function features(p) {
    const brow = {
      happy: [2, -20, 1], wink: [1, -18, 0], surprised: [-2, -26, -6],
      shy: [5, 6, -9], sad: [5, 9, -16], sulky: [-5, -6, 10], angry: [-11, -9, 16]
    }[p.id] || [0, -12, 0];
    return {
      opening: p.opening ?? 1, tilt: p.tilt ?? 0,
      left: p.closed ? 1 : 0, right: p.closed === "both" ? 1 : 0,
      brow: p.id === "natural" ? 0 : 1, tail: brow[0], arch: brow[1], tip: brow[2],
      blush: p.blush ?? 0, tears: Number(p.id === "sad"), sweat: Number(p.id === "flustered"),
      heart: Number(p.id === "wink"), anger: Number(p.id === "angry"),
      surprise: Number(p.id === "surprised")
    };
  }
  const styles = Object.fromEntries(expressions.map(p => [p.id, features(p)]));

  function drawBlush(c, amount, y) {
    if (amount <= 0) return;
    c.save();
    c.translate(-10, y);
    c.scale(1, 0.49);
    c.globalAlpha *= amount;
    const wash = c.createRadialGradient(0, 0, 3, 0, 0, 52);
    wash.addColorStop(0, "#EF7F8BB8");
    wash.addColorStop(0.52, "#F9939E78");
    wash.addColorStop(1, "#FFACB000");
    oval(c, 0, 0, 52, 52, wash);
    c.fillStyle = "#CB657E9C";
    for (const x of [-13, -2, 9]) {
      c.beginPath();
      c.moveTo(x - 4, 10);
      c.quadraticCurveTo(x - 2, -2, x + 3, -11);
      c.quadraticCurveTo(x + 2, -1, x - 4, 10);
      c.fill();
    }
    oval(c, -22, -9, 4, 2, "#FFF6EDC9");
    oval(c, -14, -11, 1.8, 2, "#FFF6EDC9");
    c.restore();
  }

  function closedLash(c, close, extent) {
    if (close <= 0.35) return;
    c.save();
    c.globalAlpha *= ease((close - 0.35) / 0.5);
    c.translate(0, -(1 - close) * extent * 0.65);
    c.beginPath();
    c.moveTo(-59, 13);
    c.bezierCurveTo(-37, -16, 7, -28, 54, 14);
    c.bezierCurveTo(9, -9, -19, -3, -48, 13);
    c.quadraticCurveTo(-54, 16, -59, 13);
    c.fillStyle = lash;
    c.fill();
    for (const [x, y] of [[-49, 11], [-39, 5], [-27, 0]]) {
      c.beginPath();
      c.moveTo(x + 8, y - 1);
      c.quadraticCurveTo(x - 9, y + 6, x - 17, y - 12);
      c.quadraticCurveTo(x - 7, y - 4, x + 11, y - 9);
      c.fill();
    }
    c.beginPath();
    c.moveTo(-42, 5);
    c.quadraticCurveTo(-14, -19, 21, -4);
    c.quadraticCurveTo(-14, -13, -42, 5);
    c.fillStyle = "#AE6C70";
    c.fill();
    c.beginPath();
    c.moveTo(-38, -7);
    c.quadraticCurveTo(-10, -29, 25, -10);
    c.quadraticCurveTo(-10, -24, -38, -7);
    c.fillStyle = "#B6787C";
    c.fill();
    c.restore();
  }

  function drop(c, x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.beginPath();
    c.moveTo(0, -17);
    c.bezierCurveTo(1, -9, 10, 0, 9, 7);
    c.bezierCurveTo(7, 18, -8, 16, -9, 7);
    c.quadraticCurveTo(-10, 1, 0, -17);
    const tint = c.createLinearGradient(0, -14, 0, 16);
    tint.addColorStop(0, "#FFF9F2DE");
    tint.addColorStop(1, "#9BC7DA");
    c.fillStyle = tint;
    c.fill();
    c.strokeStyle = "#826076B8";
    c.lineWidth = 1.9;
    c.stroke();
    oval(c, -3, 4, 2.3, 4.2, "#FFF");
    c.restore();
  }

  // Local x points toward the nose. Keep the eyebrows and cheeks independent
  // of blinking, while following the animated eye opening and lid height.
  function drawAccent(c, pose, side, radius, makeup, alpha, width) {
    if (!makeup && !pose.brow && !pose.blush && !pose.tears && !pose.sweat) return;
    const art = window.DressLabMakeupArt;
    c.save();
    c.scale(side ? -1 : 1, 1);
    const close = side ? pose.right : pose.left;
    const extent = radius * pose.opening;
    drawBlush(c, pose.blush, mix(extent + 13, 35, close));
    closedLash(c, close, extent);
    c.save();
    if (makeup) {
      art.paint(c, makeup.glitter, alpha, art.glitter, width, mix(extent, 25, close));
      if (close > .35) art.paint(c, makeup.liner, alpha * ease((close - .35) / .5), art.wing, -47, 7);
    }
    c.translate(0, mix(-extent - 16, -36, close));
    const lift = side ? -pose.sweat : pose.sweat;
    const outer = pose.tail + lift * 5;
    const center = pose.arch + lift * 12;
    const inner = pose.tip - lift * 9;
    if (makeup?.brow) art.paint(c, makeup.brow, alpha, art.brow, outer, center, inner);
    c.globalAlpha *= pose.brow * (1 - (makeup?.brow ? alpha : 0));
    c.beginPath();
    c.moveTo(-36, outer);
    c.quadraticCurveTo(-3, center - 4, 40, inner);
    c.quadraticCurveTo(43, inner + 2, 40, inner + 3);
    c.quadraticCurveTo(-3, center + 4 + pose.anger * 3, -36, outer);
    c.fillStyle = "#834553";
    c.fill();
    c.restore();
    if (pose.tears) {
      c.save();
      c.globalAlpha *= pose.tears;
      c.translate(-11, extent - 4);
      c.rotate(-0.17);
      c.beginPath();
      c.moveTo(-34, -4);
      c.quadraticCurveTo(-8, 5, 29, 0);
      c.quadraticCurveTo(-12, 14, -34, -4);
      c.fillStyle = "#A5D3E8CF";
      c.fill();
      oval(c, -8, 3, 11, 1.7, "#FFFEF9");
      oval(c, 9, 2, 3.2, 1.7, "#FFF");
      if (!side) drop(c, -16, 7 + pose.tears * 7, 0.68);
      c.restore();
    }
    if (pose.sweat && side) {
      c.save();
      c.globalAlpha *= pose.sweat;
      drop(c, -55, -27 + 12 * pose.sweat, 0.84);
      c.restore();
    }
    if (pose.heart && !side) {
      c.save();
      c.globalAlpha *= pose.heart;
      c.translate(-53, -14);
      const size = 0.52 + 0.19 * pose.heart;
      c.scale(size, size);
      c.beginPath();
      c.moveTo(0, -6);
      c.bezierCurveTo(-15, -25, -30, -3, 0, 12);
      c.bezierCurveTo(30, -3, 15, -25, 0, -6);
      c.fillStyle = "#DF7587";
      c.fill();
      oval(c, -8, -7, 3, 1.8, "#FFF2E9");
      c.restore();
    }
    if (pose.surprise) {
      c.save();
      c.globalAlpha *= pose.surprise;
      oval(c, 33, -extent + 15, 3.6, 3.6, "#FFFDF9");
      oval(c, 40, -extent + 21, 1.8, 1.8, "#FFFDF9");
      c.restore();
    }
    c.restore();
  }

  function drawIcon(ctx, pose) {
    const style = styles[pose.id];
    ctx.save();
    ctx.translate(100, 93);
    oval(ctx, 0, 0, 95, 86, "#FBE5DF");
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(i ? 42 : -42, -8);
      ctx.scale(0.62, 0.65);
      if (!(i ? style.right : style.left)) {
        ctx.save();
        ctx.rotate((i ? -1 : 1) * style.tilt);
        ctx.scale(1, style.opening);
        oval(ctx, 0, 0, 28, 36, lash);
        oval(ctx, -8, -13, 9, 10, "#FFF");
        ctx.restore();
      }
      drawAccent(ctx, style, i, 36);
      ctx.restore();
    }
    ctx.translate(0, 41);
    ctx.scale(0.86, 0.86);
    drawMouth(ctx, pose.mouth);
    ctx.restore();
  }

  window.DressLabExpressions = { mouths, expressions, styles, lipShapes, speechLip,
    blend, ease, drawMouth, drawAccent, drawIcon };
})();
