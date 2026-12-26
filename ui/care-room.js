/* Shared tabs, tool selection and gestures for the three care stations. */
(() => {
  "use strict";
  const scene = document.getElementById("ui-scene");
  if (!scene) return;
  const tabs = [["hair", "헤어"], ["facial", "페이셜"], ["relaxation", "릴랙세이션"]];
  const facialTools = [
    ["cleanser", "클렌저"], ["towel", "물수건"], ["serum", "세럼"],
    ["cream", "크림"], ["roller", "롤러"]
  ].map(([id, label]) => ({ id, label,
    image: "./assets/care/facial/" + (id === "roller" ? "roller-v2" : id) + ".png" }));
  const makeupTools = window.DressLabMakeup.tools;
  const spa = window.DressLabRelaxation;
  let spaState = spa.getState();
  const hair = window.DressLabHairCare;
  let hairState = hair.getState();
  const initialFacialState = window.DressLabFacialCare?.getState?.() || null;
  const initialFacialTool = facialTools.some(tool => tool.id === initialFacialState?.selectedTool)
    ? initialFacialState.selectedTool : "cleanser";
  const selectionByTab = new Map([["hair", hairState.selectedTool], ["facial", initialFacialTool], ["relaxation", spaState.selectedTool]]);
  const scrollByTab = new Map(tabs.map(([key]) => [key, 0]));
  let selectedTab = initialFacialState?.phase && initialFacialState.phase !== "initial" ? "facial" : "hair";
  let facialState = initialFacialState;
  const facialPhase = () => facialState?.phase || "initial";
  const isTreatment = () => selectedTab === "hair" ? hairState.phase !== "style" :
    selectedTab === "relaxation" || facialPhase() !== "makeup";
  const editingMakeup = () => selectedTab === "facial" && facialPhase() === "makeup";
  let previousRoom = scene.dataset.room;
  if (facialPhase() === "makeup") selectionByTab.set("facial", null);
  if (facialPhase() === "removal") selectionByTab.set("facial", "towel");
  let drag = null;
  let suppressClickUntil = 0;

  const careRoom = document.createElement("section");
  careRoom.className = "ui-care-room";
  careRoom.setAttribute("aria-label", "케어룸 작업 화면");
  careRoom.innerHTML = [
    '<div class="ui-facial-overall" role="progressbar" aria-label="페이셜 전체 케어" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="0%" hidden>',
      '<span class="ui-facial-overall__track" aria-hidden="true"><span class="ui-facial-overall__fill"></span></span>',
      '<span class="ui-facial-overall__value" aria-hidden="true">0%</span>',
    '</div>',
    '<nav class="ui-care-tabs" aria-label="케어 종류">',
      tabs.map(([key, label]) => '<button type="button" class="ui-care-tab" data-care-tab="' + key +
        '" aria-pressed="' + (key === selectedTab) + '">' + label + '</button>').join(""),
    '</nav>',
    '<div class="ui-hair-hint" role="status" hidden></div>',
    '<div class="ui-hair-colors" role="group" aria-label="헤어 색상" hidden>',
      '<button type="button" data-hair-color="" aria-label="스타일 기본 색상으로 되돌리기">기본</button>',
      hair.colors.map(([name, value]) => '<button type="button" data-hair-color="' + value +
        '" style="--hair-color:' + value + '" aria-label="' + name + '" title="' + name + '"></button>').join(""),
      '<label class="ui-hair-custom" title="직접 고르기">',
        '<input type="color" aria-label="헤어 색상 직접 고르기" value="#815044">',
      '</label>',
    '</div>',
    '<div class="ui-spa-reaction" role="status" hidden></div>',
    '<button type="button" class="ui-spa-volume" hidden>',
      '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">',
        '<path d="M4 12h5l7-6v20l-7-6H4z" stroke-linejoin="round"/>',
        '<path class="off" d="M21 13l6 6m0-6-6 6"/>',
        '<path class="low" d="M21 11q5 5 0 10"/><path class="high" d="M25 7q9 9 0 18"/>',
      '</svg>',
    '</button>',
    '<button class="ui-care-talk" id="ui-care-talk" type="button" aria-label="페이셜 케어 다시 시작">다시 케어</button>',
    '<button class="ui-care-basin" type="button" aria-label="물수건 적시기" hidden>',
      '<img src="./assets/care/facial/basin.png" alt="" draggable="false">',
      '<span class="ui-care-basin__water" aria-hidden="true"></span>',
    '</button>',
    '<div class="ui-care-shelf" aria-label="케어 도구 선반">',
      '<div class="ui-care-shelf__line" aria-hidden="true"></div>',
      '<div class="ui-care-tools" id="ui-care-tools" role="group" aria-label="케어 도구"></div>',
      '<button type="button" class="ui-care-shelf-arrow ui-care-shelf-arrow--previous" data-shelf-direction="-1" aria-label="이전 도구 보기" aria-controls="ui-care-tools" hidden><span aria-hidden="true">‹</span></button>',
      '<button type="button" class="ui-care-shelf-arrow ui-care-shelf-arrow--next" data-shelf-direction="1" aria-label="다음 도구 보기" aria-controls="ui-care-tools" hidden><span aria-hidden="true">›</span></button>',
      '<div class="ui-care-shelf-pages" aria-hidden="true" hidden></div>',
    '</div>'
  ].join("");
  scene.appendChild(careRoom);
  const makeupPanel = window.DressLabMakeupPanel.create(careRoom, setCareTool);

  const status = document.getElementById("ui-selection-status");
  const overall = careRoom.querySelector(".ui-facial-overall");
  const overallValue = careRoom.querySelector(".ui-facial-overall__value");
  const hairHint = careRoom.querySelector(".ui-hair-hint");
  const palette = careRoom.querySelector(".ui-hair-colors");
  const custom = palette.querySelector(".ui-hair-custom");
  const picker = custom.querySelector("input");
  picker.addEventListener("input", () => hair.setColor(picker.value));
  palette.addEventListener("click", event => {
    const swatch = event.target.closest("[data-hair-color]");
    if (swatch) hair.setColor(swatch.dataset.hairColor || null);
  });
  function syncPalette() {
    palette.hidden = selectedTab !== "hair" || hairState.phase !== "style";
    if (palette.hidden) return;
    const color = hairState.color;
    palette.querySelectorAll("[data-hair-color]").forEach(button => {
      button.setAttribute("aria-pressed", String((color || "") === button.dataset.hairColor));
    });
    const mixed = color && !hair.colors.some(([, value]) => value === color);
    custom.dataset.selected = String(Boolean(mixed));
    custom.style.setProperty("--mixed", mixed ? color : "white");
    const value = color || "#815044";
    if (picker.value !== value) picker.value = value;
  }
  const reaction = careRoom.querySelector(".ui-spa-reaction");
  const volume = careRoom.querySelector(".ui-spa-volume");
  volume.addEventListener("click", spa.changeVolume);
  const talk = careRoom.querySelector("#ui-care-talk");
  const basin = careRoom.querySelector(".ui-care-basin");
  const shelf = careRoom.querySelector(".ui-care-shelf");
  const viewport = careRoom.querySelector(".ui-care-tools");
  const previous = careRoom.querySelector('[data-shelf-direction="-1"]');
  const next = careRoom.querySelector('[data-shelf-direction="1"]');
  const pages = careRoom.querySelector(".ui-care-shelf-pages");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hairTools = { care: hair.tools, brush: [hair.brushTool], style: hair.styles };
  const currentTools = () => selectedTab === "hair" ? hairTools[hairState.phase] :
    selectedTab === "relaxation" ? spaState.tools :
    facialPhase() === "makeup" ? makeupTools :
    facialPhase() === "removal" ? facialTools.filter(tool => tool.id === "towel") : facialTools;
  const maxScroll = () => Math.max(0, viewport.scrollWidth - viewport.clientWidth);
  const pageSize = () => selectedTab === "hair" && hairState.phase === "style" ? 5 : 3;
  const pageOffsets = () => Array.from({ length: Math.ceil(currentTools().length / pageSize()) },
    (_, index) => Math.min(maxScroll(), index * viewport.clientWidth));
  function currentPage() {
    return pageOffsets().reduce((nearest, offset, index, offsets) =>
      Math.abs(offset - viewport.scrollLeft) < Math.abs(offsets[nearest] - viewport.scrollLeft)
        ? index : nearest, 0);
  }

  function scrollShelf(left, smooth = true) {
    viewport.scrollTo({ left: Math.max(0, Math.min(maxScroll(), left)),
      behavior: smooth && !reducedMotion.matches ? "smooth" : "auto" });
  }
  function revealTool(button, smooth = true) {
    if (!button) return;
    const slot = button.parentElement;
    const start = slot.offsetLeft;
    const end = start + slot.offsetWidth;
    if (start < viewport.scrollLeft - 1) scrollShelf(start, smooth);
    else if (end > viewport.scrollLeft + viewport.clientWidth + 1) {
      scrollShelf(end - viewport.clientWidth, smooth);
    }
  }
  function updateShelfControls() {
    const maximum = maxScroll();
    const overflow = !editingMakeup() && currentTools().length > pageSize() && maximum > 1;
    previous.hidden = next.hidden = pages.hidden = !overflow;
    previous.disabled = viewport.scrollLeft <= 2;
    next.disabled = viewport.scrollLeft >= maximum - 2;
    const active = currentPage();
    pages.querySelectorAll(".ui-care-shelf-page").forEach((dot, index) => {
      dot.dataset.active = String(index === active);
    });
    // A hidden room has zero dimensions; keep its last usable shelf position.
    if (viewport.clientWidth > 0) scrollByTab.set(selectedTab, viewport.scrollLeft);
  }
  function syncToolSelection() {
    const selected = selectionByTab.get(selectedTab);
    makeupPanel.sync(selected, facialState, editingMakeup());
    viewport.querySelectorAll(".ui-care-tool").forEach(button => {
      const id = button.dataset.careTool;
      const tool = currentTools().find(item => item.id === id);
      button.setAttribute("aria-pressed", String(id === selected));
      if (editingMakeup()) {
        const layer = facialState.makeup?.[id];
        button.dataset.applied = String(Boolean(layer));
        if (layer) button.style.setProperty("--applied", layer.color);
      }
      const hairTool = selectedTab === "hair" && isTreatment();
      button.disabled = hairTool && id !== selected;
      const relax = selectedTab === "relaxation";
      const complete = relax && spaState.phase === "initial" && spaState.completedTools.includes(id);
      button.dataset.recommended = String(hairTool || relax ? id === selected :
        isTreatment() && id === facialState?.recommendedTool);
      if (relax) {
        button.dataset.complete = String(complete);
        if (id === "candle") button.setAttribute("aria-pressed", String(spaState.aroma));
      }
      button.setAttribute("aria-label", tool.label + (relax ? " · " + tool.hint + (complete ? " · 완료" : "") : ""));
      if (id === "towel") {
        const image = button.querySelector(".ui-care-tool__art img");
        const src = toolImage(tool);
        if (image && image.getAttribute("src") !== src) image.setAttribute("src", src);
      }
    });
    syncBasin();
  }
  function syncBasin() {
    basin.hidden = scene.dataset.room !== "care" || selectedTab !== "facial" ||
      selectionByTab.get("facial") !== "towel";
    basin.dataset.wet = String(Boolean(facialState?.towelWet));
  }
  function wetTowel() {
    if (basin.hidden || scene.dataset.room !== "care" || selectedTab !== "facial" ||
        selectionByTab.get("facial") !== "towel" || facialState?.towelWet) return false;
    window.dispatchEvent(new CustomEvent("dresslab:facial-towel-wet"));
    return true;
  }
  function wetTowelAlongDrag(gesture, x, y) {
    if (basin.hidden || gesture.tool !== "towel") return false;
    const rect = basin.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return false;
    const cx = rect.left + rect.width * .495, cy = rect.top + rect.height * .425;
    const rx = rect.width * .39, ry = rect.height * .17;
    const ax = ((gesture.waterX ?? gesture.x) - cx) / rx;
    const ay = ((gesture.waterY ?? gesture.y) - cy) / ry;
    const dx = (x - cx) / rx - ax, dy = (y - cy) / ry - ay;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length)) : 0;
    // Check the segment too: a fast captured stroke can cross the water
    // between pointer events without ever targeting the basin DOM node.
    if ((ax + dx * t) ** 2 + (ay + dy * t) ** 2 <= 1) wetTowel();
    gesture.waterX = x;
    gesture.waterY = y;
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  }
  function syncOverall() {
    const progress = selectedTab === "relaxation" ? spaState.overallProgress :
      selectedTab === "hair" ? hairState.overallProgress :
      facialPhase() === "removal" ? facialState?.removalProgress : facialState?.overallProgress;
    const value = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
    overall.setAttribute("aria-label", selectedTab === "relaxation" ? "릴랙세이션" :
      selectedTab === "hair" ? (hairState.phase === "brush" ? "빗질" : "헤어 기초 케어") :
      facialPhase() === "removal" ? "메이크업 제거 진행도" : "페이셜 전체 케어");
    const percent = value >= 1 ? 100 : Math.min(99, Math.floor(value * 100 + 1e-8));
    overall.style.setProperty("--facial-progress", value);
    overall.setAttribute("aria-valuenow", String(percent));
    overall.setAttribute("aria-valuetext", percent + "%");
    overallValue.textContent = percent + "%";
    overall.hidden = !isTreatment() || (selectedTab === "relaxation" && spaState.phase === "free");
  }
  function syncDialog() {
    const isFacial = selectedTab === "facial";
    careRoom.dataset.careTab = selectedTab;
    careRoom.dataset.facialPhase = facialPhase();
    const isHair = selectedTab === "hair";
    const board = document.getElementById("artboard");
    board.dataset.careTab = selectedTab;
    board.dataset.facialPhase = facialPhase();
    careRoom.dataset.hairPhase = hairState.phase;
    syncPalette();
    hairHint.hidden = !isHair || hairState.phase === "style";
    if (isHair) hairHint.textContent = hairState.hint;
    talk.hidden = !isFacial || facialPhase() !== "initial";
    careRoom.dataset.spaPhase = spaState.phase;
    volume.hidden = selectedTab !== "relaxation";
    volume.dataset.level = String(spaState.volume);
    volume.setAttribute("aria-label", "릴랙세이션 효과음 " + ["꺼짐", "작게", "크게"][spaState.volume] + " · 음량 변경");
    reaction.hidden = volume.hidden || !spaState.reaction;
    if (reaction.textContent !== spaState.reaction) reaction.textContent = spaState.reaction;
    syncOverall();
    syncBasin();
  }
  function toolImage(tool) {
    return tool.id === "towel" && facialState?.towelWet
      ? "./assets/care/facial/towel-wet.png" : tool.image;
  }
  function renderTools() {
    careRoom.dataset.careTab = selectedTab;
    careRoom.dataset.hairPhase = hairState.phase;
    careRoom.dataset.facialPhase = facialPhase();
    const tools = currentTools();
    shelf.dataset.sliding = String(!editingMakeup() && tools.length > pageSize());
    viewport.setAttribute("aria-label", editingMakeup() ? "메이크업 도구" : selectedTab === "hair" && hairState.phase === "style"
      ? "헤어스타일 선택" : tabs.find(([id]) => id === selectedTab)[1] + " 도구");
    viewport.innerHTML = tools.map(tool => [
      '<div class="ui-care-tool-slot">',
        '<button type="button" class="ui-care-tool', tool.image ? ' ui-care-tool--illustrated' : '',
          '" data-care-tool="', tool.id, '" aria-pressed="false">',
          tool.image
            ? '<span class="ui-care-tool__art"><img src="' + toolImage(tool) + '" alt="" draggable="false"></span><span class="ui-care-tool__label">' + tool.label + '</span>'
            : tool.label,
        '</button>',
      '</div>'
    ].join("")).join("");
    const pageCount = Math.ceil(tools.length / pageSize());
    pages.innerHTML = !editingMakeup() && tools.length > pageSize()
      ? '<span class="ui-care-shelf-page"></span>'.repeat(pageCount) : "";
    viewport.scrollLeft = scrollByTab.get(selectedTab) || 0;
    if (selectedTab === "hair" && hairState.phase === "style") {
      const index = tools.findIndex(item => item.id === hairState.style);
      if (index >= 0) scrollShelf(Math.floor(index / pageSize()) * viewport.clientWidth, false);
    }
    syncToolSelection();
    updateShelfControls();
  }
  function setCareTool(id, options = {}) {
    if (id !== null && !currentTools().some(tool => tool.id === id)) return false;
    if (selectedTab === "hair") {
      return isTreatment() ? id === hairState.selectedTool : hair.selectStyle(id);
    }
    if (selectedTab === "relaxation") return spa.select(id);
    const changed = selectionByTab.get(selectedTab) !== id;
    selectionByTab.set(selectedTab, id);
    syncToolSelection();
    const button = Array.from(viewport.querySelectorAll(".ui-care-tool")).find(item => item.dataset.careTool === id);
    if (options.reveal !== false) revealTool(button);
    if (!changed) return true;
    if (status) status.textContent = id
      ? currentTools().find(tool => tool.id === id).label + " 선택"
      : "도구 선택 해제";
    if (options.emit !== false) {
      window.dispatchEvent(new CustomEvent("dresslab:care-tool-select", {
        detail: { tab: selectedTab, tool: id, previewOnly: false }
      }));
    }
    return true;
  }
  function setCareTab(key) {
    if (!tabs.some(([id]) => id === key)) return false;
    finishGesture(null, true);
    if (selectedTab !== key) {
      if (viewport.clientWidth > 0) scrollByTab.set(selectedTab, viewport.scrollLeft);
      selectedTab = key;
      renderTools();
    }
    careRoom.querySelectorAll(".ui-care-tab").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.careTab === selectedTab));
    });
    syncDialog();
    if (status) status.textContent = tabs.find(([id]) => id === key)[1] + " 탭 선택";
    window.dispatchEvent(new CustomEvent("dresslab:care-tab-change", { detail: { tab: key } }));
    return true;
  }

  viewport.addEventListener("scroll", updateShelfControls, { passive: true });
  viewport.addEventListener("focusin", event => {
    if (!drag) revealTool(event.target.closest(".ui-care-tool"));
  });
  viewport.addEventListener("keydown", event => {
    const buttons = Array.from(viewport.querySelectorAll(".ui-care-tool:not(:disabled)"));
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    if (isTreatment() && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      if (!event.repeat) {
        finishGesture(null, true);
        const tool = buttons[index].dataset.careTool;
        setCareTool(tool, { reveal: false });
        window.dispatchEvent(new CustomEvent("dresslab:" + selectedTab + "-tool-key", { detail: { tool } }));
      }
      return;
    }
    let target;
    if (event.key === "ArrowRight") target = Math.min(buttons.length - 1, index + 1);
    else if (event.key === "ArrowLeft") target = Math.max(0, index - 1);
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = buttons.length - 1;
    else return;
    event.preventDefault();
    finishGesture(null, true);
    buttons[target].focus({ preventScroll: true });
    revealTool(buttons[target]);
  });
  viewport.addEventListener("keyup", event => {
    if (isTreatment() && (event.key === "Enter" || event.key === " ") &&
        event.target.closest(".ui-care-tool")) event.preventDefault();
  });
  viewport.addEventListener("dragstart", event => event.preventDefault());
  basin.addEventListener("dragstart", event => event.preventDefault());
  basin.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (!event.repeat) { finishGesture(null, true); wetTowel(); }
  });
  basin.addEventListener("keyup", event => {
    if (event.key === "Enter" || event.key === " ") event.preventDefault();
  });
  careRoom.addEventListener("pointerdown", () => { suppressClickUntil = 0; }, true);

  function emitToolDrag(gesture, phase, event) {
    const clientX = Number.isFinite(event?.clientX) ? event.clientX : gesture.lastX;
    const clientY = Number.isFinite(event?.clientY) ? event.clientY : gesture.lastY;
    const overBasin = phase !== "cancel" && wetTowelAlongDrag(gesture, clientX, clientY);
    window.dispatchEvent(new CustomEvent("dresslab:" + gesture.tab + "-tool-drag", {
      detail: { phase, tool: gesture.tool, pointerId: gesture.id, clientX, clientY, overBasin }
    }));
  }
  function capturePointer(pointerId) {
    try { viewport.setPointerCapture(pointerId); } catch (_) { /* Window listeners remain available. */ }
  }
  // A treatment gesture chooses one axis after 8 screen pixels. Horizontal pans
  // never become treatment strokes; vertical tool drags stay captured to us.
  viewport.addEventListener("pointerdown", event => {
    if (drag || event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return;
    const treatment = isTreatment();
    if (!treatment && (event.pointerType !== "mouse" || maxScroll() <= 1)) return;
    const button = event.target.closest(".ui-care-tool");
    if (button?.disabled) return;
    drag = { id: event.pointerId, tab: selectedTab, treatment, tool: treatment ? button?.dataset.careTool : null,
      x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY,
      left: viewport.scrollLeft, axis: null,
      scale: viewport.getBoundingClientRect().width / viewport.clientWidth || 1 };
    if (treatment) {
      viewport.classList.add("is-gesturing");
      capturePointer(event.pointerId);
    }
  });
  window.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId) return;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < (drag.treatment ? 8 : 6)) return;
      // The basin sits diagonally above the towel. Treat a deliberate upward
      // diagonal as pickup, while a mostly horizontal swipe remains a pan.
      const upwardPickup = drag.treatment && drag.tool && dy <= -6 && Math.abs(dy) >= Math.abs(dx) * .55;
      drag.axis = upwardPickup ? "tool" : !drag.treatment || Math.abs(dx) >= Math.abs(dy)
        ? "pan" : drag.tool ? "tool" : "ignore";
      if (drag.axis === "pan") {
        viewport.classList.add("is-dragging");
        capturePointer(event.pointerId);
      } else if (drag.axis === "tool") {
        viewport.classList.add("is-tool-dragging");
        setCareTool(drag.tool, { reveal: false });
        event.preventDefault();
        emitToolDrag(drag, "start", event);
        return;
      }
    }
    event.preventDefault();
    if (drag.axis === "pan") viewport.scrollLeft = drag.left - dx / drag.scale;
    else if (drag.axis === "tool") emitToolDrag(drag, "move", event);
  }, { passive: false });
  function finishGesture(event, cancelled = false) {
    if (!drag || (event && drag.id !== event.pointerId)) return;
    const gesture = drag;
    drag = null;
    viewport.classList.remove("is-gesturing", "is-dragging", "is-tool-dragging");
    try {
      if (viewport.hasPointerCapture(gesture.id)) viewport.releasePointerCapture(gesture.id);
    } catch (_) { /* A browser may already have cancelled the capture. */ }
    if (gesture.axis === "tool") emitToolDrag(gesture, cancelled ? "cancel" : "end", event);
    else if (!cancelled && gesture.treatment && !gesture.axis && gesture.tool &&
        Math.hypot((event?.clientX ?? gesture.lastX) - gesture.x,
          (event?.clientY ?? gesture.lastY) - gesture.y) < 8) {
      // Captured pointer taps may target the shelf instead of its button.
      setCareTool(gesture.tool, { reveal: false });
    }
    if (gesture.treatment || gesture.axis || cancelled) suppressClickUntil = performance.now() + 400;
    if (gesture.axis === "pan" && viewport.clientWidth > 0) {
      const slotWidth = viewport.clientWidth / 3;
      scrollShelf(Math.round(viewport.scrollLeft / slotWidth) * slotWidth, !cancelled);
    }
  }
  window.addEventListener("pointerup", event => finishGesture(event));
  window.addEventListener("pointercancel", event => finishGesture(event, true));
  viewport.addEventListener("lostpointercapture", event => {
    if (event.target === viewport) finishGesture(event, true);
  });
  viewport.addEventListener("pointerleave", event => {
    if (drag && !drag.treatment && !drag.axis) finishGesture(event, true);
  });
  window.addEventListener("blur", () => finishGesture(null, true));
  window.addEventListener("pagehide", () => finishGesture(null, true));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finishGesture(null, true);
  });
  careRoom.addEventListener("click", event => {
    if (performance.now() < suppressClickUntil && event.detail !== 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);

  careRoom.addEventListener("click", event => {
    const tab = event.target.closest(".ui-care-tab");
    if (tab) return void setCareTab(tab.dataset.careTab);
    const arrow = event.target.closest("[data-shelf-direction]");
    if (arrow) {
      finishGesture(null, true);
      const offsets = pageOffsets();
      const index = Math.max(0, Math.min(offsets.length - 1,
        currentPage() + Number(arrow.dataset.shelfDirection)));
      return void scrollShelf(offsets[index]);
    }
    const tool = event.target.closest(".ui-care-tool");
    if (tool) {
      finishGesture(null, true);
      const id = tool.dataset.careTool;
      setCareTool(editingMakeup() && selectionByTab.get(selectedTab) === id ? null : id);
      return;
    }
    if (event.target.closest(".ui-care-basin")) {
      finishGesture(null, true);
      wetTowel();
      return;
    }
    if (event.target.closest("#ui-care-talk")) {
      if (selectedTab === "facial" && facialPhase() === "initial") {
        finishGesture(null, true);
        window.dispatchEvent(new CustomEvent("dresslab:facial-reset"));
      }
    }
  });
  window.addEventListener("dresslab:relaxation-state", event => {
    const before = spaState;
    spaState = event.detail;
    selectionByTab.set("relaxation", spaState.selectedTool);
    if (selectedTab !== "relaxation") return;
    const customer = before.customerId !== spaState.customerId;
    const changed = before.selectedTool !== spaState.selectedTool;
    if (customer) finishGesture(null, true);
    if (before.phase !== spaState.phase) renderTools();
    else if (customer || changed || before.aroma !== spaState.aroma ||
        before.completedTools.length !== spaState.completedTools.length) syncToolSelection();
    if (changed && spaState.selectedTool && viewport.contains(document.activeElement)) {
      viewport.querySelector('[data-care-tool="' + spaState.selectedTool + '"]')?.focus({ preventScroll: true });
    }
    if (before.reaction !== spaState.reaction || before.volume !== spaState.volume ||
        before.phase !== spaState.phase) syncDialog();
    else syncOverall();
  });
  window.addEventListener("dresslab:hair-state", event => {
    const before = hairState;
    hairState = event.detail;
    selectionByTab.set("hair", hairState.selectedTool);
    if (selectedTab !== "hair") return;
    if (before.customerId !== hairState.customerId) finishGesture(null, true);
    const changed = before.selectedTool !== hairState.selectedTool;
    const keyboard = changed && viewport.contains(document.activeElement);
    if (before.phase !== hairState.phase) {
      scrollByTab.set("hair", 0);
      renderTools();
    } else if (changed) syncToolSelection();
    if (keyboard) viewport.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    if (changed || before.hint !== hairState.hint || before.color !== hairState.color) syncDialog();
    else syncOverall();
  });
  window.addEventListener("dresslab:facial-state", event => {
    const previousPhase = facialPhase(), previousCustomer = facialState?.customerId;
    facialState = event.detail || null;
    if (previousPhase !== facialPhase() || previousCustomer !== facialState?.customerId) {
      const selected = facialPhase() === "makeup" ? null :
        facialPhase() === "removal" ? "towel" : facialState?.selectedTool || "cleanser";
      selectionByTab.set("facial", selected);
      scrollByTab.set("facial", 0);
      if (selectedTab === "facial") { renderTools(); syncDialog(); }
    } else if (selectedTab === "facial") {
      syncToolSelection();
      syncOverall();
    }
    // Wait until the treatment stroke is finished; the engine checks this.
    if (selectedTab === "facial" && scene.dataset.room === "care" && facialState?.active &&
        ((facialPhase() === "initial" && facialState.overallProgress >= 1 - 1e-9) ||
         (facialPhase() === "removal" && facialState.removalProgress >= 1))) {
      window.DressLabFacialCare?.finishPhase?.();
    }
  });
  window.addEventListener("dresslab:room-change", () => {
    finishGesture(null, true);
    const entered = previousRoom !== "care" && scene.dataset.room === "care";
    previousRoom = scene.dataset.room;
    if (entered && facialPhase() !== "initial") setCareTab("facial");
    syncBasin();
    requestAnimationFrame(updateShelfControls);
  });
  window.addEventListener("resize", () => {
    finishGesture(null, true);
    updateShelfControls();
  });
  if ("ResizeObserver" in window) new ResizeObserver(updateShelfControls).observe(viewport);
  renderTools();
  syncDialog();

  window.DressLabCareRoom = {
    setTab: setCareTab,
    setTool: setCareTool,
    get currentTab() { return selectedTab; },
    get selectedTool() { return selectionByTab.get(selectedTab); }
  };
})();
