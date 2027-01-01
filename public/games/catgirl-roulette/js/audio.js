(function (root) {
  const SS = (root.SS = root.SS || {});

  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx && typeof AudioContext !== "undefined") {
      ctx = new AudioContext();
    } else if (!ctx && typeof webkitAudioContext !== "undefined") {
      ctx = new webkitAudioContext();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function tone(freq, dur, type, gainVal, delay) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainVal || 0.12, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const SFX = {
    shuffle: function () {
      for (let i = 0; i < 4; i++) {
        tone(220 + i * 70, 0.07, "triangle", 0.08, i * 0.055);
      }
    },
    reveal: function () {
      tone(520, 0.12, "sine", 0.11, 0);
      tone(780, 0.18, "sine", 0.1, 0.06);
    },
    card: function () {
      tone(340, 0.09, "triangle", 0.12, 0);
      tone(680, 0.16, "sine", 0.11, 0.05);
    },
    eat: function () {
      tone(440, 0.09, "sine", 0.11, 0);
      tone(587, 0.13, "triangle", 0.1, 0.07);
    },
    bigEat: function () {
      tone(150, 0.22, "sawtooth", 0.13, 0);
      tone(110, 0.28, "square", 0.1, 0.08);
      tone(660, 0.18, "triangle", 0.08, 0.12);
    },
    bust: function () {
      tone(280, 0.2, "sawtooth", 0.12, 0);
      tone(210, 0.25, "sawtooth", 0.12, 0.14);
      tone(140, 0.38, "sawtooth", 0.14, 0.28);
    },
    ending: function () {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (let i = 0; i < notes.length; i++) {
        tone(notes[i], 0.35, "triangle", 0.12, i * 0.11);
      }
    },
  };

  SS.Audio = {
    play: function (name) {
      if (muted) return;
      if (SFX[name]) SFX[name]();
    },
    toggleMute: function () {
      muted = !muted;
      return muted;
    },
    isMuted: function () {
      return muted;
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
