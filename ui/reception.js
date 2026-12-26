/* One live doll. A file photo is a cropped render, never a second care session. */
(() => {
  "use strict";
  const key = "dresslab-v2:reception:v1";
  const { visit, respond } = window.DressLabVisits;
  const rooms = window.DressLabRooms;
  const $ = selector => document.querySelector(selector);
  const desk = $("#reception"), stage = $("#stage"), scene = $("#ui-scene");
  const folder = $(".folder"), paper = $(".file-paper"), tabs = $(".file-tabs");
  const accept = $("#accept-guest"), portrait = $("#guest-portrait");
  const bubble = $("#ui-dialog-text"), talk = $("#guest-talk"), finish = $("#guest-finish");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let queue = [], index = 0, active = null, ready = false, renderId = 0;
  let rig, wardrobe, face, hair, available, idle, blinking;

  const film = window.DressLabFilm, stories = window.DressLabStories;
  const albumButton = $("#open-album");
  let archive = [], draft = null, pending = null;

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({
        queue, index, active: active?.id || null, archive, draft, pending
      }));
      $("#film-warning").hidden = true;
    } catch (_) {
      $("#film-warning").hidden = false;
    }
  }

  function readQueue() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      const valid = g => g && typeof g.id === "string" && g.id.startsWith("guest-") &&
        typeof g.name === "string" && visit(g) && g.face && g.body && g.dyes &&
        ["likes","dislikes","outfit","history","seen"].every(k => Array.isArray(g[k]));
      if (!Array.isArray(saved?.queue) || saved.queue.length !== 3 ||
          !saved.queue.every(valid) || !Number.isInteger(saved.index) || !saved.queue[saved.index]) return;
      queue = saved.queue;
      index = saved.index;
      if (queue[index].id === saved.active) active = queue[index];
      const readable = entry => valid(entry?.guest) && Array.isArray(entry.shots) &&
        entry.shots.length <= 3 && entry.shots.every(film.validShot) &&
        Array.isArray(entry.story?.lines) && entry.story.lines.length > 0;
      if (Array.isArray(saved.archive)) archive = saved.archive.filter(e => readable(e) && e.shots.length === 3);
      if (active && readable(saved.draft) && saved.draft.guest.id === active.id) draft = saved.draft;
      if (!active && archive.some(e => e.guest.id === saved.pending)) pending = saved.pending;
    } catch (_) { /* Replace an unreadable reception record only. */ }
  }

  function fillQueue(departed) {
    while (queue.length < 3) {
      queue.push(stories.refill(queue, departed, archive, available, hair));
    }
    albumButton.hidden = !archive.length;
    albumButton.textContent = "세 컷 앨범  ·  " + archive.length;
    tabs.replaceChildren(...queue.map((guest, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = guest.name;
      button.addEventListener("click", () => turn(i - index));
      return button;
    }));
    save();
  }

  // Load saved appearance without generating wardrobe reactions or touching
  // the original temporary customer's makeup, brush progress or dye drafts.
  async function applyLook(guest, preview = !active) {
    const preset = window.DressLabMakeup.presets.find(p => p.id === guest.makeup);
    rig.arrival = { id: guest.id, preview, hair: guest.hair, hairColor: guest.hairColor,
      ...(guest.cosmetics || { makeup: preset?.layers || null, makeupAlpha: [.55, .55] }) };
    window.dressLabBodyShape?.setShape(guest.body);
    window.DressLabSkinColorWheel?.setHex(guest.skin, false);
    window.dressLabSkinTone?.setColor(guest.skin);
    wardrobe.restoreLook(guest.outfit, guest.dyes);
    const { eyeShape, irisShape, ...values } = guest.face;
    if (face?.eyesAvailable) {
      face.setState(values);
      await face.selectEyeParts(eyeShape, irisShape);
    }
  }

  function photo(target, top, width) {
    const ctx = target.getContext("2d");
    const height = width * target.height / target.width;
    rig.render();
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(rig.canvas, 329 - width / 2, top, width, height, 0, 0, target.width, target.height);
  }

  async function showFile(direction = 0) {
    const guest = queue[index], request = ++renderId;
    accept.disabled = true;
    paper.setAttribute("aria-busy", "true");
    desk.toggleAttribute("data-active", !!active);
    folder.dataset.index = index;
    Array.from(tabs.children).forEach((b,i) => {
      if (i === index) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    $(".file-name").textContent = guest.name;
    $(".file-reason").textContent = visit(guest).reason;
    $(".file-number").textContent = active ? "진행 중" : guest.previousId ? "다시 온 손님" : "No. 0" + (index + 1) + " / 03";
    portrait.setAttribute("aria-label", guest.name + "의 모습");
    if (direction && !reduced.matches) {
      paper.getAnimations().forEach(animation => animation.cancel());
      paper.animate([
        { opacity: .4, transform: "translateX(" + Math.sign(direction) * 9 + "%) rotate(3deg)" },
        { opacity: 1, transform: "none" }
      ], { duration: 240, easing: "ease-out" });
    }
    if (!active) await applyLook(guest);
    if (request !== renderId) return; // A faster swipe has already selected another file.
    const head = window.dressLabBodyShape;
    const size = (head?.head || 100) / 100;
    const crown = guest.hair === "pearl-bun" || active ? 265 : 332;
    photo(portrait, 926 + (head?.neckOffsetY() || 0) - (926 - crown) * size, 732 * size);
    paper.setAttribute("aria-busy", "false");
    accept.querySelector("span").textContent = draft ? "촬영 계속하기" : active ? "코디 계속하기" : "의뢰 수락하기";
    accept.disabled = false;
    save();
  }

  async function openDesk() {
    desk.hidden = false;
    stage.inert = true;
    if (!ready) {
      await window.dressLabReady;
      rig = window.dressLabRig;
      wardrobe = window.dressLabWardrobe;
      face = window.dressLabFace;
      if (!rig || !wardrobe) {
        $(".file-reason").textContent = "손님을 불러오지 못했어요. 다시 열어 주세요.";
        accept.querySelector("span").textContent = "다시 열기";
        accept.disabled = false;
        return;
      }
      const [loaded] = await Promise.all([window.DressLabHairCare.ready, wardrobe.collectionReady]);
      hair = window.DressLabHairCare.styles.filter(s => loaded?.includes(s.id)).map(s => s.id);
      available = new Set(wardrobe.getReviewItems().filter(item => item.ready).map(item => item.id));
      film.bind({ applyLook, save, depart, archive: () => archive, leave: async mode => {
        if (mode === "camera") {
          draft = null;
          await applyLook(active);
          save();
        } else {
          if (mode === "story") pending = null;
          if (active) await applyLook(active);
          await showFile();
        }
      } });
      readQueue();
      fillQueue();
      ready = true;
      if (active) {
        window.DressLabFacialCare.setCustomer(active.id);
        await applyLook(active);
      }
    }
    idle = window.dressLabMotion?.enabled;
    blinking = window.dressLabEyes?.enabled;
    window.dressLabMotion?.pause(true);
    window.dressLabEyes?.setEnabled(false);
    window.dressLabEyes?.centerGaze(true);
    if (pending) {
      await film.story(archive.findIndex(e => e.guest.id === pending));
      return;
    }
    await showFile();
    accept.focus({ preventScroll: true });
  }

  function turn(step) {
    if (!step || !ready || active || desk.hidden || finish.open) return;
    index = (index + step + queue.length) % queue.length;
    showFile(step);
  }
  for (const button of desk.querySelectorAll("[data-step]")) {
    button.addEventListener("click", () => turn(Number(button.dataset.step)));
  }
  desk.addEventListener("keydown", event => {
    if (!["ArrowLeft","ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    turn(event.key === "ArrowLeft" ? -1 : 1);
  });
  let start;
  paper.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || active) return;
    start = event;
    paper.setPointerCapture(event.pointerId);
  });
  paper.addEventListener("pointercancel", () => { start = null; });
  paper.addEventListener("pointerup", event => {
    if (!start || event.pointerId !== start.pointerId) return;
    const dx = event.clientX - start.clientX, dy = event.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(34, Math.abs(dy) * 1.3)) turn(-Math.sign(dx));
  });

  function speak(line) {
    if (!line) return;
    bubble.textContent = line.text;
    if (!face?.speak(line.text, { expression: line.expression, speed: 1.55 })) {
      $("#ui-selection-status").textContent = line.text;
    }
  }

  accept.addEventListener("click", () => {
    if (!ready) return location.reload();
    if (accept.disabled || desk.hidden || finish.open) return;
    const accepted = !active;
    const startVisit = accepted || !scene.hasAttribute("data-guest");
    active = queue[index];
    rig.arrival.preview = false;
    window.DressLabFacialCare.setCustomer(active.id);
    scene.dataset.guest = active.id;
    $(".ui-dialog").dataset.name = active.name;
    $("#ui-action-dialog").textContent = "대화하기";
    if (startVisit) window.dispatchEvent(new CustomEvent("dresslab:visit-start"));
    desk.hidden = true;
    stage.inert = false;
    if (blinking) window.dressLabEyes.setEnabled(true);
    if (idle) {
      window.dressLabMotion.resumeIdle();
      if (accepted) window.dressLabMotion.play("hello");
    }
    rooms.setRoom("dress");
    rig.render();
    $(".ui-room-button[data-room=dress]").focus({ preventScroll: true });
    if (draft) return film.camera(draft);
    if (startVisit) {
      const last = archive.find(e => e.guest.id === active.previousId);
      const text = active.history[0] || (last ? stories.returnLine(last) : visit(active).greeting);
      speak({ text, expression: active.voice === "shy" ? "shy" : "natural" });
    }
    save();
  });

  function answer(event, id) {
    const items = wardrobe.getReviewItems();
    const look = window.DressLabReview.summarize(items);
    speak(respond(active, event, items.find(item => item.id === id), look));
    save();
  }

  window.addEventListener("dresslab:wardrobe-change", ({ detail }) => {
    if (!active || !desk.hidden || finish.open) return;
    if (detail.action === "clear" && !detail.last) return;
    active.outfit = wardrobe.equippedIds;
    if (detail.color) {
      active.dyes[detail.id] = detail.color;
      if (!detail.equipped) return save();
    }
    answer(detail.color ? "dye" : detail.action, detail.id);
  });
  window.addEventListener("dresslab:face-change", ({ detail }) => {
    if (active && desk.hidden && !finish.open) { active.face = detail.state; save(); }
  });
  window.addEventListener("dresslab:skin-color-change", ({ detail }) => {
    if (active && desk.hidden && !finish.open) { active.skin = detail.hex; save(); }
  });
  window.addEventListener("dresslab:body-change", ({ detail }) => {
    if (active && desk.hidden && !finish.open) { active.body = detail; save(); }
  });
  window.addEventListener("dresslab:room-change", ({ detail }) => {
    if (detail.room === "reception" && desk.hidden) openDesk();
    if (detail.room === "care" && active && window.dressLabMotion?.action?.name === "hello") {
      window.dressLabMotion.resumeIdle();
    }
  });

  talk.addEventListener("click", event => {
    const question = event.target.closest("[data-ask]");
    if (!question || !active) return;
    talk.close();
    answer(question.dataset.ask);
  });
  albumButton.addEventListener("click", () => {
    if (!ready || finish.open || accept.disabled || !archive.length) return;
    film.album(archive.length-1);
  });

  function depart() {
    if (!active || draft?.guest.id !== active.id || draft.shots.length !== 3) return;
    archive.push(draft);
    pending = active.id;
    draft = null;
    const [departed] = queue.splice(index, 1);
    active = null;
    index = 0;
    delete scene.dataset.guest;
    // Commit the roll and the new queue in the same write before clearing care.
    fillQueue(departed);
    window.DressLabFacialCare.setCustomer("temporary-customer");
    window.dispatchEvent(new CustomEvent("dresslab:visit-end", { detail: { id: departed.id } }));
    rooms.setRoom("reception");
  }
  window.DressLabReception = {
    get active() { return Boolean(active); },
    talk() {
      face?.stopSpeaking();
      talk.showModal();
    },
    finish() {
      if (!active || finish.open || !desk.hidden) return;
      if (rooms.current === "care") rooms.setRoom("dress");
      face?.clearPerformance();
      const guest = stories.snapshot(active,rig,wardrobe);
      draft = { guest, shots:[], story:stories.story(guest,wardrobe.getReviewItems(),archive) };
      save();
      return film.camera(draft);
    }
  };
  if (rooms.current === "reception") openDesk();
})();
