/* Both eyes are registered on the 1206 × 2622 artboard. The crop is only
 * used by the renderer. Each picker shows just the part it changes. */
(() => {
  "use strict";

  function shape(number, label, defaultColor, y, lidBottom, maxX, maxY, left) {
    const stem = "./assets/eyes/Eyes" + number;
    // Lower lashes need extra room where the cheeks curve inward.
    return {
      id: "eyes" + number,
      label,
      defaultColor,
      faceBounds: { left, right: 2 * 329 - left },
      box: number === "01"
        ? { x: 146, y: 729, w: 368, h: 130 }
        : { x: 141, y: 718, w: 376, h: 144 },
      eye: { x: 329, y, lidBottom, maxX, maxY },
      preview: stem + "_Preview.png?v=2",
      irisPreview: stem + "_Iris.png",
      sources: {
        sclera: stem + "_Sclera.PNG",
        pupil: stem + "_Pupil.PNG",
        highlights: stem + "_Highlights.PNG",
        eyelashes: stem + "_Eyelashes.PNG"
      }
    };
  }

  window.DressLabEyeShapes = [
    shape("01", "기본", "#9F2C3E", 796, 844, 19, 14, 135),
    shape("02", "동그란 눈", "#2678D9", 796, 845, 17, 14, 146),
    shape("03", "고양이눈", "#40A452", 795, 829, 19, 10, 139),
    shape("04", "강아지눈", "#B96833", 797, 838, 17, 12, 146),
    shape("05", "나른한 눈", "#9152BD", 801, 827, 18, 7, 139),
    shape("06", "별빛눈", "#E24D89", 795, 844, 16, 13, 146)
  ];
})();
