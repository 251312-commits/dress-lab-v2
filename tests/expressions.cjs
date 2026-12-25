/* Actual character layers and a deterministic clock. Run with @napi-rs/canvas.
 * --previews also writes the expression chart used by the README. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createCanvas, Image, loadImage } = require("@napi-rs/canvas");
const file = name => path.resolve(__dirname, "..", name.split("?")[0]);
const read = name => fs.readFileSync(file(name));
const refresh = process.argv.includes("--previews");
class LocalImage extends Image {
  set src(name) { super.src = read(name); }
}

async function run() {
  let now = 0, serial = 0;
  const frames = new Map(), timers = new Map();
  const advance = ms => {
    now += ms;
    for (const [id, timer] of timers) {
      if (timer.until > now) continue;
      timers.delete(id);
      timer.fn();
    }
    for (const [id, fn] of [...frames]) {
      frames.delete(id);
      fn(now);
    }
  };
  const window = new EventTarget(), document = new EventTarget();
  const media = { matches: true };
  window.matchMedia = () => media;
  document.createElement = () => createCanvas(1, 1);
  const context = vm.createContext({
    window, document, console, CustomEvent, Image: LocalImage, performance: { now: () => now },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(fn, delay) { timers.set(++serial, { fn, until: now + delay }); return serial; },
    clearTimeout(id) { timers.delete(id); }
  });
  for (const name of ["rig", "eye-shapes", "eyes", "expressions", "speech", "face"]) {
    const filename = file("rig/" + name + ".js");
    vm.runInContext(read(filename).toString(), context, { filename });
  }
  const canvas = createCanvas(1206, 2622);
  canvas.addEventListener = canvas.removeEventListener = () => {};
  const layers = await Promise.all(["01-Head.PNG", "02-Neck.PNG"].map(async filename =>
    ({ filename, image: await loadImage(read("base/" + filename)) })));
  const rig = new window.DressLabRig({ canvas, layers, config: JSON.parse(read("rig/rig.json")) });
  const eyes = await new window.DressLabEyes(rig, canvas).load();
  const face = new window.DressLabFace(rig, null, eyes);
  await face.selectEyeParts("eyes04", "eyes04");
  const hair = await loadImage(read("assets/care/hair/bob.webp"));
  rig.hair = { draw(ctx) { ctx.drawImage(hair, 329 - hair.width / 2, 439); } };
  const art = window.DressLabExpressions;
  const pixels = (x, y, w, h) => Buffer.from(rig.ctx.getImageData(x, y, w, h).data).toString("base64");
  const chart = refresh && createCanvas(1080, 1254);
  const portraits = new Set(), lips = new Set();
  for (const [i, item] of art.expressions.entries()) {
    assert.ok(face.setState({ expression: item.id }));
    assert.equal(face.getState().mouthShape, item.mouth);
    portraits.add(pixels(150, 716, 360, 165));
    if (chart) {
      const g = chart.getContext("2d"), x = i % 3 * 360, y = Math.floor(i / 3) * 418;
      g.fillStyle = "#FFFDFC";
      g.fillRect(x, y, 360, 418);
      g.fillStyle = ["#FAF0EB", "#FFF1EC", "#FCEBF2", "#FCECF1", "#FFF4E1",
        "#EBF4F5", "#EEF0FA", "#FEF0EC", "#FAE9ED"][i];
      g.fillRect(x + 5, y + 5, 350, 350);
      g.drawImage(canvas, 65, 431, 528, 528, x + 5, y + 5, 350, 350);
      g.textAlign = "center";
      g.fillStyle = "#412C3A";
      g.font = 'bold 26px "Noto Sans CJK KR", sans-serif';
      g.fillText(item.label, x + 180, y + 396);
    }
  }
  assert.equal(portraits.size, art.expressions.length);
  if (chart) fs.writeFileSync(file("docs/expressions.png"), chart.toBuffer("image/png"));
  for (const mouth of art.mouths) {
    assert.ok(face.setState({ mouthShape: mouth.id }));
    lips.add(pixels(276, 862, 104, 58));
  }
  assert.equal(lips.size, art.mouths.length);
  assert.ok(face.setState({ mouthShape: "cat", expression: "shy", mouthSize: 110 }));
  const selected = face.getState();
  assert.equal(selected.mouthShape, "cat");
  const original = pixels(130, 710, 399, 213);
  assert.equal(face.setState({ expression: "sad", mouthShape: "bad" }), false);
  assert.deepEqual(face.getState(), selected);

  const log = [];
  window.addEventListener("dresslab:speech", ({ detail }) => log.push(detail));
  assert.equal(face.speak("  "), false);
  assert.equal(face.speak("안녕!", { expression: "bad" }), false);
  assert.ok(face.speak("아아"));
  assert.equal(face.speech.timeline.cues.map(c => c.id).join(" "), "a soft a closed");
  face.stopSpeaking();
  log.length = 0;
  assert.ok(face.speak("마이오우, 봄!", { expression: "surprised" }));
  assert.equal(face.currentExpression.id, "surprised");
  const timeline = face.speech.timeline;
  assert.equal(timeline.cues.map(c => c.id).join(" "),
    "closed a i o u closed closed closed o closed closed closed");
  const spoken = new Set();
  for (const cue of timeline.cues) {
    advance(cue.at + 50 - now);
    spoken.add(pixels(280, 861, 98, 62));
  }
  assert.ok(spoken.size >= 5);
  advance(timeline.duration - now + 1);
  assert.equal(face.speaking, false);
  assert.equal(log[0].phase, "start");
  assert.equal(log.at(-1).phase, "end");
  assert.equal(log.filter(e => e.phase === "end").length, 1);
  assert.equal(pixels(130, 710, 399, 213), original);

  assert.ok(face.speak("오늘은 어떤 옷을 입을까?", { expression: "happy" }));
  advance(95);
  assert.ok(face.react("wink", 220));
  assert.equal(face.currentExpression.id, "wink");
  advance(250);
  assert.equal(face.currentExpression.id, "happy");
  assert.ok(face.speak("아", { speed: 2 }));
  assert.equal(log.at(-2).phase, "stop");
  assert.equal(frames.size, 1);
  assert.ok(face.stopSpeaking());
  assert.equal(face.stopSpeaking(), false);
  assert.equal(pixels(130, 710, 399, 213), original);
  assert.deepEqual(face.getState(), selected);
  assert.equal(frames.size, 0, "reduced motion should skip transitions");

  media.matches = false;
  const portrait = () => pixels(130, 710, 399, 213);
  face.setState({ expression: "happy" });
  assert.ok(portrait() === original, "first frame must retain the previous pose");
  assert.equal(frames.size, 1);
  advance(95);
  const middle = portrait();
  assert.ok(middle !== original);
  assert.ok(face.visualExpression.left > 0 && face.visualExpression.left < 1);
  assert.ok(face.visualMouth.h > 0 && face.visualMouth.h < art.lipShapes.laugh.h);
  face.setState({ expression: "wink" });
  assert.ok(portrait() === middle, "interruptions must start from the displayed frame");
  advance(300);
  assert.equal(face.visualExpression.left, 1);
  assert.equal(face.visualExpression.right, 0);
  assert.equal(frames.size, 0);
  const resting = portrait();

  // Speech owns the frame loop until it finishes. A reaction can still change
  // the eyes while the lip follows the current syllable.
  face.speak("아, 정말 예쁜데!", { expression: "surprised" });
  advance(90);
  assert.equal(frames.size, 1);
  const talking = portrait();
  face.react("sad", 400);
  assert.ok(portrait() === talking);
  advance(175);
  assert.ok(face.visualExpression.tears > 0 && face.visualExpression.tears < 1);
  assert.deepEqual(face.visualMouth, art.speechLip(face.speech.pose));
  advance(250);
  assert.equal(face.currentExpression.id, "surprised");
  advance(240);
  assert.equal(face.visualExpression, art.styles.surprised);
  advance(face.speech.timeline.duration);
  assert.equal(face.speaking, false);
  assert.equal(frames.size, 1, "animate back to the selected face after speech");
  advance(300);
  assert.ok(portrait() === resting);
  assert.equal(frames.size + timers.size, 0);

  face.setState({ expression: "sad" });
  advance(90);
  window.dispatchEvent(new Event("dresslab:room-change"));
  assert.equal(face.visualExpression, art.styles.sad);
  assert.equal(frames.size, 0);
  media.matches = true;
  for (const type of ["room", "hide", "reset", "dispose"]) {
    face.speak("안녕하세요!");
    face.react("sad");
    if (type === "room") window.dispatchEvent(new Event("dresslab:room-change"));
    if (type === "hide") {
      document.hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
      document.hidden = false;
    }
    if (type === "reset") {
      await face.reset();
      assert.equal(face.getState().expression, "natural");
      assert.equal(face.getState().mouthShape, "smile");
    }
    if (type === "dispose") face.dispose();
    assert.equal(frames.size + timers.size, 0);
    assert.ok(!face.speaking && !face.reaction);
  }
  console.log("PASS: 9 expressions and mouths, interrupted transitions, Korean speech, reactions, reduced motion and cleanup");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
