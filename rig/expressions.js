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
  const lash = "#502D40";

  function oval(c, x, y, w, h, color) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }

  function line(c, points, width, color) {
    c.beginPath();
    c.moveTo(points[0], points[1]);
    c.quadraticCurveTo(...points.slice(2));
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }

  function lowerLip(c, y) {
    c.beginPath();
    c.moveTo(-10, y);
    c.quadraticCurveTo(1, y + 2, 12, y - 1.5);
    c.quadraticCurveTo(1, y + 7, -10, y);
    c.fillStyle = "#E19B9D";
    c.fill();
    line(c, [-3, y, 0, y, 3, y - 0.3], 2.2, "#FFFBF9");
  }

  // w and h are half extents. The tongue and teeth stay inside the moving lip.
  function openMouth(c, w, h, curve, teeth) {
    const corner = -h * curve;
    c.beginPath();
    c.moveTo(-w, corner);
    c.bezierCurveTo(-w * 0.96, -h, w * 0.96, -h, w, corner);
    c.bezierCurveTo(w * 0.86, h * 1.65, -w * 0.86, h * 1.65, -w, corner);
    c.closePath();
    c.fillStyle = "#772C49";
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 3.3;
    c.stroke();
    c.save();
    c.clip();
    if (h > 4) {
      oval(c, 0, h * 1.03, w * 0.81, h * 0.77, "#F27C91");
      oval(c, -w * 0.22, h * 0.58, w * 0.24, h * 0.13, "#FFABAE");
    }
    if (teeth > 0) oval(c, 0, -h * 1.03, w * 1.32, h * teeth, "#FFF9F3");
    c.restore();
  }

  function drawMouth(c, id, speechPose) {
    c.save();
    c.lineCap = c.lineJoin = "round";
    if (speechPose) {
      const [w, h, curve, teeth] = speechPose;
      if (h < 1.5) line(c, [-w, 0, 0, 3, w, 0], 4, ink);
      else openMouth(c, w, h, curve, teeth);
    } else if (id === "laugh") {
      openMouth(c, 34, 18, 0.93, 0.49);
    } else if (id === "grin") {
      openMouth(c, 35, 11, 0.84, 1.98);
    } else if (id === "round") {
      openMouth(c, 11, 15, 0, 0);
    } else if (id === "pout") {
      c.beginPath();
      c.moveTo(-15, -4);
      c.quadraticCurveTo(-8, -12, 0, -5);
      c.quadraticCurveTo(8, -12, 15, -4);
      c.quadraticCurveTo(0, 20, -15, -4);
      c.fillStyle = "#E98691";
      c.fill();
      line(c, [-17, -2, -9, 3, 0, -1], 3.7, ink);
      line(c, [0, -1, 9, 3, 17, -2], 3.7, ink);
      oval(c, 1, 5, 4, 1.4, "#FFEEEB");
    } else if (id === "cat") {
      line(c, [-27, -4, -16, 14, 0, -4], 4.1, ink);
      line(c, [0, -4, 16, 14, 27, -4], 4.1, ink);
    } else if (id === "flat") {
      line(c, [-21, 0, 0, 1, 21, 0], 4, ink);
      lowerLip(c, 7);
    } else if (id === "frown") {
      line(c, [-24, 6, 0, -13, 24, 6], 4.2, ink);
      lowerLip(c, 6);
    } else if (id === "worry") {
      c.beginPath();
      c.moveTo(-27, 3);
      c.bezierCurveTo(-16, -18, -8, 12, 0, 0);
      c.bezierCurveTo(11, -14, 13, 15, 27, -3);
      c.strokeStyle = ink;
      c.lineWidth = 4;
      c.stroke();
    } else {
      c.beginPath();
      c.moveTo(-26, -6);
      c.bezierCurveTo(-11, 4, 8, 5, 26, -7);
      c.bezierCurveTo(18, 9, -16, 10, -26, -6);
      c.fillStyle = ink;
      c.fill();
      lowerLip(c, 10);
    }
    c.restore();
  }

  function drop(c, x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.beginPath();
    c.moveTo(0, -18);
    c.bezierCurveTo(1, -9, 12, 0, 10, 8);
    c.bezierCurveTo(8, 19, -9, 18, -10, 7);
    c.quadraticCurveTo(-11, 1, 0, -18);
    c.fillStyle = "#8ADBF5";
    c.fill();
    c.strokeStyle = "#607FA5";
    c.lineWidth = 2;
    c.stroke();
    oval(c, -3, 5, 2.6, 4.4, "#FFF");
    c.restore();
  }

  function isClosed(pose, side) {
    return pose.closed === "both" || (side === 0 && pose.closed === "left");
  }

  // Local x points toward the nose. Brows and cheek marks follow the eye
  // anchors, but never inherit the blinking squash or the moving gaze.
  function drawAccent(c, pose, side, radius) {
    if (pose.id === "natural") return;
    c.save();
    c.lineCap = c.lineJoin = "round";
    c.scale(side ? -1 : 1, 1);
    const id = pose.id;
    const closed = isClosed(pose, side);
    const extent = radius * (pose.opening || 1);
    if (pose.blush) {
      c.save();
      c.translate(-12, closed ? 38 : extent + 13);
      c.globalAlpha *= pose.blush;
      for (let i = 4; i > 0; i--) oval(c, 0, 0, 20 + i * 6, 7 + i * 2, "#FF628D38");
      for (const x of [-14, 0, 14]) line(c, [x - 3, 4, x, 0, x + 3, -4], 3, "#D0556F");
      c.restore();
    }
    if (closed) {
      c.beginPath();
      c.moveTo(-56, 17);
      c.quadraticCurveTo(-10, -42, 50, 15);
      c.quadraticCurveTo(-6, -13, -56, 17);
      c.fillStyle = lash;
      c.fill();
      line(c, [-39, 6, -53, 8, -60, -4], 6, lash);
      line(c, [-29, 0, -40, -5, -44, -13], 5, lash);
    }
    // The inner ends of the brows carry most of the expression under bangs.
    const y = closed ? -33 : -extent - 9;
    if (id === "angry" || id === "sulky") {
      line(c, [-32, y - 19, -4, y - 18, 46, y + 14], id === "angry" ? 8 : 5, lash);
    } else if (id === "sad" || id === "shy" || (id === "flustered" && !side)) {
      line(c, [-23, y + 2, 8, y + 7, 43, y - 18], 5, "#83485B");
    } else {
      line(c, [-31, y, 2, y - 26, 36, y - 3], 5, "#83485B");
    }
    if (id === "sad") {
      oval(c, -15, extent - 3, 27, 6, "#B3E6FFF0");
      oval(c, -21, extent - 4, 12, 2, "#FFF");
      if (!side) drop(c, -27, extent + 13, 0.72);
    } else if (id === "flustered" && side) {
      drop(c, -52, -17, 1.05);
    } else if (id === "angry" && side) {
      c.save();
      c.translate(-38, -extent - 1);
      for (let i = 0; i < 4; i++) {
        line(c, [4, -12, 4, -4, 12, -4], 3.5, "#D84151");
        c.rotate(Math.PI / 2);
      }
      c.restore();
    } else if (id === "surprised") {
      line(c, [41, -extent - 6, 45, -extent - 12, 48, -extent - 18], 4, "#CF785B");
      line(c, [50, -extent + 3, 57, -extent, 62, -extent - 5], 4, "#CF785B");
    } else if (id === "wink" && !side) {
      c.beginPath();
      c.moveTo(-50, -25);
      c.bezierCurveTo(-66, -46, -89, -19, -50, -1);
      c.bezierCurveTo(-17, -20, -36, -46, -50, -25);
      c.fillStyle = "#F36088";
      c.fill();
      oval(c, -59, -25, 3, 2, "#FFF");
    }
    c.restore();
  }

  function drawIcon(ctx, pose) {
    ctx.save();
    ctx.translate(100, 93);
    oval(ctx, 0, 0, 95, 86, "#FBE5DF");
    ctx.lineCap = "round";
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(i ? 42 : -42, -8);
      ctx.scale(0.62, 0.65);
      if (!isClosed(pose, i)) {
        ctx.save();
        ctx.rotate((i ? -1 : 1) * (pose.tilt || 0));
        ctx.scale(1, pose.opening || 1);
        oval(ctx, 0, 0, 28, 36, lash);
        oval(ctx, -8, -13, 9, 10, "#FFF");
        ctx.restore();
      }
      drawAccent(ctx, pose, i, 36);
      ctx.restore();
    }
    ctx.translate(0, 41);
    ctx.scale(0.86, 0.86);
    drawMouth(ctx, pose.mouth);
    ctx.restore();
  }

  window.DressLabExpressions = { mouths, expressions, drawMouth, drawAccent, isClosed, drawIcon };
})();
