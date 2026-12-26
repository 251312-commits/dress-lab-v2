/* The live doll is borrowed only while a modal covers the editor. A negative
   consists of the frozen outfit and actual angles, expression and framing,
   so a complete roll takes only a few KB and can be developed at any size. */
(() => {
  "use strict";
  const art = window.DressLabFilmArt;
  const $ = id => document.getElementById(id);
  const panel = $("guest-finish"), view = $("film-frame");
  const thumbs = [0,1,2].map(i => $("shot-" + i));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const poses = [
    ["캣워크", { torso:-4, shoulderL:6, elbowL:-9, shoulderR:-25, elbowR:69, wristR:-20, hipL:-9, kneeL:13, hipR:-4 }],
    ["손인사", { torso:4, shoulderR:-62, elbowR:-58, wristR:-15, shoulderL:6, elbowL:8, hipL:6, kneeL:5, hipR:3 }],
    ["한 발 들기", { torso:-6, shoulderL:20, elbowL:12, wristL:-18, shoulderR:-20, elbowR:75, wristR:-30, hipL:-9, kneeL:37, hipR:-7, kneeR:-3 }],
    ["수줍게", { torso:5, shoulderL:-14, shoulderR:12, elbowL:-16, elbowR:19, wristL:9, wristR:-8, hipL:-6, hipR:6 }],
    ["양손 허리", { torso:2, shoulderL:17, elbowL:-68, wristL:27, shoulderR:-17, elbowR:68, wristR:-27, hipL:7, hipR:-7 }],
    ["피날레", { torso:-4, shoulderL:55, elbowL:28, wristL:12, shoulderR:-56, elbowR:-25, wristR:-12, hipL:-10, kneeL:33, hipR:-4 }],
    ["차렷", {}]
  ];
  const faces = [["기본",null],["윙크","wink"],["활짝","happy"],["수줍음","shy"],["놀람","surprised"],["삐침","sulky"]];
  const defaultShot = i => ({ tone:i, pose:i, face:i, angles:{...poses[i][1]}, close:false });
  const validShot = (s,i) => s?.tone === i && Number.isInteger(s.pose) && poses[s.pose] &&
    Number.isInteger(s.face) && faces[s.face] && !!s.angles && typeof s.close === "boolean";
  const frames = [art.surface(), art.surface(), art.surface()];
  const doll = art.surface(600,1050);
  let host, rig, face, entry, slot, shot, page, beat, storyArt, origin;
  let anim = 0, busy = false, lastFace, previousMotion, previousEyes;
  const mode = () => panel.dataset.mode;
  function loading(value) {
    busy = value;
    panel.setAttribute("aria-busy", String(value));
    $("film-back").disabled = value;
  }
  function setMode(value, kicker, title, back) {
    panel.dataset.mode = value;
    $("film-kicker").textContent = kicker;
    $("film-title").textContent = title;
    $("film-back").textContent = back;
    view.setAttribute("aria-label", title);
  }
  function stop() {
    cancelAnimationFrame(anim);
    anim = 0;
  }
  function takeStage() {
    stop();
    loading(true);
    if (panel.open) return;
    previousMotion = window.dressLabMotion?.enabled;
    previousEyes = window.dressLabEyes?.enabled;
    window.dressLabMotion?.pause(true);
    window.dressLabEyes?.setEnabled(false);
    window.dressLabEyes?.centerGaze(true);
    face?.clearPerformance();
    panel.showModal();
  }

  function renderDoll(target, who, spec, angles = spec.angles) {
    const expression = faces[spec.face][1];
    const key = expression || "original";
    if (lastFace !== key && face) {
      face.setState(expression ? { expression } :
        { expression:who.face.expression, mouthShape:who.face.mouthShape });
      face.clearPerformance();
      lastFace = key;
    }
    rig.setFrame(angles, {}, rig.canvas.width / 2 - 329);
    const c = target.getContext("2d");
    c.clearRect(0,0,target.width,target.height);
    c.imageSmoothingQuality = "high";
    c.drawImage(rig.canvas,0,30,1206,2110,0,0,target.width,target.height);
  }
  function develop(i) {
    const spec = entry.shots[i];
    renderDoll(doll, entry.guest, spec);
    art.mirror(frames[i],doll,spec);
    const canvas = thumbs[i].querySelector("canvas");
    canvas.getContext("2d").drawImage(frames[i],0,0,canvas.width,canvas.height);
  }
  async function loadFrames() {
    await host.applyLook(entry.guest,true);
    lastFace = null;
    thumbs.forEach((button,i) => {
      const canvas = button.querySelector("canvas");
      canvas.getContext("2d").clearRect(0,0,canvas.width,canvas.height);
      if (entry.shots[i]) develop(i);
    });
  }
  function roll() {
    const count = entry.shots.length, full = count === 3;
    panel.toggleAttribute("data-complete",full);
    $("film-save").disabled = !full;
    $("send-guest").disabled = !full;
    $("film-count").textContent = mode() === "camera" ? count + " / 3" : (slot + 1) + " / 3";
    thumbs.forEach((button,i) => {
      button.toggleAttribute("data-filled",i < count);
      button.setAttribute("aria-pressed",String(slot === i));
      button.disabled = i > count;
      button.setAttribute("aria-label",(i+1) + "번째 컷" +
        (mode() === "album" ? " 보기" : i < count ? " 다시 찍기" : " 촬영"));
    });
  }
  function paintCamera(angles) {
    renderDoll(doll,entry.guest,shot,angles);
    art.mirror(view,doll,shot);
  }
  function jointControl() {
    const id = $("film-joint").value;
    const { min, max } = rig.config.pivots[id];
    const angle = shot.angles[id] || 0;
    Object.assign($("film-lean"), { min, max, value:angle });
    $("lean-value").textContent = angle + "°";
  }
  function pose(animate) {
    stop();
    jointControl();
    $("pose-label").textContent = poses[shot.pose][0];
    $("film-face").textContent = faces[shot.face][0];
    $("film-face").setAttribute("aria-label","표정 변경 · " + faces[shot.face][0]);
    $("film-crop").setAttribute("aria-label","구도 변경 · " + (shot.close ? "상반신" : "전신"));
    $("film-crop").textContent = shot.close ? "상반신" : "전신";
    $("shutter-label").textContent = (slot+1) + "컷 " + (entry.shots[slot] ? "다시 찍기" : "촬영");
    if (reduced.matches || !animate) return paintCamera();
    const from = { ...rig.angles }, start = performance.now();
    let last = -Infinity;
    function step(now) {
      const t = Math.max(0, Math.min(1, (now-start)/380));
      if (now-last >= 32 || t === 1) {
        last = now;
        const mix = t*t*(3-2*t);
        const angles = {};
        for (const key in from) angles[key] = from[key]*(1-mix)+(shot.angles[key]||0)*mix;
        paintCamera(angles);
      }
      anim = t < 1 ? requestAnimationFrame(step) : 0;
    }
    anim = requestAnimationFrame(step);
  }
  function select(i, animate=false) {
    slot = i;
    roll();
    if (mode() === "album") {
      view.getContext("2d").drawImage(frames[i],0,0);
      return;
    }
    shot = entry.shots[i] ? JSON.parse(JSON.stringify(entry.shots[i])) : defaultShot(i);
    pose(animate);
  }
  function changePose(delta) {
    if (busy || mode() !== "camera") return;
    shot.pose = (shot.pose+delta+poses.length)%poses.length;
    shot.angles = {...poses[shot.pose][1]};
    pose(true);
  }
  async function camera(draft) {
    takeStage();
    entry = draft;
    $("film-joint").value = "torso";
    setMode("camera","DRESS LAB   /   MIRROR",entry.guest.name + "의 런웨이","더 꾸미기");
    await loadFrames();
    select(Math.min(2,entry.shots.length),true);
    loading(false);
    $("film-shutter").focus({preventScroll:true});
  }
  function capture() {
    if (busy || mode() !== "camera" || slot > entry.shots.length) return;
    stop();
    // A tap during a transition records the intended pose, never a half-frame.
    entry.shots[slot] = shot;
    develop(slot);
    host.save();
    if (!reduced.matches) view.animate([{opacity:.18},{opacity:1}],{duration:260});
    select(entry.shots.length < 3 ? entry.shots.length : slot,entry.shots.length < 3);
  }

  async function album(i) {
    takeStage();
    page = i;
    const archive = host.archive();
    entry = archive[page];
    setMode("album","세 컷 앨범   /   " + (page+1) + " · " + archive.length,
      entry.guest.name + "의 세 컷","접수실");
    $("album-reason").textContent = window.DressLabVisits.visit(entry.guest).reason;
    $("album-prev").disabled = i === 0;
    $("album-next").disabled = i === archive.length-1;
    await loadFrames();
    select(0);
    loading(false);
  }
  async function actor(who, specs, gaze) {
    await host.applyLook(who,true);
    window.dressLabEyes?.setGaze(gaze,0,true);
    lastFace = null;
    return specs.map(spec => {
      const img = art.surface(512,896);
      renderDoll(img,who,spec);
      return img;
    });
  }
  async function story(i, fromAlbum=false) {
    takeStage();
    page = i;
    const archive = host.archive();
    entry = archive[i];
    const { guest, story } = entry;
    origin = fromAlbum ? "앨범" : "접수실";
    setMode("story",story.place,story.title,origin + "으로");
    const linked = archive.find(e => e.guest.id === story.contactId);
    const background = art.backdrop(guest.reason);
    // Borrow the player's poses for the scene, turning the eyes towards the speaker.
    const date = guest.reason === "date";
    const main = await actor(guest,entry.shots,date || linked ? .7 : .15);
    const contact = linked ? await actor(linked.guest,[linked.shots[0],linked.shots[1]],-.7) : null;
    const other = date ? await actor(window.DressLabStories.datePartner(guest),[
      { face:0, angles:{torso:-3, shoulderL:-6, shoulderR:-9, elbowR:14} },
      { face:3, angles:{torso:-6, shoulderL:8, elbowL:12, shoulderR:4} }
    ],-.72) : contact;
    window.dressLabEyes?.centerGaze(true);
    storyArt = { background, main, contact, other };
    showBeat(0);
    loading(false);
    $("story-next").focus({preventScroll:true});
  }
  function showBeat(i) {
    beat = i;
    const lines = entry.story.lines, [who,text,focus] = lines[i];
    const {background,main,contact,other} = storyArt;
    const actorIndex = focus === "guest" ? 2 : focus === "wide" ? 0 : 1;
    const companion = focus === "contact" ? contact : other;
    art.scene(view,background,main[actorIndex],companion?.[i % 2],focus);
    $("film-count").textContent = (i+1) + " / " + lines.length;
    $("story-who").textContent = who || "그날, " + entry.guest.name;
    $("story-line").textContent = text;
    $("story-prev").disabled = i === 0;
    $("story-next").textContent = i+1 === lines.length ? origin + "으로" : "다음 장면";
    if (!reduced.matches) view.animate([{opacity:.5,transform:"translateY(5px)"},{opacity:1,transform:"none"}],
      {duration:290,easing:"ease-out"});
  }
  async function back() {
    if (busy) return;
    stop();
    storyArt = null;
    if (mode() === "story" && origin === "앨범") return album(page);
    loading(true);
    rig.reset();
    await host.leave(mode());
    face?.clearPerformance();
    if (previousMotion) window.dressLabMotion.resumeIdle();
    if (previousEyes) window.dressLabEyes.setEnabled(true);
    loading(false);
    panel.close();
  }
  function nextBeat() {
    if (busy || mode() !== "story") return;
    if (beat+1 === entry.story.lines.length) return back();
    showBeat(beat+1);
  }
  function download() {
    if (busy || entry.shots.length !== 3) return;
    const strip = art.strip(frames,entry.guest.name,entry.story.title);
    const anchor = document.createElement("a");
    anchor.download = "DressLab-" + entry.guest.name + "-" + entry.guest.id + ".png";
    anchor.href = strip.toDataURL("image/png");
    anchor.click();
  }

  $("film-back").addEventListener("click", back);
  panel.addEventListener("cancel",e => { e.preventDefault(); back(); });
  $("pose-prev").addEventListener("click",() => changePose(-1));
  $("pose-next").addEventListener("click",() => changePose(1));
  $("film-joint").addEventListener("change",jointControl);
  $("film-lean").addEventListener("input",e => {
    shot.angles[$("film-joint").value] = Number(e.target.value);
    pose(false);
  });
  $("film-face").addEventListener("click",() => {
    shot.face = (shot.face+1)%faces.length;
    pose(false);
  });
  $("film-crop").addEventListener("click",() => { shot.close = !shot.close; pose(false); });
  $("film-shutter").addEventListener("click",capture);
  $("film-save").addEventListener("click",download);
  $("send-guest").addEventListener("click",() => {
    if (busy || mode() !== "camera" || entry.shots.length !== 3) return;
    stop();
    loading(true);
    // Opening the desk behind the story must remember the editor's idle settings.
    if (previousMotion) window.dressLabMotion.resumeIdle();
    if (previousEyes) window.dressLabEyes.setEnabled(true);
    previousMotion = previousEyes = false;
    host.depart();
  });
  thumbs.forEach((button,i) => button.addEventListener("click",() => {
    if (!busy && !button.disabled) select(i,true);
  }));
  $("album-prev").addEventListener("click",() => { if (!busy && page>0) album(page-1); });
  $("album-next").addEventListener("click",() => { if (!busy && page+1<host.archive().length) album(page+1); });
  $("replay-story").addEventListener("click",() => { if (!busy) story(page,true); });
  $("story-prev").addEventListener("click",() => { if (!busy && beat>0) showBeat(beat-1); });
  $("story-next").addEventListener("click",nextBeat);
  view.addEventListener("click",nextBeat);
  window.DressLabFilm = {
    validShot, camera, album, story,
    bind(callbacks) { host=callbacks; rig=window.dressLabRig; face=window.dressLabFace; }
  };
})();
