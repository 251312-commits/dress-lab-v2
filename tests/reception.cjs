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
const profile = () => JSON.parse(storage.get("dresslab-v2:reception:v1") || null);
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
  nodes.set("#film-frame",Object.assign(createCanvas(800,1000), {
    setAttribute(){}, addEventListener(){}, animate(){}
  }));
  for(const i of [0,1,2]) $("#shot-"+i).canvas=createCanvas(144,180);
  document.getElementById = id => $("#"+id);
  let png;
  document.createElement = tag => {
    if (tag==="canvas") return createCanvas(1,1);
    if (tag==="a") return {click() {
      assert.match(this.download,/^DressLab-.*\.png$/);
      assert.match(this.href,/^data:image\/png;base64,/);
      png=Buffer.from(this.href.split(",")[1],"base64");
    }};
    return new Element();
  };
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
    "guests/content","guests/dialogue","guests/visits","guests/stories","ui/film-art","ui/studio"]) run(script);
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
  const waitFilm = async mode => {
    const panel = $("#guest-finish");
    for (let count=0;count<500;count++) {
      if (panel.getAttribute("aria-busy")==="false" &&
          (mode ? panel.open && panel.dataset.mode===mode : !panel.open)) return;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error("Studio not ready: " + mode);
  };
  const pending = profile()?.pending;
  run("ui/reception");
  if (pending) await waitFilm("story");
  else await wait();
  return {window, $, wait, waitFilm, wardrobe, shape, download:()=>png};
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
  reload.wardrobe.restoreLook(guest.outfit);
  reload.wardrobe.setEquipped(true,"beret");
  reload.wardrobe.setDyeColor("#FF0000","beret");
  const click = (env,id) => env.$("#"+id).fire("click");
  const preview = (env,name) => {
    if (process.argv.includes("--film")) fs.writeFileSync(path.join(root,"../"+name+".png"),env.$("#film-frame").toBuffer("image/png"));
  };
  const finish = env => env.window.DressLabReception.finish();
  const thumb = (env,i) => env.$("#shot-"+i).canvas.toBuffer("image/png");
  await finish(reload);
  assert.ok(reload.$("#guest-finish").open);
  assert.equal(profile().draft.guest.dyes.beret,"#FF0000");
  assert.equal(profile().draft.guest.body.head,108);
  click(reload,"film-face");
  click(reload,"film-back");
  await reload.waitFilm(null);
  assert.equal(profile().draft,null);
  assert.equal(profile().active,guest.id);
  assert.equal(reload.window.DressLabHairCare.getState().overallProgress,progress);
  assert.equal(reload.window.dressLabFace.getState().expression,guest.face.expression);
  await finish(reload);
  assert.ok(reload.$("#send-guest").disabled);
  click(reload,"send-guest");
  assert.equal(profile().active,guest.id);
  preview(reload,"first-frame");
  click(reload,"film-shutter");
  const one = thumb(reload,0);
  assert.equal(profile().draft.shots.length,1);
  const resume = await launch();
  click(resume,"accept-guest");
  await resume.waitFilm("camera");
  assert.ok(thumb(resume,0).equals(one));
  click(resume,"pose-next");
  click(resume,"film-face");
  resume.$("#film-lean").value = 8;
  resume.$("#film-lean").fire("input");
  resume.$("#film-joint").value = "elbowL";
  resume.$("#film-joint").fire("change");
  assert.equal(resume.$("#film-lean").max,100);
  resume.$("#film-lean").value = 23;
  resume.$("#film-lean").fire("input");
  click(resume,"film-crop");
  preview(resume,"second-frame");
  click(resume,"film-shutter");
  const two = thumb(resume,1);
  assert.equal(profile().draft.shots[1].angles.torso,8);
  assert.equal(profile().draft.shots[1].angles.elbowL,23);
  assert.ok(resume.$("#send-guest").disabled);
  click(resume,"film-shutter");
  assert.equal(resume.$("#send-guest").disabled,false);
  click(resume,"shot-0");
  click(resume,"pose-prev");
  click(resume,"film-shutter");
  assert.equal(profile().draft.shots.length,3);
  assert.ok(!thumb(resume,0).equals(one));
  assert.ok(thumb(resume,1).equals(two));
  const final = [0,1,2].map(i=>thumb(resume,i));
  click(resume,"film-save");
  assert.ok(resume.download().length > 20000);
  click(resume,"send-guest");
  await resume.waitFilm("story");
  assert.equal(profile().active,null);
  assert.equal(profile().pending,guest.id);
  assert.equal(profile().archive.length,1);
  assert.deepEqual(profile().queue.slice(0,2),[first.queue[0],first.queue[2]]);
  assert.ok(!first.queue.some(g=>g.name===profile().queue[2].name));
  assert.ok(!Array.from(storage.keys()).some(key=>key.endsWith(guest.id)));
  assert.ok(storage.has("dresslab-v2:facial-care:v4"));
  const after = await launch();
  assert.equal(after.$("#story-line").textContent,profile().archive[0].story.lines[0][1]);
  click(after,"story-next");
  click(after,"story-prev");
  preview(after,"first-story");
  for(const line of profile().archive[0].story.lines) click(after,"story-next");
  await after.waitFilm(null);
  assert.equal(profile().pending,null);
  const undisturbed = profile();
  click(after,"open-album");
  await after.waitFilm("album");
  for(const i of [0,1,2]) assert.ok(thumb(after,i).equals(final[i]),"photo "+i+" after reload");
  click(after,"film-save");
  assert.ok(resume.download().equals(after.download()));
  click(after,"replay-story");
  await after.waitFilm("story");
  click(after,"film-back");
  await after.waitFilm("album");
  click(after,"film-back");
  await after.waitFilm(null);
  assert.deepEqual(profile(),undisturbed);
  click(after,"accept-guest");
  assert.equal(after.window.DressLabHairCare.getState().overallProgress,0);
  assert.equal(after.window.DressLabRelaxation.getState().overallProgress,0);
  assert.equal(after.wardrobe.getItemState("beret").color,after.wardrobe.defaultColor("beret"));
  assert.equal(after.window.DressLabFacialCare.customerId,first.queue[0].id);
  // Second visit links to the first. The third brings the first guest back.
  for(const n of [2,3]) {
    await finish(after);
    for(let i=0;i<3;i++) click(after,"film-shutter");
    click(after,"send-guest");
    await after.waitFilm("story");
    const record = profile().archive.at(-1);
    assert.ok(record.story.contactId);
    assert.ok(record.story.lines.some(line=>line[2]==="contact"));
    for(const line of record.story.lines) {
      if (line[2]==="contact") preview(after,"linked-story");
      click(after,"story-next");
    }
    await after.waitFilm(null);
    if(n===2) click(after,"accept-guest");
  }
  assert.equal(profile().archive.length,3);
  const returned = profile().queue.at(-1);
  assert.equal(returned.previousId,guest.id);
  assert.equal(returned.personId,guest.id);
  assert.notEqual(returned.id,guest.id);
  assert.notEqual(returned.reason,guest.reason);
  after.$(".file-tabs").children[2].fire("click");
  await after.wait();
  click(after,"accept-guest");
  assert.equal(after.wardrobe.getItemState("beret").color,"#FF0000");
  assert.equal(after.shape.head,108);
  after.wardrobe.setDyeColor("#0000FF","beret");
  assert.equal(profile().archive[0].guest.dyes.beret,"#FF0000");
  console.log("PASS: profiles, care, shooting, retakes, reload, album, story replay, linked guests and return");
}
// Generate examples from the actual shutter and gallery scene, with no UI mockups.
async function samples() {
  const first = await launch();
  const data = profile(), guest = data.queue[0];
  const { window } = first;
  Object.assign(guest, {
    name:"서우", reason:"date", hair:"waves", hairColor:"#815044",
    makeup:"apricot", skin:"#FAEDED",
    outfit:["meadow","mary-jane","beret"], dyes:{beret:"#99364f", "mary-jane":"#883b48"}
  });
  Object.assign(guest.face, {eyeShape:"eyes01", irisShape:"eyes03", eyeColor:"#6C5049", mouthShape:"smile"});
  storageAPI.setItem("dresslab-v2:reception:v1",JSON.stringify(data));
  const env = await launch(), click = id => env.$("#"+id).fire("click");
  click("accept-guest");
  await env.window.DressLabReception.finish();
  assert.equal(profile().draft.guest.hairColor,guest.hairColor);
  assert.ok(profile().draft.guest.cosmetics.makeup.lip);
  click("film-shutter");
  click("film-crop");
  click("film-shutter");
  click("film-shutter");
  click("film-save");
  const strip = await loadImage(env.download());
  assert.equal(strip.width,1932);
  const sample = createCanvas(1152,596);
  sample.getContext("2d").drawImage(strip,0,0,sample.width,sample.height);
  fs.writeFileSync(path.join(root,"docs/mirror-roll.webp"),sample.toBuffer("image/webp",90));
  click("send-guest");
  await env.waitFilm("story");
  const panel = createCanvas(480,600);
  panel.getContext("2d").drawImage(env.$("#film-frame"),0,0,480,600);
  fs.writeFileSync(path.join(root,"docs/gallery-story.webp"),panel.toBuffer("image/webp",90));
  const contact = createCanvas(900,1125);
  window.DressLabGuestContent.visits.forEach(({id},i) => {
    contact.getContext("2d").drawImage(window.DressLabFilmArt.backdrop(id),i%3*300,Math.floor(i/3)*375,300,375);
  });
  fs.writeFileSync(path.join(root,"../locations.png"),contact.toBuffer("image/png"));
}
(process.argv.includes("--samples") ? samples() : test()).catch(e=>{
  console.error(e);
  process.exitCode=1;
});
