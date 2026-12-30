(function (g) {
  g.SC = g.SC || {};

  var ctx = null;
  var muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          ctx = new AC();
        } catch (e) {
          ctx = null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function tone(freqStart, freqEnd, duration, type, gainPeak) {
    var ac = ensureCtx();
    if (!ac) return;
    var now = ac.currentTime;
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak || 0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playEat(isGolden) {
    if (isGolden) {
      tone(660, 1046, 0.14, 'triangle', 0.16);
      setTimeout(function () { tone(880, 1320, 0.18, 'triangle', 0.14); }, 70);
    } else {
      tone(420, 720, 0.09, 'sine', 0.14);
    }
  }

  function playPowerup() {
    tone(523, 784, 0.12, 'triangle', 0.15);
    setTimeout(function () { tone(784, 1175, 0.16, 'triangle', 0.13); }, 80);
  }

  function playDeath() {
    tone(320, 90, 0.28, 'sawtooth', 0.13);
  }

  function playCut() {
    tone(480, 180, 0.16, 'square', 0.10);
  }

  function playShieldBreak() {
    tone(900, 300, 0.18, 'triangle', 0.15);
  }

  function playCountdown(sec) {
    tone(sec === 1 ? 880 : 620, sec === 1 ? 880 : 620, 0.08, 'sine', 0.11);
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  g.SC.audio = {
    unlock: ensureCtx,
    playEat: playEat,
    playPowerup: playPowerup,
    playDeath: playDeath,
    playCut: playCut,
    playShieldBreak: playShieldBreak,
    playCountdown: playCountdown,
    toggleMute: toggleMute,
    isMuted: isMuted
  };
})(typeof window !== 'undefined' ? window : globalThis);
