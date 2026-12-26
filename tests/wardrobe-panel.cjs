// Real wardrobe + SVG/PNG thumbnails; minimal DOM events model the tab boundary.
// Run: node tests/wardrobe-panel.cjs (requires @napi-rs/canvas).
// This does not verify CSS visibility or native mobile event delivery.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
let raster;
try { raster = require('@napi-rs/canvas'); }
catch (_) { raster = require(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ||
  '/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules', '@napi-rs/canvas')); }
const { createCanvas, loadImage } = raster;
const root = path.join(__dirname, '..');
const TEE = 'basic-white-tee', PANTS = 'basic-charcoal-pants';
class Element {
  constructor() { this.dataset = {}; this.attributes = new Map(); this.listeners = new Map(); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(callback);
  }
  fire(type, target = this) { for (const callback of this.listeners.get(type) || []) callback({ target }); }
  closest(selector) {
    if (selector === '[data-wardrobe-item]' && this.dataset.wardrobeItem ||
        selector === '[data-category]' && this.dataset.category ||
        selector === '[data-equipped-item]' && this.dataset.equippedItem ||
        selector === '#ui-wardrobe-clear' && this.id === 'ui-wardrobe-clear') return this;
    return this.parent?.closest(selector) || null;
  }
}
const hash = canvas => createHash('sha256').update(Buffer.from(
  canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data)).digest('hex');
const opaque = canvas => {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let index = 3; index < data.length; index += 4) if (data[index]) count++;
  return count;
};

