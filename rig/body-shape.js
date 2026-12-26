/* Dress Lab V2 — locally linked body-shape deformation.
 *
 * Each isolated PNG piece is resampled in horizontal rows, never warped as a
 * whole character. Head and neck are separate: head size scales uniformly
 * around the jaw/neck attachment, while neck length stretches only the
 * neck region above the shoulders and carries the head vertically.
 * UpperTorso/Bust -> TorsoJoint (waist) -> LowerTorso -> Hips -> both
 * upper legs -> both lower legs still share smooth boundary values.
 *
 * Hip/shoulder positions follow the silhouette width (and carry their child
 * joints + sprite placements); the neutral 100% shape stays pixel identical.
 * Existing animation rig, sprites and skin-color data are retained.
 */
(() => {
  "use strict";

  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const smoothstep = (a, b, t) => {
    const q = clamp((t - a) / (b - a), 0, 1);
    return q * q * (3 - 2 * q);
  };
  // Quintic interpolation has zero first AND second derivatives at the
  // endpoints: adjacent leg segments join without a visible curvature kink.
  const smootherstep = (a, b, t) => {
    const q = clamp((t - a) / (b - a), 0, 1);
    return q * q * q * (q * (q * 6 - 15) + 10);
  };

  const PARTS = Object.freeze({
    "01-Head.PNG": ["head", null],
    "02-Neck.PNG": ["neck", null],
    "03-Bust.PNG": ["bust", null],
    "06-UpperTorso.PNG": ["upperTorso", null],
    "07-LowerTorso.PNG": ["lowerTorso", null],
    "08-TorsoJoint.PNG": ["waistJoint", null],
    "09-Hips.PNG": ["pelvis", null],
    "10-UpperLeg(L).PNG": ["upper", "L"],
    "11-UpperLeg(R).PNG": ["upper", "R"],
    "12-LowerLeg(L).PNG": ["lower", "L"],
    "13-LowerLeg(R).PNG": ["lower", "R"]
  });
  const LIMITS = Object.freeze({
    head: Object.freeze([70, 113]),
    neck: Object.freeze([78, 127]),
    neckWidth: Object.freeze([80, 120]),
    upperTorso: Object.freeze([90, 118]),
    bust: Object.freeze([89, 119]),
    ratio: Object.freeze([82, 118]),
    armWidth: Object.freeze([80, 125]),
    armLength: Object.freeze([85, 120]),
    handSize: Object.freeze([80, 125]),
    waist: Object.freeze([85, 120]),
    hips: Object.freeze([90, 120]),
    thighs: Object.freeze([90, 125]),
    calves: Object.freeze([92, 112])
  });

  class DressLabBodyShape {
    constructor(rig) {
      if (!rig || !rig.layers || !rig.config?.pivots) {
        throw new Error("DressLabBodyShape requires an initialized DressLabRig");
      }
      this.rig = rig;
      this.head = 100;
      this.neck = 100;
      this.neckWidth = 100;
      this.upperTorso = 100;
      this.bust = 100;
      this.ratio = 100;
      this.armWidth = 100;
      this.armLength = 100;
      this.handSize = 100;
      this.waist = 100;
      this.hips = 100;
      this.thighs = 100;
      this.calves = 100;
      this.limits = LIMITS;
      // Recalibrated for bounded curvature at the new slider extremes.
      // Neutral pelvis + thigh 90–125% -> hip seam 96.5–108.75%.
      // Thigh 90–125% + calf 92–112% -> knee seam 95.5–109.25%.
      this.hipInfluence = 0.35;
      this.kneeInfluence = 0.25;
      this.sources = new Map();
      this.baseLayers = new Map(rig.layers.map(layer => [layer.filename, { ...layer }]));
      this.basePivots = Object.fromEntries(
        Object.entries(rig.config.pivots).map(([id, pivot]) => [id, { x: pivot.x, y: pivot.y }])
      );
      this.canvasesBuilt = 0;

      for (const layer of rig.layers) {
        if (!PARTS[layer.filename]) continue;
        const w = layer.image?.width ?? layer.image?.naturalWidth;
        const h = layer.image?.height ?? layer.image?.naturalHeight;
        if (!w || !h) throw new Error("Missing raster: " + layer.filename);
        const source = { filename: layer.filename, image: layer.image,
          x: layer.x || 0, y: layer.y || 0, w, h, rows: [] };

        const sample = document.createElement("canvas");
        sample.width = w;
        sample.height = h;
        const context = sample.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Cannot prepare body image: " + layer.filename);
        context.drawImage(source.image, 0, 0);
        const rgba = context.getImageData(0, 0, w, h).data;

        // Legs are contiguous filled shapes. Ignore disconnected alpha
        // specks: they formerly dragged the per-row deformation axis and
        // produced sharp bumps when a leg was enlarged. Other part types
        // retain their original alpha-scan behavior.
        const kind = PARTS[layer.filename][0];
        const isLeg = kind === "upper" || kind === "lower";
        let any = false;
        for (let row = 0; row < h; row++) {
          let left = w, right = -1;
          const start = row * w * 4;
          if (isLeg) {
            let runStart = -1, lastSolid = -1, bestLength = 0;
            for (let x = 0; x <= w + 2; x++) {
              const filled = x < w && rgba[start + x * 4 + 3] > 4;
              if (filled) {
                if (runStart === -1) runStart = x;
                lastSolid = x;
              } else if (runStart !== -1 && x - lastSolid > 2) {
                const length = lastSolid - runStart + 1;
                if (length > bestLength) {
                  bestLength = length;
                  left = runStart;
                  right = lastSolid;
                }
                runStart = -1;
              }
            }
          } else {
            for (let x = 0; x < w; x++) {
              if (rgba[start + x * 4 + 3] > 12) {
                if (x < left) left = x;
                right = x;
              }
            }
          }
          if (right >= left) {
            any = true;
            source.rows[row] = {
              y: source.y + row,
              left: source.x + left,
              right: source.x + right,
              axis: source.x + (left + right) / 2
            };
          } else {
            source.rows[row] = null;
          }
        }
        // Preserve the original RGBA for a single continuous inverse-map
        // raster; the old 1px drawImage strips caused horizontal cracks.
        if (isLeg) source.pixels = rgba;
        // A small spatial filter is applied to the *deformation offset*, not
        // to the original pixels. Neutral 100% art stays pixel-identical.
        if (isLeg) {
          for (let row = 0; row < h; row++) {
            const current = source.rows[row];
            if (!current) continue;
            let weightedLeft = 0, weightedRight = 0, weightSum = 0;
            for (let offset = -10; offset <= 10; offset++) {
              const neighbour = source.rows[row + offset];
              if (!neighbour) continue;
              const weight = 11 - Math.abs(offset);
              weightedLeft += neighbour.left * weight;
              weightedRight += neighbour.right * weight;
              weightSum += weight;
            }
            current.smoothLeft = weightedLeft / weightSum;
            current.smoothRight = weightedRight / weightSum;
          }
        }
        sample.width = sample.height = 0;
        if (!any) throw new Error("Empty body image: " + layer.filename);
        this.sources.set(layer.filename, source);
      }
      if (this.sources.size !== Object.keys(PARTS).length) {
        throw new Error("Body part set is incomplete: expected eleven separate PNGs");
      }

      // The neck PNG (around y=895..978) overlaps UpperTorso (from y=961),
      // while the shoulder rotation pivots are lower (y=1013). The old
      // shoulder-pivot stretch moved even the neck's lower edge, opening a gap.
      // Use the actual PNG overlap to keep the lower attachment stationary.
      const neckSource = this.sources.get("02-Neck.PNG");
      const torsoSource = this.sources.get("06-UpperTorso.PNG");
      const firstNeckRow = neckSource.rows.find(row => row);
      const lastNeckRow = [...neckSource.rows].reverse().find(row => row);
      const firstTorsoRow = torsoSource.rows.find(row => row);
      const neckTopY = firstNeckRow.y;
      const neckBottomY = lastNeckRow.y;
      const torsoTopY = firstTorsoRow.y;
      const overlap = Math.max(0, neckBottomY - torsoTopY);
      const neckBaseY = Math.max(torsoTopY, neckBottomY - Math.min(8, overlap * 0.5));
      const span = Math.max(1, neckBaseY - neckTopY);
      this.headNeckAnchors = Object.freeze({
        x: this.basePivots.torso.x,
        neckTopY,
        neckBottomY,
        torsoTopY,
        neckBaseY,
        span,
        jawY: neckTopY + Math.min(31, span * 0.45)
      });

      // Preserve the shoulder position and the bottom of the feet. The hip
      // seam is allowed to move up/down, trading torso length against leg
      // length without changing the artboard or creating a gap between parts.
      const lowerLegFiles = ["12-LowerLeg(L).PNG", "13-LowerLeg(R).PNG"];
      const footBottomY = Math.max(...lowerLegFiles.map(filename => {
        const part = this.sources.get(filename);
        const last = [...part.rows].reverse().find(Boolean);
        return last.y;
      }));
      const shoulderLineY =
        (this.basePivots.shoulderL.y + this.basePivots.shoulderR.y) / 2;
      const hipLineY =
        (this.basePivots.hipL.y + this.basePivots.hipR.y) / 2;
      if (!(shoulderLineY < hipLineY && hipLineY < footBottomY)) {
        throw new Error("Body-ratio reference anchors are out of order");
      }
      this.ratioAnchors = Object.freeze({
        top: shoulderLineY,
        hip: hipLineY,
        bottom: footBottomY
      });
      const bustPart = this.sources.get("03-Bust.PNG");
      this.bustTopY = bustPart.rows.find(Boolean).y;
      this.bustBottomY = [...bustPart.rows].reverse().find(Boolean).y;
    }

    getState() {
      return {
        head: this.head,
        neck: this.neck,
        neckWidth: this.neckWidth,
        upperTorso: this.upperTorso,
        bust: this.bust,
        ratio: this.ratio,
        armWidth: this.armWidth,
        armLength: this.armLength,
        handSize: this.handSize,
        waist: this.waist,
        hips: this.hips,
        thighs: this.thighs,
        calves: this.calves,
        hipInfluence: this.hipInfluence,
        hipScale: Number(this.hipScale().toFixed(4)),
        kneeInfluence: this.kneeInfluence,
        kneeScale: Number(this.kneeScale().toFixed(4))
      };
    }

    // The pelvis and upper thighs share the same joint multiplier.
    // The hips slider contributes fully; the THIGH change contributes 35%.
    // Applying this same value to both images is essential at the seam.
    hipScale() {
      return (this.hips / 100) * (1 + this.hipInfluence * (this.thighs / 100 - 1));
    }

    kneeScale() {
      const dThigh = this.thighs / 100 - 1;
      const dCalf = this.calves / 100 - 1;
      // One shared value for BOTH upper-leg and lower-leg knee boundaries.
      return 1 + this.kneeInfluence * dThigh + this.kneeInfluence * dCalf;
    }

    // Each joined piece uses the same boundary scale as its neighbor.
    // Y coordinates remain unchanged; the existing torso rotation pivot
    // and hip/knee angles continue to work on all shaped sprites.
    factor(kind, side, y, source) {
      const upperScale = this.upperTorso / 100;
      const waistScale = this.waist / 100;
      const pelvisScale = this.hips / 100;
      const hipConnection = this.hipScale();
      const thighScale = this.thighs / 100;
      const calfScale = this.calves / 100;
      const kneeConnection = this.kneeScale();

      if (kind === "bust" || kind === "upperTorso") {
        // Wide shoulders/chest -> the waist connector's exact multiplier.
        return upperScale + (waistScale - upperScale) *
          smoothstep(1055, 1166.5, y);
      }
      if (kind === "waistJoint") return waistScale;
      if (kind === "lowerTorso") {
        // The lower torso's top is waist-sized; its bottom follows the hips.
        return waistScale + (pelvisScale - waistScale) *
          smoothstep(1166.5, 1280, y);
      }
      if (kind === "pelvis") {
        // Inspection of the source alpha contours shows that the wide
        // pelvis/upper-thigh edges meet near source y=1330. The hip pivot at
        // y≈1368 is near the narrow crotch tip, NOT the visible seam.
        // Match LowerTorso at y=1280 and reach the *shared* hip multiplier
        // by y=1330, where both outer contours line up.
        return pelvisScale + (hipConnection - pelvisScale) *
          smoothstep(1280, 1330, y);
      }

      // Shape factors are always computed from immutable source anchors.
      // Previously shaped pivots may already have a ratio-adjusted Y.
      const hip = this.basePivots["hip" + side].y;
      const knee = this.basePivots["knee" + side].y;
      if (kind === "upper") {
        // Smooth single thigh belly; identical factors at the hip and knee.
        const t = clamp((y - hip) / Math.max(1, knee - hip), 0, 1);
        return t <= 0.43
          ? hipConnection + (thighScale - hipConnection) *
              smootherstep(0, 0.43, t)
          : thighScale + (kneeConnection - thighScale) *
              smootherstep(0.43, 1, t);
      }

      // One calf curve, instead of independently blended knee and bulge
      // values. The ankle smoothly regains original foot thickness.
      const footBottom = source.y + source.h - 1;
      const ankle = knee + (footBottom - knee) * 0.84;
      const t = clamp((y - knee) / Math.max(1, ankle - knee), 0, 1);
      return t <= 0.43
        ? kneeConnection + (calfScale - kneeConnection) *
            smootherstep(0, 0.43, t)
        : calfScale + (1 - calfScale) * smootherstep(0.43, 0.96, t);
    }

    // Change length without moving the physical neck/torso overlap.
    // Shoulder rotation pivots are NOT the neck attachment line.
    // Lower overlapping pixels remain fixed while the exposed top stretches.
    neckOffsetY() {
      return (1 - this.neck / 100) * this.headNeckAnchors.span;
    }

    deformHead(source) {
      const scale = this.head / 100;
      const neckShift = this.neckOffsetY();
      if (this.head === 100) {
        return { filename: source.filename, image: source.image,
          x: source.x, y: source.y + neckShift };
      }
      const { x: cx, jawY } = this.headNeckAnchors;
      const x = cx + (source.x - cx) * scale;
      const y = jawY + (source.y - jawY) * scale + neckShift;
      const scaledWidth = source.w * scale, scaledHeight = source.h * scale;
      const x0 = Math.floor(x) - 2, y0 = Math.floor(y) - 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(x + scaledWidth - x0) + 2;
      canvas.height = Math.ceil(y + scaledHeight - y0) + 2;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not resize head sprite");
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(source.image, x - x0, y - y0, scaledWidth, scaledHeight);
      this.canvasesBuilt++;
      return { filename: source.filename, image: canvas, x: x0, y: y0 };
    }

    deformNeck(source) {
      if (this.neck === 100 && this.neckWidth === 100) {
        return { filename: source.filename,
          image: source.image, x: source.x, y: source.y };
      }
      const { neckBaseY, x: neckAxis } = this.headNeckAnchors;
      const lengthScale = this.neck / 100;
      const thicknessScale = this.neckWidth / 100;
      const cut = clamp(neckBaseY - source.y, 0, source.h);
      const topY = neckBaseY + (source.y - neckBaseY) * lengthScale;
      const originY = Math.floor(Math.min(topY, source.y)) - 2;
      const bottomY = source.y + source.h;

      // Expand about the centerline, NOT the left edge of the neck PNG.
      // This leaves its base centered inside the UpperTorso opening.
      const scaledLeft = neckAxis + (source.x - neckAxis) * thicknessScale;
      const scaledRight = scaledLeft + source.w * thicknessScale;
      const originX = Math.floor(scaledLeft) - 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(scaledRight - originX) + 2;
      canvas.height = Math.ceil(bottomY - originY) + 2;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not resize neck sprite");
      ctx.imageSmoothingEnabled = true;
      const x = scaledLeft - originX;
      const w = source.w * thicknessScale;
      if (cut > 0) {
        ctx.drawImage(source.image,
          0, 0, source.w, cut,
          x, topY - originY, w, cut * lengthScale);
      }
      if (cut < source.h) {
        ctx.drawImage(source.image,
          0, cut, source.w, source.h - cut,
          x, source.y + cut - originY, w, source.h - cut);
      }
      this.canvasesBuilt++;
      return { filename: source.filename, image: canvas,
        x: originX, y: originY };
    }

    // Rasterize a continuous inverse map once per shape change. Sampling the
    // destination avoids the cracks produced by separately transformed strips.
    inverseSprite(base, bounds, inversePoint) {
      const image = base.image;
      const width = image.width || image.naturalWidth;
      const height = image.height || image.naturalHeight;
      const sourceX = base.x || 0, sourceY = base.y || 0;
      if (!this.spritePixels) this.spritePixels = new WeakMap();
      let source = this.spritePixels.get(image);
      if (!source) {
        const scratch = document.createElement("canvas");
        scratch.width = width; scratch.height = height;
        const ctx = scratch.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Cannot sample limb image");
        ctx.drawImage(image, 0, 0);
        source = ctx.getImageData(0, 0, width, height).data;
        this.spritePixels.set(image, source);
      }
      const left = Math.floor(bounds.left) - 2, top = Math.floor(bounds.top) - 2;
      const target = document.createElement("canvas");
      target.width = Math.max(1, Math.ceil(bounds.right) - left + 2);
      target.height = Math.max(1, Math.ceil(bounds.bottom) - top + 2);
      const ctx = target.getContext("2d");
      if (!ctx) throw new Error("Cannot reshape limb image");
      const result = ctx.createImageData(target.width, target.height);
      const dst = result.data;
      for (let y = 0; y < target.height; y++) {
        for (let x = 0; x < target.width; x++) {
          const point = inversePoint(left + x + 0.5, top + y + 0.5);
          const sx = point[0] - sourceX - 0.5, sy = point[1] - sourceY - 0.5;
          const ix = Math.floor(sx), iy = Math.floor(sy);
          const fx = sx - ix, fy = sy - iy;
          let alpha = 0, red = 0, green = 0, blue = 0;
          for (let j = 0; j < 2; j++) {
            const yy = iy + j;
            if (yy < 0 || yy >= height) continue;
            for (let i = 0; i < 2; i++) {
              const xx = ix + i;
              if (xx < 0 || xx >= width) continue;
              const at = (yy * width + xx) * 4;
              const weight = (i ? fx : 1 - fx) * (j ? fy : 1 - fy);
              const a = source[at + 3] * weight;
              alpha += a;
              red += source[at] * a;
              green += source[at + 1] * a;
              blue += source[at + 2] * a;
            }
          }
          if (alpha <= 0) continue;
          const at = (y * target.width + x) * 4;
          dst[at] = Math.round(red / alpha);
          dst[at + 1] = Math.round(green / alpha);
          dst[at + 2] = Math.round(blue / alpha);
          dst[at + 3] = Math.round(alpha);
        }
      }
      ctx.putImageData(result, 0, 0);
      this.canvasesBuilt++;
      return { ...base, image: target, x: left, y: top };
    }

    mappedSpriteBounds(base, forwardPoint) {
      const x = base.x || 0, y = base.y || 0;
      const width = base.image.width || base.image.naturalWidth;
      const height = base.image.height || base.image.naturalHeight;
      const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      const include = (xx, yy) => {
        const p = forwardPoint(xx, yy);
        bounds.left = Math.min(bounds.left, p[0]);
        bounds.right = Math.max(bounds.right, p[0]);
        bounds.top = Math.min(bounds.top, p[1]);
        bounds.bottom = Math.max(bounds.bottom, p[1]);
      };
      // These maps are continuous and one-to-one; their extrema lie on the
      // boundary. Sample its curves, not just the four affine corners.
      for (let i = 0; i <= width; i++) { include(x + i, y); include(x + i, y + height); }
      for (let i = 0; i <= height; i++) { include(x, y + i); include(x + width, y + i); }
      return bounds;
    }

    upperArmMapping(start, end, position) {
      const dx = end.x - start.x, dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (!length) throw new Error("Cannot reshape a zero-length upper arm");
      const ux = dx / length, uy = dy / length, vx = -uy, vy = ux;
      const L = this.armLength / 100, W = this.armWidth / 100;
      const blendEnd = length * 0.42;
      // Keep the shoulder cap attached. Length/width reach their full values
      // below the cap, before the sleeve cuff and well before the elbow.
      const depthAt = t => t * (1 + (L - 1) * smoothstep(0, blendEnd, t));
      const widthAt = t => 1 + (W - 1) * smoothstep(-length * 0.12, blendEnd, t);
      // Invert the monotone transition once, rather than solve a polynomial
      // for every output pixel. Quarter-pixel interpolation stays subpixel.
      const steps = Math.ceil(blendEnd * L * 4);
      const inverseDepth = new Float64Array(steps + 1);
      for (let i = 0; i <= steps; i++) {
        const target = i * blendEnd * L / steps;
        let low = 0, high = blendEnd;
        for (let j = 0; j < 22; j++) {
          const mid = (low + high) / 2;
          if (depthAt(mid) < target) low = mid; else high = mid;
        }
        inverseDepth[i] = (low + high) / 2;
      }
      const unmapDepth = value => {
        if (value <= 0) return value;
        if (value >= blendEnd * L) return value / L;
        const p = value / (blendEnd * L) * steps, i = Math.floor(p), f = p - i;
        return inverseDepth[i] * (1 - f) + inverseDepth[i + 1] * f;
      };
      return {
        forward(x, y) {
          const xx = x - start.x, yy = y - start.y;
          const t = xx * ux + yy * uy, n = xx * vx + yy * vy;
          const depth = depthAt(t), across = n * widthAt(t);
          return [position.x + depth * ux + across * vx,
            position.y + depth * uy + across * vy];
        },
        inverse(x, y) {
          const xx = x - position.x, yy = y - position.y;
          const t = unmapDepth(xx * ux + yy * uy);
          const n = (xx * vx + yy * vy) / widthAt(t);
          return [start.x + t * ux + n * vx, start.y + t * uy + n * vy];
        }
      };
    }

    transformUpperArm(base, start, end, position) {
      if (this.armLength === 100 && this.armWidth === 100) {
        return this.transformArm(base, start, end, position);
      }
      const map = this.upperArmMapping(start, end, position);
      return this.inverseSprite(base, this.mappedSpriteBounds(base, map.forward), map.inverse);
    }

    // Affine limb deformation, defined in bone coordinates. The forearm is
    // lengthened ALONG the original shoulder-elbow/wrist axis and thickened
    // PERPENDICULAR to that axis. The source PNG and joint poses stay intact.
    // Position is the new start pivot after the parent's shoulder/arm motion.
    transformArm(base, start, end, position) {
      const { filename, image } = base;
      const sourceX = base.x || 0, sourceY = base.y || 0;
      const width = image.width || image.naturalWidth;
      const height = image.height || image.naturalHeight;
      const L = this.armLength / 100, W = this.armWidth / 100;

      if (L === 1 && W === 1) {
        const dx = position.x - start.x;
        const dy = position.y - start.y;
        return { ...base,
          x: Math.abs(dx) < 1e-8 ? sourceX : sourceX + dx,
          y: Math.abs(dy) < 1e-8 ? sourceY : sourceY + dy };
      }

      const dx = end.x - start.x, dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (!length) throw new Error("Cannot reshape a zero-length arm segment");
      const ux = dx / length, uy = dy / length;
      const vx = -uy, vy = ux;

      const a = L * ux * ux + W * vx * vx;
      const b = L * ux * uy + W * vx * vy;
      const c = L * uy * ux + W * vy * vx;
      const d = L * uy * uy + W * vy * vy;
      const tx = position.x + a * (sourceX - start.x) + c * (sourceY - start.y);
      const ty = position.y + b * (sourceX - start.x) + d * (sourceY - start.y);

      const corners = [
        [0, 0], [width, 0], [0, height], [width, height]
      ].map(([x, y]) => [a * x + c * y + tx, b * x + d * y + ty]);
      const left = Math.floor(Math.min(...corners.map(p => p[0]))) - 3;
      const top = Math.floor(Math.min(...corners.map(p => p[1]))) - 3;
      const right = Math.ceil(Math.max(...corners.map(p => p[0]))) + 3;
      const bottom = Math.ceil(Math.max(...corners.map(p => p[1]))) + 3;

      const canvas = document.createElement("canvas");
      canvas.width = right - left;
      canvas.height = bottom - top;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not transform an arm segment");
      ctx.imageSmoothingEnabled = true;
      ctx.setTransform(a, b, c, d, tx - left, ty - top);
      ctx.drawImage(image, 0, 0);
      this.canvasesBuilt++;
      return { filename, image: canvas, x: left, y: top };
    }

    // A hand is attached to the *end* of the transformed forearm, using the
    // same wrist pivot for drawing and the rig hierarchy. Close to the wrist,
    // its cuff inherits the arm-width scale. Beyond that narrow cuff, it
    // smoothly approaches the independent hand-size setting. This avoids a
    // visible gap when hands and forearms have different thickness settings.
    // Each point is mapped in the forearm's local bone axes; the hand is never
    // stretched along the arm length a second time.
    transformHand(base, wrist, movedWrist, elbow) {
      const { image } = base;
      const sourceX = base.x || 0, sourceY = base.y || 0;
      const width = image.width || image.naturalWidth;
      const height = image.height || image.naturalHeight;
      const size = this.handSize / 100;
      const armWidth = this.armWidth / 100;
      const offsetX = movedWrist.x - wrist.x;
      const offsetY = movedWrist.y - wrist.y;

      // Preserve exact source artwork when both shape sliders are neutral.
      // This is important for image quality and the existing idle renderer.
      if (size === 1 && armWidth === 1) {
        return { ...base,
          x: Math.abs(offsetX) < 1e-8 ? sourceX : sourceX + offsetX,
          y: Math.abs(offsetY) < 1e-8 ? sourceY : sourceY + offsetY };
      }

      const dx = wrist.x - elbow.x, dy = wrist.y - elbow.y;
      const length = Math.hypot(dx, dy);
      if (!length) throw new Error("Cannot attach hand to zero-length forearm");
      const ux = dx / length, uy = dy / length;
      const vx = -uy, vy = ux;

      // Use each point's actual depth along the forearm, not the midpoint of
      // its screen row. Positive longitudinal/width scales make this mapping
      // continuous and invertible, including the slanted wrist/palm junction.
      const corners = [
        [sourceX, sourceY], [sourceX + width, sourceY],
        [sourceX + width, sourceY + height], [sourceX, sourceY + height]
      ];
      const local = ([x, y]) => [
        (x - wrist.x) * ux + (y - wrist.y) * uy,
        (x - wrist.x) * vx + (y - wrist.y) * vy
      ];
      const localCorners = corners.map(local);
      const depthRange = Math.max(20, Math.min(75,
        Math.max(...localCorners.map(point => point[0])) * 0.7));
      const widthAt = depth => armWidth + (size - armWidth) *
        smoothstep(0, depthRange, depth);
      const forward = (x, y) => {
        const [depth, lateral] = local([x, y]);
        const across = lateral * widthAt(depth);
        return [movedWrist.x + ux * depth * size + vx * across,
          movedWrist.y + uy * depth * size + vy * across];
      };

      // A bijection's rectangle extrema lie on its boundary. Sample all four
      // edges and both transition depths; a Lipschitz bound supplies padding
      // for extrema between samples, rather than clipping widened fingers.
      const bounds = this.mappedSpriteBounds(base, forward);
      const include = point => {
        const [x, y] = forward(...point);
        bounds.left = Math.min(bounds.left, x); bounds.right = Math.max(bounds.right, x);
        bounds.top = Math.min(bounds.top, y); bounds.bottom = Math.max(bounds.bottom, y);
      };
      for (let edge = 0; edge < corners.length; edge++) {
        const a = corners[edge], b = corners[(edge + 1) % corners.length];
        const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const startDepth = localCorners[edge][0];
        const span = localCorners[(edge + 1) % corners.length][0] - startDepth;
        if (Math.abs(span) < 1e-8) continue;
        for (const depth of [0, depthRange]) {
          const t = (depth - startDepth) / span;
          if (t > 0 && t < 1) include(at(t));
        }
      }
      const maxLateral = Math.max(...localCorners.map(point => Math.abs(point[1])));
      const derivativeBound = Math.max(size, armWidth) +
        maxLateral * 1.5 * Math.abs(size - armWidth) / depthRange;
      const padding = Math.ceil(derivativeBound * 0.5);
      bounds.left -= padding; bounds.top -= padding;
      bounds.right += padding; bounds.bottom += padding;
      return this.inverseSprite(base, bounds, (x, y) => {
        const dx = x - movedWrist.x, dy = y - movedWrist.y;
        const depth = (dx * ux + dy * uy) / size;
        const lateral = (dx * vx + dy * vy) / widthAt(depth);
        return [wrist.x + ux * depth + vx * lateral,
          wrist.y + uy * depth + vy * lateral];
      });
    }

    // Bust is an independent overlay above UpperTorso. Resizing at this
    // stage keeps its top contour fixed and grows the lower volume, while
    // preserving the current upper-torso width adjustment.
    resizeBust(layer) {
      if (this.bust === 100) return layer;
      const scale = this.bust / 100;
      const image = layer.image;
      const w = image.width || image.naturalWidth;
      const h = image.height || image.naturalHeight;
      const sourceX = layer.x || 0;
      const sourceY = layer.y || 0;
      const anchorX = this.basePivots.torso.x;
      const anchorY = this.bustTopY;
      const span = Math.max(1, this.bustBottomY - anchorY);
      // Preserve the ENTIRE top edge (position and width). Grow/shrink
      // horizontally on both sides from the center toward the lower bust.
      const widthAt = y => 1 + (scale - 1) *
        smoothstep(0, 0.80, clamp((y - anchorY) / span, 0, 1));
      let minX = Infinity, maxX = -Infinity;
      for (let row = 0; row < h; row++) {
        const sx = widthAt(sourceY + row);
        const left = anchorX + (sourceX - anchorX) * sx;
        minX = Math.min(minX, left);
        maxX = Math.max(maxX, left + w * sx);
      }
      const minY = anchorY + (sourceY - anchorY) * scale;
      const maxY = anchorY + (sourceY + h - anchorY) * scale;
      const originX = Math.floor(minX) - 3;
      const originY = Math.floor(minY) - 3;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(maxX) - originX + 3);
      canvas.height = Math.max(1, Math.ceil(maxY) - originY + 3);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Cannot resize the bust PNG");
      ctx.imageSmoothingEnabled = true;
      for (let row = 0; row < h; row++) {
        const sx = widthAt(sourceY + row);
        const x = anchorX + (sourceX - anchorX) * sx - originX;
        const y = anchorY + (sourceY + row - anchorY) * scale - originY;
        ctx.drawImage(image, 0, row, w, 1, x, y, w * sx, scale);
      }
      this.canvasesBuilt++;
      return { filename: layer.filename, image: canvas, x: originX, y: originY };
    }

    // Source-coordinate mapping for the torso-to-leg ratio:
    // - head/neck/shoulders stay fixed;
    // - upper body elongates while the lower body shortens, or vice versa;
    // - feet remain at their original Y;
    // - the same mapping is used for every part AND every joint pivot.
    mapRatioY(y) {
      if (this.ratio === 100) return y;
      const { top, hip, bottom } = this.ratioAnchors;
      const shift = (this.ratio / 100 - 1) * (hip - top);
      if (y <= top || y >= bottom) return y;
      if (y <= hip) return y + shift * (y - top) / (hip - top);
      return y + shift * (bottom - y) / (bottom - hip);
    }

    // Inverse vertical raster for a leg when upper/lower-body ratio is edited.
    // The old separate drawImage bands could leave a fine horizontal seam
    // at the hip mapping break. All destination rows now have one fill path.
    unmapRatioY(y) {
      if (this.ratio === 100) return y;
      const { top, hip, bottom } = this.ratioAnchors;
      const newHip = this.mapRatioY(hip);
      if (y <= top || y >= bottom) return y;
      return y <= newHip
        ? top + (y - top) * (hip - top) / (newHip - top)
        : hip + (y - newHip) * (bottom - hip) / (bottom - newHip);
    }

    warpRatioLeg(layer) {
      const sourceImage = layer.image;
      const width = sourceImage.width || sourceImage.naturalWidth;
      const height = sourceImage.height || sourceImage.naturalHeight;
      const sourceY = layer.y || 0;
      const top = this.mapRatioY(sourceY);
      const bottom = this.mapRatioY(sourceY + height);
      const originY = Math.floor(top) - 2;
      const target = document.createElement("canvas");
      target.width = width;
      target.height = Math.max(1, Math.ceil(bottom) - originY + 2);
      const c = target.getContext("2d");
      const scratch = document.createElement("canvas");
      scratch.width = width;
      scratch.height = height;
      const srcCtx = scratch.getContext("2d", { willReadFrequently: true });
      if (!c || !srcCtx) throw new Error("Cannot resample leg ratio");
      srcCtx.drawImage(sourceImage, 0, 0);
      const src = srcCtx.getImageData(0, 0, width, height).data;
      const bmp = c.createImageData(width, target.height), dst = bmp.data;
      for (let y = 0; y < target.height; y++) {
        const sy = this.unmapRatioY(originY + y + 0.5) - sourceY - 0.5;
        const a = Math.floor(sy), b = a + 1;
        const wb = sy - a, wa = 1 - wb;
        const sourceA = a >= 0 && a < height ? a * width * 4 : -1;
        const sourceB = b >= 0 && b < height ? b * width * 4 : -1;
        const destRow = y * width * 4;
        for (let x = 0; x < width; x++) {
          const ia = sourceA < 0 ? -1 : sourceA + x * 4;
          const ib = sourceB < 0 ? -1 : sourceB + x * 4;
          const aa = ia < 0 ? 0 : src[ia + 3];
          const ab = ib < 0 ? 0 : src[ib + 3];
          const alpha = aa * wa + ab * wb;
          if (alpha <= 0) continue;
          const di = destRow + x * 4;
          dst[di + 3] = Math.round(alpha);
          for (let channel = 0; channel < 3; channel++) {
            dst[di + channel] = Math.round(
              ((ia < 0 ? 0 : src[ia + channel] * aa * wa) +
               (ib < 0 ? 0 : src[ib + channel] * ab * wb)) / alpha);
          }
        }
      }
      c.putImageData(bmp, 0, 0);
      scratch.width = scratch.height = 0;
      this.canvasesBuilt++;
      return { ...layer, image: target, y: originY };
    }

    // Four or fewer vertical blits per sprite rather than hundreds of strips.
    // Both sides of the hip junction are mapped by the same continuous
    // function, and no distortion accumulates when the slider is moved.
    warpRatioLayer(layer) {
      if (this.ratio === 100) return layer;
      if (/-(UpperLeg|LowerLeg)\([LR]\)\.PNG$/.test(layer.filename)) {
        return this.warpRatioLeg(layer);
      }
      // Head and neck are above the shoulder anchor and must NEVER deform
      // when changing the relative torso/leg lengths. This explicit rule
      // also protects them when their sprite has sparse off-body pixels.
      if (layer.filename === "01-Head.PNG" || layer.filename === "02-Neck.PNG") {
        return layer;
      }
      const image = layer.image;
      const width = image.width || image.naturalWidth;
      const height = image.height || image.naturalHeight;
      const start = layer.y || 0, end = start + height;
      const { top, hip, bottom } = this.ratioAnchors;
      if (end <= top || start >= bottom) return layer;
      const destTop = this.mapRatioY(start);
      const destBottom = this.mapRatioY(end);
      const originY = Math.floor(Math.min(destTop, destBottom)) - 2;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = Math.ceil(Math.max(destTop, destBottom) - originY) + 2;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Cannot resize the torso/leg ratio");
      ctx.imageSmoothingEnabled = true;
      const cuts = [start, top, hip, bottom, end]
        .filter(y => y >= start && y <= end)
        .sort((a, b) => a - b);
      for (let i = 1; i < cuts.length; i++) {
        const a = cuts[i - 1], b = cuts[i];
        if (b - a <= 1e-8) continue;
        ctx.drawImage(image, 0, a - start, width, b - a,
          0, this.mapRatioY(a) - originY, width,
          this.mapRatioY(b) - this.mapRatioY(a));
      }
      this.canvasesBuilt++;
      return { ...layer, image: canvas, y: originY };
    }

    // Draw the entire leg in one pixel image, never as individually blitted
    // 1px strips. This eliminates horizontal scanline cracks on mobile.
    // The original pixels/shadows remain authoritative. Only the mapped
    // centerline is smoothed; near-zero alpha-row width is NEVER a divisor.
    deformLeg(source, kind, side, offsetX = 0) {
      const knee = this.basePivots["knee" + side].y;
      const sampling = new Array(source.h);
      let minX = Infinity, maxX = -Infinity, changed = false;

      for (let y = 0; y < source.h; y++) {
        const row = source.rows[y];
        if (!row) continue;
        const scale = this.factor(kind, side, row.y, source);
        if (Math.abs(scale - 1) > 0.000001) changed = true;
        // At the pelvis attachment (y≈1330) and both sides of the knee,
        // keep the exact original centerline and shared joint width.
        const smoothedAxis = (row.smoothLeft + row.smoothRight) / 2;
        const distance = kind === "upper"
          ? Math.min(Math.abs(row.y - knee), Math.abs(row.y - 1330))
          : Math.abs(row.y - knee);
        const smoothing = smootherstep(0, 24, distance);
        const axis = row.axis + (smoothedAxis - row.axis) * smoothing;
        const paintedLeft = axis + (row.left - axis) * scale;
        const paintedRight = axis + (row.right - axis) * scale;
        minX = Math.min(minX, paintedLeft);
        maxX = Math.max(maxX, paintedRight);
        sampling[y] = { axis, scale, paintedLeft, paintedRight };
      }
      if (!changed) return { filename: source.filename,
        image: source.image, x: source.x + offsetX, y: source.y };
      if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
        throw new Error("Invalid continuous leg mesh: " + source.filename);
      }

      const originX = Math.floor(minX) - 4;
      const target = document.createElement("canvas");
      target.width = Math.max(1, Math.ceil(maxX) - originX + 5);
      target.height = source.h;
      const ctx = target.getContext("2d");
      if (!ctx) throw new Error("Could not create a continuous leg canvas");
      const imageData = ctx.createImageData(target.width, target.height);
      const pixels = imageData.data, src = source.pixels;
      if (!src) throw new Error("Missing original leg pixel data");
      for (let y = 0; y < source.h; y++) {
        const row = sampling[y];
        if (!row) continue;
        const start = Math.max(0, Math.floor(row.paintedLeft - originX) - 2);
        const end = Math.min(target.width - 1,
          Math.ceil(row.paintedRight - originX) + 2);
        const sourceRow = y * source.w * 4;
        const targetRow = y * target.width * 4;
        for (let x = start; x <= end; x++) {
          // Pixel-center inverse map; not a ratio of measured row widths.
          const srcX = (originX + x + 0.5 - row.axis) / row.scale +
            row.axis - source.x - 0.5;
          const a = Math.floor(srcX), b = a + 1;
          const wb = srcX - a, wa = 1 - wb;
          const ia = a >= 0 && a < source.w ? sourceRow + 4 * a : -1;
          const ib = b >= 0 && b < source.w ? sourceRow + 4 * b : -1;
          const aa = ia < 0 ? 0 : src[ia + 3];
          const ab = ib < 0 ? 0 : src[ib + 3];
          const alpha = aa * wa + ab * wb;
          if (alpha <= 0) continue;
          const out = targetRow + x * 4;
          pixels[out + 3] = Math.round(alpha);
          // Premultiplied-alpha interpolation avoids dark/white edge halos.
          for (let c = 0; c < 3; c++) {
            const ca = ia < 0 ? 0 : src[ia + c] * aa * wa;
            const cb = ib < 0 ? 0 : src[ib + c] * ab * wb;
            pixels[out + c] = Math.round((ca + cb) / alpha);
          }
        }
      }
      ctx.putImageData(imageData, 0, 0);
      this.canvasesBuilt++;
      return { filename: source.filename, image: target,
        x: originX + offsetX, y: source.y };
    }

    // Unchanged row deformation for head/torso/hip pieces. Leg images alone
    // use the new continuous inverse rasterizer above.
    deform(source, kind, side, offsetX = 0) {
      if (kind === "upper" || kind === "lower") {
        return this.deformLeg(source, kind, side, offsetX);
      }
      const rows = source.rows;
      let minX = Infinity, maxX = -Infinity, changed = false;
      const scales = new Float32Array(source.h);
      for (let y = 0; y < source.h; y++) {
        const row = rows[y];
        if (!row) continue;
        const scale = this.factor(kind, side, row.y, source);
        scales[y] = scale;
        if (Math.abs(scale - 1) > 0.000001) changed = true;
        const left = row.axis + (row.left - row.axis) * scale;
        const right = row.axis + (row.right - row.axis) * scale;
        minX = Math.min(minX, left);
        maxX = Math.max(maxX, right);
      }
      if (!changed) return { filename: source.filename,
        image: source.image, x: source.x + offsetX, y: source.y };
      const originX = Math.floor(minX) - 3;
      const target = document.createElement("canvas");
      target.width = Math.max(1, Math.ceil(maxX) - originX + 5);
      target.height = source.h;
      const ctx = target.getContext("2d");
      if (!ctx) throw new Error("Could not reshape body part");
      ctx.imageSmoothingEnabled = true;
      for (let y = 0; y < source.h; y++) {
        const row = rows[y];
        if (!row) continue;
        const scale = scales[y];
        const destX = row.axis + (source.x - row.axis) * scale - originX;
        ctx.drawImage(source.image,
          0, y, source.w, 1, destX, y, source.w * scale, 1);
      }
      this.canvasesBuilt++;
      return { filename: source.filename, image: target,
        x: originX + offsetX, y: source.y };
    }

    setShape(values = {}) {
      const changes = {};
      for (const [key, [min, max]] of Object.entries(LIMITS)) {
        const n = values[key] === undefined ? this[key] : Number(values[key]);
        if (!Number.isFinite(n)) return false;
        changes[key] = clamp(n, min, max);
      }
      if (Object.keys(changes).every(key => changes[key] === this[key])) return true;
      Object.assign(this, changes);

      // A widened upper torso carries its corresponding shoulder, elbow,
      // wrist and the three arm sprites together. Hips carry both legs in
      // the same way. This avoids gaps caused by moving only the torso edge.
      const shoulderOffsets = {};
      const hipOffsets = {};
      const centerX = this.basePivots.torso.x;
      for (const side of ["L", "R"]) {
        shoulderOffsets[side] =
          (this.basePivots["shoulder" + side].x - centerX) *
          (this.upperTorso / 100 - 1);
        // Move the hip/knee joint and BOTH leg pieces along the same global
        // pelvis expansion used at the seam. Using only the hips slider here
        // would leave a gap when the thigh slider changes the shared width.
        hipOffsets[side] =
          (this.basePivots["hip" + side].x - centerX) *
          (this.hipScale() - 1);
      }

      const output = new Map();
      for (const [filename, source] of this.sources) {
        const [kind, side] = PARTS[filename];
        if (kind === "head") {
          output.set(filename, this.deformHead(source));
        } else if (kind === "neck") {
          output.set(filename, this.deformNeck(source));
        } else {
          const local = this.deform(source, kind, side,
            kind === "upper" || kind === "lower" ? hipOffsets[side] : 0);
          output.set(filename, kind === "bust" ? this.resizeBust(local) : local);
        }
      }

      // Keep the whole shoulder -> elbow -> wrist -> hand attachment chain.
      // Upper and lower arm share the same shape scale, while the hand has an
      // independent size parameter and a wrist cuff matched to arm thickness.
      for (const side of ["L", "R"]) {
        const shoulder = this.basePivots["shoulder" + side];
        const elbow = this.basePivots["elbow" + side];
        const wrist = this.basePivots["wrist" + side];
        const length = this.armLength / 100;
        const shiftedShoulder = {
          x: shoulder.x + shoulderOffsets[side],
          y: shoulder.y
        };
        const movedElbow = {
          x: shiftedShoulder.x + (elbow.x - shoulder.x) * length,
          y: shiftedShoulder.y + (elbow.y - shoulder.y) * length
        };
        const movedWrist = {
          x: shiftedShoulder.x + (wrist.x - shoulder.x) * length,
          y: shiftedShoulder.y + (wrist.y - shoulder.y) * length
        };

        const filenames = [
          "04-UpperArm(" + side + ").PNG",
          "05-UpperArm(" + side + ").PNG",
          "14-LowerArm(" + side + ").PNG",
          "15-LowerArm(" + side + ").PNG"
        ];
        const upperName = side === "L" ? filenames[0] : filenames[1];
        const lowerName = side === "L" ? filenames[2] : filenames[3];
        for (const [filename, begin, end, destination] of [
          [upperName, shoulder, elbow, shiftedShoulder],
          [lowerName, elbow, wrist, movedElbow]
        ]) {
          const base = this.baseLayers.get(filename);
          if (!base) throw new Error("Missing arm image: " + filename);
          output.set(filename, filename === upperName
            ? this.transformUpperArm(base, begin, end, destination)
            : this.transformArm(base, begin, end, destination));
        }

        const handName = side === "L" ? "16-hand(L).PNG" : "17-Hand(R).PNG";
        const handBase = this.baseLayers.get(handName);
        if (!handBase) throw new Error("Missing hand image: " + handName);
        output.set(handName, this.transformHand(
          handBase, wrist, movedWrist, elbow
        ));
        for (const [id, point] of [
          ["shoulder", shiftedShoulder],
          ["elbow", movedElbow],
          ["wrist", movedWrist]
        ]) {
          this.rig.config.pivots[id + side].x = point.x;
          this.rig.config.pivots[id + side].y = point.y;
        }
        for (const id of ["hip", "knee"]) {
          this.rig.config.pivots[id + side].x =
            this.basePivots[id + side].x + hipOffsets[side];
          this.rig.config.pivots[id + side].y = this.basePivots[id + side].y;
        }
      }

      // Convert all the pre-ratio sprites and joint pivots through the SAME
      // vertical mapping. Shoulder and feet are anchored; the hip junction
      // remains seamless as its height changes.
      this.rig.config.pivots.torso.y =
        this.mapRatioY(this.basePivots.torso.y);
      for (const side of ["L", "R"]) {
        for (const id of ["shoulder", "elbow", "wrist", "hip", "knee"]) {
          const key = id + side;
          this.rig.config.pivots[key].y =
            this.mapRatioY(this.rig.config.pivots[key].y);
        }
      }

      this.rig.layers = this.rig.layers.map(layer => this.warpRatioLayer(
        output.get(layer.filename) || this.baseLayers.get(layer.filename) || layer
      ));
      // Cover radii share the same deformation parameters as the limb ends.
      this.rig.jointCapScale = {
        elbow: this.armWidth / 100,
        knee: this.kneeScale()
      };
      this.rig.render();
      window.dispatchEvent(new CustomEvent("dresslab:body-change", { detail: this.getState() }));
      return true;
    }

    reset() {
      return this.setShape({
        head: 100, neck: 100, neckWidth: 100,
        upperTorso: 100, bust: 100, ratio: 100,
        armWidth: 100, armLength: 100,
        handSize: 100, waist: 100, hips: 100,
        thighs: 100, calves: 100
      });
    }
  }

  window.DressLabBodyShape = DressLabBodyShape;
})();
