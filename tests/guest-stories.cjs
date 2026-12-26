// No DOM needed. Verify every playable visit, feedback and cross-visit link.
"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const assert = require("node:assert/strict");
const window = {};
for(const file of ["clothes/studio/catalog","rig/eye-shapes","ui/outfit-review",
  "guests/content","guests/visits","guests/stories"]) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"..",file+".js"),"utf8"),{window});
}
const items = window.DressLabStudio.map(({item})=>item);
const available = new Set(items.map(i=>i.id)), hair = ["waves","buns","bob"];
const {story, returnLine, refill} = window.DressLabStories;
const guest = { ...refill([],null,[],available,hair), id:"guest-1",personId:"guest-1",
  name:"다희", outfit:["meadow","beret"], dyes:{beret:"#FF0000",meadow:"#BCD9CB"},
  likes:["울"],dislikes:["고딕"],favorite:"레드",avoidColor:"블랙" };
const earlier = {guest:{...guest, name:"은지", outfit:["beret"], personId:"guest-2",id:"guest-2"}};
const recent = {guest:{...guest, name:"해솔", personId:"guest-3",id:"guest-3",outfit:["luna"]}};
const titles = new Set();
for (const {id} of window.DressLabGuestContent.visits) {
  const who = {...guest,reason:id};
  const first = story(who,items,[]);
  titles.add(first.title);
  assert.equal(first.contactId,null);
  assert.ok(first.place);
  assert.ok(returnLine({guest:who}));
  assert.equal(first.lines.at(-1)[0],guest.name);
  assert.match(first.lines[2][1],/리본 베레모.*레드/);
  const linked = story(who,items,[earlier,recent,{guest:who}]);
  assert.equal(linked.contactId,earlier.guest.id);
  assert.ok(linked.lines.some(([name,text,focus])=>name.includes("은지") && text.includes("리본 베레모") && focus==="contact"));
  assert.equal(linked.lines.length,first.lines.length+1);
  const bare = story({...who,outfit:[]},items,[]);
  const dark = story({...who, outfit:["luna"],dyes:{luna:"#000000"}},items,[]);
  assert.match(dark.lines[2][1],/달빛 궁정 드레스.*낯설/);
  for (const result of [first,linked,bare,dark]) {
    for (const [speaker,text,focus] of result.lines) {
      assert.ok(text?.length && text.length<80);
      assert.doesNotMatch(speaker+text,/undefined|null|\{|\}/);
      assert.ok(["wide","other","guest","contact"].includes(focus));
    }
  }
}
assert.equal(titles.size,9);
const archive = [{guest},earlier,recent];
const repeat = refill([],recent.guest,archive,available,hair);
assert.equal(repeat.previousId,guest.id);
assert.notEqual(repeat.id,guest.id);
assert.notEqual(repeat.reason,guest.reason);
repeat.dyes.beret="#000000";
assert.equal(guest.dyes.beret,"#FF0000");
console.log("PASS: all 9 stories, clothing reactions, returning character, shared outfit and self exclusion");
