(function (root) {
  const SS = (root.SS = root.SS || {});
  const GEMINI_PATH =
    "M12 0C12 6.627 17.373 12 24 12C17.373 12 12 17.373 12 24C12 17.373 6.627 12 0 12C6.627 12 12 6.627 12 0Z";

  let svgCounter = 0;

  function formatSigned(n) {
    if (n > 0) return "+" + n;
    if (n < 0) return "−" + Math.abs(n);
    return "0";
  }

  function getStarDef(type) {
    return SS.CONFIG.stars[type];
  }

  function getBaseValue(type, state) {
    const def = getStarDef(type);
    let val = def.value;
    if (type === "neon" && state && state.specialRule && state.specialRule.id === "neon2") {
      val *= 2;
    }
    return val;
  }

  function getEffectiveValue(type, mult, state) {
    return getBaseValue(type, state) * (mult || 1);
  }

  function getValueBadgeText(type, mult, hidden, state) {
    const m = mult || 1;
    if (hidden) {
      return m > 1 ? "×" + m : "";
    }
    const eff = getBaseValue(type, state) * m;
    if (m > 1) {
      return "×" + m + " → " + formatSigned(eff);
    }
    return formatSigned(eff);
  }

  function renderStarSVG(type, opts) {
    opts = opts || {};
    const hidden = !!opts.hidden;
    const mult = opts.mult || 1;
    const size = opts.size || 74;
    const gid = "sg_" + ++svgCounter;

    // Borderless 4-color Gemini star body (Red top, Yellow left, Green bottom, Blue right & center)
    const clipId = gid + "_clip";
    const starGraphic =
      `<defs>` +
      `<clipPath id="${clipId}"><path d="${GEMINI_PATH}"/></clipPath>` +
      `<radialGradient id="${gid}_r" cx="50%" cy="10%" r="48%">` +
      `<stop offset="0%" stop-color="#EA4335" stop-opacity="1"/>` +
      `<stop offset="55%" stop-color="#EA4335" stop-opacity="0.88"/>` +
      `<stop offset="100%" stop-color="#EA4335" stop-opacity="0"/>` +
      `</radialGradient>` +
      `<radialGradient id="${gid}_y" cx="10%" cy="50%" r="48%">` +
      `<stop offset="0%" stop-color="#FBBC04" stop-opacity="1"/>` +
      `<stop offset="55%" stop-color="#FBBC04" stop-opacity="0.9"/>` +
      `<stop offset="100%" stop-color="#FBBC04" stop-opacity="0"/>` +
      `</radialGradient>` +
      `<radialGradient id="${gid}_g" cx="50%" cy="90%" r="48%">` +
      `<stop offset="0%" stop-color="#34A853" stop-opacity="1"/>` +
      `<stop offset="55%" stop-color="#34A853" stop-opacity="0.9"/>` +
      `<stop offset="100%" stop-color="#34A853" stop-opacity="0"/>` +
      `</radialGradient>` +
      `</defs>` +
      `<g clip-path="url(#${clipId})"` +
      (hidden ? ` opacity="0.78"` : ``) +
      `>` +
      `<rect x="0" y="0" width="24" height="24" fill="#2B7CFF"/>` +
      `<rect x="0" y="0" width="24" height="24" fill="url(#${gid}_y)"/>` +
      `<rect x="0" y="0" width="24" height="24" fill="url(#${gid}_g)"/>` +
      `<rect x="0" y="0" width="24" height="24" fill="url(#${gid}_r)"/>` +
      `</g>`;

    if (hidden) {
      return (
        `<svg class="star-svg star-svg-hidden" width="${size}" height="${size}" viewBox="-2 -2 28 28" aria-hidden="true">` +
        starGraphic +
        `<text x="12" y="15.8" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="900" font-family="system-ui, sans-serif" style="filter:drop-shadow(0 1px 3px rgba(0,0,0,0.85))">?</text>` +
        `</svg>`
      );
    }

    return (
      `<svg class="star-svg star-svg-${type}${mult > 1 ? " star-blessed" : ""}" width="${size}" height="${size}" viewBox="-2 -2 28 28" aria-hidden="true">` +
      starGraphic +
      `</svg>`
    );
  }

  SS.Stars = {
    GEMINI_PATH,
    formatSigned,
    getStarDef,
    getBaseValue,
    getEffectiveValue,
    getValueBadgeText,
    renderStarSVG,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
