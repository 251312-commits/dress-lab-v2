/* Exercise the real renderer. --previews writes the three picker thumbnails. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createCanvas, Image, loadImage } = require("@napi-rs/canvas");
const file = name => path.resolve(__dirname, "..", name.split("?")[0]);
const read = name => fs.readFileSync(file(name));
class LocalImage extends Image {
  set src(name) { super.src = read(name); }
}
async function run() {
  const window = new EventTarget(), document = new EventTarget();
  document.createElement = () => createCanvas(1, 1);
  window.matchMedia = () => ({ matches: true });
  const context = vm.createContext({ window, document, console, CustomEvent, Image: LocalImage,
    performance, setTimeout, clearTimeout, requestAnimationFrame: setImmediate, cancelAnimationFrame: clearImmediate });
  for (const name of ["ui/makeup", "rig/rig", "rig/makeup", "rig/eye-shapes", "rig/eyes",
    "rig/expressions", "rig/speech", "rig/face"]) {
    vm.runInContext(read(name + ".js").toString(), context, { filename: name });
  }
  const canvas = createCanvas(1206, 2622);
  canvas.addEventListener = canvas.removeEventListener = () => {};
  const layers = await Promise.all(["01-Head.PNG", "02-Neck.PNG"].map(async filename =>
    ({ filename, image: await loadImage(read("base/" + filename)) })));
  const rig = new window.DressLabRig({ canvas, layers, config: JSON.parse(read("rig/rig.json")) });
  const eyes = await new window.DressLabEyes(rig, canvas).load();
  const face = new window.DressLabFace(rig, null, eyes);
  const care = rig.facialCare = { makeup: null, makeupAlpha: [1, 1], draw(c) {
    if (this.makeup?.blush) window.DressLabMakeupArt.cheeks(c, this.makeup.blush, this.makeupAlpha);
  } };
  const { tools, presets, copy, matches } = window.DressLabMakeup;
  const pixels = () => {
    rig.render();
    return Buffer.from(rig.ctx.getImageData(115, 670, 428, 258).data).toString("base64");
  };
  assert.equal(presets.length, 3);
  const bare = pixels();
  for (const tool of tools) {
    assert.ok((await loadImage(read(tool.image))).width > 0);
    const changes = new Set([bare]);
    for (const shape of tool.shapes.keys()) {
      care.makeup = { [tool.id]: { shape, color: tool.shades[0], intensity: 85 } };
      changes.add(pixels());
    }
    care.makeup[tool.id].color = tool.shades[1];
    changes.add(pixels());
    care.makeup[tool.id].intensity = 40;
    changes.add(pixels());
    assert.equal(changes.size, tool.shapes.length + 3, tool.id + " shape, shade, strength");
  }
  care.makeup = null;
  assert.equal(pixels(), bare, "Base assets are unmodified");
  const hair = await loadImage(read("assets/care/hair/bob.webp"));
  rig.hair = { draw(c) { c.drawImage(hair, 329 - hair.width / 2, 439); } };
  const looks = new Set();
  const preview = process.argv.includes("--previews") && createCanvas(1080, 424);
  for (const [i, preset] of presets.entries()) {
    care.makeup = copy(preset.layers);
    assert.ok(matches(care.makeup, preset));
    looks.add(pixels());
    if (preview) {
      const ctx = preview.getContext("2d");
      ctx.fillStyle = ["#FFF1E7", "#FFE9EF", "#F1ECFC"][i];
      ctx.fillRect(i * 360, 0, 360, 424);
      ctx.drawImage(canvas, 70, 446, 518, 518, i * 360, 0, 360, 360);
      ctx.font = 'bold 25px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = "center";
      ctx.fillStyle = "#493138";
      ctx.fillText(preset.label, i * 360 + 180, 398);
      const icon = createCanvas(256, 174), g = icon.getContext("2d");
      g.drawImage(canvas, 121, 659, 416, 283, 0, 0, 256, 174);
      fs.writeFileSync(file("assets/care/makeup/" + preset.id + ".webp"), icon.toBuffer("image/webp", 94));
    }
  }
  if (preview) fs.writeFileSync(file("docs/makeup-presets.webp"), preview.toBuffer("image/webp", 92));
  assert.equal(looks.size, 3);
  for (const choice of face.eyeShapes) {
    assert.ok(await face.selectEyeShape(choice.id));
    for (const expression of ["natural", "wink", "happy", "angry"]) {
      assert.ok(face.setState({ expression, eyeSpacing: 110, eyeY: 10, mouthSize: 115 }));
      eyes.blinkValue = .7;
      rig.render();
      eyes.blinkValue = 0;
      rig.render();
    }
  }
  console.log("PASS: makeup shapes, colors, intensity, presets, eye shapes, expressions and blinks");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
