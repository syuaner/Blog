(function (g) {
  g.SC = g.SC || {};

  function bindInput(callbacks) {
    var touchStart = null;

    function onKeyDown(e) {
      g.SC.audio.unlock();
      var code = e.code;
      if (code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        callbacks.onDir(0, -1);
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        callbacks.onDir(0, 1);
      } else if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        callbacks.onDir(-1, 0);
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        callbacks.onDir(1, 0);
      } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        callbacks.onBoost(true);
      } else if (code === 'Escape') {
        e.preventDefault();
        if (callbacks.onEscape) callbacks.onEscape();
        else callbacks.onPause();
      } else if (code === 'KeyP') {
        e.preventDefault();
        callbacks.onPause();
      } else if (code === 'KeyM') {
        e.preventDefault();
        callbacks.onMute();
      }
    }

    function onKeyUp(e) {
      var code = e.code;
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        callbacks.onBoost(false);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Touch swipe on canvas
    var canvas = callbacks.canvas;
    if (canvas) {
      canvas.addEventListener('touchstart', function (e) {
        g.SC.audio.unlock();
        if (e.touches.length > 0) {
          touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      }, { passive: true });

      canvas.addEventListener('touchmove', function (e) {
        if (!touchStart || e.touches.length === 0) return;
        var dx = e.touches[0].clientX - touchStart.x;
        var dy = e.touches[0].clientY - touchStart.y;
        if (Math.hypot(dx, dy) < 22) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          callbacks.onDir(dx > 0 ? 1 : -1, 0);
        } else {
          callbacks.onDir(0, dy > 0 ? 1 : -1);
        }
        touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }, { passive: true });

      canvas.addEventListener('touchend', function () {
        touchStart = null;
      }, { passive: true });
    }

    // Mobile boost button
    var boostBtn = callbacks.boostBtn;
    if (boostBtn) {
      boostBtn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        g.SC.audio.unlock();
        callbacks.onBoost(true);
      });
      boostBtn.addEventListener('pointerup', function () {
        callbacks.onBoost(false);
      });
      boostBtn.addEventListener('pointercancel', function () {
        callbacks.onBoost(false);
      });
      boostBtn.addEventListener('pointerleave', function () {
        callbacks.onBoost(false);
      });
    }
  }

  g.SC.input = {
    bindInput: bindInput
  };
})(typeof window !== 'undefined' ? window : globalThis);
