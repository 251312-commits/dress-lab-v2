/* Dress Lab V2 • Magic Room face controls.
 * Character state and drawing belong to DressLabFace; this module owns the UI.
 */
(() => {
  "use strict";

  const scene = document.getElementById("ui-scene");
  const editor = scene?.querySelector(".ui-editor");
  if (!scene || !editor) return;

  const eyeControls = [
    ["eyeSize", "눈 크기"],
    ["eyeWidth", "눈 가로 비율"],
    ["eyeHeight", "눈 세로 비율"],
    ["eyeSpacing", "미간 간격"],
    ["eyeY", "눈 상하 위치"]
  ];
  const features = [
    ["noseSize", "코 크기"],
    ["mouthSize", "입 크기"]
  ];
  const controls = [...eyeControls, ...features];
  function slider([key, label]) {
    const vertical = key === "eyeY";
    const [min, max] = window.DressLabEyesConfig?.APPEARANCE_LIMITS[key] || [75, 125];
    return [
      '<div class="ui-magic-row ui-face-row">',
        '<label class="ui-magic-title" for="face-range-', key, '">', label, '</label>',
        '<div class="ui-magic-input-line">',
          '<output class="ui-magic-output" for="face-range-', key,
            '" id="face-value-', key, '">', vertical ? '0' : '0%', '</output>',
          '<button type="button" class="ui-magic-step" data-face-step="-1" data-face-key="', key,
            '" aria-label="', label, vertical ? ' 내리기' : ' 줄이기', '" disabled>−</button>',
          '<input class="ui-magic-slider" type="range" id="face-range-', key,
            '" data-face-key="', key, '" min="', min, '" max="', max,
            '" step="1" value="', vertical ? 0 : 100, '" disabled>',
          '<button type="button" class="ui-magic-step" data-face-step="1" data-face-key="', key,
            '" aria-label="', label, vertical ? ' 올리기' : ' 늘이기', '" disabled>+</button>',
        '</div>',
      '</div>'
    ].join("");
  }

  const colorSliders = [["h", "색조", 360], ["s", "채도", 100], ["b", "밝기", 100]]
    .map(([key, label, max]) => [
      '<div class="ui-slider-row" data-channel="', key, '">',
        '<output class="ui-slider-row__value" for="eye-range-', key, '">0', key === "h" ? '°' : '%', '</output>',
        '<button type="button" class="ui-slider-step" data-adjust="-1" aria-label="눈 색 ', label, ' 감소">−</button>',
        '<input class="ui-slider-input" type="range" id="eye-range-', key,
          '" aria-label="눈 색 ', label, '" min="0" max="', max, '" step="1" value="0">',
        '<button type="button" class="ui-slider-step" data-adjust="1" aria-label="눈 색 ', label, ' 증가">+</button>',
      '</div>'
    ].join("")).join("");

  const art = window.DressLabExpressions;
  const panel = document.createElement("section");
  panel.className = "ui-face-panel";
  panel.id = "ui-face-panel";
  panel.setAttribute("aria-label", "마법룸 얼굴 조절");
  panel.setAttribute("aria-busy", "true");
  panel.innerHTML = [
    '<div class="ui-face-heading">',
      '<h2 class="ui-face-title">얼굴</h2>',
      '<div class="ui-face-switch" role="group" aria-label="얼굴 편집 항목">',
        '<button type="button" data-face-page="eyes" aria-pressed="true">눈</button>',
        '<button type="button" data-face-page="features" aria-pressed="false">코·입·표정</button>',
      '</div>',
    '</div>',
    '<div id="ui-face-eyes">',
    '<section class="ui-face-shapes" aria-labelledby="ui-eye-shapes-title">',
      '<h3 id="ui-eye-shapes-title">눈 모양</h3>',
      '<div class="ui-face-shape-list" role="group" aria-label="눈 모양 선택"></div>',
    '</section>',
    '<section class="ui-face-shapes" aria-labelledby="ui-iris-shapes-title">',
      '<h3 id="ui-iris-shapes-title">홍채 모양</h3>',
      '<div class="ui-face-shape-list ui-face-iris-list" role="group" aria-label="홍채 모양 선택"></div>',
    '</section>',
    '<div class="ui-face-controls ui-face-features">', eyeControls.map(slider).join(""), '</div>',
    '<section class="ui-face-color-section" aria-labelledby="ui-eye-color-title">',
      '<div class="ui-face-color-heading">',
        '<h3 id="ui-eye-color-title">눈 색</h3>',
        '<button type="button" class="ui-face-original" aria-pressed="true" disabled>원래 색</button>',
      '</div>',
      '<p class="ui-face-color-state">원래 색 사용 중</p>',
      '<div class="ui-face-colors">',
        '<div class="ui-wheel" aria-label="눈 색상환"></div>',
        '<output class="ui-hex" aria-label="선택할 눈 색상 HEX 코드"></output>',
        '<div class="ui-sliders" aria-label="눈 색 HSB 슬라이더">', colorSliders, '</div>',
      '</div>',
    '</section>',
    '</div>',
    '<div id="ui-face-features" hidden>',
      '<section class="ui-face-shapes"><h3>표정</h3>',
        '<div class="ui-face-shape-list ui-expression-list" role="group" aria-label="표정 선택"></div>',
      '</section>',
      '<section class="ui-face-shapes"><h3>입 모양</h3>',
        '<div class="ui-face-shape-list ui-mouth-list" role="group" aria-label="입 모양 선택"></div>',
      '</section>',
      '<section class="ui-face-shapes"><h3>대사 미리보기</h3>',
        '<form class="ui-face-line">',
          '<input type="text" aria-label="미리 볼 대사" maxlength="36" autocomplete="off">',
          '<button type="submit" disabled>말하기</button>',
        '</form>',
      '</section>',
      '<div class="ui-face-controls ui-face-features">', features.map(slider).join(""), '</div>',
    '</div>',
    '<div class="ui-face-actions"><button type="button" class="ui-face-reset" disabled>얼굴 초기화</button></div>',
    '<p class="ui-face-status" role="status" aria-live="polite">얼굴을 불러오는 중…</p>'
  ].join("");
  editor.appendChild(panel);

  const ranges = Object.fromEntries(controls.map(([key]) => [key, panel.querySelector("#face-range-" + key)]));
  const outputs = Object.fromEntries(controls.map(([key]) => [key, panel.querySelector("#face-value-" + key)]));
  const pickers = [
    { list: panel.querySelector(".ui-face-shape-list"), key: "eyeShape", label: "눈 모양" },
    { list: panel.querySelector(".ui-face-iris-list"), key: "irisShape", label: "홍채 모양" }
  ];
  const lineForm = panel.querySelector(".ui-face-line");
  const lineInput = lineForm.querySelector("input");
  const play = lineForm.querySelector("button");
  const presets = [];
  for (const [key, selector, items] of [
    ["expression", ".ui-expression-list", art.expressions],
    ["mouthShape", ".ui-mouth-list", art.mouths]
  ]) {
    const list = panel.querySelector(selector);
    const isMouth = key === "mouthShape";
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ui-face-shape";
      button.dataset.preset = key;
      button.dataset.choice = item.id;
      button.setAttribute("aria-label", (isMouth ? "입 모양 " : "표정 ") + item.label);
      const canvas = document.createElement("canvas");
      canvas.width = 200;
      canvas.height = isMouth ? 94 : 184;
      canvas.setAttribute("aria-hidden", "true");
      const ctx = canvas.getContext("2d");
      if (ctx && isMouth) {
        ctx.translate(100, 47);
        ctx.scale(1.85, 1.85);
        art.drawMouth(ctx, item.id);
      } else if (ctx) art.drawIcon(ctx, item);
      const label = document.createElement("span");
      label.textContent = item.label;
      button.append(canvas, label);
      list.appendChild(button);
      presets.push(button);
    }
  }
  const originalButton = panel.querySelector(".ui-face-original");
  const resetButton = panel.querySelector(".ui-face-reset");
  const colorState = panel.querySelector(".ui-face-color-state");
  const colorTools = panel.querySelector(".ui-face-colors");
  const status = panel.querySelector(".ui-face-status");
  let face = null;
  let busy = false;
  let operation = 0;
  const colorWheel = window.DressLabColorPicker?.mount(colorTools, "eye", "#9F2C3E", { announceInitial: false }) || null;
  window.DressLabEyeColorWheel = colorWheel;

  function deltaLabel(value) {
    const change = Math.round(value - 100);
    return (change > 0 ? "+" : "") + change + "%";
  }

  function updateAvailability() {
    const hasEyes = face && face.eyesAvailable !== false;
    panel.setAttribute("aria-busy", String(!face || busy));
    for (const [key, input] of Object.entries(ranges)) input.disabled = !face || (key.startsWith("eye") && !hasEyes);
    panel.querySelectorAll("[data-face-step]").forEach(button => {
      button.disabled = !face || (button.dataset.faceKey.startsWith("eye") && !hasEyes);
    });
    for (const { list } of pickers) {
      list.querySelectorAll("button").forEach(button => { button.disabled = !hasEyes || busy; });
    }
    play.disabled = !face;
    for (const button of presets) button.disabled = !face;
    originalButton.disabled = !hasEyes;
    resetButton.disabled = !face || busy;
    colorTools.inert = !hasEyes;
    colorTools.setAttribute("aria-disabled", String(!hasEyes));
  }

  function showStatus(message = "") {
    status.textContent = message || (face?.eyesAvailable === false
      ? "눈을 불러오지 못했어. 새로고침 후 다시 시도해 줘." : "");
  }

  function sync() {
    if (!face) return;
    const state = face.getState();
    for (const [key] of controls) {
      ranges[key].value = String(state[key]);
      const value = state[key];
      outputs[key].textContent = key === "eyeY"
        ? (value > 0 ? "↑" : value < 0 ? "↓" : "") + Math.abs(value)
        : deltaLabel(value);
      if (key === "eyeY") {
        ranges[key].setAttribute("aria-valuetext", value ? (value > 0 ? "위로 " : "아래로 ") + Math.abs(value) : "기본 위치");
      }
    }
    for (const { list, key } of pickers) {
      list.querySelectorAll("button").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset[key] === state[key]));
      });
    }
    for (const button of presets) {
      button.setAttribute("aria-pressed", String(state[button.dataset.preset] === button.dataset.choice));
    }
    lineInput.placeholder = face.currentExpression.line;
    play.textContent = face.speaking ? "멈춤" : "말하기";
    const original = state.eyeColor === null;
    originalButton.setAttribute("aria-pressed", String(original));
    colorState.textContent = original ? "원래 색 사용 중" : "선택한 색 사용 중";
    colorTools.dataset.original = String(original);
    // The neutral wheel is only a starting choice; null retains the PNG color.
    // Neither mounting nor external state changes should become a user edit.
    const selectedIris = face.eyeShapes?.find(shape => shape.id === state.irisShape);
    const wheelHex = original ? (selectedIris?.defaultColor || "#9F2C3E") : state.eyeColor;
    if (colorWheel?.getColor().hex !== wheelHex) colorWheel?.setHex(wheelHex, false);
  }

  async function drawShapePreview(canvas, shape, key) {
    const context = canvas.getContext("2d");
    if (!context) return;
    try {
      const iris = key === "irisShape";
      const preview = iris ? shape.irisPreview : shape.preview;
      const layers = iris ? ["pupil", "highlights"] : ["sclera", "eyelashes"];
      const paths = preview ? [preview] : layers.map(layer => shape.sources?.[layer]);
      if (paths.some(path => typeof path !== "string" || !path)) return;
      const images = await Promise.all(paths.map(src => new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = src;
      })));
      if (!canvas.isConnected) return;
      const box = shape.box;
      const source = preview ? { x: 0, y: 0, w: images[0].naturalWidth, h: images[0].naturalHeight } : box;
      if (!source?.w || !source?.h) return;
      const scale = Math.min(canvas.width / source.w, canvas.height / source.h);
      const width = source.w * scale, height = source.h * scale;
      context.clearRect(0, 0, canvas.width, canvas.height);
      for (const image of images) context.drawImage(image, source.x, source.y, source.w, source.h,
        (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      canvas.hidden = false;
    } catch (_) { /* The labeled choice stays usable if only its preview fails. */ }
  }

  function renderShapes() {
    const catalog = face?.eyeShapes || window.DressLabEyeShapes;
    const shapes = Array.isArray(catalog) ? catalog.filter(shape => shape &&
      typeof shape.id === "string" && typeof shape.label === "string") : [];
    for (const { list, key, label } of pickers) {
      list.replaceChildren();
      for (const shape of shapes) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "ui-face-shape";
        button.dataset[key] = shape.id;
        button.setAttribute("aria-label", label + " " + shape.label);
        button.setAttribute("aria-pressed", "false");
        const preview = document.createElement("canvas");
        preview.width = 180;
        preview.height = 144;
        preview.hidden = true;
        preview.setAttribute("aria-hidden", "true");
        const caption = document.createElement("span");
        caption.textContent = shape.label;
        button.append(preview, caption);
        list.appendChild(button);
        drawShapePreview(preview, shape, key);
      }
    }
  }

  function bindFace(nextFace) {
    if (!nextFace || typeof nextFace.getState !== "function" || typeof nextFace.setState !== "function") return false;
    face = nextFace;
    operation++;
    busy = false;
    for (const [key] of controls) {
      const [min, max] = face.limits?.[key] || [75, 125];
      ranges[key].min = String(min);
      ranges[key].max = String(max);
    }
    renderShapes();
    sync();
    updateAvailability();
    showStatus();
    return true;
  }

  function applyValue(key, value) {
    if (!face || !ranges[key]) return;
    const input = ranges[key];
    const next = Math.max(Number(input.min), Math.min(Number(input.max), Number(value)));
    if (!Number.isFinite(next)) return;
    const changed = face.setState({ [key]: Math.round(next) });
    showStatus(changed === false ? "얼굴을 변경하지 못했어." : "");
    sync();
  }

  async function applyAsync(action, loading, failure) {
    if (!face || busy) return;
    const current = ++operation;
    busy = true;
    updateAvailability();
    showStatus(loading);
    try {
      const result = await action();
      if (current !== operation) return;
      showStatus(result === false ? failure : "");
    } catch (_) {
      if (current === operation) showStatus(failure);
    } finally {
      if (current === operation) {
        busy = false;
        sync();
        updateAvailability();
      }
    }
  }

  panel.addEventListener("input", event => {
    const input = event.target.closest("input[data-face-key]");
    if (input) applyValue(input.dataset.faceKey, input.value);
  });
  panel.addEventListener("click", event => {
    const page = event.target.closest("[data-face-page]");
    if (page) {
      const eyes = page.dataset.facePage === "eyes";
      panel.querySelector("#ui-face-eyes").hidden = !eyes;
      panel.querySelector("#ui-face-features").hidden = eyes;
      panel.querySelectorAll("[data-face-page]").forEach(button => {
        button.setAttribute("aria-pressed", String(button === page));
      });
      panel.scrollTop = 0;
      return;
    }
    const preset = event.target.closest("[data-preset]");
    if (preset && face) {
      face.setState({ [preset.dataset.preset]: preset.dataset.choice });
      return;
    }
    const stepper = event.target.closest("[data-face-step]");
    if (stepper) {
      const key = stepper.dataset.faceKey;
      applyValue(key, Number(ranges[key].value) + Number(stepper.dataset.faceStep));
      return;
    }
    const shape = event.target.closest("[data-eye-shape]");
    if (shape && face && shape.dataset.eyeShape !== face.getState().eyeShape) {
      applyAsync(() => face.selectEyeShape(shape.dataset.eyeShape), "눈 모양을 불러오는 중…", "눈 모양을 불러오지 못했어.");
      return;
    }
    const iris = event.target.closest("[data-iris-shape]");
    if (iris && face && iris.dataset.irisShape !== face.getState().irisShape) {
      applyAsync(() => face.selectIrisShape(iris.dataset.irisShape), "홍채를 불러오는 중…", "홍채를 불러오지 못했어.");
      return;
    }
    if (event.target.closest(".ui-face-original") && face) {
      face.setState({ eyeColor: null });
      sync();
      showStatus();
    }
    if (event.target.closest(".ui-face-reset") && face) {
      lineInput.value = "";
      applyAsync(() => face.reset(), "얼굴을 되돌리는 중…", "얼굴을 되돌리지 못했어.");
    }
  });
  function previewLine() {
    if (!face) return;
    if (face.speaking) face.stopSpeaking();
    else face.speak(lineInput.value.trim() || face.currentExpression.line);
  }
  lineForm.addEventListener("submit", event => {
    event.preventDefault();
    previewLine();
  });
  window.addEventListener("dresslab:speech", event => {
    if (event.detail.face === face && event.detail.phase !== "progress") {
      play.textContent = face.speaking ? "멈춤" : "말하기";
    }
  });
  window.addEventListener("dresslab:eye-color-change", event => {
    if (!face || face.eyesAvailable === false || event.detail?.source !== "eye") return;
    const changed = face.setState({ eyeColor: event.detail.hex });
    showStatus(changed === false ? "눈 색을 변경하지 못했어." : "");
    sync();
  });
  window.addEventListener("dresslab:face-change", sync);
  window.addEventListener("dresslab:face-ready", event => bindFace(event.detail?.face || window.dressLabFace));
  window.addEventListener("dresslab:face-error", event => {
    showStatus(event.detail?.message || "얼굴을 불러오지 못했어.");
  });
  window.addEventListener("dresslab:magic-tab-change", event => {
    if (event.detail?.tab !== "face") return;
    if (!face && window.dressLabFace) bindFace(window.dressLabFace);
    sync();
  });

  window.DressLabFaceEditor = { bindFace, previewLine, get face() { return face; } };
  renderShapes();
  updateAvailability();
  if (window.dressLabFace) bindFace(window.dressLabFace);
})();
