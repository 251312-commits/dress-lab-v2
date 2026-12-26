/* V2 wearable separates in native 1206x2622 coordinates. */
(() => {
  "use strict";
  const TEE_ID = "basic-white-tee";
  const PANTS_ID = "basic-charcoal-pants";
  const VERSION = "layers-v1";
  const top = id => ({ id, slot: "upper", joints: ["shoulderL", "shoulderR", "torso"] });
  const pants = id => ({ id, slot: "lower", joints: ["kneeL", "kneeR", "hipL", "hipR", null] });
  const skirt = id => ({ id, slot: "lower", joints: [null, null] });
  const catalog = [
    top(TEE_ID), pants(PANTS_ID),
    top("cherry-blouse"), top("harbor-sailor"), top("circuit-track"),
    skirt("cherry-ruffles"), skirt("harbor-pleats"), pants("circuit-cargo"),
    ...(window.DressLabStudio || [])
  ];
  const attachments = {
    L: { joint: "shoulderL" }, R: { joint: "shoulderR" }, body: { joint: "torso" },
    head: { joint: "torso", fit: "head" },
    skirt: { joint: null, fit: "pelvis", bodyPart: "09-Hips.PNG" },
    legL: { joint: "kneeL", fit: "lower", side: "L", bodyPart: "12-LowerLeg(L).PNG" },
    legR: { joint: "kneeR", fit: "lower", side: "R", bodyPart: "13-LowerLeg(R).PNG" }
  };
  const emptyGarment = () => ({ ready: false, equipped: false, item: null, parts: [],
    fitKey: null, fittedParts: [], color: "#FFFFFF" });
  const TORSO_FILES = new Set([
    "03-Bust.PNG", "06-UpperTorso.PNG", "07-LowerTorso.PNG", "08-TorsoJoint.PNG"
  ]);
  const SHAPE_KEYS = ["upperTorso", "bust", "waist", "hips", "armWidth", "armLength", "ratio"];
  const PANTS_SHAPE_KEYS = ["waist", "hips", "thighs", "calves", "ratio"];
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const normalizeColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toUpperCase() : null;
  const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
  const luminance = channels => channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  const smootherstep = value => {
    const t = clamp(value, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  };

  class DressLabWardrobe {
    constructor(rig) {
      if (!rig || typeof rig.render !== "function") throw new Error("A working V2 rig is required");
      this.rig = rig;
      // Keep the two legacy handles used by the rig debug tools.
      Object.assign(this, emptyGarment());
      this.pants = { ...emptyGarment(), color: "#4C4E58" };
      this.garments = new Map(catalog.map(({ id }) => [id,
        id === TEE_ID ? this : id === PANTS_ID ? this.pants : emptyGarment()]));
      this.loadErrors = {};
      this.layers = [];
      this.sheets = new Map();
      // Keys are source/fitted image identities. Old fitted canvases can be
      // collected, and a moving wheel never retains an unbounded color list.
      this.dyeImages = new WeakMap();
      rig.wardrobe = this;
    }

    static get catalog() { return catalog; }
    get equippedIds() { return this.layers.slice(); }

    // Decode each category once, then use the normal fit and dye pipeline.
    async loadSprites({ slot, item, sprites }) {
      if (!this.sheets.has(slot)) {
        this.sheets.set(slot, new Promise((resolve, reject) => {
          const sheet = new Image();
          sheet.onload = () => resolve(sheet);
          sheet.onerror = () => reject(new Error("의상 이미지 로드 실패: " + slot));
          sheet.src = "./clothes/studio/" + slot + ".webp?v=" + VERSION;
        }));
      }
      const sheet = await this.sheets.get(slot);
      const parts = sprites.map(([id, x, y, sx, sy, w, h]) => {
        if (!attachments[id] || sx < 0 || sy < 0 || w <= 0 || h <= 0 ||
            sx + w > sheet.width || sy + h > sheet.height) throw new Error("Invalid sprite: " + item.id);
        const image = document.createElement("canvas");
        image.width = w;
        image.height = h;
        image.getContext("2d").drawImage(sheet, sx, sy, w, h, 0, 0, w, h);
        return { id, x, y, image, ...attachments[id] };
      });
      return { item, parts };
    }

    async loadGarment(def) {
      if (def.sprites) return this.loadSprites(def);
      const { id, slot, joints } = def;
      const base = "./clothes/" + id + "/";
      const response = await fetch(base + "item.json?v=" + VERSION);
      if (!response.ok) throw new Error("의상 데이터 로드 실패: HTTP " + response.status);
      const item = await response.json();
      if (item.id !== id || item.group !== slot || item.canvas?.width !== this.rig.canvas.width ||
          item.canvas?.height !== this.rig.canvas.height ||
          !Array.isArray(item.parts) || item.parts.length !== joints.length) {
        throw new Error("의상 파츠 데이터가 V2 리그와 맞지 않음");
      }
      const parts = await Promise.all(item.parts.map(async (part, index) => {
        if (joints[index] !== part.joint || !Number.isFinite(part.x) ||
            !Number.isFinite(part.y) || !/^[a-z0-9-]+\.(svg|png)$/i.test(part.src)) {
          throw new Error("Invalid clothing part: " + part.id);
        }
        const image = new Image();
        image.decoding = "async";
        const path = base + encodeURIComponent(part.src) + "?v=" + VERSION;
        await new Promise((resolve,reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error("의상 이미지 로드 실패: " + part.src));
          image.src = path;
        });
        if (!image.naturalWidth || !image.naturalHeight) throw new Error("Empty outfit image");
        return { ...part, image };
      }));
      return { item, parts };
    }

    // Load the starting outfit first. Optional artwork can arrive while the
    // player is already using the doll; each failed item stays independent.
    async load() {
      // Stable order keeps the shirt selected even if the trousers load first.
      const defaults = catalog.slice(0, 2);
      const results = await Promise.allSettled(defaults.map(def => this.loadGarment(def)));
      results.forEach((result, index) => this.register(defaults[index].id, result, true));
      this.rig.render();
      return this.ready || this.pants.ready;
    }

    async loadCollection() {
      const extras = catalog.slice(2);
      await Promise.all(extras.map(def => this.loadGarment(def).then(
        value => this.register(def.id, { status: "fulfilled", value }, false),
        reason => this.register(def.id, { status: "rejected", reason }, false)
      )));
      this.sheets.clear();
    }

    register(id, result, equipped) {
      const garment = this.garmentFor(id);
      if (result.status === "rejected") {
        this.loadErrors[id] = result.reason?.message || "의상 이미지 로드 실패";
        window.dispatchEvent(new CustomEvent("dresslab:wardrobe-error", {
          detail: { id, message: this.loadErrors[id] }
        }));
        return;
      }
      Object.assign(garment, result.value, { fitKey: null, ready: true, equipped });
      if (equipped && !this.layers.includes(id)) {
        // Only the starting outfit has a prescribed order.
        if (id === PANTS_ID) this.layers.unshift(id);
        else this.layers.push(id);
      }
      garment.color = this.defaultColor(id);
      delete this.loadErrors[id];
      window.dispatchEvent(new CustomEvent("dresslab:wardrobe-ready", {
        detail: { equipped, id }
      }));
    }

    getItemState(id = TEE_ID) {
      const garment = this.garmentFor(id);
      if (!garment) return null;
      return { id, ready: garment.ready, equipped: garment.equipped,
        color: garment.color, defaultColor: this.defaultColor(id),
        name: garment.item?.name || id,
        error: this.loadErrors[id] || null };
    }

    // Restore all layers in one frame. Browsing a file is not a dressing action.
    restoreLook(ids, dyes = {}) {
      this.layers = [...new Set(ids)].filter(id => this.garmentFor(id)?.ready);
      for (const [id, garment] of this.garments) {
        garment.equipped = this.layers.includes(id);
        garment.color = normalizeColor(dyes[id]) || this.defaultColor(id);
      }
      this.rig.render();
    }

    // Read-only metadata for both the review and customer reactions.
    getReviewItems() {
      return catalog.map(({ id, slot }) => {
        const item = this.garmentFor(id).item;
        return { ...this.getItemState(id), slot, params: { ...item?.params },
          tags: Array.isArray(item?.tags) ? [...item.tags] : [] };
      });
    }

    garmentFor(id) {
      return this.garments.get(id) || null;
    }

    defaultColor(id) {
      return normalizeColor(this.garmentFor(id)?.item?.color) ||
        (id === PANTS_ID ? "#4C4E58" : "#FFFFFF");
    }

    // Preview and partial brush strokes never commit a color. The workbench
    // calls this once when the player finishes dyeing the equipped garment.
    setDyeColor(hex, id = TEE_ID) {
      const garment = this.garmentFor(id), next = normalizeColor(hex);
      if (!garment?.ready || !next) return false;
      if (garment.color === next) return true;
      const previous = garment.color;
      try {
        // Prepare before mutating state so a raster failure cannot commit a
        // color whose artwork the player cannot see.
        const parts = this.fittedGarment(id);
        for (const part of parts) this.coloredImage(part.image, next, this.defaultColor(id));
        garment.color = next;
        this.rig.render();
      } catch (error) {
        garment.color = previous;
        console.warn("의상 염색 적용 실패:", error);
        try { this.rig.render(); } catch (_) { /* Keep the previous public state. */ }
        return false;
      }
      window.dispatchEvent(new CustomEvent("dresslab:wardrobe-change", {
        detail: { id, equipped: garment.equipped, color: next }
      }));
      return true;
    }

    coloredImage(image, color, baseColor) {
      if (color === baseColor) return image;
      let cached = this.dyeImages.get(image);
      const key = baseColor + ":" + color;
      if (cached?.has(key)) {
        const colored = cached.get(key);
        // Refresh recency so an applied color drawn by each motion frame
        // survives while the workbench cycles through candidate colors.
        cached.delete(key);
        cached.set(key, colored);
        return colored;
      }
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Cannot dye garment image");
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const sourceLevel = luminance(rgb(baseColor));
      const target = rgb(color);
      // A little reflected light keeps folds visible on near-black fabric.
      // Both the workbench and the doll use this exact same shaded result.
      const reflectedLight = Math.max(0, 16 - luminance(target));
      const shadedTarget = target.map(channel => channel + reflectedLight);
      for (let index = 0; index < pixels.data.length; index += 4) {
        if (!pixels.data[index + 3]) continue;
        const level = pixels.data[index] * 0.2126 + pixels.data[index + 1] * 0.7152 +
          pixels.data[index + 2] * 0.0722;
        const shade = Math.min(1, level / Math.max(1, sourceLevel));
        const highlight = level > sourceLevel ?
          (level - sourceLevel) / Math.max(1, 255 - sourceLevel) : 0;
        for (let channel = 0; channel < 3; channel++) {
          pixels.data[index + channel] = Math.round(clamp(
            shadedTarget[channel] * shade + (255 - shadedTarget[channel]) * highlight, 0, 255));
        }
      }
      ctx.putImageData(pixels, 0, 0);
      if (!cached) {
        cached = new Map();
        this.dyeImages.set(image, cached);
      }
      // Current appearance and two neighboring preview colors are enough.
      if (cached.size >= 3) cached.delete(cached.keys().next().value);
      cached.set(key, canvas);
      return canvas;
    }

    // Show the same original parts and dye shading used by draw(), without
    // changing equipped state, saved color, body fit or animation pose.
    renderPreview(canvas, id = TEE_ID, hex) {
      const garment = this.garmentFor(id);
      const color = normalizeColor(hex === undefined ? garment?.color : hex);
      if (!garment?.ready || !color || !canvas?.width || !canvas.height || !garment.parts.length) return false;
      try {
        const parts = garment.parts;
        const left = Math.min(...parts.map(part => part.x));
        const top = Math.min(...parts.map(part => part.y));
        const right = Math.max(...parts.map(part => part.x + (part.image.naturalWidth || part.image.width)));
        const bottom = Math.max(...parts.map(part => part.y + (part.image.naturalHeight || part.image.height)));
        const scale = Math.min(canvas.width * 0.84 / (right - left), canvas.height * 0.84 / (bottom - top));
        if (!Number.isFinite(scale) || scale <= 0) return false;
        const staging = document.createElement("canvas");
        staging.width = canvas.width;
        staging.height = canvas.height;
        const ctx = staging.getContext("2d");
        const target = canvas.getContext("2d");
        if (!ctx || !target) return false;
        ctx.setTransform(scale, 0, 0, scale,
          (canvas.width - (right - left) * scale) / 2 - left * scale,
          (canvas.height - (bottom - top) * scale) / 2 - top * scale);
        for (const part of parts) {
          ctx.drawImage(this.coloredImage(part.image, color, this.defaultColor(id)), part.x, part.y);
        }
        target.save();
        target.setTransform(1, 0, 0, 1, 0, 0);
        target.globalAlpha = 1;
        target.globalCompositeOperation = "source-over";
        target.clearRect(0, 0, canvas.width, canvas.height);
        target.drawImage(staging, 0, 0);
        target.restore();
        return true;
      } catch (error) {
        console.warn("의상 미리보기 생성 실패:", error);
        return false;
      }
    }

    // Slots are filters, not exclusive equipment positions. The final ID
    // is always the frontmost garment. Selecting it again never duplicates it.
    setEquipped(value, id = TEE_ID) {
      const garment = this.garmentFor(id);
      if (!garment?.ready) return false;
      const equipped = Boolean(value);
      if (garment.equipped === equipped && (!equipped || this.layers.at(-1) === id)) return true;
      const action = !equipped ? "remove" : garment.equipped ? "raise" : "wear";
      this.layers = this.layers.filter(current => current !== id);
      if (equipped) this.layers.push(id);
      garment.equipped = equipped;
      this.rig.render();
      window.dispatchEvent(new CustomEvent("dresslab:wardrobe-change", { detail: { id, equipped, action } }));
      return true;
    }

    unequipAll() {
      const removed = this.layers.splice(0);
      if (!removed.length) return;
      for (const id of removed) this.garmentFor(id).equipped = false;
      this.rig.render();
      for (const id of removed) {
        window.dispatchEvent(new CustomEvent("dresslab:wardrobe-change", { detail: { id, equipped: false, action: "clear", last: id === removed.at(-1) } }));
      }
    }

    // Same ancestor rotations as the body, including torso idle/gesture rotation.
    rotateWith(ctx, joint) {
      for (const id of this.rig.ancestors(joint)) {
        const angle = this.rig.angles[id] || 0;
        if (!angle) continue;
        const point = this.rig.config.pivots[id];
        ctx.translate(point.x, point.y);
        ctx.rotate(angle * Math.PI / 180);
        ctx.translate(-point.x, -point.y);
      }
    }

    // Trace the actual torso silhouette, including the independently resized
    // bust. Work only when sliders change, never during an animation frame.
    torsoContour(layers) {
      const selected = layers.filter(layer => TORSO_FILES.has(layer.filename));
      const left = Math.floor(Math.min(...selected.map(layer => layer.x || 0)));
      const top = Math.floor(Math.min(...selected.map(layer => layer.y || 0)));
      const right = Math.ceil(Math.max(...selected.map(layer =>
        (layer.x || 0) + layer.image.width)));
      const bottom = Math.ceil(Math.max(...selected.map(layer =>
        (layer.y || 0) + layer.image.height)));
      const canvas = document.createElement("canvas");
      canvas.width = right - left;
      canvas.height = bottom - top;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Cannot measure garment fit");
      for (const layer of selected) {
        ctx.drawImage(layer.image, (layer.x || 0) - left, (layer.y || 0) - top);
      }
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const rows = new Map();
      for (let y = 0; y < canvas.height; y++) {
        let first = canvas.width, last = -1;
        for (let x = 0; x < canvas.width; x++) {
          if (pixels[(y * canvas.width + x) * 4 + 3] <= 12) continue;
          first = Math.min(first, x);
          last = x;
        }
        if (last > first) rows.set(top + y, { left: left + first, right: left + last });
      }
      return rows;
    }

    fitTorso(part, shape, currentContour) {
      const width = part.image.width, height = part.image.height;
      const rows = [];
      for (let row = 0; row < height; row++) {
        const y = part.y + row;
        const source = this.baseContour.get(y);
        const mappedY = shape.mapRatioY(y);
        const a = currentContour.get(Math.floor(mappedY));
        const b = currentContour.get(Math.ceil(mappedY)) || a;
        let scale = 1, x = part.x;
        if (source && a && b) {
          const t = mappedY - Math.floor(mappedY);
          const left = a.left + (b.left - a.left) * t;
          const right = a.right + (b.right - a.right) * t;
          scale = (right - left) / (source.right - source.left);
          x = left + (part.x - source.left) * scale;
        }
        rows.push({ x, scale });
      }
      // Spread a protruding contour over adjacent rows so a ribbon or a
      // zipper does not suddenly pinch at the lower edge of the bust.
      if (shape.bust > 100) {
        const center = shape.basePivots.torso.x;
        const scales = rows.map(row => row.scale);
        for (let i = 1010 - part.y; i < 1160 - part.y; i++) {
          const row = rows[i];
          if (!row) continue;
          for (let j = Math.max(0, i - 42); j <= Math.min(rows.length - 1, i + 42); j++) {
            const extra = (scales[j] - scales[i]) * (1 - smootherstep(Math.abs(i - j) / 42));
            row.scale = Math.max(row.scale, scales[i] + extra);
          }
          row.x -= (center - part.x) * (row.scale - scales[i]);
        }
      }
      // Alpha boundaries move in whole pixels. Smooth only their offsets.
      const smoothRows = rows.map((_, row) => {
        let offset = 0, stretch = 0, total = 0;
        for (let delta = -10; delta <= 10; delta++) {
          const sample = rows[row + delta];
          if (!sample) continue;
          const weight = 11 - Math.abs(delta);
          offset += (sample.x - part.x) * weight;
          stretch += (sample.scale - 1) * weight;
          total += weight;
        }
        return { x: part.x + offset / total, scale: 1 + stretch / total };
      });
      const minX = Math.min(part.x, ...smoothRows.map(row => row.x));
      const maxX = Math.max(part.x + width, ...smoothRows.map(row => row.x + width * row.scale));
      const originX = Math.floor(minX) - 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(maxX) - originX + 2;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Cannot fit garment torso");
      for (let row = 0; row < height; row++) {
        const { x, scale } = smoothRows[row];
        ctx.drawImage(part.image, 0, row, width, 1,
          x - originX, row, width * scale, 1);
      }
      return { ...part, image: canvas, x: originX };
    }

    fitParts(garment = this) {
      const shape = window.dressLabBodyShape;
      if (!shape?.baseLayers || !shape.basePivots ||
          typeof shape.transformUpperArm !== "function" ||
          typeof shape.warpRatioLayer !== "function") return garment.parts;
      const state = shape.getState();
      const keys = garment.item?.group === "dress" ? [...SHAPE_KEYS, "thighs"] : SHAPE_KEYS;
      const key = keys.map(key => state[key]).join(",");
      if (garment.fitShape === shape && garment.fitKey === key) return garment.fittedParts;
      if (this.contourShape !== shape) {
        this.contourShape = shape;
        this.baseContour = null;
      }
      garment.fitShape = shape;
      // A reset must reproduce the source art exactly, without resampling.
      if (keys.every(key => state[key] === 100)) {
        garment.fittedParts = garment.parts;
        garment.fitKey = key;
        return garment.fittedParts;
      }
      const torsoChanged = ["upperTorso", "bust", "waist", "hips"]
        .some(key => state[key] !== 100);
      if (torsoChanged && !this.baseContour) {
        this.baseContour = this.torsoContour([...shape.baseLayers.values()]);
      }
      const currentContour = torsoChanged ? this.torsoContour(this.rig.layers) : null;
      garment.fittedParts = garment.parts.map(part => {
        let fitted = part;
        if (part.fit === "pelvis") return this.fitLowerPart(part, shape, garment.parts);
        if (part.joint === "torso") {
          if (torsoChanged) fitted = this.fitTorso(part, shape, currentContour);
        } else {
          const side = part.joint === "shoulderL" ? "L" : "R";
          const start = shape.basePivots[part.joint];
          const end = shape.basePivots["elbow" + side];
          // Share the body's anchored shoulder-cap map. A full affine stretch
          // also lengthens pixels above the pivot and detaches the seam.
          // Apply the torso/leg ratio only after the shared arm mapping.
          const position = { x: this.rig.config.pivots[part.joint].x, y: start.y };
          fitted = { ...part, ...shape.transformUpperArm(part, start, end, position) };
        }
        return { ...part, ...shape.warpRatioLayer(fitted) };
      });
      garment.fitKey = key;
      return garment.fittedParts;
    }

    // The garment follows the BODY's row axes, not its own loose silhouette.
    // In particular, calf factors use the original foot endpoint even though
    // trousers stop at the ankle. Blend width and ratio in one inverse raster.
    pantsMapping(part, shape, parts = this.pants.parts) {
      const body = shape.sources.get(part.bodyPart);
      if (!body) throw new Error("Missing pants body reference: " + part.bodyPart);
      const lowerTorso = shape.sources.get("07-LowerTorso.PNG");
      const first = source => source.rows.find(Boolean);
      const last = source => [...source.rows].reverse().find(Boolean);
      // Both sides of a textured knee overlap must sample the same body
      // rows. Otherwise stripes split as soon as calf or thigh width changes.
      const other = part.side && parts.find(p => p.side === part.side && p.fit !== part.fit);
      const neighbor = other && shape.sources.get(other.bodyPart);
      const endpoints = new Map([body, lowerTorso, neighbor].filter(Boolean)
        .map(source => [source, [first(source), last(source)]]));
      const bodyRow = (source, y) => {
        const [start, end] = endpoints.get(source);
        if (y <= start.y) return start;
        if (y >= end.y) return end;
        const index = Math.round(y - source.y);
        if (source.rows[index]) return source.rows[index];
        for (let delta = 1; delta < source.h; delta++) {
          const row = source.rows[index - delta] || source.rows[index + delta];
          if (row) return row;
        }
        return start;
      };
      const isPelvis = part.fit === "pelvis";
      const side = part.side;
      const kneeY = isPelvis ? 0 : shape.basePivots["knee" + side].y;
      const hipOffset = isPelvis ? 0 :
        (shape.basePivots["hip" + side].x - shape.basePivots.torso.x) * (shape.hipScale() - 1);
      const height = part.image.height;
      const rows = [];
      for (let index = 0; index <= height; index++) {
        const y = part.y + index;
        const acrossKnee = neighbor && (part.fit === "upper" ? y > kneeY : y < kneeY);
        const source = isPelvis && y < 1280 ? lowerTorso : acrossKnee ? neighbor : body;
        const kind = isPelvis && y < 1280 ? "lowerTorso" : acrossKnee ? other.fit : part.fit;
        const row = bodyRow(source, y);
        let axis = row.axis;
        if (!isPelvis) {
          const distance = kind === "upper"
            ? Math.min(Math.abs(y - kneeY), Math.abs(y - 1330))
            : Math.abs(y - kneeY);
          const smoothAxis = (row.smoothLeft + row.smoothRight) / 2;
          if (Math.abs(y - kneeY) < 24) axis = shape.basePivots["knee" + side].x;
          axis += (smoothAxis - axis) * smootherstep(distance / 24);
        }
        rows.push({ axis, scale: shape.factor(kind, side, y, source) });
      }
      const at = y => {
        const p = clamp(y - part.y, 0, height);
        const index = Math.floor(p), t = p - index;
        const a = rows[index], b = rows[Math.min(height, index + 1)];
        return { axis: a.axis + (b.axis - a.axis) * t,
          scale: a.scale + (b.scale - a.scale) * t };
      };
      return {
        forward(x, y) {
          const { axis, scale } = at(y);
          return [axis + (x - axis) * scale + hipOffset, shape.mapRatioY(y)];
        },
        inverse(x, y) {
          const sourceY = shape.unmapRatioY(y);
          const { axis, scale } = at(sourceY);
          return [axis + (x - hipOffset - axis) / scale, sourceY];
        }
      };
    }

    fitLowerPart(part, shape, parts) {
      const map = this.pantsMapping(part, shape, parts);
      return shape.inverseSprite(part, shape.mappedSpriteBounds(part, map.forward), map.inverse);
    }

    fitPantsParts(garment = this.pants) {
      const shape = window.dressLabBodyShape;
      if (!shape?.sources || typeof shape.inverseSprite !== "function") return garment.parts;
      const state = shape.getState();
      const key = PANTS_SHAPE_KEYS.map(key => state[key]).join(",");
      if (garment.fitShape === shape && garment.fitKey === key) return garment.fittedParts;
      garment.fitShape = shape;
      garment.fittedParts = PANTS_SHAPE_KEYS.every(key => state[key] === 100)
        ? garment.parts
        : garment.parts.map(part => this.fitLowerPart(part, shape, garment.parts));
      garment.fitKey = key;
      return garment.fittedParts;
    }

    fittedGarment(id) {
      const garment = this.garmentFor(id);
      if (garment.parts[0]?.fit === "head") return garment.parts;
      return garment === this.pants || ["lower", "socks", "shoes"].includes(garment.item?.group)
        ? this.fitPantsParts(garment) : this.fitParts(garment);
    }

    draw(ctx, head = false) {
      // Headwear is drawn over the hair, in the same relative layer order.
      if (head && (this.rig.facialCare?.active || window.DressLabRooms?.current === "care")) return;
      for (const id of this.layers) {
        if ((this.garmentFor(id).parts[0]?.fit === "head") !== head) continue;
        this.drawParts(ctx, this.fittedGarment(id), id);
      }
    }

    drawParts(ctx, parts, id = TEE_ID) {
      const garment = this.garmentFor(id);
      for (const part of parts) {
        ctx.save();
        this.rotateWith(ctx, part.joint);
        if (part.fit === "head") {
          const shape = window.dressLabBodyShape;
          const { x, jawY } = shape?.headNeckAnchors || { x: 329, jawY: 926 };
          const scale = (shape?.head || 100) / 100;
          ctx.translate(x, jawY + (shape?.neckOffsetY() || 0));
          ctx.scale(scale, scale);
          ctx.translate(-x, -jawY);
        }
        ctx.drawImage(this.coloredImage(part.image, garment.color, this.defaultColor(id)), part.x, part.y);
        ctx.restore();
      }
    }
  }
  window.DressLabWardrobe = DressLabWardrobe;
})();
