export class AutoclaveSystem {
  constructor() {
    this.core = { x: 0, y: 0, radius: 42 };
    this.valves = [];
    this.steamParticles = [];
    this.pressure = 2.4; // BAR
    this.minPressure = 1.0;
    this.maxPressure = 8.5;
    this.coreReady = false;
    this.cyclesCompleted = 0;
    this.activeTarget = null; // { type: 'valve'|'core', ref }
    this.lastSealFlash = 0;
  }

  build(width, height) {
    this.core.x = width * 0.5;
    this.core.y = height * 0.46;

    const rx = Math.min(width * 0.27, 290);
    const ry = Math.min(height * 0.26, 175);

    this.valves = [
      this._createValve("V-01", this.core.x - rx, this.core.y - ry * 0.25),
      this._createValve("V-02", this.core.x + rx, this.core.y - ry * 0.25),
      this._createValve("V-03", this.core.x, this.core.y + ry * 1.15),
    ];
  }

  _createValve(id, x, y) {
    return {
      id,
      x,
      y,
      radius: 22,
      interactRange: 72,
      angle: 0,
      pressure: 0.4 + Math.random() * 0.35, // 0..1 local buildup
      turning: false,
      hovered: false,
      inRange: false,
    };
  }

  update(dt, player, input, elapsed) {
    if (this.lastSealFlash > 0) {
      this.lastSealFlash = Math.max(0, this.lastSealFlash - dt);
    }

    const useKey = input.isDown("KeyE") || input.isDown("Space");
    const mouseDown = input.mouse.down;

    // Reset interaction flags
    this.activeTarget = null;
    let totalValvePressure = 0;
    let highCount = 0;

    for (const v of this.valves) {
      const distPlayer = Math.hypot(player.x - v.x, player.y - v.y);
      const distMouse = Math.hypot(input.mouse.x - v.x, input.mouse.y - v.y);

      v.inRange = distPlayer <= v.interactRange;
      v.hovered = distMouse <= v.radius + 16;

      // Valve can be turned by holding E/Space when near, OR holding Left Click while hovering
      const wantTurn = (v.inRange && useKey) || (v.hovered && mouseDown);
      v.turning = wantTurn && v.pressure > 0.01;

      if (v.turning) {
        v.pressure = Math.max(0, v.pressure - 0.58 * dt);
        v.angle += 4.8 * dt;
        this._spawnSteam(v.x, v.y, 2);
      } else {
        // Pressure slowly builds up over time
        const buildRate = 0.055 + this.cyclesCompleted * 0.012;
        v.pressure = Math.min(1, v.pressure + buildRate * dt);
      }

      if (v.inRange || v.hovered) {
        this.activeTarget = { type: "valve", ref: v };
      }

      totalValvePressure += v.pressure;
      if (v.pressure > 0.72) highCount++;
    }

    // Core pressure tracks the average valve pressure plus ambient heat
    const avg = totalValvePressure / this.valves.length;
    const targetPressure =
      this.minPressure + avg * (this.maxPressure - this.minPressure);
    this.pressure += (targetPressure - this.pressure) * Math.min(1, dt * 3.5);

    // Core is ready to be sealed/cycled when all valves are vented below 30%
    this.coreReady = this.valves.every((v) => v.pressure < 0.3);

    const coreDistPlayer = Math.hypot(
      player.x - this.core.x,
      player.y - this.core.y
    );
    const coreDistMouse = Math.hypot(
      input.mouse.x - this.core.x,
      input.mouse.y - this.core.y
    );
    const coreInRange = coreDistPlayer <= this.core.radius + 54;
    const coreHovered = coreDistMouse <= this.core.radius + 12;

    if (coreInRange || coreHovered) {
      this.activeTarget = { type: "core", ref: this.core };
      if (this.coreReady && ((coreInRange && useKey) || (coreHovered && mouseDown))) {
        this.cyclesCompleted += 1;
        this.lastSealFlash = 0.9;
        // Release burst of purple-white steam from core
        this._spawnSteam(this.core.x, this.core.y, 24, true);
        // Reset valves for next containment cycle
        for (const v of this.valves) {
          v.pressure = 0.45 + Math.random() * 0.3;
        }
      }
    }

    // Ambient hiss from over-pressurized valves
    if (Math.random() < 0.15 * highCount) {
      const hot = this.valves.find((v) => v.pressure > 0.72);
      if (hot) this._spawnSteam(hot.x, hot.y, 1);
    }

    // Update steam particles
    for (let i = this.steamParticles.length - 1; i >= 0; i--) {
      const p = this.steamParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.radius += 18 * dt;
      p.life -= dt;
      if (p.life <= 0) {
        this.steamParticles.splice(i, 1);
      }
    }

    // Subtle flicker reference (unused directly, keeps signature extensible)
    void elapsed;
  }

