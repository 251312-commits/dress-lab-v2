/* Artwork in the doll's native coordinates. The rig supplies the head, eye
 * and lip transforms, so makeup is never baked into the character sprites. */
(() => {
  "use strict";
  function oval(c, x, y, rx, ry, color) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }

  function wash(c, x, y, w, h, tilt, color, opacity) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(w, h);
    c.globalAlpha *= opacity;
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(.4, color + "BA");
    gradient.addColorStop(.76, color + "42");
    gradient.addColorStop(1, color + "00");
    oval(c, 0, 0, 1, 1, gradient);
    c.restore();
  }

  function cheeks(c, layer, alpha) {
    const { shape, color, intensity } = layer;
    for (let i = 0; i < 2; i++) {
      c.save();
      c.translate(329, 857);
      c.scale(i ? -1 : 1, 1);
      c.globalAlpha *= alpha[i] * intensity / 100;
      if (shape === 0) {
        wash(c, -101, 3, 51, 32, 0, color, .87);
        oval(c, -115, -3, 4, 2, "#FFFAE9DE");
        oval(c, -105, -5, 2, 1.7, "#FFFAE9CE");
      } else if (shape === 1) {
        wash(c, -118, -5, 60, 23, .38, color, .92);
        wash(c, -108, -10, 32, 6, .35, "#FFE5DA", .64);
      } else {
        wash(c, -94, 3, 70, 29, 0, color, .9);
        wash(c, -31, -3, 62, 18, -.07, color, .46);
      }
      c.restore();
    }
  }

  // Local x points inwards. Keep the wash behind the animated whites and
  // use the real sclera size for each eye style.
  function shadow(c, layer, width, radius, close) {
    const { shape, color } = layer;
    const y = -radius * (1 - close) - 10;
    if (shape === 0) {
      wash(c, 0, y, width * .65, 31, 0, color, .94);
      wash(c, 0, y - 8, 28, 7, 0, "#FFF3CF", .7);
    } else if (shape === 1) {
      wash(c, -width * .4, y + 18, width * .37, 31, -.48, color, .98);
      wash(c, -width * .4, radius * (1 - close) * .65, 36, 19, .38, color, .73);
    } else {
      wash(c, -5, y + 4, width * .69, 34, -.16, color, 1);
      wash(c, -width * .43, y + 26, width * .31, 41, .27, color, .87);
      wash(c, -6, radius * (1 - close) - 2, width * .53, 18, 0, color, .66);
    }
  }

  // Each artwork has its own upper-lid curve. Sample its outer corner once
  // at load time, while the eye loader already has the alpha buffer.
  function corner(alpha, box, sclera, side) {
    const x = Math.round(sclera.cx + (side ? 1 : -1) * sclera.w * .43);
    let y = sclera.y0;
    while (y < sclera.y1 && alpha[y * box.w + x] < 64) y++;
    return y < sclera.y1 ? y - sclera.cy : -sclera.h * .3;
  }

  const tintCache = new WeakMap();
  function tintLashes(sprite, color) {
    let entry = tintCache.get(sprite);
    if (entry?.color === color) return entry.canvas;
    if (!entry) {
      const canvas = document.createElement("canvas");
      canvas.width = sprite.width;
      canvas.height = sprite.height;
      entry = { canvas };
      tintCache.set(sprite, entry);
    }
    const g = entry.canvas.getContext("2d");
    g.clearRect(0, 0, sprite.width, sprite.height);
    g.drawImage(sprite, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = color;
    g.fillRect(0, 0, sprite.width, sprite.height);
    g.globalCompositeOperation = "source-over";
    entry.color = color;
    return entry.canvas;
  }

  function wing(c, layer, x, y) {
    c.save();
    c.translate(x, y);
    const [length, lift] = [[22, -8], [42, -28], [33, 14]][layer.shape];
    c.beginPath();
    c.moveTo(11, -13);
    c.quadraticCurveTo(-10, -2, -length, lift);
    c.quadraticCurveTo(-length * .62, 5, -5, 8);
    c.quadraticCurveTo(0, 0, 11, -13);
    c.fillStyle = layer.color;
    c.fill();
    c.restore();
  }

  function liner(c, layer, part, side, sprite, box) {
    const { from, to, sclera } = part;
    c.drawImage(tintLashes(sprite, layer.color), from, 0, to - from, box.h,
      box.x + from, box.y, to - from, box.h);
    c.translate(box.x + sclera.cx, box.y + sclera.cy);
    c.scale(side ? -1 : 1, 1);
    wing(c, layer, -sclera.w * .43, part.outerLid - 4);
  }

  function brow(c, layer, tail, arch, tip) {
    const [bend, thickness] = [[7, 9], [-12, 8], [-5, 10]][layer.shape];
    c.translate(0, -13);
    c.fillStyle = layer.color;
    c.beginPath();
    c.moveTo(-48, tail + 3);
    if (layer.shape === 2) {
      c.lineTo(-19, arch + bend);
      c.lineTo(40, tip - 3);
    } else {
      c.quadraticCurveTo(-10, arch + bend - thickness, 40, tip - 3);
    }
    c.quadraticCurveTo(48, tip + 1, 41, tip + 5);
    if (layer.shape === 2) c.lineTo(-18, arch + bend + thickness);
    else c.quadraticCurveTo(-10, arch + bend + thickness, -48, tail + 3);
    c.closePath();
    c.fill();
  }

  function glitter(c, layer, width, radius) {
    const { shape, color } = layer;
    c.translate(-width * .21, radius + 12);
    c.fillStyle = color;
    if (shape === 0) {
      for (const [x, y, r] of [[-4,-4,4], [8,0,2.7], [18,1,2], [32,1,3.5], [43,-1,1.5]]) {
        oval(c, x, y, r, r, color);
        oval(c, x - 1, y - 1, r * .47, r * .47, "#FFFDF1");
      }
    } else if (shape === 1) {
      c.translate(-4, -2);
      c.rotate(-.34);
      c.beginPath();
      c.moveTo(0, -4);
      c.bezierCurveTo(-10, -17, -18, -1, 0, 9);
      c.bezierCurveTo(18, -1, 10, -17, 0, -4);
      c.fill();
      oval(c, -5, -5, 2, 1.4, "#FFEFEF");
      oval(c, 16, 1, 2.2, 2.2, color);
    } else {
      for (const [x, y, r] of [[-11,-10,6],[3,0,15],[18,5,5],[40,-1,6],[50,2,3]]) {
        c.save();
        c.translate(x, y);
        c.beginPath();
        c.moveTo(0, -r);
        c.quadraticCurveTo(r * .1, -r * .12, r, 0);
        c.quadraticCurveTo(r * .1, r * .12, 0, r);
        c.quadraticCurveTo(-r * .1, r * .12, -r, 0);
        c.quadraticCurveTo(-r * .1, -r * .12, 0, -r);
        c.fillStyle = color;
        c.fill();
        oval(c, 0, 0, r * .22, r * .22, "#FFFFFC");
        c.restore();
      }
    }
  }

  function paint(c, layer, alpha, draw, ...args) {
    if (!layer || !alpha) return;
    c.save();
    c.globalAlpha *= alpha * layer.intensity / 100;
    draw(c, layer, ...args);
    c.restore();
  }
  window.DressLabMakeupArt = { cheeks, shadow, corner, liner, wing, brow, glitter, paint };
})();
