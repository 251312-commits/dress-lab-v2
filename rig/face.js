/* Dress Lab V2 — face appearance and independent nose/mouth linework.
 * Coordinates match the original 1206 × 2622 Head art. The rig supplies root
 * and torso motion; this layer applies the same jaw-anchored head transform
 * as the eyes. Blinking belongs to the eyes and never deforms the nose/mouth.
 */
(() => {
  "use strict";

  const { expressions, mouths, drawMouth, styles, lipShapes, speechLip,
    blend, ease } = window.DressLabExpressions;
  const findExpression = id => expressions.find(item => item.id === id);
  const DEFAULTS = Object.freeze({
    eyeSize: 100, eyeWidth: 100, eyeHeight: 100, eyeSpacing: 100, eyeY: 0,
    eyeColor: null, eyeShape: "eyes01", irisShape: "eyes01",
    noseSize: 100, mouthSize: 100, expression: "natural", mouthShape: "smile"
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
      this.speech = new window.DressLabSpeech(this);
      this.reaction = null;
      this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
      this.expressionGoal = this.visualExpression = styles[DEFAULTS.expression];
      this.lipGoal = DEFAULTS.mouthShape;
      this.visualMouth = lipShapes[this.lipGoal];
      this.paintFrame = null;
      this.onPaint = () => {
        this.paintFrame = null;
        if (!this.disposed) this.rig.render();
      };
      this.onRoomChange = () => this.clearPerformance();
      this.onHide = () => { if (document.hidden) this.clearPerformance(); };
      window.addEventListener("dresslab:room-change", this.onRoomChange);
      document.addEventListener("visibilitychange", this.onHide);
      this.syncEyes();
      rig.face = this;
      rig.render();
    }

    get eyesAvailable() { return Boolean(this.eyes?.sprites); }

    get currentExpression() {
      return this.reaction || this.speech.expression || findExpression(this.state.expression);
    }

    get speaking() { return this.speech.active; }

    // Resolve the pose just once per head paint. Both eyes and the mouth see
    // the same time, including when idle motion or speech owns the frame loop.
    updateVisuals(now) {
      const preset = this.currentExpression;
      // Rest is a transient pose, never a change to the customer's saved face.
      const resting = this.rig.relaxation?.resting && !this.reaction && !this.speaking;
      const target = resting ? styles.happy : styles[preset.id];
      const lip = resting ? "smile" : this.speech.pose ? "speech" : this.reaction?.mouth || this.state.mouthShape;
      const mouth = lip === "speech" ? speechLip(this.speech.pose) : lipShapes[lip];
      const snap = this.settling || this.reducedMotion?.matches || document.hidden;
      if (snap) {
        this.faceShift = this.lipShift = null;
      } else {
        // Interruptions start at the actual last drawn pose, not either preset.
        if (target !== this.expressionGoal) {
          const duration = preset.id === "surprised" ? 210 : preset.id === "sad" ? 340 : 280;
          this.faceShift = { from: this.visualExpression, start: now, duration };
        }
        if (lip !== this.lipGoal) {
          const duration = lip === "speech" ? 60 : this.lipGoal === "speech" ? 135 : 195;
          this.lipShift = { from: this.visualMouth, start: now, duration };
        }
      }
      this.expressionGoal = target;
      this.lipGoal = lip;
      this.visualExpression = target;
      this.visualMouth = mouth;
      if (this.faceShift) {
        const { from, start, duration } = this.faceShift;
        const t = (now - start) / duration;
        if (t >= 1) this.faceShift = null;
        else {
          const pose = blend(from, target, ease(t / 0.86));
          // Lids lead. Cheek colour and moisture settle a little later.
          for (const key of ["left", "right", "blush", "tears", "sweat"]) {
            const lid = key === "left" || key === "right";
            const weight = lid ? ease(t / 0.76) : ease((t - 0.09) / 0.91);
            pose[key] = from[key] + (target[key] - from[key]) * weight;
          }
          this.visualExpression = pose;
        }
      }
      if (this.lipShift) {
        const { from, start, duration } = this.lipShift;
        const t = (now - start) / duration;
        if (t >= 1) this.lipShift = null;
        else this.visualMouth = t <= 0 ? from : blend(from, mouth, ease(t));
      }
      const needsPaint = (this.faceShift || this.lipShift) &&
        !this.speaking && !this.eyes?.motion?.enabled;
      if (needsPaint && this.paintFrame === null) {
        this.paintFrame = requestAnimationFrame(this.onPaint);
      } else if (!needsPaint && this.paintFrame !== null) {
        cancelAnimationFrame(this.paintFrame);
        this.paintFrame = null;
      }
    }

    speak(text, { expression = null, speed = 1 } = {}) {
      const preset = expression === null ? null : findExpression(expression);
      if (this.disposed || (expression !== null && !preset)) return false;
      return this.speech.play(text, { expression: preset, speed });
    }

    stopSpeaking() { return this.speech.stop(); }

    // A short reaction temporarily overrides a line's expression without
    // interrupting its mouth animation or changing the selected face.
    react(id, duration = 1300) {
      const pose = findExpression(id);
      if (this.disposed || !pose || !Number.isFinite(duration) || duration <= 0) return false;
      clearTimeout(this.reactionTimer);
      this.reaction = pose;
      this.reactionTimer = setTimeout(() => this.stopReaction(), duration);
      this.rig.render();
      return true;
    }

    stopReaction() {
      if (!this.reaction) return;
      clearTimeout(this.reactionTimer);
      this.reaction = null;
      this.rig.render();
    }

    clearPerformance(settle = true) {
      this.settling = settle;
      this.stopReaction();
      this.stopSpeaking();
      if (settle && (this.faceShift || this.lipShift)) this.rig.render();
      this.settling = false;
    }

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
      // A preset chooses its matching mouth. An explicit mouth wins, even
      // if it comes first in the patch.
      if (Object.hasOwn(patch, "expression")) {
        const preset = findExpression(patch.expression);
        if (!preset) return false;
        next.expression = preset.id;
        next.mouthShape = preset.mouth;
      }
      for (const [key, value] of Object.entries(patch)) {
        if (key === "expression") continue;
        if (key === "mouthShape") {
          if (!mouths.some(mouth => mouth.id === value)) return false;
          next.mouthShape = value;
        } else if (Object.prototype.hasOwnProperty.call(LIMITS, key)) {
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
      if (Object.hasOwn(patch, "expression") || Object.hasOwn(patch, "mouthShape")) this.clearPerformance(false);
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
      const patch = { noseSize: DEFAULTS.noseSize, mouthSize: DEFAULTS.mouthSize, expression: DEFAULTS.expression };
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
      this.updateVisuals(performance.now());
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

      ctx.save();
      ctx.translate(328.6, 888);
      ctx.scale(this.state.mouthSize / 100, this.state.mouthSize / 100);
      const care = this.rig.facialCare?.cosmetics || this.rig.facialCare;
      const lip = care?.makeup?.lip;
      const opacity = lip ? (care.makeupAlpha[0] + care.makeupAlpha[1]) * lip.intensity / 200 : 0;
      drawMouth(ctx, this.visualMouth, lip, opacity);
      ctx.restore();
      ctx.restore();
    }

    dispose() {
      this.clearPerformance();
      window.removeEventListener("dresslab:room-change", this.onRoomChange);
      document.removeEventListener("visibilitychange", this.onHide);
      this.disposed = true;
      this.shapeRequest++;
      if (this.rig.face === this) this.rig.face = null;
    }
  }

  window.DressLabFace = DressLabFace;
  window.DressLabFaceDefaults = DEFAULTS;
})();
