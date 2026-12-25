/* Exercise the shipped PNGs through the game renderer. Pass --previews to
 * refresh the small selector images and the comparison in the README. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createCanvas, Image, loadImage } = require("@napi-rs/canvas");
const file = name => path.resolve(__dirname, "..", name.split("?")[0]);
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

// One eye per thumbnail keeps the difference legible in the three-column grid.
function writeThumb(eyes, path, iris) {
  const thumb = createCanvas(180, 144), ctx = thumb.getContext("2d");
  const part = eyes.eyeParts[0];
  const center = iris ? part.pupil : part.eyelashes;
  const scale = iris ? 122 / Math.max(center.w, center.h) : 1;
  for (const layer of iris ? ["pupil", "highlights"] : ["sclera", "eyelashes"]) {
    ctx.drawImage(eyes.sprites[layer], 0, 0, part.to, eyes.box.h,
      90 - center.cx * scale, 72 - center.cy * scale, part.to * scale, eyes.box.h * scale);
  }
  fs.writeFileSync(file(path), thumb.toBuffer("image/png"));
}

async function combinations(face, eyes, canvas, shapes) {
  const grid = refresh && createCanvas(174 + 230 * shapes.length, 100 + 106 * shapes.length);
  const g = grid && grid.getContext("2d");
  if (g) {
    g.fillStyle = "#FFFDFA";
    g.fillRect(0, 0, grid.width, grid.height);
    g.font = 'bold 23px "Noto Sans CJK KR", sans-serif';
    g.textAlign = "center";
    g.fillStyle = "#92566C";
    g.fillText("홍채 모양 →", 83, 41);
    g.fillText("눈 모양 ↓", 83, 75);
    g.fillStyle = "#372733";
    shapes.forEach(({ label }, i) => {
      g.fillText(label, 279 + i * 230, 60);
      g.fillText(label, 83, 150 + i * 106);
    });
  }
  await face.reset();
  for (const [row, frame] of shapes.entries()) {
    const previousIris = face.getState().irisShape;
    assert.ok(await face.selectEyeShape(frame.id));
    assert.equal(face.getState().irisShape, previousIris);
    const { sclera, eyelashes } = eyes.sprites;
    const pupils = new Set();
    for (const [col, iris] of shapes.entries()) {
      const pair = frame.id + " / " + iris.id;
      assert.ok(await face.selectIrisShape(iris.id), pair);
      assert.equal(face.getState().eyeShape, frame.id);
      assert.equal(face.getState().irisShape, iris.id);
      assert.equal(eyes.sprites.sclera, sclera);
      assert.equal(eyes.sprites.eyelashes, eyelashes);
      eyes.centerGaze();
      pupils.add(eyes.irisBuffer.toBuffer("image/png").toString("base64"));
      if (g) {
        const x = 166 + col * 230, y = 90 + row * 106;
        g.drawImage(canvas, 129, 698, 400, 180, x, y, 224, 101);
        if (frame.id === "eyes04" && iris.id === "eyes06") {
          g.strokeStyle = "#BF427B";
          g.lineWidth = 4;
          g.strokeRect(x, y, 224, 101);
        }
      }
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
        eyes.setGaze(dx, dy);
        assert.equal(eyes.highlightPlacements.length, 2);
        assert.ok(eyes.highlightPlacements.every(p => p && p.scale > 0), pair);
      }
    }
    assert.equal(pupils.size, shapes.length, frame.id + " must show each iris");
    assert.ok(face.setState({ eyeSize: 125, eyeWidth: 125, eyeHeight: 125, eyeSpacing: 125, eyeY: -24 }));
    const state = face.getState();
    assert.ok(state.eyeWidth * state.eyeSize <= 12500);
    for (const { sclera, eyelashes } of eyes.eyeParts) {
      const lowerEdge = Math.max(sclera.y1, eyelashes.y1, eyes.eye.lidBottom - eyes.box.y);
      const bottom = eyes.box.y + sclera.cy - state.eyeY +
        (lowerEdge - sclera.cy) * state.eyeHeight * state.eyeSize / 10000;
      assert.ok(bottom <= 866, frame.id + " exceeded the cheek boundary");
    }
    assert.ok(face.setState({ eyeSize: 100, eyeWidth: 100, eyeHeight: 100, eyeSpacing: 100, eyeY: 0 }));
  }
  assert.ok(face.setState({ eyeColor: "#7951BC" }));
  assert.ok(await face.selectEyeShape("eyes04"));
  assert.ok(await face.selectIrisShape("eyes06"));
  assert.equal(face.getState().eyeColor, "#7951BC");
  assert.notEqual(eyes.sprites.pupil, eyes.sourcePupil);
  assert.ok(face.setState({ eyeColor: null }));
  assert.equal(eyes.sprites.pupil, eyes.sourcePupil);
  if (grid) fs.writeFileSync(file("docs/eye-combinations.png"), grid.toBuffer("image/png"));
}

async function run() {
  const window = new EventTarget();
  window.matchMedia = () => ({ matches: true }); // Resolve gaze immediately.
  const document = { createElement: () => createCanvas(1, 1),
    addEventListener() {}, removeEventListener() {} };
  const context = vm.createContext({ window, document, CustomEvent, console, Image: LocalImage,
    performance, setTimeout, clearTimeout, cancelAnimationFrame() {} });
  for (const name of ["rig", "eye-shapes", "eyes", "expressions", "speech", "face"]) {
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
    assert.ok(await face.selectEyeParts(shape.id, shape.id), shape.id);
    assert.equal(face.getState().eyeShape, shape.id);
    assert.ok(face.setState({ eyeSize: 100, eyeSpacing: 100, eyeColor: null }));
    eyes.centerGaze();
    const silhouette = eyes.sprites.sclera.toBuffer("image/png").toString("base64");
    assert.ok(!silhouettes.has(silhouette), "Duplicate eye silhouette " + shape.id);
    silhouettes.add(silhouette);
    if (refresh) {
      writeThumb(eyes, shape.preview, false);
      writeThumb(eyes, shape.irisPreview, true);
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
    for (const path of [shape.preview, shape.irisPreview]) {
      const preview = await loadImage(file(path));
      assert.deepEqual([preview.width, preview.height], [180, 144]);
    }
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
  await combinations(face, eyes, canvas, shapes);
  assert.ok(await face.reset());
  assert.equal(face.getState().eyeShape, "eyes01");
  assert.equal(face.getState().irisShape, "eyes01");
  if (refresh) fs.writeFileSync(file("docs/face-options.png"), sheet.toBuffer("image/png"));
  console.log("PASS:", shapes.length ** 2, "eye/iris pairs, real layers, previews, tint, gaze, sizing, blink and reset");
}
run().catch(err => { console.error(err); process.exitCode = 1; });
