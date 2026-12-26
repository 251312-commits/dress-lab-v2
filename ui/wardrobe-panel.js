/* The catalogue toggles individual items. In the Clothes tab, tapping an
 * equipped thumbnail also raises it. Dye selection never changes the stack. */
(() => {
  "use strict";
  const scene = document.getElementById("ui-scene");
  const panel = scene?.querySelector(".ui-wardrobe-panel");
  const slots = scene?.querySelector(".ui-outfit-grid");
  const status = document.getElementById("ui-selection-status");
  if (!panel || !slots) return;

  const garments = window.DressLabWardrobe.catalog;
  const categories = { all: "전체", upper: "상의", lower: "하의", dress: "드레스",
    outer: "외투", socks: "양말", shoes: "신발", hat: "모자", accessory: "액세서리" };
  const grouped = Object.keys(categories).flatMap(slot => garments.filter(item => item.slot === slot));
  const byId = new Map(garments.map(item => [item.id, item]));
  const thumbnails = new WeakMap();
  const announce = text => { if (status) status.textContent = text; };
  const stateFor = id => window.dressLabWardrobe?.getItemState(id);
  let selectedId = null;

  panel.innerHTML = `
    <div class="ui-wardrobe-heading"><h2>옷장</h2>
      <button type="button" id="ui-wardrobe-clear" aria-label="현재 착용한 옷 모두 벗기" disabled>모두 벗기</button>
    </div>
    <div class="ui-wardrobe-filters" role="group" aria-label="의상 부위">
      ${Object.entries(categories).map(([key, label]) =>
        `<button type="button" data-category="${key}" aria-pressed="${key === "all"}">${label}</button>`
      ).join("")}
    </div>
    <div class="ui-wardrobe-catalog" role="group" aria-label="입거나 벗을 옷 선택">
      ${grouped.map(({ id }) => `
        <button type="button" class="ui-wardrobe-card" data-wardrobe-item="${id}" aria-pressed="false" disabled>
          <canvas class="ui-wardrobe-card__art" width="180" height="200" aria-hidden="true" hidden></canvas>
          <span class="ui-wardrobe-card__check" aria-hidden="true">✓</span>
          <small class="ui-wardrobe-card__state">불러오는 중</small>
        </button>`).join("")}
    </div>`;
  const cards = new Map([...panel.querySelectorAll("[data-wardrobe-item]")].map(b => [b.dataset.wardrobeItem, b]));
  const catalog = panel.querySelector(".ui-wardrobe-catalog");
  const clearButton = panel.querySelector("#ui-wardrobe-clear");
  const count = scene.querySelector(".ui-outfit-count");
  const hint = scene.querySelector(".ui-outfit-hint");

  function thumbnail(canvas, state) {
    const key = state && state.id + ":" + state.color;
    if (key && thumbnails.get(canvas) === key) return;
    if (state?.ready && window.dressLabWardrobe.renderPreview(canvas, state.id, state.color)) {
      canvas.hidden = false;
      thumbnails.set(canvas, key);
    } else {
      if (!canvas.hidden) canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
      canvas.hidden = true;
      thumbnails.delete(canvas);
    }
  }

  function updateCard(id) {
    const state = stateFor(id);
    const card = cards.get(id);
    const message = state?.error ? "로드 실패" : state?.ready ? "" : "불러오는 중";
    const label = state?.ready ? state.name : categories[byId.get(id).slot];
    card.disabled = !state?.ready;
    card.title = label;
    card.setAttribute("aria-pressed", String(Boolean(state?.equipped)));
    card.setAttribute("aria-label", label + " " + (message || (state.equipped ? "벗기" : "입기")));
    card.querySelector("small").textContent = message;
    thumbnail(card.querySelector("canvas"), state);
  }

  function select(id) {
    if (id && !stateFor(id)?.equipped) return false;
    const previous = selectedId;
    selectedId = id;
    for (const button of slots.children) {
      button.setAttribute("aria-pressed", String(Boolean(id) && button.dataset.equippedItem === id));
    }
    if (id !== previous) {
      window.dispatchEvent(new CustomEvent("dresslab:outfit-selection-change", { detail: { id } }));
    }
    return true;
  }

  function syncSlots() {
    const ids = window.dressLabWardrobe?.equippedIds.reverse() || [];
    clearButton.disabled = !ids.length;
    count.textContent = ids.length + "개" + (ids.length > 6 ? " ↕" : "");
    const clothes = scene.dataset.dressTab === "clothes";
    hint.textContent = clothes ? "누르면 맨 위로" : "누르면 염색 선택";
    const length = Math.max(6, ids.length);
    while (slots.childElementCount > length) slots.lastElementChild.remove();
    while (slots.childElementCount < length) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ui-outfit-item";
      button.innerHTML = '<canvas class="ui-outfit-item__art" width="144" height="168" aria-hidden="true" hidden></canvas>';
      slots.appendChild(button);
    }
    Array.from(slots.children).forEach((button, index) => {
      const id = ids[index], state = id && stateFor(id);
      button.disabled = !id;
      if (id) {
        button.dataset.outfitSlot = byId.get(id).slot;
        button.dataset.equippedItem = id;
        button.setAttribute("aria-label", state.name + (clothes ? " · 맨 위로 올리기" : " · 염색할 옷 선택"));
      } else {
        delete button.dataset.outfitSlot;
        delete button.dataset.equippedItem;
        button.setAttribute("aria-label", "비어 있음");
      }
      thumbnail(button.querySelector("canvas"), state);
    });
    select(ids.includes(selectedId) ? selectedId : ids[0] || null);
  }

  function sync() {
    for (const id of cards.keys()) updateCard(id);
    syncSlots();
  }

  panel.addEventListener("click", event => {
    if (scene.dataset.room !== "dress" || scene.dataset.dressTab !== "clothes") return;
    const filter = event.target.closest("[data-category]");
    if (filter) {
      const slot = filter.dataset.category;
      for (const b of panel.querySelectorAll("[data-category]")) b.setAttribute("aria-pressed", String(b === filter));
      for (const [id, b] of cards) b.hidden = slot !== "all" && byId.get(id).slot !== slot;
      catalog.scrollTop = 0;
      return;
    }
    const card = event.target.closest("[data-wardrobe-item]");
    if (card) {
      const id = card.dataset.wardrobeItem, state = stateFor(id);
      if (!state?.ready || !window.dressLabWardrobe.setEquipped(!state.equipped, id)) return;
      if (!state.equipped) {
        select(id);
        slots.scrollTop = 0;
      }
      announce(state.name + (state.equipped ? " 벗기" : " 착용"));
    } else if (event.target.closest("#ui-wardrobe-clear")) {
      window.dressLabWardrobe?.unequipAll();
      announce("전체 착용 해제");
    }
  });
  slots.addEventListener("click", event => {
    if (scene.dataset.room !== "dress") return;
    const id = event.target.closest("[data-equipped-item]")?.dataset.equippedItem;
    if (!id || !select(id)) return;
    const raise = scene.dataset.dressTab === "clothes";
    if (raise) {
      window.dressLabWardrobe.setEquipped(true, id);
      slots.scrollTop = 0;
    }
    announce(stateFor(id).name + (raise ? " 맨 위로" : " 염색 선택"));
  });
  for (const type of ["wardrobe-ready", "wardrobe-change", "wardrobe-error"]) {
    window.addEventListener("dresslab:" + type, ({ detail }) => {
      if (cards.has(detail?.id)) updateCard(detail.id);
      if (detail?.equipped || type === "wardrobe-change") syncSlots();
    });
  }
  window.addEventListener("dresslab:visit-start", () => {
    selectedId = null;
    for (const button of panel.querySelectorAll("[data-category]")) {
      button.setAttribute("aria-pressed", String(button.dataset.category === "all"));
    }
    for (const card of cards.values()) card.hidden = false;
    catalog.scrollTop = slots.scrollTop = 0;
    sync();
  });
  window.addEventListener("dresslab:dress-tab-change", syncSlots);
  window.DressLabOutfits = { get selectedId() { return selectedId; }, select, sync };
  sync();
})();
