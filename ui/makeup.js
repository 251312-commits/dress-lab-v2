/* Makeup is a sparse map of independent layers. Only applied layers are saved. */
(() => {
  "use strict";
  function tool(id, label, shapes, shades, intensity) {
    return { id, label, shapes, shades, intensity, image: "./assets/care/makeup/" + id + ".webp" };
  }
  const tools = [
    tool("brow", "브로우", ["일자", "아치", "각진 눈썹"],
      ["#875349", "#AD7961", "#593637", "#372932", "#948078", "#C69B6E", "#9F5865", "#695279"], 80),
    tool("shadow", "섀도", ["소프트", "눈꼬리", "스모키"],
      ["#F69364", "#D77A74", "#D64D64", "#AA664C", "#815069", "#B17CDF", "#7583CB", "#477873"], 72),
    tool("liner", "아이라이너", ["기본", "캣아이", "강아지"],
      ["#673530", "#2D192A", "#9F5335", "#98274D", "#653583", "#263B79", "#0D685F", "#CE726E"], 95),
    tool("blush", "블러셔", ["동그랗게", "사선", "콧등까지"],
      ["#FF8765", "#FFAC7A", "#EF526D", "#FA76A1", "#CD4686", "#B677D4", "#D26D53", "#A4435C"], 75),
    tool("lip", "립", ["물들임", "풀 립", "유리알"],
      ["#F35A46", "#E4775A", "#D71F47", "#FB567D", "#B7296A", "#AB467F", "#B44434", "#752342"], 90),
    tool("glitter", "글리터", ["진주", "하트", "별빛"],
      ["#FFD578", "#FFAA80", "#FE6486", "#FFA6D9", "#C990FF", "#83BCFF", "#61DBD7", "#FFF9EC"], 100)
  ];
  function layer(id, shape, shade, intensity) {
    const item = tools.find(t => t.id === id);
    return { shape, color: item.shades[shade], intensity: intensity ?? item.intensity };
  }
  const presets = [
    { id: "apricot", label: "살구 코랄", layers: {
      brow: layer("brow", 0, 1), shadow: layer("shadow", 0, 0, 86), liner: layer("liner", 2, 2, 85),
      blush: layer("blush", 0, 0, 80), lip: layer("lip", 0, 0), glitter: layer("glitter", 0, 0)
    } },
    { id: "cherry", label: "체리 캣", layers: {
      brow: layer("brow", 2, 2), shadow: layer("shadow", 1, 2), liner: layer("liner", 1, 1),
      blush: layer("blush", 1, 2), lip: layer("lip", 1, 2, 100), glitter: layer("glitter", 1, 2)
    } },
    { id: "moon", label: "달빛 라일락", layers: {
      brow: layer("brow", 1, 7), shadow: layer("shadow", 2, 5, 85), liner: layer("liner", 0, 4),
      blush: layer("blush", 2, 3, 65), lip: layer("lip", 2, 5), glitter: layer("glitter", 2, 4)
    } }
  ];

  function valid(item, value) {
    return value && Number.isInteger(value.shape) && value.shape >= 0 && value.shape < item.shapes.length &&
      typeof value.color === "string" && /^#[a-f0-9]{6}$/i.test(value.color) &&
      Number.isInteger(value.intensity) && value.intensity >= 1 && value.intensity <= 100;
  }
  function copy(value) {
    // Old v4 customers may still be wearing a single cheek tint.
    const legacy = { rose: "#D77E91", peach: "#E6A17E", berry: "#B76C9B" };
    if (typeof value === "string" && Object.hasOwn(legacy, value)) {
      return { blush: { shape: 0, color: legacy[value], intensity: 75 } };
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const result = {};
    for (const item of tools) {
      const entry = value[item.id];
      if (!valid(item, entry)) continue;
      result[item.id] = { shape: entry.shape, color: entry.color.toUpperCase(), intensity: entry.intensity };
    }
    return Object.keys(result).length ? result : null;
  }
  function matches(layers, preset) {
    return tools.every(({ id }) => {
      const a = layers?.[id], b = preset.layers[id];
      return a && a.color === b.color && a.intensity === b.intensity && a.shape === b.shape;
    });
  }
  window.DressLabMakeup = { tools, presets, valid, copy, matches };
})();
