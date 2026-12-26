/* Guest generation and conversation rules. No DOM or storage dependencies. */
(() => {
  "use strict";
  const data = window.DressLabGuestContent;
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const vary = amount => 100 + Math.round((Math.random() * 2 - 1) * amount);
  function different(list, used) {
    const rest = list.filter(x => !used.includes(x));
    return pick(rest.length ? rest : list);
  }

  function createGuest(others, available, hairstyles) {
    const unique = (list, key) => different(list, others.map(g => g[key]));
    const likes = pick(data.tastes);
    const favorite = pick(data.colors);
    const outfits = data.outfits.filter(ids => ids.every(id => available.has(id)));
    const fresh = outfits.filter(ids => !others.some(g => g.outfit.join() === ids.join()));
    const outfit = pick(fresh.length ? fresh : outfits) ||
      ["basic-charcoal-pants", "basic-white-tee"].filter(id => available.has(id));
    const memories = data.memories.filter(([id]) => available.has(id) && !outfit.includes(id));
    const memory = pick(memories);
    const eyeShape = different(window.DressLabEyeShapes.map(s => s.id), others.map(g => g.face.eyeShape));
    return {
      id: "guest-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2),
      name: unique(data.names, "name"), reason: unique(data.visits.map(v => v.id), "reason"),
      voice: pick(data.voices), outlook: pick(data.outlooks),
      likes, dislikes: different(data.tastes, [likes]), favorite, avoidColor: different(data.colors, [favorite]),
      memory: memory?.[0] || null, history: [], seen: [],
      skin: pick(data.skins), hair: unique(hairstyles, "hair"), makeup: pick([null, "apricot", "cherry", "moon"]),
      face: { eyeShape, irisShape: pick(window.DressLabEyeShapes).id,
        eyeColor: pick(data.irises), eyeSize: vary(7), eyeHeight: vary(5), eyeWidth: vary(5),
        eyeSpacing: vary(4), eyeY: vary(3) - 100, noseSize: vary(8), mouthSize: vary(8),
        expression: "natural", mouthShape: pick(["smile","cat","smile","flat"]) },
      body: { head: vary(4), neck: vary(6), neckWidth: 100, upperTorso: vary(6), bust: 100,
        ratio: vary(5), armWidth: vary(6), armLength: 100, handSize: 100, waist: vary(9),
        hips: vary(6), thighs: vary(6), calves: vary(6) },
      outfit, dyes: {}
    };
  }

  const visit = guest => data.visits.find(v => v.id === guest.reason);
  function band({ equipped, totals }) {
    if (!equipped.length) return "empty";
    if (totals.novelty >= 5) return "bold";
    if (totals.flamboyance >= 7) return "glam";
    if (totals.formality >= 5) return "formal";
    if (totals.comfort >= 7) return "easy";
    if (totals.formality <= -5) return "casual";
    return "balanced";
  }

  // Only use a memory once per visit. A reordering is not another try-on.
  function respond(guest, event, item, look) {
    const tags = (item?.tags || []).map(tag => tag.replace(/^#/, ""));
    const like = guest.likes.find(t => tags.includes(t));
    const dislike = guest.dislikes.find(t => tags.includes(t));
    const color = window.DressLabReview.classifyColor(item?.color)?.family;
    const memory = item && guest.memory === item.id && data.memories.find(([id]) => id === item.id);
    const context = {
      event, item: item?.id, slot: item?.slot, reason: guest.reason, voice: guest.voice, outlook: guest.outlook,
      taste: like ? "like" : dislike ? "dislike" : "neutral",
      color, colorTaste: color === guest.favorite ? "like" : color === guest.avoidColor ? "dislike" : "neutral",
      band: band(look), memory: Boolean(memory && !guest.seen.includes("memory"))
    };
    const fields = { ...visit(guest), color, item: item?.name, tag: like || dislike || tags[0],
      memory: memory?.[1], like: guest.likes[0], avoid: guest.dislikes[0], favorite: guest.favorite };
    const matches = window.DressLabGuestLines.filter(rule => {
      if (rule.once && guest.seen.includes(rule.once)) return false;
      if (rule.tag && !tags.includes(rule.tag)) return false;
      return Object.keys(context).every(k => rule[k] === undefined || rule[k] === context[k]);
    });
    const priority = Math.max(...matches.map(r => r.priority || 0));
    const choices = matches.filter(r => (r.priority || 0) === priority).flatMap(rule =>
      rule.lines.map(line => ({ rule, text: line.replace(/\{(\w+)\}/g, (_, k) => fields[k] ?? "") })));
    // Prefer the least recently heard suitable line, including after a reload.
    choices.sort((a,b) => guest.history.indexOf(a.text) - guest.history.indexOf(b.text));
    const choice = choices[0];
    if (!choice) return null;
    if (choice.rule.memory) guest.seen.push("memory");
    if (choice.rule.once) guest.seen.push(choice.rule.once);
    guest.history = [choice.text, ...guest.history.filter(t => t !== choice.text)].slice(0, 12);
    return { text: choice.text, expression: choice.rule.expression };
  }
  window.DressLabVisits = { createGuest, visit, respond, band };
})();
