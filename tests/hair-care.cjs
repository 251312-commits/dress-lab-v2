/* Run with Node and @napi-rs/canvas, like tests/eye-options.cjs.
 * --previews rebuilds the eye and style sheets. --salon-preview renders the
 * wash and dye examples from the actual character rig. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createCanvas, Image, loadImage, Path2D } = require("@napi-rs/canvas");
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
  const context = vm.createContext({ window, document, console, Path2D, Image: LocalImage,
    localStorage: storage, matchMedia: window.matchMedia, CustomEvent, performance,
    setTimeout, clearTimeout, requestAnimationFrame: setImmediate, cancelAnimationFrame: clearImmediate,
    fetch: async name => ({ ok: true, json: async () => JSON.parse(read(name)) }) });
  for (const name of ["rig/rig", "rig/makeup", "rig/eye-shapes", "rig/eyes", "rig/expressions", "rig/speech", "rig/face", "rig/body-shape",
    "clothes/studio/catalog", "clothes/wardrobe", "ui/makeup", "ui/facial-care", "ui/hair-care", "ui/relaxation"]) {
    vm.runInContext(read(name + ".js").toString(), context, { filename: name });
  }
  const layers = await Promise.all(fs.readdirSync(file("base")).filter(name => /^\d+-.*\.png$/i.test(name))
    .map(async filename => ({ filename, image: await loadImage(file("base/" + filename)) })));
  const rig = new window.DressLabRig({canvas, layers, config: JSON.parse(read("rig/rig.json"))});
  rig.prepareFastSprites();
  const shape = window.dressLabBodyShape = new window.DressLabBodyShape(rig);
  const wardrobe = new window.DressLabWardrobe(rig);
  await wardrobe.loadCollection();
  function wear(...ids) {
    wardrobe.unequipAll();
    for (const id of ids) assert.ok(wardrobe.setEquipped(true, id), id);
  }
  assert.deepEqual(Object.keys(wardrobe.loadErrors), []);
  wear("cherry-ruffles", "cherry-blouse");
  const eyes = new window.DressLabEyes(rig, canvas);
  eyes.bodyShape = shape;
  await eyes.load();
  const face = new window.DressLabFace(rig, shape, eyes);
  const facial = window.DressLabFacialCare, hair = window.DressLabHairCare;
  facial.bind(rig, shape);
  hair.bind(rig, shape);
  const spa = window.DressLabRelaxation;
  spa.bind(rig, shape);
  await Promise.all(loaded);
  await new Promise(resolve => setImmediate(resolve));
  rig.render();
  const state = hair.getState;
  function hairPixels() {
    rig.render();
    return Buffer.from(rig.ctx.getImageData(100,490,460,200).data);
  }
  const untreated = hairPixels();
  const salon = process.argv.includes("--salon-preview") && createCanvas(1400, 900);
  function sample(i, label) {
    if (!salon) return;
    rig.render();
    const ctx = salon.getContext("2d");
    const x = (i % 5) * 280, y = i < 5 ? 0 : 450;
    ctx.fillStyle = "#fffdfa";
    ctx.fillRect(x, y, 280, 450);
    ctx.fillStyle = (i < 5 ? ["#f6ebe6","#f8eff8","#eef3fe","#e3f3f7","#f9f0e6"] :
      ["#e9e9f4","#f8ecf7","#f9efdb","#e5f5f1","#fce7ed"])[i % 5];
    ctx.fillRect(x + 4, y + 4, 272, 374);
    ctx.drawImage(canvas, 9, 351, 640, 880, x + 4, y + 4, 272, 374);
    ctx.font = 'bold 24px "Noto Sans CJK KR", sans-serif';
    ctx.textAlign = "center";
    ctx.fillStyle = "#493a44";
    ctx.fillText(label, x + 140, y + 423);
  }
  sample(0, "케어 전");
  const emit = (name, detail) => window.dispatchEvent(new CustomEvent("dresslab:" + name, { detail }));
  const pointer = (type, x, y) => events.dispatchEvent(Object.assign(new Event(type),
    { clientX: 58 + x / 2, clientY: -77 + y / 2, pointerId: 1, isPrimary: true, button: 0 }));
  const stroke = points => {
    pointer("pointerdown", ...points[0]);
    for (const point of points.slice(1)) pointer("pointermove", ...point);
    pointer("pointerup", ...points.at(-1));
  };
  assert.equal(hair.styles.length, 15);
  assert.equal(hair.selectStyle("buns"), false);
  assert.equal(hair.setColor("#abcdef"), false);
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
  assert.equal(state().appearance, "bedhead");
  for (let i = 0; i < 20 && state().appearance === "bedhead"; i++) {
    emit("hair-tool-key", { tool: "shampoo" });
  }
  assert.equal(state().step, 0, "whole foam appears before shampoo finishes");
  assert.equal(state().appearance, "foam");
  assert.ok(state().overallProgress * 3 >= .55);
  const sweep = [[133,851],[111,707],[178,580],[280,520],[403,525],[495,573],
    [530,715],[521,858],[515,655],[398,623],[291,640],[161,654]];
  for (const step of [0,1]) {
    for (let pass = 0; pass < 3 && state().step === step; pass++) stroke(sweep);
    const effects = hairPixels();
    assert.ok(!untreated.equals(effects) && !foam.equals(effects));
    assert.equal(state().step, step+1);
    assert.equal(state().style, null);
    assert.equal(state().appearance, step ? "wet" : "foam");
    if (step === 0) {
      sample(1, "샴푸");
      stroke([[125,830],[117,700],[177,580],[285,510]]);
      assert.equal(state().step, 1);
      assert.ok(!effects.equals(hairPixels()), "rinse exposes wet locks");
      sample(2, "헹구는 중");
    } else sample(3, "젖은 머리");
  }
  for (let i = 0; i < 25 && state().phase !== "style"; i++) {
    emit("hair-tool-key", { tool: "dryer" });
  }
  assert.equal(state().overallProgress, 1);
  assert.equal(state().style, "bob");
  sample(4, "드라이 완료");
  assert.equal(hair.setColor("tomato"), false);
  assert.equal(hair.setColor("#abc"), false);
  assert.equal(state().color, null);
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
  const looks = {
    "pixie": ["stripe-socks", "thunder-tee", "plaid", "combat", "beret"],
    "twin-flip": ["varsity-socks", "lemon-polo", "tennis", "varsity", "court"],
    "daisy": ["rib-socks", "meadow", "sunhat", "loafer"],
    "drills": ["lace-socks", "lace-corset", "nocturne", "bonnet", "ballet"],
    "pearl-bun": ["midnight-socks", "luna", "tiara", "victorian"],
    "rose-long": ["stripe-socks", "harlequin", "combat"],
    "curly": ["rib-socks", "daisy-blouse", "denim", "trench", "newsboy", "shearling", "round-glasses"],
    "jelly": ["lace-socks", "crystal", "snow-fur", "slipper"],
    "wolf": ["varsity-socks", "breeze-tee", "camel", "high-top", "cat-knit", "muffler"],
    "bubble": ["lace-socks", "berry-gingham", "picnic", "heart-bow", "mary-jane"],
    "bob": ["lace-socks", "cafe", "mary-jane", "beret"],
    "waves": ["polka", "round-glasses", "loafer"],
    "braids": ["daisy-blouse", "cornflower", "court"],
    "buns": ["thunder-tee", "orbit", "high-top"],
    "hime": ["lace-corset", "frost", "slipper"]
  };
  const mannequin = process.argv.includes("--looks") && createCanvas(1650, 1800);
  const gallery = mannequin && mannequin.getContext("2d");
  const sheet = createCanvas(1500, 1458), draw = sheet.getContext("2d");
  const renders = new Set();
  draw.fillStyle = "white";
  draw.fillRect(0, 0, sheet.width, sheet.height);
  for (const [i, style] of hair.styles.entries()) {
    assert.ok(hair.selectStyle(style.id));
    assert.equal(state().style, style.id);
    const pair = face.eyeShapes[(i%5)+1].id;
    assert.ok(await face.selectEyeParts(pair, pair));
    wear(...looks[style.id]);
    window.DressLabRooms.current = "dress";
    eyes.centerGaze();
    rig.render();
    if (gallery && i >= 5) {
      const col = (i-5)%5, row = Math.floor((i-5)/5);
      gallery.fillStyle = ["#f9f1ea","#edf6ed","#efeffa","#fcecf2","#fff4e2"][col];
      gallery.fillRect(col*330, row*900, 330, 900);
      gallery.drawImage(canvas, 0, 300, 660, 1800, col*330, row*900, 330, 900);
    }
    window.DressLabRooms.current = "care";
    rig.render();
    const pixels = rig.ctx.getImageData(296,545,60,50).data;
    assert.ok(pixels.some(n => n < 220));
    renders.add(Buffer.from(pixels).toString("base64"));
    draw.setTransform(1,0,0,1,0,Math.floor(i/5)*486);
    draw.fillStyle = ["#f9f1ea","#fef0f3","#efeffa","#fff4e2","#f6eff9"][i%5];
    draw.fillRect(300*(i%5) + 4, 4, 292, 402);
    draw.drawImage(canvas, 9, 351, 640, 880, 300*(i%5) + 4, 4, 292, 402);
    draw.fillStyle = "#412f3a";
    draw.font = 'bold 28px "Noto Sans CJK KR", sans-serif';
    draw.textAlign = "center";
    draw.fillText(style.label, 300*(i%5) + 150, 457);
    const spot = (x, y) => Buffer.from(rig.ctx.getImageData(x, y, 5, 5).data);
    const [sx, sy] = [[502,628], [181,517], [330,810], [330,800], [99,997],
      [328,849], [132,499], [323,445], [96,562], [329,409], [137,673], [328,849],
      [328,849], [328,849], [129,828]][i];
    const ornament = spot(sx, sy), skin = spot(328, 849), original = hairPixels();
    const [name, color] = hair.colors[[0,5,2,6,4][i%5]];
    assert.ok(hair.setColor(color));
    assert.ok(!original.equals(hairPixels()), "each style takes dye");
    assert.ok(ornament.equals(spot(sx, sy)), style.id + " preserves ornaments and face");
    assert.ok(skin.equals(spot(328, 849)), "skin does not take dye");
    if (i < 5) sample(5+i, name + " · " + style.label);
    assert.ok(hair.setColor(null));
    assert.ok(original.equals(hairPixels()), "restore the exact natural shade");
  }
  assert.equal(renders.size, hair.styles.length);
  if (gallery) {
    fs.writeFileSync(file("docs/layered-looks.webp"), mannequin.toBuffer("image/webp", 93));
  }
  if (salon) {
    fs.mkdirSync(file("docs"), {recursive:true});
    fs.writeFileSync(file("docs/hair-salon.png"), salon.toBuffer("image/png"));
  }
  if (refresh) {
    fs.mkdirSync(file("docs"), {recursive:true});
    fs.writeFileSync(file("docs/hair-styles.png"), sheet.toBuffer("image/png"));
  }
  assert.ok(hair.setColor("#4567AF"));
  assert.ok(hair.selectStyle("hime"));
  assert.equal(state().color, "#4567af");
  assert.ok(hair.selectStyle("braids"));
  const dyed = hairPixels();
  emit("care-tab-change", { tab: "hair" });
  assert.equal(state().phase, "style", "tapping the same tab stays unlocked");
  window.DressLabCareRoom.currentTab = "facial";
  emit("care-tab-change", { tab: "facial" });
  rig.render();
  assert.equal(facial.active, true);
  assert.equal(state().phase, "brush");
  assert.equal(hair.selectStyle("bob"), false);
  const crown = () => Buffer.from(rig.ctx.getImageData(224,453,214,18).data);
  const banded = crown();
  assert.ok(banded.some((v,i) => i%4 === 3 && v > 0), "hair visible during facial care");
  assert.ok(rig.ctx.getImageData(329,610,1,1).data[0] > 235, "forehead is clear");
  assert.ok(css.get("--facial-camera").includes("scale("));
  for (const y of [519, 547, 650, 719, 830]) {
    const onScreen = facial.foreheadY(y);
    assert.ok(onScreen >= 583 && Math.abs(facial.treatmentPoint(58 + 329/2, -77 + onScreen/2).y - y) < 1e-6);
  }
  const preview = process.argv.includes("--spa-preview") && createCanvas(1500, 482);
  function scene(index, title, color) {
    rig.render();
    if (!preview) return;
    const c = preview.getContext("2d");
    c.fillStyle = "#fffcf8";
    c.fillRect(300 * index, 0, 300, 482);
    c.fillStyle = color;
    c.fillRect(300 * index + 4, 4, 292, 412);
    c.drawImage(canvas, 9, 304, 640, 903, 300 * index + 4, 4, 292, 412);
    c.fillStyle = "#593f46";
    c.font = 'bold 24px "Noto Sans CJK KR", sans-serif';
    c.textAlign = "center";
    c.fillText(title, 300 * index + 150, 458);
  }
  scene(0, "페이셜 케어", "#f4e7e9");
  window.DressLabRooms.current = "dress";
  emit("room-change", {room:"dress"});
  rig.render();
  assert.equal(state().style, "braids");
  assert.ok(dyed.equals(hairPixels()));
  assert.ok(rig.ctx.getImageData(329,555,1,1).data[0] < 235);
  assert.ok(banded.equals(crown()), "same dyed hair above the band");
  facial.setCustomer("second");
  assert.equal(state().style, null);
  assert.equal(state().color, null);
  facial.setCustomer("temporary-customer");
  assert.equal(state().style, "braids");
  window.DressLabRooms.current = "care";
  window.DressLabCareRoom.currentTab = "hair";
  emit("room-change", {room:"care"});
  rig.render();
  assert.equal(state().selectedTool, "brush");
  assert.equal(state().color, "#4567af");
  assert.equal(hair.selectStyle("bob"), false);
  assert.equal(hair.setColor(null), false);
  stroke([[320,525]]);
  stroke([[320,745],[320,864]]);
  stroke([[250,590],[430,590]]);
  stroke([[320,630],[320,480]]);
  assert.equal(state().overallProgress, 0, "taps, face, horizontal and upward strokes do not count");
  stroke([[310,490],[310,653]]);
  assert.equal(state().overallProgress, .5);
  facial.setCustomer("second");
  facial.setCustomer("temporary-customer");
  assert.equal(state().overallProgress, .5, "save a partial brushing");
  stroke([[296,492],[296,636]]);
  assert.equal(state().phase, "style");
  assert.ok(dyed.equals(hairPixels()));
  window.DressLabRooms.current = "dress";
  emit("room-change", {room:"dress"});
  window.DressLabRooms.current = "care";
  emit("room-change", {room:"care"});
  assert.equal(state().phase, "brush");
  emit("hair-tool-key", {tool:"brush"});
  emit("hair-tool-key", {tool:"brush"});
  assert.equal(state().phase, "style");
  saved.set("dresslab-v2:hair-care:v1:old", JSON.stringify({step:3,style:"waves"}));
  facial.setCustomer("old");
  assert.equal(state().color, null);
  assert.equal(state().phase, "brush");
  assert.equal(state().style, "waves");
  facial.setCustomer("temporary-customer");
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
  // Finishing facial care must reveal the same dyed style and keep the two
  // palettes independent when brushing becomes required again.
  shape.setShape({ head: 100, neck: 100 });
  rig.setFrame({ torso: 0 }, { x: 0, y: 0, scaleX: 1, scaleY: 1 });
  window.DressLabCareRoom.currentTab = "facial";
  emit("care-tab-change", { tab: "facial" });
  facial.dirt.fill(0);
  for (const id of Object.keys(facial.careWork)) facial.careWork[id] = 120;
  assert.ok(facial.finishPhase());
  assert.ok(facial.selectMakeup("cherry"));
  rig.render();
  assert.ok(css.get("--makeup-camera").includes("scale("));
  assert.ok(dyed.equals(hairPixels()));
  assert.equal(state().color, "#4567af");
  window.DressLabCareRoom.currentTab = "hair";
  emit("care-tab-change", { tab: "hair" });
  assert.equal(state().phase, "brush");
  assert.equal(facial.getState().makeup.liner.shape, 1);
  assert.equal(facial.clearMakeup(), false);
  const makeup = facial.getState().makeup;
  const expression = face.state.expression;
  const tab = name => {
    window.DressLabCareRoom.currentTab = name;
    emit("care-tab-change", { tab: name });
  };
  tab("relaxation");
  const use = tool => {
    assert.ok(spa.select(tool));
    emit("relaxation-tool-key", {tool});
    assert.equal(rig.relaxation.resting, true);
  };
  use("spa-towel");
  scene(1, "따뜻한 타월", "#f9e6d8");
  use("spa-towel");
  use("oil");
  scene(2, "마사지 오일", "#faefd6");
  use("oil");
  use("stones");
  scene(3, "온열 스톤", "#e5efea");
  use("stones");
  assert.ok(spa.getState().complete);
  assert.equal(face.visualExpression.left, 1);
  assert.equal(face.state.expression, expression);
  assert.ok(css.get("--spa-camera").includes("scale("));
  tab("facial");
  assert.ok(dyed.equals(hairPixels()));
  assert.equal(face.visualExpression.left, 0);
  tab("relaxation");
  assert.equal(spa.getState().phase, "free");
  spa.select("candle");
  scene(4, "아로마 휴식", "#f0e7f8");
  assert.ok(spa.getState().aroma);
  if (preview) {
    fs.mkdirSync(file("docs"), { recursive: true });
    fs.writeFileSync(file("docs/relaxation.webp"), preview.toBuffer("image/webp", 93));
  }
  tab("facial");
  assert.equal(rig.relaxation.active, false);
  assert.equal(spa.getState().aroma, false);
  assert.deepEqual(facial.getState().makeup, makeup);
  assert.ok(dyed.equals(hairPixels()));
  window.DressLabRooms.current = "dress";
  emit("room-change", {room:"dress"});
  window.DressLabRooms.current = "care";
  emit("room-change", {room:"care"});
  rig.render();
  assert.equal(facial.getState().phase, "removal");
  assert.ok(banded.equals(crown()), "dyed hair visible during removal too");
  console.log("PASS: spa overlays, temporary expression, preserved hair, makeup and facial headband");
  console.log("PASS: wash sprites, brushing on return, 15 styles, dye, accessories, keyboard, wardrobe and saved customers");
}
run().catch(e => { console.error(e); process.exitCode = 1; });
