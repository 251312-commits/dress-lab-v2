// Run with node tests/guest-dialogue.cjs. No network, renderer or DOM required.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const window = {};
for (const file of ["clothes/studio/catalog","rig/eye-shapes","rig/expressions","ui/outfit-review",
                    "guests/content","guests/dialogue","guests/visits"]) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..",file+".js"), "utf8"), { window });
}
const { createGuest, respond, band } = window.DressLabVisits;
const { summarize } = window.DressLabReview;
const data = window.DressLabGuestContent;
const catalog = [...window.DressLabStudio.map(x => x.item)];
for (const folder of fs.readdirSync(path.join(__dirname, "../clothes"))) {
  const file = path.join(__dirname, "../clothes", folder, "item.json");
  if (fs.existsSync(file)) catalog.push(require(file));
}
const items = catalog.map(item => ({ ...item, slot:item.group, ready:true, equipped:true }));
const ids = new Set(items.map(i => i.id));
const tags = new Set(items.flatMap(i => i.tags.map(t => t.slice(1))));
for (const id of [...data.outfits.flat(), ...data.memories.map(m => m[0])]) assert.ok(ids.has(id), id);
for (const tag of data.tastes.flat()) assert.ok(tags.has(tag), tag);
for (const rule of window.DressLabGuestLines) {
  assert.ok(window.DressLabExpressions.expressions.some(e => e.id === rule.expression));
  if (rule.item) assert.ok(ids.has(rule.item));
  if (rule.tag) assert.ok(tags.has(rule.tag));
  if (rule.reason) assert.ok(data.visits.some(trip => trip.id === rule.reason));
}
const make = others => createGuest(others, ids, ["bob","buns","pixie"]);
const line = (g,event,item,look = summarize(item ? [item] : [])) => {
  const result = respond(g,event,item,look);
  assert.ok(result?.text && !/undefined|null|[{}]/.test(result.text), event);
  assert.ok(result.text.length <= 36, result.text);
  return result.text;
};
for (let run=0; run<24; run++) {
  const queue = [];
  while (queue.length < 3) queue.push(make(queue));
  for (const k of ["id","name","reason","hair"]) assert.equal(new Set(queue.map(g=>g[k])).size, 3);
  const g = queue[0];
  assert.ok(g.likes.every(t => !g.dislikes.includes(t)));
  assert.notEqual(g.favorite, g.avoidColor);
  assert.ok(!g.outfit.includes(g.memory));
  for (const item of items) {
    for (const event of ["wear","remove","raise","dye"]) line(g,event,item);
    line(g,"look",item);
  }
  for (const event of ["clear","look","reason","hint"]) line(g,event);
}
const g = { ...make([]), likes:["레이스"], dislikes:["고딕"], memory:"beret",
            favorite:"레드", avoidColor:"블루", voice:"shy", reason:"trip" };
const lace = items.find(i => i.id === "cherry-ruffles");
const beret = items.find(i => i.id === "beret");
assert.match(line(g,"wear",beret), /할머니/);
assert.doesNotMatch(line(JSON.parse(JSON.stringify(g)),"wear",beret), /할머니/);
const first = line(g,"wear",lace);
assert.match(first,/레이스/);
assert.notEqual(line(g,"wear",lace), first);
assert.match(line({...g, likes:["고딕"],dislikes:["레이스"],history:[]},"wear",lace),/간지러워요/);
assert.match(line(g,"dye",{...lace, color:"#ff0000"}), /레드/);
assert.match(line(g,"dye",{...lace, color:"#0000ff"}), /블루/);
assert.match(line(g,"reason"), /바다/);
assert.equal(band(summarize([])),"empty");
assert.equal(band(summarize(items.filter(i=>["luna","tiara"].includes(i.id)))),"bold");
assert.equal(band(summarize(items.filter(i=>["cafe","heart-bow"].includes(i.id)))),"glam");
console.log("PASS: " + ids.size + " garments, all reactions, queue variety, memories, dye and outfit totals");
