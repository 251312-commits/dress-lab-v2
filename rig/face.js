/* Dress Lab V2 — face appearance and independent nose/mouth linework.
 * Coordinates match the original 1206 × 2622 Head art. The rig supplies root
 * and torso motion; this layer applies the same jaw-anchored head transform
 * as the eyes. Blinking belongs to the eyes and never deforms the nose/mouth.
 */
(() => {
  "use strict";

  const DEFAULTS = Object.freeze({
    eyeSize: 100, eyeWidth: 100, eyeHeight: 100, eyeSpacing: 100, eyeY: 0,
    eyeColor: null, eyeShape: "eyes01", irisShape: "eyes01",
    noseSize: 100, mouthSize: 100
  });
  const eyeLimits = window.DressLabEyesConfig?.APPEARANCE_LIMITS || {};
  const LIMITS = Object.freeze({
    ...eyeLimits,
    noseSize: [75, 125], mouthSize: [75, 125]
  });
  const EYE_KEYS = [...Object.keys(eyeLimits), "eyeColor"];
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  class DressLabFace {
    constructor(rig, bodyShape = null, eyes = null) {
      if (!rig || typeof rig.render !== "function") {
        throw new Error("DressLabFace requires an initialized character rig");
      }
      this.rig = rig;
      this.bodyShape = bodyShape;
      this.eyes = eyes;
      this.limits = LIMITS;
      this.state = { ...DEFAULTS };
      this.shapeRequest = 0;
      this.disposed = false;
      this.syncEyes();
      rig.face = this;
      rig.render();
    }

    get eyesAvailable() { return Boolean(this.eyes?.sprites); }

    get eyeShapes() {
      // Use the same fallback catalog as the renderer if its catalog script
      // is unavailable, so the default choice and reset remain functional.
      if (this.eyes?.getShapes) return this.eyes.getShapes();
      return Array.isArray(window.DressLabEyeShapes)
        ? window.DressLabEyeShapes.filter(shape => shape && typeof shape.id === "string" &&
          typeof shape.label === "string") : [];
    }

    syncEyes() {
      if (!this.eyes?.getAppearance) return;
      const appearance = this.eyes.getAppearance();
      for (const key of [...EYE_KEYS, "eyeShape", "irisShape"]) {
        if (appearance[key] !== undefined) this.state[key] = appearance[key];
      }
    }

    getState() {
      this.syncEyes();
      return { ...this.state };
    }

    changed() {
      window.dispatchEvent(new CustomEvent("dresslab:face-change", {
        detail: { state: this.getState() }
      }));
    }

    reportError(message) {
      window.dispatchEvent(new CustomEvent("dresslab:face-error", {
        detail: { message }
      }));
    }

    setState(patch) {
      if (this.disposed || !patch || typeof patch !== "object" || Array.isArray(patch)) return false;
      const next = this.getState();
      const eyesPatch = {};
      for (const [key, value] of Object.entries(patch)) {
        if (Object.prototype.hasOwnProperty.call(LIMITS, key)) {
          if (typeof value !== "number" || !Number.isFinite(value)) return false;
          next[key] = Math.round(clamp(value, ...LIMITS[key]));
        } else if (key === "eyeColor") {
          if (value !== null && (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value))) return false;
          next.eyeColor = value === null ? null : value.toUpperCase();
        } else return false;
        if (EYE_KEYS.includes(key)) eyesPatch[key] = next[key];
      }
      if (Object.keys(eyesPatch).length &&
          (!this.eyesAvailable || !this.eyes.setAppearance(eyesPatch))) return false;
      this.state = next;
      this.syncEyes(); // The eye renderer may enforce a safe gap for a wide shape.
      this.rig.render();
      this.changed();
      return true;
    }

    selectEyeShape(id) {
      return this.selectEyeParts(id, this.getState().irisShape);
    }

    selectIrisShape(id) {
      return this.selectEyeParts(this.getState().eyeShape, id);
    }

    async selectEyeParts(eyeShape, irisShape) {
      if (this.disposed || !this.eyesAvailable ||
          ![eyeShape, irisShape].every(id => this.eyeShapes.some(shape => shape.id === id))) return false;
      const request = ++this.shapeRequest;
      try {
        const applied = await this.eyes.setShape(eyeShape, irisShape);
        if (this.disposed || request !== this.shapeRequest) return false;
        this.syncEyes();
        this.changed();
        if (!applied) this.reportError("눈 모양을 불러오지 못했어. 다시 선택해 줘.");
        return applied;
      } catch (error) {
        if (!this.disposed && request === this.shapeRequest) {
          this.reportError("눈 모양을 불러오지 못했어. 다시 선택해 줘.");
          this.changed();
        }
        return false;
      }
    }

    async reset() {
      if (this.disposed) return false;
      // Reset scalar controls before awaiting a shape image. Edits made while
      // that image loads must survive its eventual completion.
      const patch = { noseSize: DEFAULTS.noseSize, mouthSize: DEFAULTS.mouthSize };
      if (this.eyesAvailable) {
        for (const key of EYE_KEYS) patch[key] = DEFAULTS[key];
      }
      if (!this.setState(patch)) return false;
      if (!this.eyesAvailable) return true;
      const defaultShape = this.eyeShapes.find(shape => shape.id === DEFAULTS.eyeShape) || this.eyeShapes[0];
      return defaultShape ? this.selectEyeParts(defaultShape.id, defaultShape.id) : false;
    }

    draw(ctx) {
      if (this.disposed) return;
      ctx.save();
      const shape = this.bodyShape;
      if (shape?.headNeckAnchors) {
        const { x, jawY } = shape.headNeckAnchors;
        const scale = shape.head / 100;
        ctx.translate(x, jawY + shape.neckOffsetY());
        ctx.scale(scale, scale);
        ctx.translate(-x, -jawY);
      }
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Tiny cel-shaded tip. Leave the bridge open between the eyes.
      ctx.save();
      ctx.translate(328.6, 855);
      ctx.scale(this.state.noseSize / 100, this.state.noseSize / 100);
      ctx.beginPath();
      ctx.moveTo(2, -6);
      ctx.quadraticCurveTo(5, 0, 2, 4);
      ctx.quadraticCurveTo(-2, 7, -6, 2);
      ctx.closePath();
      ctx.fillStyle = "#E69998";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-5, 2);
      ctx.quadraticCurveTo(-3, 5, 0.5, 4);
      ctx.strokeStyle = "#A25A62";
      ctx.lineWidth = 2.7;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(1.5, -3, 2.8, 1.7, -0.38, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFDFC";
      ctx.fill();
      ctx.restore();

      // A tapered, upturned smile and a short reflected light below it.
      ctx.save();
      ctx.translate(328.6, 888);
      ctx.scale(this.state.mouthSize / 100, this.state.mouthSize / 100);
      ctx.beginPath();
      ctx.moveTo(-26, -6);
      ctx.bezierCurveTo(-11, 4, 8, 5, 26, -7);
      ctx.bezierCurveTo(18, 9, -16, 10, -26, -6);
      ctx.fillStyle = "#793B4A";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10, 10);
      ctx.quadraticCurveTo(1, 12, 12, 8.5);
      ctx.quadraticCurveTo(1, 17, -10, 10);
      ctx.fillStyle = "#E19B9D";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-3, 10);
      ctx.lineTo(3, 9.7);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "#FFFBF9";
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    dispose() {
      this.disposed = true;
      this.shapeRequest++;
      if (this.rig.face === this) this.rig.face = null;
    }
  }

  window.DressLabFace = DressLabFace;
  window.DressLabFaceDefaults = DEFAULTS;
})();
