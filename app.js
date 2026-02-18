// Horror sigil test site — no backend, GitHub Pages friendly.

(function () {
  const overlay = document.getElementById("startOverlay");
  const startBtn = document.getElementById("startBtn");
  const muteBtn = document.getElementById("muteBtn");
  const bloodLayer = document.getElementById("bloodLayer");

  // --------- Blood drips (visual) ----------
  const DRIPS = 18;
  const rand = (min, max) => Math.random() * (max - min) + min;

  function makeDrips() {
    if (!bloodLayer) return;
    bloodLayer.innerHTML = "";

    for (let i = 0; i < DRIPS; i++) {
      const d = document.createElement("div");
      d.className = "drip";

      const w = rand(10, 42);
      const h = rand(140, 460);
      const left = rand(-5, 105);
      const dur = rand(5.5, 12.0);
      const delay = rand(-10, 0);

      d.style.width = w + "px";
      d.style.height = h + "px";
      d.style.left = left + "%";
      d.style.animationDuration = dur + "s";
      d.style.animationDelay = delay + "s";
      d.style.opacity = rand(0.30, 0.75).toFixed(2);

      // some drips “splatter” wider
      if (Math.random() < 0.25) {
        d.style.filter = "blur(0.6px)";
      }

      bloodLayer.appendChild(d);
    }
  }

  makeDrips();
  window.addEventListener("resize", () => {
    // keep it lightweight: only regenerate on bigger changes
    if (window.innerWidth < 900) return;
    makeDrips();
  });

  // --------- Sigil glow persistence ----------
  const sigils = Array.from(document.querySelectorAll(".sigil"));
  for (const s of sigils) {
    const glow = s.dataset.color || "#ff0055";
    s.style.setProperty("--glow", glow);

    // Hover (desktop): light up and keep it
    s.addEventListener("mouseenter", () => {
      s.classList.add("lit");
    });

    // Tap/click (mobile): toggle
    s.addEventListener("click", (e) => {
      s.classList.toggle("lit");
      // also unlock audio on first interaction (helps on mobile)
      if (!audio.started && audio.enabled) {
        audio.start();
      }
    });

    // Keyboard
    s.addEventListener("focus", () => s.classList.add("lit"));
  }

  // --------- Uncomfortable ambient audio (Web Audio) ----------
  // Note: browsers require user interaction; we start via overlay or first click.
  const audio = {
    ctx: null,
    master: null,
    started: false,
    enabled: false,
    nodes: [],
    interval: null,
  };

  function createNoiseBuffer(ctx, seconds = 2.0) {
    const sampleRate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, sampleRate * seconds, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      // pink-ish noise approximation: mix white + lowpassed random
      const white = Math.random() * 2 - 1;
      data[i] = white * 0.22;
    }
    return buffer;
  }

  function startAudio() {
    if (audio.started) return;
    audio.started = true;

    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    audio.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    audio.master = master;

    // Drone 1: low sine
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.value = 42;

    const g1 = ctx.createGain();
    g1.gain.value = 0.22;

    // Drone 2: detuned saw through lowpass
    const osc2 = ctx.createOscillator();
    osc2.type = "sawtooth";
    osc2.frequency.value = 58;
    osc2.detune.value = -14;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 220;
    lp.Q.value = 1.2;

    const g2 = ctx.createGain();
    g2.gain.value = 0.10;

    // Noise bed
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 1.8);
    noise.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 180;

    const gN = ctx.createGain();
    gN.gain.value = 0.12;

    // Routing
    osc1.connect(g1).connect(master);
    osc2.connect(lp).connect(g2).connect(master);
    noise.connect(hp).connect(gN).connect(master);

    // Start
    osc1.start();
    osc2.start();
    noise.start();

    audio.nodes.push(osc1, osc2, noise, g1, g2, gN, lp, hp);

    // Occasional “sting” tone
    function sting() {
      if (!audio.enabled) return;
      const t = ctx.currentTime;

      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(820 + Math.random() * 220, t);

      const bpf = ctx.createBiquadFilter();
      bpf.type = "bandpass";
      bpf.frequency.value = 920;
      bpf.Q.value = 10;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);

      o.connect(bpf).connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.42);

      // little pitch slide down
      o.frequency.exponentialRampToValueAtTime(260 + Math.random() * 60, t + 0.38);
    }

    audio.interval = setInterval(() => {
      // 35% chance per tick
      if (Math.random() < 0.35) sting();
      // subtle drift
      const drift = (v, a) => v + (Math.random() * 2 - 1) * a;
      osc1.frequency.value = drift(osc1.frequency.value, 0.6);
      osc2.frequency.value = drift(osc2.frequency.value, 0.8);
      lp.frequency.value = Math.max(120, Math.min(420, drift(lp.frequency.value, 10)));
    }, 1500);
  }

  function stopAudio() {
    audio.enabled = false;
    muteBtn?.setAttribute("aria-pressed", "true");
    if (audio.master) audio.master.gain.value = 0.0001;
  }

  function enableAudio() {
    audio.enabled = true;
    muteBtn?.setAttribute("aria-pressed", "false");
    if (audio.master) audio.master.gain.value = 0.18;
    if (!audio.started) startAudio();
  }

  // Overlay actions
  startBtn?.addEventListener("click", async () => {
    overlay?.classList.add("hidden");
    enableAudio();
    try { await audio.ctx?.resume?.(); } catch (_) {}
  });

  muteBtn?.addEventListener("click", async () => {
    const pressed = muteBtn.getAttribute("aria-pressed") === "true";
    if (pressed) {
      enableAudio();
      muteBtn.textContent = "SOM: ON";
      try { await audio.ctx?.resume?.(); } catch (_) {}
    } else {
      stopAudio();
      muteBtn.textContent = "SOM: OFF";
    }
  });

  // Default state: sound off until user starts
  muteBtn.textContent = "SOM: OFF";
})();