  _spawnSteam(x, y, count, isCore = false) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isCore ? 70 : 35) + Math.random() * (isCore ? 110 : 55);
      this.steamParticles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 14,
        radius: isCore ? 6 : 4,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        tint: isCore ? "200, 165, 255" : "220, 224, 232",
      });
    }
  }

  getPressureStatus() {
    if (this.pressure >= 6.5) return "CRITICAL";
    if (this.pressure >= 4.2) return "HIGH";
    return "NOMINAL";
  }

  renderPipes(ctx) {
    ctx.save();
    for (const v of this.valves) {
      const danger = v.pressure > 0.72;
      ctx.strokeStyle = danger
        ? "rgba(217, 130, 43, 0.52)"
        : "rgba(92, 98, 114, 0.55)";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(v.x, v.y);
      ctx.lineTo(this.core.x, this.core.y);
      ctx.stroke();

      ctx.strokeStyle = danger
        ? "rgba(255, 190, 110, 0.35)"
        : "rgba(154, 107, 255, 0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(v.x, v.y);
      ctx.lineTo(this.core.x, this.core.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderValves(ctx, elapsed) {
    for (const v of this.valves) {
      const active = v.inRange || v.hovered;
      const danger = v.pressure > 0.72;
      const ringColor = v.turning
        ? "#6ee7b7"
        : danger
        ? "#d9822b"
        : "#9a6bff";

      ctx.save();
      ctx.translate(v.x, v.y);

      // Base mounting plate
      ctx.fillStyle = "#1a1824";
      ctx.strokeStyle = active ? "#e2d9f3" : "#443d56";
      ctx.lineWidth = active ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, v.radius + 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pressure arc gauge around the valve
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        v.radius + 11,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * v.pressure
      );
      ctx.stroke();

      // Rotating valve wheel
      ctx.save();
      ctx.rotate(v.angle);
      ctx.strokeStyle = v.turning
        ? "#a7f3d0"
        : danger
        ? "#f59e0b"
        : "#c9c4d6";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, v.radius - 4, 0, Math.PI * 2);
      ctx.stroke();

      // Spokes
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(
          Math.cos(a) * (v.radius - 4),
          Math.sin(a) * (v.radius - 4)
        );
        ctx.stroke();
      }
      ctx.restore();

      // Center cap
      ctx.fillStyle = "#0e0c14";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();

      // Valve label & interactive prompt
      ctx.font = "bold 10px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = danger ? "#f59e0b" : "rgba(216, 213, 204, 0.78)";
      ctx.fillText(v.id, 0, -v.radius - 16);

      if (active) {
        const pulse = 0.7 + Math.sin(elapsed * 8) * 0.3;
        ctx.fillStyle = `rgba(235, 230, 245, ${pulse})`;
        ctx.fillText(
          v.turning ? "VENTING..." : "[E / HOLD CLICK] VENT",
          0,
          v.radius + 26
        );
      }

      ctx.restore();
    }

    // Core interactive prompt when ready or hovered
    if (this.coreReady || (this.activeTarget && this.activeTarget.type === "core")) {
      ctx.save();
      ctx.font = "bold 11px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = this.coreReady ? "#a7f3d0" : "rgba(216, 213, 204, 0.65)";
      const label = this.coreReady
        ? "[E / CLICK] SEAL AUTOCLAVE"
        : "VENT VALVES TO SEAL";
      ctx.fillText(label, this.core.x, this.core.y + this.core.radius + 22);
      ctx.restore();
    }

    // Seal flash ring
    if (this.lastSealFlash > 0) {
      ctx.save();
      const progress = 1 - this.lastSealFlash / 0.9;
      ctx.strokeStyle = `rgba(167, 243, 208, ${this.lastSealFlash})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(this.core.x, this.core.y, 40 + progress * 160, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderSteam(ctx) {
    ctx.save();
    for (const p of this.steamParticles) {
      const alpha = Math.max(0, (p.life / p.maxLife) * 0.42);
      ctx.fillStyle = `rgba(${p.tint}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
