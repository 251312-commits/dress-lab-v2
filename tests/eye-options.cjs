/* Exercise the shipped PNGs through the game renderer. Pass --previews to
 * refresh the small selector images and the comparison in the README. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createCanvas, Image, loadImage } = require("@napi-rs/canvas");
const file = name => path.resolve(__dirname, "..", name);
const refresh = process.argv.includes("--previews");

class LocalImage extends Image {
  set src(name) { super.src = fs.readFileSync(file(name)); }
}

function eyeHeight(eyes) {
  const crop = createCanvas(430, 210);
  const ctx = crop.getContext("2d");
  ctx.translate(-114, -680);
  eyes.draw(ctx);
  const pixels = ctx.getImageData(0, 0, crop.width, crop.height).data;
  let first = crop.height, last = -1;
  for (let y = 0; y < crop.height; y++) {
    for (let x = 0; x < crop.width; x++) {
      if (pixels[(y * crop.width + x) * 4 + 3] < 32) continue;
      first = Math.min(first, y);
      last = y;
      break;
    }
  }
  return last - first + 1;
}

async function run() {
  const window = new EventTarget();
  window.matchMedia = () => ({ matches: true }); // Resolve gaze immediately.
  const document = { createElement: () => createCanvas(1, 1),
    addEventListener() {}, removeEventListener() {} };
  const context = vm.createContext({ window, document, CustomEvent, console, Image: LocalImage,
    performance, setTimeout, clearTimeout, cancelAnimationFrame() {} });
  for (const name of ["rig", "eye-shapes", "eyes", "face"]) {
    const filename = file("rig/" + name + ".js");
    vm.runInContext(fs.readFileSync(filename, "utf8"), context, { filename });
  }

  const canvas = createCanvas(1206, 2622);
  canvas.addEventListener = canvas.removeEventListener = () => {};
  const layers = await Promise.all(["01-Head.PNG", "02-Neck.PNG"].map(async filename => ({
    filename, image: await loadImage(file("base/" + filename))
  })));
  const rig = new window.DressLabRig({ canvas, layers,
    config: JSON.parse(fs.readFileSync(file("rig/rig.json"), "utf8")) });
  const eyes = await new window.DressLabEyes(rig, canvas).load();
  const face = new window.DressLabFace(rig, null, eyes);
  const shapes = face.eyeShapes;
  assert.equal(shapes[0].id, "eyes01");
  assert.ok(shapes.length >= 6);
  const silhouettes = new Set();
  const sheet = refresh && createCanvas(3 * 470, Math.ceil(shapes.length / 3) * 320);
  for (const [index, shape] of shapes.entries()) {
    assert.ok(await face.selectEyeShape(shape.id), shape.id);
    assert.equal(face.getState().eyeShape, shape.id);
    assert.ok(face.setState({ eyeSize: 100, eyeSpacing: 100, eyeColor: null }));
    eyes.centerGaze();
    const silhouette = eyes.sprites.sclera.toBuffer("image/png").toString("base64");
    assert.ok(!silhouettes.has(silhouette), "Duplicate eye silhouette " + shape.id);
    silhouettes.add(silhouette);
    if (refresh) {
      const thumb = createCanvas(376, 144);
      const t = thumb.getContext("2d");
      t.translate(-141, -718);
      eyes.draw(t);
      fs.writeFileSync(file(shape.preview), thumb.toBuffer("image/png"));
      const g = sheet.getContext("2d");
      const x = (index % 3) * 470, y = Math.floor(index / 3) * 320;
      g.fillStyle = "#FFFDFC";
      g.fillRect(x, y, 470, 320);
      g.fillStyle = "#FAF0F0";
      g.fillRect(x + 8, y + 8, 454, 248);
      g.drawImage(canvas, 102, 697, 454, 248, x + 8, y + 8, 454, 248);
      g.fillStyle = "#392B3A";
      g.textAlign = "center";
      g.font = 'bold 25px "Noto Sans CJK KR", sans-serif';
      g.fillText(shape.label, x + 235, y + 296);
    }
    const preview = await loadImage(file(shape.preview));
    assert.deepEqual([preview.width, preview.height], [376, 144]);
    assert.ok(face.setState({ eyeColor: "#288888" }));
    assert.notEqual(eyes.sprites.pupil, eyes.sourcePupil);
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      eyes.setGaze(dx, dy);
      assert.equal(eyes.highlightPlacements.length, 2);
      assert.ok(eyes.highlightPlacements.every(p => p && p.scale > 0), shape.id);
    }
    for (const eyeSize of [75, 125]) for (const eyeSpacing of [75, 125]) {
      assert.ok(face.setState({ eyeSize, eyeSpacing }), shape.id);
      const open = eyeHeight(eyes);
      eyes.blinkValue = 0.8;
      const blink = eyeHeight(eyes);
      assert.ok(blink > 0 && Math.abs(blink / open - 0.2) < 0.05, shape.id);
      eyes.blinkValue = 0;
    }
    assert.ok(face.setState({ eyeColor: null }));
    assert.equal(eyes.sprites.pupil, eyes.sourcePupil);
  }
  assert.ok(await face.reset());
  assert.equal(face.getState().eyeShape, "eyes01");
  if (refresh) fs.writeFileSync(file("docs/face-options.png"), sheet.toBuffer("image/png"));
  console.log("PASS:", shapes.length, "eye sets, real layers, previews, tint, gaze, sizing, blink and reset");
}
run().catch(err => { console.error(err); process.exitCode = 1; });
