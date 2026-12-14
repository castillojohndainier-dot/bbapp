
(() => {
  "use strict";

  const canvas = document.getElementById("game");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const $ = id => document.getElementById(id);

  const scoreEl = $("score");
  const bestEl = $("best");
  const madeEl = $("made");
  const shotsEl = $("shots");

  const overlay = $("overlay");
  const overlayTitle = $("overlayTitle");
  const overlayText = $("overlayText");

  const playBtn = $("playBtn");
  const pauseBtn = $("pauseBtn");
  const newBtn = $("newBtn");
  const highBtn = $("highBtn");
  const installBtn = $("installBtn");
  const toast = $("toast");

  let W = 800;
  let H = 500;
  let dpr = 1;

  let running = false;
  let paused = false;
  let dragging = false;
  let pointerId = null;

  let score = 0;
  let made = 0;
  let shots = 0;
  let best = 0;

  let ball = null;
  let hoop = null;

  let aim = { x: 0, y: 0 };
  let particles = [];

  let lastTime = 0;
  let animationFrame = 0;

  let shotAge = 0;
  let shotScored = false;
  let returnTimer = 0;
  let netPulse = 0;

  let installPrompt = null;
  let toastTimer = null;

  try {
    best = Number(localStorage.getItem("bulletBallerBest")) || 0;
  } catch (e) {
    best = 0;
  }

  if (bestEl) bestEl.textContent = best;

  // BALL POSITION

  function resetBall() {
    ball = {
      x: W * 0.19,
      y: H * 0.78,
      vx: 0,
      vy: 0,
      r: Math.max(13, Math.min(24, W * 0.028)),
      active: false,
      trail: [],
      rotation: 0
    };

    dragging = false;
    pointerId = null;

    shotAge = 0;
    shotScored = false;
    returnTimer = 0;
  }

  // RESPONSIVE SCREEN

  function resize() {
    const rect = canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    W = rect.width;
    H = rect.height;

    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    hoop = {
      x: W * 0.77,
      y: H * 0.36,
      rimW: Math.min(90, W * 0.13)
    };

    if (!ball || !ball.active) {
      resetBall();
    }

    draw();
  }

  // UI

  function updateUI() {
    if (scoreEl) scoreEl.textContent = score;
    if (bestEl) bestEl.textContent = best;
    if (madeEl) madeEl.textContent = made;
    if (shotsEl) shotsEl.textContent = shots;
  }

  function showOverlay(title, message, buttonText) {
    if (!overlay) return;

    overlayTitle.textContent = title;
    overlayText.textContent = message;

    playBtn.innerHTML = buttonText + " <span>→</span>";

    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    if (overlay) overlay.classList.add("hidden");
  }

  function notify(message) {
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      toast.classList.remove("show");
    }, 1600);
  }

  // GAME START

  function start() {
    score = 0;
    made = 0;
    shots = 0;

    running = true;
    paused = false;

    particles = [];
    netPulse = 0;

    resetBall();
    updateUI();

    hideOverlay();

    if (pauseBtn) {
      pauseBtn.disabled = false;
      pauseBtn.innerHTML = "Ⅱ Pause";
    }

    lastTime = performance.now();

    if (!animationFrame) {
      animationFrame = requestAnimationFrame(loop);
    }
  }

  // PAUSE

  function pause() {
    if (!running) return;

    paused = !paused;

    if (paused) {
      if (pauseBtn) {
        pauseBtn.innerHTML = "▶ Resume";
      }

      showOverlay(
        "GAME PAUSED",
        "Your score is safe.",
        "RESUME"
      );
    } else {
      if (pauseBtn) {
        pauseBtn.innerHTML = "Ⅱ Pause";
      }

      hideOverlay();

      lastTime = performance.now();

      if (!animationFrame) {
        animationFrame = requestAnimationFrame(loop);
      }
    }
  }

  // POINTER CONTROLS
  // Works with mouse, touchscreen and stylus.

  function pointerPosition(e) {
    const rect = canvas.getBoundingClientRect();

    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  function pointerDown(e) {
    if (!running || paused || !ball || ball.active) return;

    const p = pointerPosition(e);

    const distance = Math.hypot(
      p.x - ball.x,
      p.y - ball.y
    );

    if (distance <= ball.r * 2.5) {
      dragging = true;
      pointerId = e.pointerId;

      aim = p;

      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (err) {}

      e.preventDefault();
      draw();
    }
  }

  function pointerMove(e) {
    if (!dragging || e.pointerId !== pointerId) return;

    aim = pointerPosition(e);

    e.preventDefault();
    draw();
  }

  function pointerUp(e) {
    if (!dragging || e.pointerId !== pointerId) return;

    const p = pointerPosition(e);

    dragging = false;
    pointerId = null;

    const dx = ball.x - p.x;
    const dy = ball.y - p.y;

    const power = Math.hypot(dx, dy);

    if (power < 10) {
      draw();
      return;
    }

    const powerScale = Math.min(
      1.3,
      Math.max(0.78, power / 105)
    );

    ball.vx = dx * 0.235 * powerScale;
    ball.vy = dy * 0.235 * powerScale;

    ball.vx = Math.max(-17, Math.min(17, ball.vx));
    ball.vy = Math.max(-19, Math.min(19, ball.vy));

    if (ball.vy > -4) {
      ball.vy = -4;
    }

    ball.active = true;
    ball.trail = [];
    ball.rotation = 0;

    shotAge = 0;
    shotScored = false;
    returnTimer = 0;

    shots++;

    updateUI();
    draw();

    e.preventDefault();
  }

  // IMPORTANT FOR ANDROID TOUCHSCREEN

  canvas.style.touchAction = "none";

  canvas.addEventListener("pointerdown", pointerDown, {
    passive: false
  });

  canvas.addEventListener("pointermove", pointerMove, {
    passive: false
  });

  canvas.addEventListener("pointerup", pointerUp, {
    passive: false
  });

  canvas.addEventListener("pointercancel", pointerUp, {
    passive: false
  });

  canvas.addEventListener("lostpointercapture", () => {
    dragging = false;
    pointerId = null;
    draw();
  });

  // BUTTONS

  playBtn.addEventListener("click", () => {
    if (paused) {
      paused = false;

      hideOverlay();

      pauseBtn.innerHTML = "Ⅱ Pause";

      lastTime = performance.now();

      if (!animationFrame) {
        animationFrame = requestAnimationFrame(loop);
      }
    } else {
      start();
    }
  });

  pauseBtn.addEventListener("click", pause);

  newBtn.addEventListener("click", () => {
    start();
    notify("NEW GAME STARTED!");
  });

  highBtn.addEventListener("click", () => {
    notify("PERSONAL BEST: " + best);
  });

  // PARTICLES

  function addParticles(x, y, color, count = 20) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 4;

      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        life: 1,
        color
      });
    }
  }

  // GAME UPDATE

  function update(dt) {
    netPulse = Math.max(0, netPulse - 0.025 * dt);

    particles = particles.filter(p => p.life > 0);

    particles.forEach(p => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.06 * dt;
      p.life -= 0.025 * dt;
    });

    if (!ball || !ball.active) return;

    shotAge += dt;

    const oldY = ball.y;

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    ball.vy += 0.22 * dt;

    ball.vx *= Math.pow(0.999, dt);

    ball.rotation += ball.vx * 0.015;

    ball.trail.push({
      x: ball.x,
      y: ball.y
    });

    if (ball.trail.length > 9) {
      ball.trail.shift();
    }

    const rimLeft = hoop.x - hoop.rimW / 2;
    const rimRight = hoop.x + hoop.rimW / 2;

    // BASKET DETECTION

    if (
      !shotScored &&
      ball.vy > 0 &&
      oldY + ball.r * 0.35 < hoop.y &&
      ball.y + ball.r * 0.35 >= hoop.y &&
      ball.x > rimLeft + ball.r * 0.55 &&
      ball.x < rimRight - ball.r * 0.55
    ) {
      score += 2;
      made++;

      shotScored = true;
      netPulse = 1;

      returnTimer = 42;

      addParticles(
        hoop.x,
        hoop.y,
        "#ffb35c",
        25
      );

      notify("SWISH! +2 POINTS");

      if (score > best) {
        best = score;

        try {
          localStorage.setItem(
            "bulletBallerBest",
            String(best)
          );
        } catch (e) {}
      }

      updateUI();
    }

    // RIM COLLISION

    if (
      !shotScored &&
      Math.abs(ball.y - hoop.y) < ball.r * 0.55 + 5 &&
      ball.vy > 0
    ) {
      if (Math.abs(ball.x - rimLeft) < ball.r * 0.72) {
        ball.vx = -Math.abs(ball.vx) * 0.55;
        ball.vy = -Math.abs(ball.vy) * 0.3;
      } else if (
        Math.abs(ball.x - rimRight) < ball.r * 0.72
      ) {
        ball.vx = Math.abs(ball.vx) * 0.55;
        ball.vy = -Math.abs(ball.vy) * 0.3;
      }
    }

    // RETURN AFTER SCORING

    if (shotScored) {
      returnTimer -= dt;

      if (returnTimer <= 0) {
        resetBall();
        return;
      }
    }

    // FLOOR COLLISION

    const floorY = H * 0.93;

    if (
      !shotScored &&
      ball.y + ball.r >= floorY &&
      ball.vy > 0
    ) {
      addParticles(
        ball.x,
        floorY,
        "#f3b36c",
        8
      );

      resetBall();
      return;
    }

    // OUT OF SCREEN SAFETY

    if (
      !shotScored &&
      (
        ball.y > H + 35 ||
        ball.x > W + 35 ||
        ball.x < -35 ||
        shotAge > 190
      )
    ) {
      resetBall();
      return;
    }

    // PREVENT DISAPPEARING BALL

    if (
      !Number.isFinite(ball.x) ||
      !Number.isFinite(ball.y) ||
      !Number.isFinite(ball.vx) ||
      !Number.isFinite(ball.vy) ||
      shotAge > 220
    ) {
      resetBall();
    }
  }

  // COURT DRAWING

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();

    ctx.roundRect(
      x,
      y,
      w,
      h,
      r
    );
  }

  function drawCourt() {
    const sky = ctx.createLinearGradient(0, 0, 0, H);

    sky.addColorStop(0, "#07172f");
    sky.addColorStop(0.5, "#123e67");
    sky.addColorStop(1, "#171d2a");

    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(
      W * 0.5,
      H * 0.18,
      5,
      W * 0.5,
      H * 0.18,
      W * 0.62
    );

    glow.addColorStop(0, "#1c7bb755");
    glow.addColorStop(1, "#06122600");

    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H * 0.62);

    // WALL

    ctx.fillStyle = "#0a2543";
    ctx.fillRect(0, H * 0.09, W, H * 0.48);

    ctx.strokeStyle = "#1b4c70";
    ctx.lineWidth = 2;

    for (let x = 0; x < W; x += W / 8) {
      ctx.beginPath();
      ctx.moveTo(x, H * 0.09);
      ctx.lineTo(x, H * 0.57);
      ctx.stroke();
    }

    // LIGHTS

    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? "#22cfff" : "#ff9a3d";
      ctx.globalAlpha = 0.7;

      ctx.fillRect(
        W * (i + 0.25) / 9,
        H * 0.13,
        Math.max(3, W * 0.006),
        5
      );
    }

    ctx.globalAlpha = 1;

    // WOODEN FLOOR

    const floor = ctx.createLinearGradient(
      0,
      H * 0.58,
      0,
      H
    );

    floor.addColorStop(0, "#d58a43");
    floor.addColorStop(0.55, "#a9572b");
    floor.addColorStop(1, "#572c25");

    ctx.fillStyle = floor;
    ctx.fillRect(0, H * 0.58, W, H * 0.42);

    ctx.strokeStyle = "#f7c17b55";
    ctx.lineWidth = 1;

    for (let i = 1; i < 9; i++) {
      const y = H * (0.58 + i * i * 0.006);

      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(W * 0.5, H * 0.58);
      ctx.lineTo(W * i / 8, H);
      ctx.stroke();
    }

    // BACKBOARD

    ctx.strokeStyle = "#26384a";
    ctx.lineWidth = 7;

    ctx.beginPath();

    ctx.moveTo(
      hoop.x + hoop.rimW * 0.58,
      H * 0.18
    );

    ctx.lineTo(
      hoop.x + hoop.rimW * 0.58,
      hoop.y + 3
    );

    ctx.stroke();

    ctx.fillStyle = "#f8fbff";
    ctx.strokeStyle = "#43586c";
    ctx.lineWidth = 3;

    roundedRect(
      hoop.x - hoop.rimW * 0.42,
      H * 0.16,
      hoop.rimW * 0.88,
      H * 0.19,
      5
    );

    ctx.fill();
    ctx.stroke();

    // BACKBOARD TARGET

    ctx.strokeStyle = "#d74e22";
    ctx.lineWidth = 3;

    ctx.strokeRect(
      hoop.x - hoop.rimW * 0.12,
      H * 0.24,
      hoop.rimW * 0.3,
      H * 0.075
    );

    // NET

    const top = hoop.y + 3;
    const bottom = hoop.y + H * 0.12;

    const swing =
      Math.sin((1 - netPulse) * Math.PI * 3) *
      netPulse *
      hoop.rimW *
      0.11;

    ctx.strokeStyle = "#f9f2e7";
    ctx.lineWidth = 1.5;

    ctx.beginPath();

    ctx.moveTo(
      hoop.x - hoop.rimW * 0.39,
      top
    );

    ctx.quadraticCurveTo(
      hoop.x - hoop.rimW * 0.25 + swing,
      top + (bottom - top) * 0.83,
      hoop.x - hoop.rimW * 0.22 + swing,
      bottom
    );

    ctx.lineTo(
      hoop.x + hoop.rimW * 0.22 + swing,
      bottom
    );

    ctx.quadraticCurveTo(
      hoop.x + hoop.rimW * 0.25 + swing,
      top + (bottom - top) * 0.83,
      hoop.x + hoop.rimW * 0.39,
      top
    );

    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const topX =
        hoop.x - hoop.rimW * 0.34 +
        i * hoop.rimW * 0.136;

      const bottomX =
        hoop.x +
        (i - 2.5) * hoop.rimW * 0.088 +
        swing * (i / 5 - 0.5);

      ctx.beginPath();
      ctx.moveTo(topX, top);

      ctx.quadraticCurveTo(
        (topX + bottomX) / 2 + swing * 0.25,
        top + (bottom - top) * 0.55,
        bottomX,
        bottom
      );

      ctx.stroke();
    }

    // RIM

    ctx.save();

    ctx.shadowBlur = 18;
    ctx.shadowColor = "#ff5b22";

    ctx.strokeStyle = "#ff7a2d";
    ctx.lineWidth = 6;

    ctx.beginPath();

    ctx.ellipse(
      hoop.x,
      hoop.y,
      hoop.rimW / 2,
      7,
      0,
      0,
      Math.PI * 2
    );

    ctx.stroke();
    ctx.restore();
  }

  // DRAW BASKETBALL

  function drawBall() {
    if (!ball) return;

    ctx.save();

    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.rotation || 0);

    ctx.fillStyle = "#0004";

    ctx.beginPath();

    ctx.ellipse(
      3,
      ball.r * 0.95,
      ball.r * 1.05,
      ball.r * 0.3,
      0,
      0,
      Math.PI * 2
    );

    ctx.fill();

    const gradient = ctx.createRadialGradient(
      -ball.r * 0.35,
      -ball.r * 0.4,
      ball.r * 0.1,
      0,
      0,
      ball.r * 1.2
    );

    gradient.addColorStop(0, "#ffb35c");
    gradient.addColorStop(0.6, "#f47b22");
    gradient.addColorStop(1, "#b94316");

    ctx.fillStyle = gradient;

    ctx.beginPath();
    ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#3a2119";
    ctx.lineWidth = Math.max(1.5, ball.r * 0.09);

    ctx.beginPath();

    ctx.arc(
      0,
      0,
      ball.r * 0.98,
      0,
      Math.PI * 2
    );

    ctx.moveTo(-ball.r, -ball.r * 0.05);

    ctx.quadraticCurveTo(
      0,
      ball.r * 0.3,
      ball.r,
      -ball.r * 0.05
    );

    ctx.moveTo(-ball.r * 0.15, -ball.r);

    ctx.quadraticCurveTo(
      ball.r * 0.42,
      0,
      -ball.r * 0.15,
      ball.r
    );

    ctx.stroke();

    ctx.restore();
  }

  // DRAW EVERYTHING

  function draw() {
    if (!ctx || !ball || !hoop) return;

    ctx.clearRect(0, 0, W, H);

    drawCourt();

    // PARTICLES

    particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;

      ctx.beginPath();

      ctx.arc(
        p.x,
        p.y,
        Math.max(0, 3.5 * p.life),
        0,
        Math.PI * 2
      );

      ctx.fill();
    });

    ctx.globalAlpha = 1;

    // TRAIL

    if (ball.active) {
      ball.trail.forEach((p, i) => {
        ctx.globalAlpha =
          (i + 1) / ball.trail.length * 0.18;

        ctx.fillStyle = "#f47722";

        ctx.beginPath();

        ctx.arc(
          p.x,
          p.y,
          ball.r * (i + 1) / ball.trail.length,
          0,
          Math.PI * 2
        );

        ctx.fill();
      });

      ctx.globalAlpha = 1;
    }

    // AIM LINE

    if (dragging) {
      const dx = ball.x - aim.x;
      const dy = ball.y - aim.y;

      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 6]);

      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y);

      ctx.lineTo(
        ball.x + dx * 1.5,
        ball.y + dy * 1.5
      );

      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#fff";
      ctx.font = "bold 12px Arial";

      ctx.fillText(
        "AIM & RELEASE",
        Math.min(W - 105, ball.x + 15),
        Math.max(20, ball.y - 30)
      );
    }

    drawBall();

    if (running && !paused && !ball.active && !dragging) {
      ctx.fillStyle = "#fff";
      ctx.globalAlpha = 0.8;
      ctx.font = "bold 12px Arial";
      ctx.textAlign = "center";

      ctx.fillText(
        "DRAG BACK TO SHOOT",
        ball.x,
        ball.y + ball.r + 27
      );

      ctx.textAlign = "start";
      ctx.globalAlpha = 1;
    }
  }

  // MAIN ANIMATION LOOP

  function loop(now) {
    animationFrame = 0;

    if (!running || paused) return;

    const dt = Math.min(
      2.2,
      (now - lastTime) / 16.667 || 1
    );

    lastTime = now;

    try {
      update(dt);
      draw();
    } catch (error) {
      console.error("Bullet Baller error:", error);

      resetBall();
      draw();
    }

    animationFrame = requestAnimationFrame(loop);
  }

  // MOBILE SCREEN SUPPORT

  window.addEventListener("resize", resize);

  window.addEventListener("orientationchange", () => {
    setTimeout(resize, 200);
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", resize);
  }

  // PWA INSTALLATION

  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();

    installPrompt = e;

    if (installBtn) installBtn.hidden = false;
  });

  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      if (!installPrompt) {
        notify("Use Chrome menu to install Bullet Baller.");
        return;
      }

      installPrompt.prompt();

      await installPrompt.userChoice;

      installPrompt = null;
      installBtn.hidden = true;
    });
  }

  window.addEventListener("appinstalled", () => {
    if (installBtn) installBtn.hidden = true;

    notify("BULLET BALLER INSTALLED!");
  });

  // OFFLINE SUPPORT

  if (
    "serviceWorker" in navigator &&
    (location.protocol === "https:" ||
     location.hostname === "localhost")
  ) {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("./sw.js")
        .catch(error => {
          console.warn("Service worker error:", error);
        });
    });
  }

  // INITIALIZE

  resize();
  updateUI();

})();