async function run() {
  const scene = new Element(), panel = new Element(), slots = new Element(), status = new Element();
  scene.dataset.room = 'dress'; scene.dataset.dressTab = 'color';
  const filters = new Map(), cards = new Map(), clearButton = new Element(); clearButton.id = 'ui-wardrobe-clear';
  Object.defineProperty(panel, 'innerHTML', { set(html) {
    this.markup = html;
    for (const match of html.matchAll(/data-category="([^"]+)"/g)) {
      const button = new Element();
      button.dataset.category = match[1];
      filters.set(match[1], button);
    }
    for (const match of html.matchAll(/data-wardrobe-item="([^"]+)"/g)) {
      const card = new Element(); card.dataset.wardrobeItem = match[1];
      card.canvas = createCanvas(210, 320); card.canvas.hidden = true;
      card.canvas.parent = card; card.canvas.closest = selector => card.closest(selector);
      card.state = new Element();
      card.querySelector = selector => ({ canvas: card.canvas,
        small: card.state })[selector];
      cards.set(match[1], card);
    }
  } });
  const catalog = new Element(), hint = new Element(), count = new Element();
  panel.querySelectorAll = selector => selector === '[data-category]' ? [...filters.values()] : [...cards.values()];
  panel.querySelector = selector => selector === '#ui-wardrobe-clear' ? clearButton : catalog;
  const buttons = slots.children = [];
  slots.appendChild = b => buttons.push(b);
  Object.defineProperties(slots, {
    childElementCount: { get: () => buttons.length },
    lastElementChild: { get: () => buttons.at(-1) }
  });
  const slot = id => buttons.find(button => button.dataset.outfitSlot === id);
  scene.querySelector = selector => ({ '.ui-wardrobe-panel': panel, '.ui-outfit-grid': slots,
    '.ui-outfit-count': count, '.ui-outfit-hint': hint })[selector];
  const document = { getElementById: id => ({ 'ui-scene': scene, 'ui-selection-status': status })[id],
    createElement(tag) {
      if (tag === 'canvas') return createCanvas(1, 1);
      assert.equal(tag, 'button');
      const b = new Element();
      b.canvas = createCanvas(144, 168);
      b.canvas.closest = selector => b.closest(selector);
      b.querySelector = selector => selector === 'canvas' ? b.canvas : null;
      b.remove = () => buttons.splice(buttons.indexOf(b), 1);
      return b;
    } };
  const window = new EventTarget();
  const asset = url => fs.readFileSync(path.join(root, url.split('?')[0]));
  class LocalImage extends raster.Image {
    set src(url) { super.src = asset(url); }
  }
  const fetch = async url => ({ ok: true, json: async () => JSON.parse(asset(url)) });
  const context = vm.createContext({ window, document, CustomEvent, console, fetch, Image: LocalImage });
  vm.runInContext(fs.readFileSync(path.join(root, 'clothes/studio/catalog.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'clothes/wardrobe.js'), 'utf8'), context);
  const doll = createCanvas(1206, 2622), ctx = doll.getContext('2d');
  const rig = { canvas: doll, config: { pivots: {} }, angles: {}, ancestors: () => [], renders: 0,
    render() { this.renders++; ctx.clearRect(0, 0, doll.width, doll.height); this.wardrobe.draw(ctx); this.wardrobe.draw(ctx, true); } };
  const wardrobe = new window.DressLabWardrobe(rig); window.dressLabWardrobe = wardrobe;
  const drawPreview = wardrobe.renderPreview.bind(wardrobe), previewCalls = [];
  wardrobe.renderPreview = (canvas, id, color) => {
    previewCalls.push({ id, color }); return drawPreview(canvas, id, color);
  };
  const selections = [];
  window.addEventListener('dresslab:outfit-selection-change', event => selections.push(event.detail.id));
  vm.runInContext(fs.readFileSync(path.join(root, 'ui/wardrobe-panel.js'), 'utf8'), context);
  const outfits = window.DressLabOutfits;
  assert.equal(outfits.selectedId, null);
  assert.ok(buttons.every(button => button.disabled && button.canvas.hidden));
  assert.ok([...cards.values()].every(card => card.disabled));
  assert.equal(outfits.select(TEE), false, 'Unloaded items cannot become dye targets');

  await wardrobe.load();
  assert.equal(outfits.selectedId, TEE);
  assert.deepEqual(selections, [TEE], 'Ready events do not duplicate unchanged selection');
  assert.equal(buttons.filter(button => !button.disabled).length, 2);
  assert.equal(slot('upper').dataset.equippedItem, TEE);
  assert.equal(slot('lower').dataset.equippedItem, PANTS);
  for (const button of buttons.filter(button => !button.disabled)) {
    assert.equal(button.canvas.hidden, false);
    assert.ok(opaque(button.canvas) > 1000, 'Filled slots contain real garment art');
  }
  for (const button of buttons.filter(button => button.disabled)) {
    assert.equal(button.dataset.equippedItem, undefined);
    assert.equal(opaque(button.canvas), 0, 'Empty slots cannot show unrelated category icons');
  }
  const nativeUpper = hash(slot('upper').canvas), nativeCard = hash(cards.get(TEE).canvas);
  const nativeLower = hash(slot('lower').canvas), beforePreviewCalls = previewCalls.length;
  window.dispatchEvent(new CustomEvent('dresslab:color-change', { detail: { hex: '#D27B95', source: 'dress' } }));
  outfits.sync();
  assert.equal(hash(slot('upper').canvas), nativeUpper);
  assert.equal(hash(cards.get(TEE).canvas), nativeCard);
  assert.equal(previewCalls.length, beforePreviewCalls, 'Candidate changes never rerasterize equipped thumbnails');
  wardrobe.setDyeColor('#D27B95', TEE);
  const dyedUpper = hash(slot('upper').canvas);
  assert.notEqual(dyedUpper, nativeUpper);
  assert.notEqual(hash(cards.get(TEE).canvas), nativeCard);
  assert.equal(hash(slot('lower').canvas), nativeLower);
  assert.equal(previewCalls.length - beforePreviewCalls, 2, 'Only the changed slot and catalog thumbnail redraw');
  const equippedSnapshot = JSON.stringify([wardrobe.getItemState(TEE), wardrobe.getItemState(PANTS)]);
  const beforeSelectionRenders = rig.renders;
  slots.fire('click', slot('lower').canvas);
  assert.equal(outfits.selectedId, PANTS);
  assert.equal(JSON.stringify([wardrobe.getItemState(TEE), wardrobe.getItemState(PANTS)]), equippedSnapshot);
  assert.equal(rig.renders, beforeSelectionRenders, 'Choosing a dye target never changes equipment');

  panel.fire('click', cards.get(TEE));
  assert.equal(wardrobe.getItemState(TEE).equipped, true, 'Color tab cannot trigger hidden wear controls');
  scene.dataset.room = 'magic'; scene.dataset.dressTab = 'clothes';
  panel.fire('click', cards.get(TEE));
  assert.equal(wardrobe.getItemState(TEE).equipped, true);
  scene.dataset.room = 'dress';
  panel.fire('click', cards.get(TEE).canvas);
  assert.equal(wardrobe.getItemState(TEE).equipped, false);
  assert.equal(cards.get(TEE).getAttribute('aria-pressed'), 'false');
  assert.equal(slot('upper'), undefined);
  assert.equal(buttons.length, 6);
  assert.ok(buttons.slice(1).every(b => b.disabled && opaque(b.canvas) === 0));
  assert.equal(outfits.select(TEE), false, 'Unworn garments cannot be selected on the dye bench');
  slots.fire('click', buttons[1]);
  assert.equal(wardrobe.getItemState(TEE).equipped, false);
  panel.fire('click', cards.get(TEE));
  assert.equal(wardrobe.getItemState(TEE).equipped, true);
  assert.equal(outfits.selectedId, TEE);
  assert.equal(wardrobe.getItemState(TEE).color, '#D27B95');
  assert.equal(hash(slot('upper').canvas), dyedUpper);
  assert.equal(scene.dataset.dressTab, 'clothes', 'Choosing clothes does not force a tab switch');
  const selectionCount = selections.length;
  outfits.select(TEE);
  assert.equal(selections.length, selectionCount);

  scene.dataset.dressTab = 'color'; panel.fire('click', clearButton);
  assert.equal(wardrobe.getItemState(TEE).equipped, true);
  scene.dataset.dressTab = 'clothes'; panel.fire('click', clearButton);
  assert.equal(outfits.selectedId, null);
  assert.equal(wardrobe.getItemState(TEE).equipped, false);
  assert.equal(wardrobe.getItemState(PANTS).equipped, false);
  assert.ok(buttons.every(button => button.disabled && button.canvas.hidden && opaque(button.canvas) === 0));
  assert.equal(clearButton.disabled, true);

  await wardrobe.loadCollection();
  assert.deepEqual(Object.keys(wardrobe.loadErrors), []);
  assert.equal(cards.size, 55);
  assert.equal(filters.size, 9);
  assert.doesNotMatch(panel.markup, /data-outfit-set|한 벌/);
  for (const [slotName, filter] of filters) {
    panel.fire('click', filter);
    assert.equal(filter.getAttribute('aria-pressed'), 'true');
    for (const { id, slot } of window.DressLabWardrobe.catalog) {
      const card = cards.get(id);
      assert.equal(card.hidden, slotName !== 'all' && slotName !== slot);
      assert.ok(!card.disabled && !card.canvas.hidden && opaque(card.canvas) > 100, id);
    }
  }
  panel.fire('click', filters.get('all'));
  const ids = ['varsity-socks', 'court', 'denim', 'lemon-polo', 'thunder-tee', 'varsity', 'beret', 'round-glasses'];
  for (const id of ids) panel.fire('click', cards.get(id));
  assert.deepEqual(buttons.map(b => b.dataset.equippedItem), [...ids].reverse());
  assert.equal(buttons.length, 8);
  assert.equal(buttons.filter(b => b.dataset.outfitSlot === 'upper').length, 2);
  assert.ok(count.textContent.includes('8'));
  assert.equal(wardrobe.getReviewItems().filter(item => item.equipped).length, 8);
  const before = hash(doll);
  slots.fire('click', buttons.find(b => b.dataset.equippedItem === 'lemon-polo'));
  assert.equal(wardrobe.equippedIds.at(-1), 'lemon-polo');
  assert.equal(buttons[0].dataset.equippedItem, 'lemon-polo');
  assert.notEqual(hash(doll), before, 'Reordering changes actual overlapping pixels');
  assert.equal(buttons.length, 8);
  const order = [...wardrobe.equippedIds];
  scene.dataset.dressTab = 'color';
  slots.fire('click', buttons[7]);
  assert.equal(outfits.selectedId, ids[0]);
  assert.ok(wardrobe.setDyeColor('#2566AF', ids[0]));
  assert.deepEqual([...wardrobe.equippedIds], order);
  scene.dataset.dressTab = 'clothes';
  panel.fire('click', cards.get('lemon-polo'));
  assert.ok(wardrobe.getItemState('thunder-tee').equipped);
  assert.equal(buttons.length, 7);
  panel.fire('click', clearButton);
  assert.equal(buttons.length, 6);
  assert.equal(outfits.selectedId, null);
  assert.ok(buttons.every(b => b.disabled && b.canvas.hidden));
  for (const [id, card] of cards) {
    panel.fire('click', card);
    assert.equal(outfits.selectedId, id);
    const original = hash(card.canvas), color = wardrobe.getItemState(id).color;
    assert.ok(wardrobe.setDyeColor('#4090A0', id));
    assert.notEqual(hash(card.canvas), original, id + ' tint');
    assert.ok(wardrobe.setDyeColor(color, id));
    assert.equal(hash(card.canvas), original, id + ' restore');
    panel.fire('click', card);
  }
  console.log('PASS: 55 items, 8 categories, layer order, overflow slots, individual removal, dye and reset');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
