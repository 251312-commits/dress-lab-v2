/* Run with Node and @napi-rs/canvas, like tests/eye-options.cjs.
 * --previews also rebuilds the README sheet from the actual character rig. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createCanvas, Image, loadImage } = require("@napi-rs/canvas");
const file = name => path.resolve(__dirname, "..", name.split("?")[0]);
const read = name => fs.readFileSync(file(name));
const refresh = process.argv.includes("--previews");

async function run() {
  const window = new EventTarget(), document = new EventTarget();
  const canvas = createCanvas(1206, 2622);
  const events = new EventTarget();
  const saved = new Map(), css = new Map();
  const storage = { getItem: k => saved.get(k), setItem: (k, v) => saved.set(k, v) };
  const rect = () => ({ left: 58, top: -77, width: 603, height: 1311 });
  const board = { appendChild() {}, getBoundingClientRect: rect };
  let captured = null;
  Object.assign(canvas, {
    addEventListener: events.addEventListener.bind(events), getBoundingClientRect: rect,
    setPointerCapture: id => { captured = id; }, releasePointerCapture: () => { captured = null; },
    hasPointerCapture: id => captured === id, dataset: {},
    style: { getPropertyValue: k => css.get(k), setProperty: (k,v) => css.set(k,v) },
    getAttribute() {}, setAttribute() {}, removeAttribute() {}
  });
  document.getElementById = id => id === "character" ? canvas : board;
  document.createElement = tag => tag === "canvas" ? createCanvas(1,1) :
    { style: {}, dataset: {}, setAttribute() {}, getAttribute() {} };
  window.DressLabRooms = { current: "care" };
  window.DressLabCareRoom = { currentTab: "hair" };
  window.matchMedia = () => ({ matches: true });
  const loaded = [];
  class LocalImage extends Image {
    set src(name) {
      super.src = read(name);
      loaded.push(this.decode());
    }
  }
  const context = vm.createContext({ window, document, console, Image: LocalImage,
    localStorage: storage, matchMedia: window.matchMedia, CustomEvent, performance,
    setTimeout, clearTimeout, requestAnimationFrame: setImmediate, cancelAnimationFrame: clearImmediate,
    fetch: async name => ({ ok: true, json: async () => JSON.parse(read(name)) }) });
  for (const name of ["rig/rig", "rig/eye-shapes", "rig/eyes", "rig/expressions", "rig/speech", "rig/face", "rig/body-shape",
    "clothes/wardrobe", "ui/facial-care", "ui/hair-care"]) {
    vm.runInContext(read(name + ".js").toString(), context, { filename: name });
  }
  const layers = await Promise.all(fs.readdirSync(file("base")).filter(name => /^\d+-.*\.png$/i.test(name))
    .map(async filename => ({ filename, image: await loadImage(file("base/" + filename)) })));
  const rig = new window.DressLabRig({canvas, layers, config: JSON.parse(read("rig/rig.json"))});
  rig.prepareFastSprites();
  const shape = window.dressLabBodyShape = new window.DressLabBodyShape(rig);
  const wardrobe = new window.DressLabWardrobe(rig);
  await wardrobe.loadCollection();
  assert.ok(wardrobe.equipSet("cherry"));
  const eyes = new window.DressLabEyes(rig, canvas);
  eyes.bodyShape = shape;
  await eyes.load();
  const face = new window.DressLabFace(rig, shape, eyes);
  const facial = window.DressLabFacialCare, hair = window.DressLabHairCare;
  facial.bind(rig, shape);
  hair.bind(rig, shape);
  await Promise.all(loaded);
  await new Promise(resolve => setImmediate(resolve));
  rig.render();
  const state = hair.getState;
  function hairPixels() {
    rig.render();
    return Buffer.from(rig.ctx.getImageData(100,490,460,200).data);
  }
  const untreated = hairPixels();
  const emit = (name, detail) => window.dispatchEvent(new CustomEvent("dresslab:" + name, { detail }));
  const pointer = (type, x, y) => events.dispatchEvent(Object.assign(new Event(type),
    { clientX: 58 + x / 2, clientY: -77 + y / 2, pointerId: 1, isPrimary: true, button: 0 }));
  const stroke = points => {
    pointer("pointerdown", ...points[0]);
    for (const point of points.slice(1)) pointer("pointermove", ...point);
    pointer("pointerup", ...points.at(-1));
  };
  assert.equal(hair.styles.length, 5);
  assert.equal(hair.selectStyle("buns"), false);
  assert.equal(state().overallProgress, 0);
  stroke([[325,800],[330,850]]);
  assert.equal(state().overallProgress, 0, "face is not hair");
  emit("hair-tool-key", { tool: "dryer" });
  assert.equal(state().overallProgress, 0, "cannot skip shampoo");
  const shelf = (phase,x,y) => emit("hair-tool-drag", {
    tool: "shampoo", phase, clientX: 58 + x / 2, clientY: -77 + y / 2, pointerId: 2
  });
  shelf("start",125,1100);
  shelf("move",125,666);
  shelf("move",290,526);
  shelf("end",290,526);
  const partial = state().overallProgress;
  assert.ok(partial > 0 && partial < 1/3, JSON.stringify(state()));
  const foam = hairPixels();
  assert.ok(!untreated.equals(foam));
  assert.ok(facial.setCustomer("second"));
  assert.equal(state().overallProgress, 0);
  assert.ok(facial.setCustomer("temporary-customer"));
  assert.equal(state().overallProgress, partial);
  assert.ok(foam.equals(hairPixels()));
  const sweep = [[133,851],[111,707],[178,580],[280,520],[403,525],[495,573],
    [530,715],[521,858],[515,655],[398,623],[291,640],[161,654]];
  for (const step of [0,1]) {
    for (let pass = 0; pass < 3 && state().step === step; pass++) stroke(sweep);
    const effects = hairPixels();
    assert.ok(!untreated.equals(effects) && !foam.equals(effects));
    assert.equal(state().step, step+1);
    assert.equal(state().style, null);
  }
  for (let i = 0; i < 25 && state().phase !== "style"; i++) {
    emit("hair-tool-key", { tool: "dryer" });
  }
  assert.equal(state().overallProgress, 1);
  assert.equal(state().style, "bob");
  assert.equal(facial.getState().overallProgress, 0);
  if (refresh) {
    const samples = [
      ["강아지눈", "eyes04", 100, 100, 0],
      ["별빛 홍채 적용", "eyes06", 100, 100, 0],
      ["가로 +18% · 세로 −20%", "eyes06", 118, 80, 0],
      ["위로 20칸", "eyes06", 118, 80, 20]
    ];
    const strip = createCanvas(1440, 458), ctx = strip.getContext("2d");
    ctx.fillStyle = "#FFFDFA";
    ctx.fillRect(0, 0, strip.width, strip.height);
    for (const [i, [label, iris, eyeWidth, eyeHeight, eyeY]] of samples.entries()) {
      assert.ok(await face.selectEyeParts("eyes04", iris));
      assert.ok(face.setState({ eyeWidth, eyeHeight, eyeY }));
      eyes.centerGaze();
      ctx.fillStyle = "#FBEFF3";
      ctx.fillRect(360*i + 4, 4, 352, 392);
      ctx.drawImage(canvas, 54, 438, 550, 612.5, 360*i + 4, 4, 352, 392);
      ctx.fillStyle = "#392833";
      ctx.font = 'bold 25px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(label, 360*i + 180, 435);
    }
    fs.writeFileSync(file("docs/eye-transforms.png"), strip.toBuffer("image/png"));
    await face.reset();
  }
  const sheet = createCanvas(1500, 486), draw = sheet.getContext("2d");
  const renders = new Set();
  draw.fillStyle = "white";
  draw.fillRect(0, 0, sheet.width, sheet.height);
  for (const [i, style] of hair.styles.entries()) {
    assert.ok(hair.selectStyle(style.id));
    assert.equal(state().style, style.id);
    const pair = face.eyeShapes[i+1].id;
    assert.ok(await face.selectEyeParts(pair, pair));
    assert.ok(wardrobe.equipSet(["harbor","cherry","circuit","cherry","harbor"][i]));
    eyes.centerGaze();
    rig.render();
    const pixels = rig.ctx.getImageData(296,545,60,50).data;
    assert.ok(pixels[0] < 240);
    renders.add(Buffer.from(pixels).toString("base64"));
    draw.fillStyle = ["#f9f1ea","#fef0f3","#efeffa","#fff4e2","#f6eff9"][i];
    draw.fillRect(300*i + 4, 4, 292, 402);
    draw.drawImage(canvas, 9, 351, 640, 880, 300*i + 4, 4, 292, 402);
    draw.fillStyle = "#412f3a";
    draw.font = 'bold 28px "Noto Sans CJK KR", sans-serif';
    draw.textAlign = "center";
    draw.fillText(style.label, 300*i + 150, 457);
  }
  assert.equal(renders.size, 5);
  if (refresh) {
    fs.mkdirSync(file("docs"), {recursive:true});
    fs.writeFileSync(file("docs/hair-styles.png"), sheet.toBuffer("image/png"));
  }
  window.DressLabCareRoom.currentTab = "facial";
  emit("care-tab-change", { tab: "facial" });
  rig.render();
  assert.equal(facial.active, true);
  assert.equal(hair.selectStyle("bob"), false);
  assert.ok(rig.ctx.getImageData(329,555,1,1).data[0] > 235);
  window.DressLabRooms.current = "dress";
  emit("room-change", {room:"dress"});
  rig.render();
  assert.equal(state().style, "braids");
  assert.ok(rig.ctx.getImageData(329,555,1,1).data[0] < 235);
  facial.setCustomer("second");
  assert.equal(state().style, null);
  facial.setCustomer("temporary-customer");
  assert.equal(state().style, "braids");
  window.DressLabRooms.current = "care";
  window.DressLabCareRoom.currentTab = "hair";
  emit("room-change", {room:"care"});
  for (const [head,neck] of [[70,78],[113,127]]) {
    shape.setShape({head,neck});
    rig.setFrame({torso:3}, {x:5,y:-7,scaleX:1.02,scaleY:.98});
    // Apply the forward head transform to a sample on the crown. The inverse
    // pointer mapping must still hit that sample on a rotated, resized doll.
    assert.equal(state().style, "braids");
    facial.setCustomer("size-" + head);
    rig.render();
    const { x, jawY } = shape.headNeckAnchors;
    const ctx = rig.ctx;
    ctx.save();
    rig.applyRootTransform(ctx);
    const pivot = rig.config.pivots.torso;
    ctx.translate(pivot.x, pivot.y);
    ctx.rotate(3 * Math.PI / 180);
    ctx.translate(-pivot.x, -pivot.y);
    ctx.translate(x, jawY + shape.neckOffsetY());
    ctx.scale(head/100, head/100);
    ctx.translate(-x, -jawY);
    const pt = ctx.getTransform().transformPoint({ x:327, y:497 });
    ctx.restore();
    stroke([[pt.x,pt.y]]);
    assert.ok(state().overallProgress > 0);
    facial.setCustomer("temporary-customer");
  }
  console.log("PASS: hair coverage, gated steps, keyboard, 5 styles, wardrobe, facial care and per-customer saves");
}
run().catch(e => { console.error(e); process.exitCode = 1; });
