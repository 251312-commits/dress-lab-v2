/* Silent text-driven mouth animation. Times are in milliseconds. */
(() => {
  "use strict";

  // Half width, half height, lift of the corners, upper teeth.
  const poses = {
    closed: [19, 0, 0, 0], a: [24, 18, 0.37, 0.37], e: [27, 11, 0.48, 0.54],
    i: [29, 6, 0.48, 0.98], o: [13, 16, 0, 0], u: [9, 9, 0, 0],
    eu: [22, 4, 0.05, 0.78], soft: [17, 7, 0.22, 0.16]
  };
  // Unicode Hangul medial order. A glide splits into two short poses.
  const vowels = ["a", "e", "a", "e", "a", "e", "a", "e", "o", "o a", "o e",
    "o i", "o", "u", "u a", "u e", "u i", "u", "eu", "eu i", "i"];
  const latin = { a: "a", e: "e", i: "i", o: "o", u: "u", m: "closed", p: "closed", b: "closed" };

  function plan(text, speed) {
    const cues = [];
    let time = 0, index = 0;
    function add(id, duration) {
      cues.push({ id, at: time, index });
      time += duration / speed;
    }
    for (const ch of text) {
      index += ch.length;
      const code = ch.codePointAt(0) - 0xAC00;
      if (/\s/u.test(ch)) add("closed", 74);
      else if (/[.,!?…~，。！？:;、]/u.test(ch)) add("closed", /[,，、]/u.test(ch) ? 185 : 315);
      else if (code >= 0 && code < 11172) {
        const initial = Math.floor(code / 588), final = code % 28;
        const [start, end] = vowels[Math.floor(code / 28) % 21].split(" ");
        if ([6, 7, 8, 17].includes(initial)) add("closed", 62); // ㅁ, ㅂ, ㅃ, ㅍ
        else if (initial !== 11 || cues.at(-1)?.id === start) add("soft", 45);
        add(start, end ? 63 : 135);
        if (end) add(end, 94);
        if (final) add([10, 14, 16, 17, 18, 26].includes(final) ? "closed" : "soft", 64);
      } else {
        add(latin[ch.toLowerCase()] || "soft", 108);
      }
    }
    add("closed", 95);
    return { cues, duration: time };
  }

  class Speech {
    constructor(face) {
      this.face = face;
      this.active = false;
      this.pose = null;
      this.expression = null;
      this.tick = this.tick.bind(this);
    }

    play(input, { expression = null, speed = 1 } = {}) {
      if (typeof input !== "string" || !input.trim() || !Number.isFinite(speed)) return false;
      const text = input.trim().normalize("NFC");
      const timeline = plan(text, Math.min(2, Math.max(0.5, speed)));
      this.stop();
      this.text = text;
      this.expression = expression;
      this.timeline = timeline;
      this.started = performance.now();
      this.next = 0;
      this.active = true;
      this.tick(this.started);
      return true;
    }

    tick(now) {
      if (!this.active) return;
      const elapsed = Math.max(0, now - this.started);
      const { duration, cues } = this.timeline;
      if (elapsed >= duration) return this.stop("end");
      const first = this.next === 0;
      const previous = this.next;
      while (this.next < cues.length && cues[this.next].at <= elapsed) this.next++;
      const cue = cues[this.next - 1];
      const from = poses[cues[this.next - 2]?.id || "closed"], to = poses[cue.id];
      const interval = (cues[this.next]?.at ?? duration) - cue.at;
      const t = Math.min(1, (elapsed - cue.at) / Math.min(55, interval * 0.7));
      const mix = t * t * (3 - 2 * t);
      this.pose = to.map((value, i) => from[i] + (value - from[i]) * mix);
      // The body animation already paints the rig when idle motion is active.
      if (!this.face.eyes?.motion?.enabled && (first || now - this.lastPaint >= 30)) {
        this.lastPaint = now;
        this.face.rig.render();
      }
      this.frame = requestAnimationFrame(this.tick);
      if (first || (previous !== this.next && cues[previous - 1]?.index !== cue.index)) {
        this.notify(first ? "start" : "progress", cue.index);
      }
    }

    notify(phase, index) {
      window.dispatchEvent(new CustomEvent("dresslab:speech", {
        detail: { phase, text: this.text, index, face: this.face }
      }));
    }

    stop(phase = "stop") {
      if (!this.active) return false;
      cancelAnimationFrame(this.frame);
      this.active = false;
      this.expression = null;
      this.pose = null;
      this.timeline = null;
      this.face.rig.render();
      this.notify(phase, this.text.length);
      return true;
    }
  }

  window.DressLabSpeech = Speech;
})();
