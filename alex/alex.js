(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const canvas = $("#globe");
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const PARIS = [2.35, 48.86];
  const MALTA = [14.36, 35.95];
  const PLACES = [
    { name: "La Valette", at: [14.514, 35.899], dx: 10, dy: 4 },
    { name: "Gozo", at: [14.25, 36.045], dx: -10, dy: -14, align: "right" },
    { name: "Comino", at: [14.336, 36.012], dx: 8, dy: -10 },
    { name: "Sicile", at: [14.2, 37.45], dx: 0, dy: 0, align: "center", big: true },
  ];

  const state = {
    lon: -30, lat: 22, k: 1,
    cx: 0.5, cy: 0.42,
    spin: true, dragging: false,
    arc: 0, highlight: 0, labels: 0, paris: 0,
    guesses: [],
  };

  let W = 0, H = 0, DPR = 1, R0 = 1;
  let land, borders, malta;
  const projection = d3.geoOrthographic().clipAngle(90).precision(0.25);
  const path = d3.geoPath(projection, ctx);
  const graticule = d3.geoGraticule10();
  const sphere = { type: "Sphere" };
  const isMobile = () => W <= 760;

  // ---------- sizing ----------
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    for (const c of [canvas, $("#confetti")]) {
      c.width = W * DPR; c.height = H * DPR;
      c.style.width = W + "px"; c.style.height = H + "px";
    }
    R0 = Math.min(W, H) * (isMobile() ? 0.42 : 0.36);
    drawStars();
  }

  function drawStars() {
    const s = $("#stars"), c = s.getContext("2d");
    s.width = W * DPR; s.height = H * DPR; s.style.width = W + "px"; s.style.height = H + "px";
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    const g = c.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.4, Math.max(W, H) * 0.8);
    g.addColorStop(0, "#0b1333"); g.addColorStop(1, "#03050f");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < (W * H) / 2600; i++) {
      const r = rnd() < 0.92 ? rnd() * 0.9 + 0.2 : rnd() * 1.4 + 0.8;
      c.globalAlpha = 0.25 + rnd() * 0.7;
      c.fillStyle = rnd() < 0.1 ? "#ffe7a3" : "#dfe8ff";
      c.beginPath(); c.arc(rnd() * W, rnd() * H, r, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  }

  // ---------- drawing ----------
  const visible = (p) => d3.geoDistance(p, [state.lon, state.lat]) < Math.PI / 2 - 0.02;

  function draw(time) {
    const cx = W * state.cx, cy = H * state.cy, r = R0 * state.k;
    projection.scale(r).translate([cx, cy]).rotate([-state.lon, -state.lat]);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // atmosphere
    if (r < Math.max(W, H) * 2) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.28);
      g.addColorStop(0, "rgba(80,170,255,.42)");
      g.addColorStop(0.35, "rgba(80,170,255,.12)");
      g.addColorStop(1, "rgba(80,170,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.28, 0, Math.PI * 2); ctx.fill();
    }

    // ocean
    const og = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r);
    og.addColorStop(0, "#1a4a86"); og.addColorStop(0.6, "#0d2752"); og.addColorStop(1, "#061331");
    ctx.beginPath(); path(sphere); ctx.fillStyle = og; ctx.fill();

    ctx.beginPath(); path(graticule);
    ctx.strokeStyle = "rgba(160,200,255,.07)"; ctx.lineWidth = 0.7; ctx.stroke();

    if (land) {
      ctx.beginPath(); path(land);
      ctx.fillStyle = "#2f8f7a"; ctx.fill();
      ctx.strokeStyle = "rgba(170,255,225,.35)"; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.beginPath(); path(borders);
      ctx.strokeStyle = "rgba(5,20,30,.35)"; ctx.lineWidth = 0.6; ctx.stroke();
    }

    // 3D lighting over the sphere
    ctx.save();
    ctx.beginPath(); path(sphere); ctx.clip();
    const lg = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.05, cx, cy, r * 1.05);
    lg.addColorStop(0, "rgba(255,255,255,.16)");
    lg.addColorStop(0.5, "rgba(255,255,255,0)");
    lg.addColorStop(1, "rgba(0,0,15,.55)");
    ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // guesses
    for (const g of state.guesses) {
      if (!visible(g.at)) continue;
      const [x, y] = projection(g.at);
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fillStyle = g.color; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // Malta glow
    if (malta && state.highlight > 0) {
      ctx.save();
      ctx.shadowColor = "rgba(255,207,92,.9)";
      ctx.shadowBlur = 30 * state.highlight;
      ctx.beginPath(); path(malta);
      ctx.fillStyle = `rgba(255,207,92,${0.95 * state.highlight})`; ctx.fill();
      ctx.strokeStyle = `rgba(255,243,201,${state.highlight})`; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }

    // flight arc Paris -> Malta
    if (state.paris > 0) dot(PARIS, "Paris", state.paris, "#3fd2e0");
    if (state.arc > 0) drawArc(cx, cy);
    if (state.arc >= 1 || state.highlight > 0) pin(MALTA, time);

    if (state.labels > 0) {
      ctx.font = "600 13px Inter, sans-serif";
      for (const p of PLACES) {
        if (!visible(p.at)) continue;
        const [x, y] = projection(p.at);
        ctx.globalAlpha = state.labels * (p.big ? 0.55 : 1);
        ctx.font = p.big ? "italic 500 18px Fraunces, serif" : "600 13px Inter, sans-serif";
        ctx.fillStyle = "#fff";
        if (!p.big) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
        ctx.textAlign = p.align || "left";
        ctx.fillStyle = "rgba(5,8,22,.75)";
        ctx.fillText(p.name, x + p.dx + 1, y + p.dy + 1);
        ctx.fillStyle = "#fff3c9";
        ctx.fillText(p.name, x + p.dx, y + p.dy);
      }
      ctx.globalAlpha = 1; ctx.textAlign = "left";
    }
  }

  function dot(at, label, a, color) {
    if (!visible(at)) return;
    const [x, y] = projection(at);
    ctx.globalAlpha = a;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = "600 13px Inter, sans-serif"; ctx.fillStyle = "#fff";
    ctx.fillText(label, x + 9, y - 8);
    ctx.globalAlpha = 1;
  }

  function lifted(p, t, cx, cy) {
    const [x, y] = projection(p);
    const h = 1 + 0.07 * Math.min(1, 3 / state.k) * Math.sin(Math.PI * t);
    return [cx + (x - cx) * h, cy + (y - cy) * h];
  }

  function drawArc(cx, cy) {
    const ip = d3.geoInterpolate(PARIS, MALTA);
    const n = 80, end = Math.min(state.arc, 1);
    ctx.save();
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= n * end; i++) {
      const t = i / n, p = ip(t);
      if (!visible(p)) { started = false; continue; }
      const [x, y] = lifted(p, t, cx, cy);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#ffcf5c"; ctx.lineWidth = 2.4; ctx.setLineDash([7, 6]);
    ctx.shadowColor = "rgba(255,207,92,.8)"; ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.setLineDash([]);
    if (end < 1) {
      const p = ip(end);
      if (visible(p)) {
        const [x, y] = lifted(p, end, cx, cy);
        const [x2, y2] = lifted(ip(Math.min(1, end + 0.01)), end + 0.01, cx, cy);
        plane(x, y, Math.atan2(y2 - y, x2 - x));
      }
    }
    ctx.restore();
  }

  function plane(x, y, ang) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang + Math.PI / 2); ctx.scale(1.1, 1.1);
    ctx.fillStyle = "#fff"; ctx.shadowColor = "rgba(255,207,92,1)"; ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(2, -4); ctx.lineTo(10, 1); ctx.lineTo(10, 3); ctx.lineTo(2, 1);
    ctx.lineTo(2, 7); ctx.lineTo(5, 9); ctx.lineTo(5, 10.5); ctx.lineTo(0, 9.5); ctx.lineTo(-5, 10.5);
    ctx.lineTo(-5, 9); ctx.lineTo(-2, 7); ctx.lineTo(-2, 1); ctx.lineTo(-10, 3); ctx.lineTo(-10, 1);
    ctx.lineTo(-2, -4); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function pin(at, time) {
    if (!visible(at)) return;
    const [x, y] = projection(at);
    const t = ((time || 0) % 2000) / 2000;
    for (const off of [0, 0.5]) {
      const tt = (t + off) % 1;
      ctx.beginPath(); ctx.arc(x, y, 8 + tt * 60, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,207,92,${0.6 * (1 - tt)})`; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  // ---------- animation ----------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(64, now - last); last = now;
    if (state.spin && !state.dragging && !reduce) state.lon += 0.012 * dt;
    draw(now);
    requestAnimationFrame(loop);
  }

  const ease = d3.easeCubicInOut;
  function tween(ms, fn, e = ease) {
    if (reduce) ms = Math.min(ms, 300);
    return new Promise((res) => {
      const t0 = performance.now();
      (function step(now) {
        const t = Math.min(1, (now - t0) / ms);
        fn(e(t));
        if (t < 1) requestAnimationFrame(step); else res();
      })(t0);
    });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

  function flyTo(lon, lat, k, ms = 1800, cx = state.cx, cy = state.cy) {
    state.spin = false;
    const ip = d3.geoInterpolate([state.lon, state.lat], [lon, lat]);
    const k0 = Math.log(state.k), k1 = Math.log(k);
    const cx0 = state.cx, cy0 = state.cy;
    // pull out a little mid-flight when travelling far, like a real camera
    const dist = d3.geoDistance([state.lon, state.lat], [lon, lat]);
    const bump = Math.min(1, dist / 1.2) * Math.min(k0, k1) * 0.45;
    return tween(ms, (t) => {
      const p = ip(t);
      state.lon = p[0]; state.lat = p[1];
      state.k = Math.exp(k0 + (k1 - k0) * t - bump * Math.sin(Math.PI * t));
      state.cx = cx0 + (cx - cx0) * t;
      state.cy = cy0 + (cy - cy0) * t;
    });
  }

  // drag to rotate, tap to guess
  let down = null;
  d3.select(canvas).call(
    d3.drag()
      .on("start", (e) => { state.dragging = true; down = [e.x, e.y]; })
      .on("drag", (e) => {
        const f = 0.32 / state.k;
        state.lon -= e.dx * f;
        state.lat = Math.max(-80, Math.min(80, state.lat + e.dy * f));
      })
      .on("end", (e) => {
        state.dragging = false;
        if (down && Math.hypot(e.x - down[0], e.y - down[1]) < 6) onGlobeClick(e.x, e.y);
        down = null;
      })
  );
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });

  // ---------- hot / cold game ----------
  const HEAT = [
    { max: 250, label: "BRÛLANT 🔥🔥🔥", msg: "Tu y es presque !! Regarde bien autour…", color: "#ff2d2d", k: 22, fly: true },
    { max: 700, label: "Très chaud 🔥", msg: "Ça commence à brûler…", color: "#ff5a2b", k: 9, fly: true },
    { max: 1500, label: "Chaud ☀️", msg: "Tu chauffes !", color: "#ff9a3a", k: 4.5, fly: true },
    { max: 3000, label: "Tiède 🌤️", msg: "Bof… c'est tiède.", color: "#ffd45c", k: 2.4, fly: true },
    { max: 6000, label: "Froid ❄️", msg: "Froid. Pas par là.", color: "#7cc8ff", k: 1.4, fly: false },
    { max: Infinity, label: "Glacial 🥶", msg: "Glacial ! Rien à voir.", color: "#5b8dff", k: 1, fly: false },
  ];
  const FOUND_KM = 70;
  let tries = 0, done = false, busy = false;

  const screens = { intro: $("#intro"), gift: $("#gift"), game: $("#game"), reveal: $("#reveal") };
  function show(name) {
    for (const [k, el] of Object.entries(screens)) el.classList.toggle("is-active", k === name);
  }
  const inGame = () => screens.game.classList.contains("is-active") && !done;

  function onGlobeClick(x, y) {
    if (!inGame() || busy) return;
    const cx = W * state.cx, cy = H * state.cy, r = R0 * state.k;
    if (Math.hypot(x - cx, y - cy) > r) return; // clicked in space
    const p = projection.invert([x, y]);
    if (!p || !isFinite(p[0]) || !visible(p)) return;

    tries++;
    $("#tries").textContent = tries + (tries > 1 ? " essais" : " essai");
    if (tries >= 15) $("#giveup").hidden = false;

    const km = d3.geoDistance(p, MALTA) * 6371;
    if (km < FOUND_KM || (malta && d3.geoContains(malta, p))) {
      state.guesses.push({ at: p, color: "#ffcf5c" });
      setHeat("TROUVÉ !!! 🎉", "C'est là !", "#ffcf5c", 1);
      return reveal(true);
    }
    const lvl = HEAT.find((h) => km < h.max);
    state.guesses.push({ at: p, color: lvl.color });
    // 0 (far) -> 1 (on it), log scale so the bar moves a lot near the target
    const heat = Math.max(0.04, Math.min(0.97, 1 - Math.log(km / FOUND_KM) / Math.log(20000 / FOUND_KM)));
    setHeat(lvl.label, lvl.msg, lvl.color, heat);

    // zoom towards hot guesses, back out on cold ones
    if (lvl.fly) {
      busy = true;
      flyTo(p[0], p[1], Math.max(lvl.k, Math.min(state.k, lvl.k * 1.6)), 1300).then(() => (busy = false));
    } else if (state.k > lvl.k) {
      busy = true;
      flyTo(state.lon, state.lat, lvl.k, 1000).then(() => (busy = false));
    }
  }

  function setHeat(label, msg, color, heat) {
    const l = $("#heatLabel");
    l.textContent = label; l.style.color = color;
    l.classList.remove("bump"); void l.offsetWidth; l.classList.add("bump");
    $("#heatMsg").textContent = msg;
    $("#thermo").style.width = (100 - heat * 100) + "%";
  }

  function zoomBy(f) {
    if (!inGame()) return;
    state.k = Math.max(1, Math.min(40, state.k * f));
  }

  async function reveal(won) {
    done = true;
    $("#revealSub").textContent = won
      ? `Trouvé en ${tries} essai${tries > 1 ? "s" : ""} ! Un voyage offert par Bruno : le soleil, la mer la plus bleue de la Méditerranée et des villes de chevaliers.`
      : "Un voyage offert par Bruno : le soleil, la mer la plus bleue de la Méditerranée et des villes de chevaliers.";
    await wait(won ? 1100 : 300);
    show(null);
    state.guesses = [];
    const mob = isMobile();
    // Europe view: Paris and Malta both on screen
    await flyTo(8.2, 43.5, mob ? 2.4 : 2.9, 1800, 0.5, mob ? 0.36 : 0.46);
    await tween(500, (t) => (state.paris = t));
    await tween(2600, (t) => (state.arc = t), d3.easeSinInOut);
    await wait(300);
    // dive onto Malta
    const avail = mob ? Math.min(W, H * 0.4) : Math.min(W - 560, H);
    const k = (avail * 0.2) / (45 / 6371) / R0;
    const targetCx = mob ? 0.5 : Math.max(0.3, (W - 520) / 2 / W);
    const dive = flyTo(MALTA[0], MALTA[1], k, 2800, targetCx, mob ? 0.21 : 0.5);
    tween(1400, (t) => (state.paris = 1 - t));
    await dive;
    tween(900, (t) => (state.highlight = t));
    tween(1200, (t) => (state.labels = t));
    await wait(400);
    show("reveal");
    confetti();
  }

  async function replay() {
    show(null);
    tween(500, (t) => { state.highlight = 1 - t; state.labels = 1 - t; });
    state.arc = 0; state.paris = 0;
    await flyTo(-30, 22, 1, 2200, 0.5, 0.42);
    state.highlight = 0; state.labels = 0; state.guesses = [];
    tries = 0; done = false; busy = false;
    $("#tries").textContent = "0 essai"; $("#giveup").hidden = true;
    $("#heatLabel").textContent = "À toi de jouer"; $("#heatLabel").style.color = "";
    $("#heatMsg").textContent = "Fais tourner le globe et clique là où tu penses.";
    $("#thermo").style.width = "100%";
    state.spin = true;
    show("intro");
  }

  // ---------- confetti ----------
  function confetti() {
    if (reduce) return;
    const c = $("#confetti"), x = c.getContext("2d");
    const colors = ["#ffcf5c", "#ffe7a3", "#3fd2e0", "#ffffff", "#ff7a59", "#7cf0b0"];
    const parts = Array.from({ length: 220 }, () => ({
      x: W * (0.2 + Math.random() * 0.6), y: H * 0.35 + Math.random() * 40,
      vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 15 - 6,
      w: 5 + Math.random() * 6, h: 8 + Math.random() * 8,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
      c: colors[(Math.random() * colors.length) | 0],
    }));
    const t0 = performance.now();
    (function step(now) {
      const t = now - t0;
      x.setTransform(DPR, 0, 0, DPR, 0, 0);
      x.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.vy += 0.38; p.vx *= 0.99; p.vy *= 0.99;
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r);
        x.globalAlpha = Math.max(0, 1 - t / 4500);
        x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r)));
        x.restore();
      }
      if (t < 4600) requestAnimationFrame(step); else x.clearRect(0, 0, W, H);
    })(t0);
  }

  // ---------- boot ----------
  $("#start").addEventListener("click", () => show("gift"));
  $("#where").addEventListener("click", () => {
    show("game");
    flyTo(-25, 25, 1, 1400, 0.5, isMobile() ? 0.56 : 0.56);
  });
  $("#giveup").addEventListener("click", () => {
    if (done) return;
    setHeat("C'était ici 👇", "Pas grave, je te montre…", "#ffcf5c", 1);
    reveal(false);
  });
  $("#zin").addEventListener("click", () => zoomBy(1.6));
  $("#zout").addEventListener("click", () => zoomBy(1 / 1.6));
  $("#replay").addEventListener("click", replay);
  window.addEventListener("resize", resize);

  resize();
  requestAnimationFrame(loop);

  fetch("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json")
    .then((r) => r.json())
    .then((topo) => {
      const countries = topojson.feature(topo, topo.objects.countries);
      land = topojson.feature(topo, topo.objects.land);
      borders = topojson.mesh(topo, topo.objects.countries, (a, b) => a !== b);
      malta = countries.features.find((f) => f.id === "470");
    })
    .catch(() => {})
    .finally(() => $("#loading").classList.add("is-done"));

})();
