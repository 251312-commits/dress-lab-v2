// Exercise the actual rig, wardrobe, speech and care modules with a small
// event fixture for the reception controls. Requires Node and @napi-rs/canvas.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createCanvas, Image, Path2D, loadImage } = require("@napi-rs/canvas");
const root = path.resolve(__dirname,"..");
const read = name => fs.readFileSync(path.join(root,name.split("?")[0]));
const storage = new Map();
const profile = () => JSON.parse(storage.get("dresslab-v2:reception:v1"));
const storageAPI = {
  setItem: (k,v) => storage.set(k,v), getItem: k => storage.get(k) ?? null, removeItem: k => storage.delete(k)
};
class Element extends EventTarget {
  constructor() { super(); this.dataset = {}; this.attributes = new Map(); this.children = []; }
  setAttribute(k,v) { this.attributes.set(k,v); }
  hasAttribute(k) { return this.attributes.has(k) || (k === "data-guest" && !!this.dataset.guest); }
  toggleAttribute(k,v) { if (v) this.setAttribute(k,""); else this.removeAttribute(k); }
  removeAttribute(k) { this.attributes.delete(k); }
  getAttribute(k) { return this.attributes.get(k); }
  appendChild() {}
  insertBefore() {}
  replaceChildren(...values) { this.children = values; }
  querySelector(key) { return key === "canvas" ? this.canvas : this; }
  querySelectorAll() { return []; }
  setPointerCapture() {}
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  closest() { return this; }
  fire(type, data) { this.dispatchEvent(Object.assign(new Event(type), data)); }
}
async function launch() {
  const window = new EventTarget(), document = new EventTarget(), nodes = new Map();
  const $ = key => {
    if (!nodes.has(key)) nodes.set(key,new Element());
    return nodes.get(key);
  };
  const canvas = createCanvas(1206,2622), events = new Element();
  Object.assign(canvas, {
    addEventListener:events.addEventListener.bind(events), dataset:{}, style:{getPropertyValue(){},setProperty(){}},
    getAttribute(){}, setAttribute(){}, removeAttribute(){}
  });
  nodes.set("#character",canvas);
  nodes.set("#guest-portrait", Object.assign(createCanvas(660,770),{ setAttribute(){} }));
  $("#guest-finish").canvas = createCanvas(720,1800);
  document.getElementById = id => $("#"+id);
  document.createElement = tag => tag === "canvas" ? createCanvas(1,1) : new Element();
  window.matchMedia = () => ({matches:true});
  window.DressLabRooms = { current:"reception", setRoom(room) {
    this.current = room;
    window.dispatchEvent(new CustomEvent("dresslab:room-change", {detail:{room}}));
  }};
  window.DressLabCareRoom = {currentTab:"hair"};
  class LocalImage extends Image { set src(name) { super.src = read(name); } }
  const ctx = {window,document,console,Path2D,Image:LocalImage,
    localStorage:storageAPI,matchMedia:window.matchMedia,CustomEvent,performance,
    setTimeout,clearTimeout,requestAnimationFrame:() => 1,cancelAnimationFrame:() => {},
    fetch: async name => ({ok:true, json:async () => JSON.parse(read(name))})};
  const run = file => vm.compileFunction(read(file+".js").toString(),Object.keys(ctx),{filename:file})(...Object.values(ctx));
  for (const script of ["rig/rig","rig/skin-tone","rig/makeup","rig/eye-shapes","rig/eyes",
    "rig/expressions","rig/speech","rig/face","rig/body-shape","clothes/studio/catalog",
    "clothes/wardrobe","ui/makeup","ui/facial-care","ui/hair-care","ui/relaxation","ui/outfit-review",
    "guests/content","guests/dialogue","guests/visits"]) run(script);
  const layers = await Promise.all(fs.readdirSync(path.join(root,"base")).filter(name=>/^\d+-/.test(name))
    .map(async filename => ({filename,image:await loadImage(read("base/"+filename))})));
  const rig = window.dressLabRig = new window.DressLabRig({canvas,layers,config:JSON.parse(read("rig/rig.json"))});
  rig.prepareFastSprites();
  window.dressLabSkinTone = new window.DressLabSkinTone(rig);
  const shape = window.dressLabBodyShape = new window.DressLabBodyShape(rig);
  const wardrobe = window.dressLabWardrobe = new window.DressLabWardrobe(rig);
  await wardrobe.load();
  wardrobe.collectionReady = wardrobe.loadCollection();
  const eyes = window.dressLabEyes = new window.DressLabEyes(rig,canvas);
  eyes.bodyShape = shape;
  await eyes.load();
  window.dressLabFace = new window.DressLabFace(rig,shape,eyes);
  window.DressLabFacialCare.bind(rig,shape);
  window.DressLabHairCare.bind(rig,shape);
  window.DressLabRelaxation.bind(rig,shape);
  document.querySelector = $;
  const wait = async () => {
    for (let count=0;count<500;count++) {
      if ($(".file-paper").getAttribute("aria-busy")==="false") return;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error("Guest portrait not ready");
  };
  run("ui/reception");
  await wait();
  return {window, $, wait, wardrobe, shape};
}
async function test() {
  const {window, $, wait, wardrobe, shape} = await launch();
  const desk = $("#reception"), accept = $("#accept-guest"), photo = $("#guest-portrait");
  const tabs = $(".file-tabs").children;
  const first = profile();
  assert.equal(tabs.length,3);
  assert.equal(first.active,null);
  assert.equal($("#stage").inert,true);
  assert.equal($(".file-name").textContent,first.queue[0].name);
  const previews = createCanvas(990,385);
  const collect = i => previews.getContext("2d").drawImage(photo,i*330,0,330,385);
  collect(0);
  const swipe = {isPrimary:true, pointerId:2, clientY:190, button:0};
  $(".file-paper").fire("pointerdown",{...swipe,clientX:260});
  $(".file-paper").fire("pointerup",{...swipe,clientX:70});
  await wait();
  assert.equal(profile().index,1);
  collect(1);
  tabs[2].fire("click");
  await wait();
  collect(2);
  if (process.argv.includes("--portraits")) {
    fs.writeFileSync(path.join(root,"docs/guest-portraits.webp"),previews.toBuffer("image/webp",92));
  }
  desk.fire("keydown",{key:"ArrowLeft"});
  desk.fire("keydown",{key:"ArrowLeft"});
  desk.fire("keydown",{key:"ArrowRight"});
  await wait();
  const guest = first.queue[1];
  assert.equal($(".file-name").textContent,guest.name);
  assert.equal(window.DressLabFacialCare.customerId,"temporary-customer");
  assert.deepEqual(profile().queue,first.queue);
  const before = photo.toBuffer("image/png");
  assert.ok(before.length > 20000);
  accept.fire("click");
  assert.equal(profile().active,guest.id);
  assert.equal(window.DressLabFacialCare.customerId, guest.id);
  assert.equal(window.DressLabHairCare.getState().appearance,guest.hair);
  assert.equal(window.DressLabRooms.current,"dress");
  assert.deepEqual([...wardrobe.equippedIds],guest.outfit);
  assert.equal(window.dressLabSkinTone.getColor(),guest.skin);
  assert.equal(window.dressLabFace.getState().eyeShape,guest.face.eyeShape);
  const words = () => $("#ui-dialog-text").textContent;
  const greeting = words();
  wardrobe.setEquipped(true,"beret");
  assert.notEqual(words(),greeting);
  assert.equal(window.dressLabFace.speech.text,words());
  wardrobe.setDyeColor("#FF0000","beret");
  assert.match(words(),/레드/);
  window.DressLabReception.talk();
  $("#guest-talk").dataset.ask = "hint";
  $("#guest-talk").fire("click");
  assert.ok(words().includes(guest.likes[0]));
  shape.setShape({head:108});
  window.DressLabRooms.setRoom("care");
  window.dressLabRig.render();
  window.dispatchEvent(new CustomEvent("dresslab:hair-tool-key",{detail:{tool:"shampoo"}}));
  const progress = window.DressLabHairCare.getState().overallProgress;
  assert.ok(progress>0);
  window.DressLabCareRoom.currentTab = "relaxation";
  window.dispatchEvent(new CustomEvent("dresslab:care-tab-change",{detail:{tab:"relaxation"}}));
  window.dispatchEvent(new CustomEvent("dresslab:relaxation-tool-key",{detail:{tool:"spa-towel"}}));
  const spa = window.DressLabRelaxation.getState();
  assert.equal(spa.customerId,guest.id);
  assert.ok(spa.overallProgress>0);
  window.DressLabRooms.setRoom("reception");
  await wait();
  assert.equal(desk.hidden,false);
  assert.equal(profile().active,guest.id);
  const reload = await launch();
  reload.$("#accept-guest").fire("click");
  assert.equal(reload.shape.head,108);
  assert.equal(reload.wardrobe.equippedIds.at(-1),"beret");
  assert.equal(reload.wardrobe.getItemState("beret").color,"#FF0000");
  assert.equal(reload.window.DressLabHairCare.getState().overallProgress,progress);
  assert.equal(reload.window.DressLabRelaxation.getState().overallProgress,spa.overallProgress);
  reload.wardrobe.unequipAll();
  assert.deepEqual(profile().queue[1].outfit,[]);
  reload.window.DressLabReception.finish();
  assert.ok(reload.$("#guest-finish").open);
  reload.$("#send-guest").fire("click");
  await reload.wait();
  assert.equal(profile().active,null);
  assert.deepEqual(profile().queue.slice(0,2),[first.queue[0],first.queue[2]]);
  assert.ok(!first.queue.some(g=>g.name===profile().queue[2].name));
  assert.ok(!Array.from(storage.keys()).some(key=>key.endsWith(guest.id)));
  assert.ok(storage.has("dresslab-v2:facial-care:v4"));
  reload.$("#accept-guest").fire("click");
  assert.equal(reload.window.DressLabHairCare.getState().overallProgress,0);
  assert.equal(reload.window.DressLabRelaxation.getState().overallProgress,0);
  assert.equal(reload.wardrobe.getItemState("beret").color,reload.wardrobe.defaultColor("beret"));
  assert.equal(reload.window.DressLabFacialCare.customerId,first.queue[0].id);
  console.log("PASS: rendered profiles, rapid paging, acceptance, speech, care, reload, departure and next guest");
}
test().catch(e=>{console.error(e); process.exitCode=1;});
