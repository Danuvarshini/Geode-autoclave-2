import { CONFIG } from "./config.js";
import { InputManager } from "./input.js";
import { Environment } from "./environment.js";
import { AutoclaveSystem } from "./autoclave.js";
import { SteamSystem } from "./steam.js";
import { TraySystem } from "./trays.js";
import { CrystalHazardSystem } from "./hazards.js";
import { HorrorAudio } from "./audio.js";

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ui = ui;
    this.input = new InputManager(canvas);
    this.environment = new Environment();
    this.autoclave = new AutoclaveSystem();
    this.steam = new SteamSystem();
    this.trays = new TraySystem();
    this.hazards = new CrystalHazardSystem();
    this.audio = new HorrorAudio();

    this.state = "menu"; // "menu" | "tutorial" | "playing" | "paused" | "win" | "gameover"
    this.level = 1;
    this.level2Unlocked = this._loadUnlockState();
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.lastTime = 0;
    this.elapsed = 0;
    this.runTime = 0;
    this.criticalTimer = 0;
    this.criticalLimit = 8.0; // seconds at critical before breach
    this.rafId = null;

    this.player = {
      x: 0,
      y: 0,
      angle: 0,
      flashlightOn: true,
    };

    this.pressure = 1.2;
    this._onResize = this.resize.bind(this);
    this._onKeyToggle = this._handleKeyToggle.bind(this);
  }

  init() {
    this.input.attach();
    window.addEventListener("resize", this._onResize);
    window.addEventListener("keydown", this._onKeyToggle);
    this.resize();
    this.resetPlayer();
    this._syncLevelButtons();

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  destroy() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.input.detach();
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("keydown", this._onKeyToggle);
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.environment.build(this.width, this.height);
    this.autoclave.build(this.width, this.height, this.level);
    this.steam.build(this.width, this.height, this.level);
    this.trays.build(this.width, this.height, this.level);
    this.hazards.build(this.width, this.height, this.level);
  }

  resetPlayer() {
    this.player.x = this.width * 0.5;
    this.player.y = this.height * 0.7;
    this.player.angle = -Math.PI / 2;
    this.player.flashlightOn = true;
    this.pressure = 1.2;
  }

  openTutorial() {
    this.state = "tutorial";
    this.ui.menuScreen.classList.add("hidden");
    this.ui.tutorialScreen.classList.remove("hidden");
  }

  start() {
    this.state = "playing";
    this.audio.init();
    this.ui.menuScreen.classList.add("hidden");
    this.ui.tutorialScreen.classList.add("hidden");
    this.ui.pauseScreen.classList.add("hidden");
    this.ui.winScreen.classList.add("hidden");
    this.ui.gameoverScreen.classList.add("hidden");
    this.ui.hud.classList.remove("hidden");
  }

  _loadUnlockState() {
    try {
      return localStorage.getItem("geode_autoclave_lvl2_unlocked") === "1";
    } catch {
      return false;
    }
  }

  _saveUnlockState() {
    try {
      localStorage.setItem("geode_autoclave_lvl2_unlocked", "1");
    } catch {
      // Ignore storage errors
    }
  }

  _syncLevelButtons() {
    if (!this.ui.selectLvl2Btn) return;
    this.ui.selectLvl2Btn.disabled = !this.level2Unlocked;
    this.ui.selectLvl2Btn.style.opacity = this.level2Unlocked ? "1" : "0.45";
    this.ui.selectLvl2Btn.textContent = this.level2Unlocked
      ? "LVL 02"
      : "LVL 02 🔒";
  }

  loadLevel(levelNum) {
    if (levelNum === 2 && !this.level2Unlocked) return;
    this.level = levelNum;
    this.restart();
  }

  restart() {
    this.runTime = 0;
    this.criticalTimer = 0;
    this.resetPlayer();
    this.autoclave.build(this.width, this.height, this.level);
    this.steam.build(this.width, this.height, this.level);
    this.steam.projectiles = [];
    this.steam.sparks = [];
    this.steam.emitTimer = 0;
    this.trays.build(this.width, this.height, this.level);
    this.hazards.build(this.width, this.height, this.level);
    this.start();
  }

  triggerWin() {
    this.state = "win";
    if (this.level === 1 && !this.level2Unlocked) {
      this.level2Unlocked = true;
      this._saveUnlockState();
      this._syncLevelButtons();
    }
    if (this.ui.winEyebrow) {
      this.ui.winEyebrow.textContent = `LEVEL ${String(this.level).padStart(2, "0")} COMPLETE`;
    }
    if (this.ui.nextLevelBtn) {
      this.ui.nextLevelBtn.classList.toggle("hidden", this.level >= 2);
    }
    if (this.ui.winStats) {
      this.ui.winStats.textContent = `All ${this.trays.trays.length} trays sterilized in ${this.runTime.toFixed(1)}s · Final Pressure: ${this.pressure.toFixed(2)} BAR`;
    }
    this.ui.winScreen.classList.remove("hidden");
  }

  triggerGameOver() {
    this.state = "gameover";
    if (this.ui.gameoverStats) {
      this.ui.gameoverStats.textContent = `Containment failed after ${this.runTime.toFixed(1)}s · Trays Sterilized: ${this.trays.completedCount}/${this.trays.trays.length}`;
    }
    this.ui.gameoverScreen.classList.remove("hidden");
  }

  togglePause() {
    if (this.state === "playing") {
      this.state = "paused";
      this.ui.pauseScreen.classList.remove("hidden");
    } else if (this.state === "paused") {
      this.state = "playing";
      this.ui.pauseScreen.classList.add("hidden");
    }
  }

  _handleKeyToggle(e) {
    if (e.code === "Escape" && (this.state === "playing" || this.state === "paused")) {
      this.togglePause();
    } else if (e.code === "KeyF" && this.state === "playing") {
      this.player.flashlightOn = !this.player.flashlightOn;
    } else if (e.code === "KeyM") {
      this.audio.toggleMute();
    } else if ((e.code === "Tab" || e.code === "KeyQ") && this.state === "playing") {
      e.preventDefault();
      this.autoclave.selectNextValve();
    } else if (this.state === "playing" && e.code.startsWith("Digit")) {
      const idx = parseInt(e.code.replace("Digit", ""), 10) - 1;
      if (!Number.isNaN(idx)) this.autoclave.selectValve(idx);
    }
  }

  loop(timestamp) {
    const rawDt = (timestamp - this.lastTime) / 1000;
    this.lastTime = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DELTA_TIME);

    this.update(dt);
    this.render();

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  update(dt) {
    if (this.state === "paused") return;

    this.elapsed += dt;
    this.environment.update(dt);

    if (this.state === "playing") {
      this.runTime += dt;
      this.autoclave.update(dt, this.player, this.input, this.elapsed);
      this.steam.update(dt, this.width, this.height, this.autoclave);
      this.trays.update(dt, this.steam);
      this.hazards.update(dt, this.elapsed, this.player, this.autoclave);
      this.pressure = this.autoclave.pressure;
      this.audio.update(this.autoclave.getPressureRatio(), this.elapsed);

      // Check win condition: all sealed trays sterilized
      if (this.trays.trays.length > 0 && this.trays.completedCount === this.trays.trays.length) {
        this.triggerWin();
      }

      // Check game-over condition: pressure stays critical too long
      if (this.autoclave.getPressureStatus() === "CRITICAL") {
        this.criticalTimer += dt;
        if (this.criticalTimer >= this.criticalLimit) {
          this.triggerGameOver();
        }
      } else {
        this.criticalTimer = Math.max(0, this.criticalTimer - dt * 0.8);
      }
    } else {
      this.pressure = 1.2 + Math.sin(this.elapsed * 0.7) * 0.18;
    }

    const done = this.trays.completedCount;
    const total = this.trays.trays.length;
    const status = this.autoclave.getPressureStatus();
    const cycleNum = String(this.autoclave.cyclesCompleted + 1).padStart(2, "0");

    if (this.ui.level) {
      const lvlLabel =
        this.level === 2 ? "LVL 02 — DEEP GEODE VAULT" : "LVL 01 — GEODE CAVERN";
      this.ui.level.textContent = lvlLabel;
    }

    if (this.ui.objective) {
      if (status === "CRITICAL") {
        this.ui.objective.textContent = "CRITICAL: Vent valves V-01 / V-02 immediately!";
        this.ui.objective.style.color = "#f87171";
      } else if (done < total) {
        this.ui.objective.textContent = `Bounce steam off bumpers to sterilize trays (${done}/${total})`;
        this.ui.objective.style.color = "rgba(216, 213, 204, 0.92)";
      } else if (this.autoclave.systemReady) {
        this.ui.objective.textContent = "Trays sterile — press E / Click on a node to seal!";
        this.ui.objective.style.color = "#6ee7b7";
      } else {
        this.ui.objective.textContent = "Trays sterile — vent both nodes below 30% to seal";
        this.ui.objective.style.color = "#fbbf24";
      }
    }

    if (this.ui.chamber) {
      this.ui.chamber.textContent = `CYCLE ${cycleNum} · TRAYS ${done}/${total}`;
    }

    if (this.ui.pressure) {
      const surgeTag = this.autoclave.surgeActive ? " · SURGE" : "";
      this.ui.pressure.textContent = `${this.pressure.toFixed(2)} BAR (${status}${surgeTag})`;
      this.ui.pressure.style.color =
        status === "CRITICAL"
          ? "#f87171"
          : status === "WARNING"
          ? "#fbbf24"
          : "#6ee7b7";
    }

    if (this.ui.traysList) {
      this.ui.traysList.innerHTML = this.trays.trays
        .map((t) => {
          const pct = Math.round(t.progress * 100);
          const cls = t.sterilized ? "sterile" : "";
          return `<div class="tray-row">
            <span class="tray-row-id">${t.id}</span>
            <div class="tray-bar-track"><div class="tray-bar-fill ${cls}" style="width:${pct}%"></div></div>
            <span class="tray-row-pct ${cls}">${pct}%</span>
          </div>`;
        })
        .join("");
    }

    // Highlight live keyboard control keycaps
    const keycaps = document.querySelectorAll(".keycap[data-key]");
    for (const el of keycaps) {
      const code = el.getAttribute("data-key");
      const active =
        this.input.isDown(code) ||
        (code === "ShiftLeft" && this.input.isDown("ShiftRight"));
      el.classList.toggle("active", active);
    }

    if (this.state !== "playing") return;

    let moveX = 0;
    let moveY = 0;
    if (this.input.isDown("KeyW") || this.input.isDown("ArrowUp")) moveY -= 1;
    if (this.input.isDown("KeyS") || this.input.isDown("ArrowDown")) moveY += 1;
    if (this.input.isDown("KeyA") || this.input.isDown("ArrowLeft")) moveX -= 1;
    if (this.input.isDown("KeyD") || this.input.isDown("ArrowRight")) moveX += 1;

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      moveX /= len;
      moveY /= len;
    }

    const sprinting =
      this.input.isDown("ShiftLeft") || this.input.isDown("ShiftRight");
    const speed =
      CONFIG.PLAYER_SPEED *
      (sprinting ? CONFIG.PLAYER_SPRINT_MULTIPLIER : 1);

    this.player.x += moveX * speed * dt;
    this.player.y += moveY * speed * dt;

    // Resolve collisions against rocky cave walls and crystal pillars
    this.environment.resolvePlayerCollisions(this.player, CONFIG.PLAYER_RADIUS);

    // Aim toward mouse
    this.player.angle = Math.atan2(
      this.input.mouse.y - this.player.y,
      this.input.mouse.x - this.player.x
    );
  }

  render() {
    const ctx = this.ctx;

    // Geode cave floor, rocky walls, and crystal glow halos
    this.environment.renderFloor(ctx, this.elapsed);

    // Pressurized conduit & valve pipes
    this.autoclave.renderPipes(ctx);

    // Two connected quartz autoclave nodes with pressure indicators
    this.autoclave.renderNodes(ctx, this.elapsed);

    // Interactive steam valves & prompts
    this.autoclave.renderValves(ctx, this.elapsed);

    // Faceted glowing purple quartz crystals & interior pillars
    this.environment.renderCrystals(ctx, this.elapsed);

    // Resonant crystal hazard shards & danger zones
    this.hazards.render(ctx, this.elapsed);

    // Angled bumper deflector walls
    this.steam.renderBumpers(ctx);

    // Sealed trays awaiting steam sterilization
    this.trays.render(ctx, this.elapsed);

    // Steam particles & bouncing steam projectiles
    this.autoclave.renderSteam(ctx);
    this.steam.renderProjectiles(ctx);

    // Player marker
    this.renderPlayer(ctx);

    // Floating crystalline dust motes
    this.environment.renderMotes(ctx, this.elapsed);

    // Atmospheric lighting & flashlight cone
    if (this.state === "playing" || this.state === "paused") {
      this.renderLighting(ctx);
      this.autoclave.renderPressureGauge(ctx, this.width, this.elapsed);
    }
  }

  renderAutoclaveCore(ctx, cx, cy) {
    const pulse = 0.85 + Math.sin(this.elapsed * 2.4) * 0.15;
    const glowRadius = 90 * pulse;

    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, glowRadius);
    grad.addColorStop(0, "rgba(154, 107, 255, 0.55)");
    grad.addColorStop(0.5, "rgba(154, 107, 255, 0.14)");
    grad.addColorStop(1, "rgba(154, 107, 255, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    // Outer containment ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.elapsed * 0.18);
    ctx.strokeStyle = "rgba(216, 213, 204, 0.28)";
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner hexagonal crystal core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-this.elapsed * 0.3);
    ctx.fillStyle = "rgba(154, 107, 255, 0.25)";
    ctx.strokeStyle = CONFIG.COLORS.autoclaveCore;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const r = 18 + (i % 2 === 0 ? 4 : -2);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  renderPlayer(ctx) {
    const { x, y, angle } = this.player;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Body circle
    ctx.fillStyle = CONFIG.COLORS.player;
    ctx.strokeStyle = CONFIG.COLORS.playerOutline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, CONFIG.PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Direction indicator
    ctx.fillStyle = CONFIG.COLORS.autoclaveWarn;
    ctx.beginPath();
    ctx.moveTo(CONFIG.PLAYER_RADIUS + 5, 0);
    ctx.lineTo(CONFIG.PLAYER_RADIUS - 3, -5);
    ctx.lineTo(CONFIG.PLAYER_RADIUS - 3, 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  renderLighting(ctx) {
    const { x, y, angle, flashlightOn } = this.player;
    ctx.save();

    // Soft atmospheric cave gloom around the perimeter
    const gloom = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.46,
      Math.min(this.width, this.height) * 0.22,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.65
    );
    gloom.addColorStop(0, "rgba(18, 10, 32, 0.05)");
    gloom.addColorStop(1, "rgba(3, 2, 6, 0.58)");
    ctx.fillStyle = gloom;
    ctx.fillRect(0, 0, this.width, this.height);

    if (flashlightOn) {
      // Subtle horror lamp flicker intensifies under high pressure
      const stress = this.autoclave.getPressureRatio();
      const flicker =
        stress > 0.65 && Math.sin(this.elapsed * 37) * Math.sin(this.elapsed * 13) > 0.55
          ? 0.45
          : 0.9 + Math.sin(this.elapsed * 11) * 0.1;

      const range = CONFIG.FLASHLIGHT_RANGE;
      const spread = CONFIG.FLASHLIGHT_ANGLE;
      const coneGrad = ctx.createRadialGradient(x, y, 12, x, y, range);
      coneGrad.addColorStop(0, `rgba(255, 240, 210, ${0.24 * flicker})`);
      coneGrad.addColorStop(0.65, `rgba(216, 180, 140, ${0.09 * flicker})`);
      coneGrad.addColorStop(1, "rgba(216, 180, 140, 0)");

      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, range, angle - spread, angle + spread);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}
