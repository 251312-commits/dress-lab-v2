/* The shelf owns tool selection. This panel edits only the selected layer. */
(() => {
  "use strict";
  const { tools, presets, matches } = window.DressLabMakeup;
  const engine = window.DressLabFacialCare;
  const art = window.DressLabMakeupArt;
  const button = (data, label, body = label) =>
    '<button type="button" ' + data + ' aria-label="' + label + '">' + body + '</button>';

  function sample(canvas, id, shape, color) {
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.save();
    c.translate(canvas.width / 2, canvas.height / 2);
    const layer = { shape, color, intensity: 100 };
    if (id === "brow") {
      c.translate(0, 16);
      c.scale(1.17, 1.45);
      art.brow(c, layer, 0, -12, 0);
    } else if (id === "lip") {
      c.scale(1.85, 1.85);
      window.DressLabExpressions.drawMouth(c, "smile", layer, 1);
    } else if (id === "glitter") {
      c.scale(1.8, 1.8);
      c.translate(shape === 1 ? 10 : -3, -7);
      art.glitter(c, layer, 60, 0);
    } else if (id === "blush") {
      c.scale(.43, .65);
      c.translate(-329, -857);
      art.cheeks(c, layer, [1, 1]);
    } else {
      if (id === "shadow") {
        c.save();
        c.scale(.77, .68);
        c.translate(0, 19);
        art.shadow(c, layer, 111, 21, 0);
        c.restore();
      }
      c.fillStyle = id === "liner" ? color : "#643B46";
      c.beginPath();
      c.moveTo(-35, 11);
      c.quadraticCurveTo(-6, -28, 55, 10);
      c.quadraticCurveTo(-5, -14, -35, 17);
      c.fill();
      if (id === "liner") art.wing(c, layer, -31, 10);
    }
    c.restore();
  }

  function create(room, setTool) {
    const panel = document.createElement("section");
    panel.className = "ui-makeup";
    panel.setAttribute("aria-label", "메이크업");
    panel.hidden = true;
    room.appendChild(panel);
    let tool, state, gesture;
    const find = selector => panel.querySelector(selector);
    const current = () => state.makeup?.[tool.id];
    const draft = () => current() || { shape: 0, color: tool.shades[0], intensity: tool.intensity };

    function render() {
      const undo = button('data-edit="undo"', "되돌리기",
        '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 4 3 10l6 6M4 10h10a6 6 0 0 1 0 12h-2"/></svg>');
      if (!tool) {
        panel.innerHTML = [
          '<aside class="makeup-side makeup-presets" aria-label="메이크업 프리셋"><strong>프리셋</strong>',
          ...presets.map(preset => button('data-preset="' + preset.id + '"', preset.label,
            '<img alt="" draggable="false" src="./assets/care/makeup/' + preset.id + '.webp">' +
            '<span>' + preset.label + '</span><span class="makeup-palette">' +
            ["shadow", "liner", "blush", "lip", "glitter"].map(id =>
              '<i style="background:' + preset.layers[id].color + '"></i>').join("") + '</span>')),
          '</aside>',
          '<div class="makeup-options makeup-start"><div><strong>메이크업</strong>',
          '<span class="makeup-summary"></span></div>', undo,
          button('data-edit="clear"', "전체 지우기"), '</div>'
        ].join("");
        return;
      }
      panel.innerHTML = [
        '<aside class="makeup-side makeup-shades" aria-label="' + tool.label + ' 색조"><strong>색조</strong>',
        ...tool.shades.map((color, i) => button('data-shade="' + color + '" style="--shade:' + color + '"',
          tool.label + ' ' + (i + 1) + '번 색 ' + color, '<i></i>')),
        '<label class="makeup-custom"><input type="color" aria-label="직접 색 선택"><span aria-hidden="true">+</span></label>',
        '</aside>',
        '<div class="makeup-options"><div class="makeup-adjust">',
        button('data-edit="back"', "프리셋", "‹ 프리셋"),
        '<label>농도<input type="range" min="1" max="100" step="1" aria-label="' + tool.label + ' 농도"><output></output></label>',
        undo, '</div>',
        '<div class="makeup-shapes" role="group" aria-label="' + tool.label + ' 모양">',
        ...tool.shapes.map((name, i) => button('data-shape="' + i + '"', name,
          '<canvas aria-hidden="true" width="164" height="74"></canvas>' + name)),
        button('data-edit="remove"', tool.label + ' 지우기', "지우기"), '</div></div>'
      ].join("");
    }

    function sync(selected, facial, visible) {
      panel.hidden = !visible;
      if (!visible) { state = null; gesture = null; return; }
      const changed = !state || state.customerId !== facial.customerId || (tool?.id ?? null) !== selected;
      state = facial;
      if (changed) {
        tool = tools.find(t => t.id === selected);
        gesture = null;
        render();
      }
      find('[data-edit="undo"]').disabled = !state.canUndoMakeup;
      if (!tool) {
        let label;
        for (const preset of presets) {
          const active = matches(state.makeup, preset);
          find('[data-preset="' + preset.id + '"]').setAttribute("aria-pressed", String(active));
          if (active) label = preset.label;
        }
        find(".makeup-summary").textContent = label ||
          (state.makeup ? "나만의 조합" : "프리셋이나 도구를 골라 줘");
        find('[data-edit="clear"]').disabled = !state.makeup;
        return;
      }
      const value = draft();
      for (const el of panel.querySelectorAll("[data-shade]")) {
        el.setAttribute("aria-pressed", String(el.dataset.shade === current()?.color));
      }
      for (const el of panel.querySelectorAll("[data-shape]")) {
        const shape = Number(el.dataset.shape);
        el.setAttribute("aria-pressed", String(shape === current()?.shape));
        const canvas = el.querySelector("canvas");
        if (canvas.dataset.color !== value.color) {
          sample(canvas, tool.id, shape, value.color);
          canvas.dataset.color = value.color;
        }
      }
      find('[data-edit="remove"]').disabled = !current();
      find('input[type="range"]').value = value.intensity;
      find("output").textContent = value.intensity + "%";
      const custom = find(".makeup-custom");
      const picked = current() && !tool.shades.includes(value.color);
      custom.dataset.active = String(Boolean(picked));
      custom.style.setProperty("--custom", value.color);
      const picker = find('input[type="color"]');
      if (picker.value !== value.color.toLowerCase()) picker.value = value.color;
    }

    panel.addEventListener("click", event => {
      const el = event.target.closest("button");
      if (!el || el.disabled || panel.hidden) return;
      const { edit, preset, shade, shape } = el.dataset;
      if (edit === "back") {
        setTool(null);
        find("[data-preset]").focus({ preventScroll: true });
      } else if (edit === "undo") engine.undoMakeup();
      else if (edit === "clear") engine.clearMakeup();
      else if (edit === "remove") engine.setMakeupLayer(tool.id, null);
      else if (preset) engine.selectMakeup(preset);
      else if (shade) engine.setMakeupLayer(tool.id, { ...draft(), color: shade });
      else if (shape !== undefined) engine.setMakeupLayer(tool.id, { ...draft(), shape: Number(shape) });
    });
    panel.addEventListener("input", event => {
      if (!tool || panel.hidden) return;
      const input = event.target;
      const patch = input.type === "color" ? { color: input.value } : { intensity: Number(input.value) };
      gesture ||= {};
      engine.setMakeupLayer(tool.id, { ...draft(), ...patch }, gesture);
    });
    for (const type of ["change", "focusout", "pointercancel"]) {
      panel.addEventListener(type, () => { gesture = null; });
    }
    return { sync };
  }
  window.DressLabMakeupPanel = { create };
})();
