import { CONFIG } from "./config.js";
import { InputManager } from "./input.js";

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ui = ui;
    this.input = new InputManager(canvas);

    this.state = "menu"; // "menu" | "playing" | "paused"
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.lastTime = 0;
    this.elapsed = 0;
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
  }

  resetPlayer() {
    this.player.x = this.width * 0.5;
    this.player.y = this.height * 0.65;
    this.player.angle = -Math.PI / 2;
    this.player.flashlightOn = true;
    this.pressure = 1.2;
  }

  start() {
    this.state = "playing";
    this.ui.menuScreen.classList.add("hidden");
    this.ui.pauseScreen.classList.add("hidden");
    this.ui.hud.classList.remove("hidden");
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

    // Gentle ambient pressure oscillation
    this.pressure = 1.2 + Math.sin(this.elapsed * 0.7) * 0.18 + Math.sin(this.elapsed * 2.1) * 0.04;
    if (this.ui.pressure) {
      this.ui.pressure.textContent = `${this.pressure.toFixed(2)} BAR`;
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

    // Clamp to chamber bounds
    const pad = CONFIG.CHAMBER_PADDING + CONFIG.PLAYER_RADIUS;
    this.player.x = Math.max(pad, Math.min(this.width - pad, this.player.x));
    this.player.y = Math.max(pad, Math.min(this.height - pad, this.player.y));

    // Aim toward mouse
    this.player.angle = Math.atan2(
      this.input.mouse.y - this.player.y,
      this.input.mouse.x - this.player.x
    );
  }

  render() {
    const ctx = this.ctx;
    const { width, height } = this;
    const pad = CONFIG.CHAMBER_PADDING;

    // Void background
    ctx.fillStyle = CONFIG.COLORS.void;
    ctx.fillRect(0, 0, width, height);

    // Chamber floor
    ctx.fillStyle = CONFIG.COLORS.floor;
    ctx.fillRect(pad, pad, width - pad * 2, height - pad * 2);

    // Floor grid
    ctx.strokeStyle = CONFIG.COLORS.grid;
    ctx.lineWidth = 1;
    const step = 48;
    ctx.beginPath();
    for (let x = pad; x <= width - pad; x += step) {
      ctx.moveTo(x, pad);
      ctx.lineTo(x, height - pad);
    }
    for (let y = pad; y <= height - pad; y += step) {
      ctx.moveTo(pad, y);
      ctx.lineTo(width - pad, y);
    }
    ctx.stroke();

    // Chamber walls
    ctx.strokeStyle = CONFIG.COLORS.wallEdge;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

    // Central Geode Autoclave core (ambient focal point)
    this.renderAutoclaveCore(ctx, width * 0.5, height * 0.42);

    // Player marker
    this.renderPlayer(ctx);

    // Subtle flashlight / darkness layer during gameplay
    if (this.state === "playing" || this.state === "paused") {
      this.renderLighting(ctx);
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

    if (flashlightOn) {
      const range = CONFIG.FLASHLIGHT_RANGE;
      const spread = CONFIG.FLASHLIGHT_ANGLE;
      const coneGrad = ctx.createRadialGradient(x, y, 12, x, y, range);
      coneGrad.addColorStop(0, "rgba(255, 240, 210, 0.22)");
      coneGrad.addColorStop(0.65, "rgba(216, 180, 140, 0.08)");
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
