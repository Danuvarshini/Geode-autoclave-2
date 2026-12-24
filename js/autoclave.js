export class AutoclaveSystem {
  constructor() {
    this.nodes = [];
    this.valves = [];
    this.steamParticles = [];
    this.flowPulses = [];
    this.pressure = 2.4; // Combined average BAR
    this.minPressure = 1.0;
    this.maxPressure = 8.5;
    this.systemReady = false;
    this.cyclesCompleted = 0;
    this.activeTarget = null;
    this.selectedValveIndex = 0;
    this.lastSealFlash = 0;
    this.surgeTimer = 0;
    this.surgeActive = false;
  }

  build(width, height, level = 1) {
    this.level = level;
    const cx = width * 0.5;
    const cy = height * 0.46;

    if (level === 2) {
      const rx = Math.min(width * 0.25, 250);
      const ry = Math.min(height * 0.22, 145);

      // 4 connected quartz autoclave nodes in a ring network
      this.nodes = [
        { id: "NODE-A", x: cx - rx, y: cy - ry * 0.55, radius: 34, pressure: 0.45, hovered: false, inRange: false },
        { id: "NODE-B", x: cx + rx, y: cy - ry * 0.55, radius: 34, pressure: 0.58, hovered: false, inRange: false },
        { id: "NODE-C", x: cx + rx, y: cy + ry * 0.72, radius: 34, pressure: 0.52, hovered: false, inRange: false },
        { id: "NODE-D", x: cx - rx, y: cy + ry * 0.72, radius: 34, pressure: 0.64, hovered: false, inRange: false },
      ];

      this.connections = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
      ];

      this.valves = [
        this._createValve("V-01", this.nodes[0].x - 74, this.nodes[0].y + 18, 0),
        this._createValve("V-02", this.nodes[1].x + 74, this.nodes[1].y + 18, 1),
        this._createValve("V-03", this.nodes[2].x + 74, this.nodes[2].y - 18, 2),
        this._createValve("V-04", this.nodes[3].x - 74, this.nodes[3].y - 18, 3),
      ];
    } else {
      const spreadX = Math.min(width * 0.21, 210);

      // Two connected quartz autoclave nodes
      this.nodes = [
        { id: "NODE-A", x: cx - spreadX, y: cy, radius: 40, pressure: 0.48, hovered: false, inRange: false },
        { id: "NODE-B", x: cx + spreadX, y: cy, radius: 40, pressure: 0.62, hovered: false, inRange: false },
      ];

      this.connections = [[0, 1]];

      // Functional steam valve mounted near each node
      this.valves = [
        this._createValve("V-01", this.nodes[0].x - 76, this.nodes[0].y + 72, 0),
        this._createValve("V-02", this.nodes[1].x + 76, this.nodes[1].y + 72, 1),
      ];
    }

    // Animated pressure flow pulses traveling between connected nodes
    this.flowPulses = [
      { t: 0.15, speed: 0.35 },
      { t: 0.5, speed: 0.35 },
      { t: 0.85, speed: 0.35 },
    ];
  }

  _createValve(id, x, y, nodeIndex) {
    return {
      id,
      x,
      y,
      nodeIndex,
      radius: 22,
      interactRange: 74,
      angle: 0,
      turning: false,
      hovered: false,
      inRange: false,
    };
  }

  selectNextValve() {
    if (!this.valves.length) return;
    this.selectedValveIndex = (this.selectedValveIndex + 1) % this.valves.length;
  }

  selectValve(index) {
    if (index >= 0 && index < this.valves.length) {
      this.selectedValveIndex = index;
    }
  }

  update(dt, player, input, elapsed) {
    if (this.lastSealFlash > 0) {
      this.lastSealFlash = Math.max(0, this.lastSealFlash - dt);
    }

    const useKey = input.isDown("KeyE") || input.isDown("Space");
    const mouseDown = input.mouse.down;
    this.activeTarget = null;

    // 1. Dynamic automatic pressure changes (harder surges in Level 2)
    this.surgeTimer += dt;
    const isL2 = this.level === 2;
    const surgeWave = Math.sin(this.surgeTimer * (isL2 ? 0.78 : 0.55));
    this.surgeActive = surgeWave > (isL2 ? 0.52 : 0.65);
    const baseRate = (isL2 ? 0.068 : 0.045) + this.cyclesCompleted * 0.011;
    const autoDelta =
      baseRate +
      Math.sin(elapsed * (isL2 ? 1.05 : 0.8)) * (isL2 ? 0.032 : 0.025) +
      (this.surgeActive ? (isL2 ? 0.092 : 0.065) : 0);

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const offsetWave = Math.sin(elapsed * 1.15 + i * 1.9) * 0.018;
      node.pressure = Math.max(
        0,
        Math.min(1, node.pressure + (autoDelta + offsetWave) * dt)
      );
    }

    // 2. Pressure equalization through all connecting conduits
    if (this.connections && this.connections.length > 0) {
      let avgDiff = 0;
      for (const [ia, ib] of this.connections) {
        const a = this.nodes[ia];
        const b = this.nodes[ib];
        const diff = a.pressure - b.pressure;
        const transfer = diff * 0.2 * dt;
        a.pressure -= transfer;
        b.pressure += transfer;
        avgDiff += diff;
      }
      avgDiff /= this.connections.length;

      // Move flow pulses along conduits
      const dir = avgDiff >= 0 ? 1 : -1;
      const flowSpeed = 0.25 + Math.abs(avgDiff) * 0.9;
      for (const pulse of this.flowPulses) {
        pulse.t += dir * flowSpeed * dt;
        if (pulse.t > 1) pulse.t -= 1;
        if (pulse.t < 0) pulse.t += 1;
      }
    }

    // 3. Operate steam valves (keyboard TAB/Q/1-4 select + E/Space vent, OR mouse hover + hold click)
    for (let i = 0; i < this.valves.length; i++) {
      const v = this.valves[i];
      const node = this.nodes[v.nodeIndex];
      const distPlayer = Math.hypot(player.x - v.x, player.y - v.y);
      const distMouse = Math.hypot(input.mouse.x - v.x, input.mouse.y - v.y);

      v.inRange = distPlayer <= v.interactRange;
      v.hovered = distMouse <= v.radius + 16;
      v.selected = i === this.selectedValveIndex;

      const wantTurn = ((v.selected || v.inRange) && useKey) || (v.hovered && mouseDown);
      v.turning = wantTurn && node.pressure > 0.01;

      if (v.turning) {
        const ventRate = this.level === 2 ? 0.44 : 0.52;
        node.pressure = Math.max(0, node.pressure - ventRate * dt);
        v.angle += 5.0 * dt;
        this._spawnSteam(v.x, v.y, 2);
      }

      if (v.inRange || v.hovered) {
        this.activeTarget = { type: "valve", ref: v };
      }

      // Ambient steam hiss when node pressure is critical
      if (node.pressure > 0.72 && Math.random() < 0.2) {
        this._spawnSteam(v.x, v.y, 1);
      }
    }

    // 4. Combined system pressure & seal readiness
    const avg =
      this.nodes.reduce((sum, n) => sum + n.pressure, 0) / this.nodes.length;
    const targetPressure =
      this.minPressure + avg * (this.maxPressure - this.minPressure);
    this.pressure += (targetPressure - this.pressure) * Math.min(1, dt * 4);
    this.systemReady = this.nodes.every((n) => n.pressure < 0.3);

    // 5. Interact with either node when both are vented to seal the cycle
    for (const node of this.nodes) {
      const distPlayer = Math.hypot(player.x - node.x, player.y - node.y);
      const distMouse = Math.hypot(input.mouse.x - node.x, input.mouse.y - node.y);
      node.inRange = distPlayer <= node.radius + 54;
      node.hovered = distMouse <= node.radius + 12;

      if (node.inRange || node.hovered) {
        this.activeTarget = { type: "node", ref: node };
        if (
          this.systemReady &&
          ((node.inRange && useKey) || (node.hovered && mouseDown))
        ) {
          this.cyclesCompleted += 1;
          this.lastSealFlash = 0.9;
          for (const n of this.nodes) {
            this._spawnSteam(n.x, n.y, 16, true);
            n.pressure = 0.42 + Math.random() * 0.28;
          }
          break;
        }
      }
    }

    // 6. Update steam particles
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
    if (this.pressure >= 6.2) return "CRITICAL";
    if (this.pressure >= 4.0) return "WARNING";
    return "SAFE";
  }

  getPressureRatio() {
    return Math.max(
      0,
      Math.min(
        1,
        (this.pressure - this.minPressure) /
          (this.maxPressure - this.minPressure)
      )
    );
  }

  renderPressureGauge(ctx, width, elapsed) {
    const gaugeW = Math.min(340, width * 0.52);
    const gaugeH = 12;
    const x = (width - gaugeW) * 0.5;
    const y = 24;
    const status = this.getPressureStatus();
    const ratio = this.getPressureRatio();

    const safeEnd = (4.0 - this.minPressure) / (this.maxPressure - this.minPressure);
    const warnEnd = (6.2 - this.minPressure) / (this.maxPressure - this.minPressure);

    ctx.save();

    // Gauge frame
    ctx.fillStyle = "rgba(10, 9, 15, 0.85)";
    ctx.strokeStyle =
      status === "CRITICAL"
        ? `rgba(239, 68, 68, ${0.65 + Math.sin(elapsed * 10) * 0.35})`
        : "rgba(216, 213, 204, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 4, y - 4, gaugeW + 8, gaugeH + 8, 4);
    ctx.fill();
    ctx.stroke();

    // Safe zone (emerald)
    ctx.fillStyle = "rgba(52, 211, 153, 0.32)";
    ctx.fillRect(x, y, gaugeW * safeEnd, gaugeH);

    // Warning zone (amber)
    ctx.fillStyle = "rgba(245, 158, 11, 0.36)";
    ctx.fillRect(x + gaugeW * safeEnd, y, gaugeW * (warnEnd - safeEnd), gaugeH);

    // Critical zone (crimson)
    ctx.fillStyle = "rgba(239, 68, 68, 0.44)";
    ctx.fillRect(x + gaugeW * warnEnd, y, gaugeW * (1 - warnEnd), gaugeH);

    // Zone divider ticks
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 1;
    for (const frac of [safeEnd, warnEnd]) {
      const tx = x + gaugeW * frac;
      ctx.beginPath();
      ctx.moveTo(tx, y - 2);
      ctx.lineTo(tx, y + gaugeH + 2);
      ctx.stroke();
    }

    // Live pressure needle
    const nx = x + gaugeW * ratio;
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(nx - 2, y - 4, 4, gaugeH + 8);

    // Status label beneath bar
    ctx.font = "bold 10px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillStyle =
      status === "CRITICAL"
        ? "#f87171"
        : status === "WARNING"
        ? "#fbbf24"
        : "#6ee7b7";
    const surgeTag = this.surgeActive ? " · SURGE" : "";
    ctx.fillText(
      `PRESSURE: ${status}${surgeTag}`,
      width * 0.5,
      y + gaugeH + 17
    );

    ctx.restore();
  }

  nodeBar(node) {
    return (
      this.minPressure + node.pressure * (this.maxPressure - this.minPressure)
    );
  }

  renderPipes(ctx) {
    ctx.save();
    // Main pressurized conduits connecting all linked nodes
    const conns = this.connections || (this.nodes.length >= 2 ? [[0, 1]] : []);
    for (const [ia, ib] of conns) {
      const a = this.nodes[ia];
      const b = this.nodes[ib];
      const avg = (a.pressure + b.pressure) * 0.5;
      const high = avg > 0.7;

      // Outer steel casing
      ctx.strokeStyle = "#262333";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Inner glowing channel
      ctx.strokeStyle = high
        ? "rgba(217, 130, 43, 0.7)"
        : "rgba(154, 107, 255, 0.55)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Animated pressure flow pulses
      for (const pulse of this.flowPulses) {
        const px = a.x + (b.x - a.x) * pulse.t;
        const py = a.y + (b.y - a.y) * pulse.t;
        ctx.fillStyle = high
          ? "rgba(255, 210, 130, 0.9)"
          : "rgba(220, 195, 255, 0.9)";
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pipes linking each valve to its quartz autoclave node
    for (const v of this.valves) {
      const node = this.nodes[v.nodeIndex];
      const danger = node.pressure > 0.72;
      ctx.strokeStyle = danger
        ? "rgba(217, 130, 43, 0.55)"
        : "rgba(92, 98, 114, 0.6)";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(v.x, v.y);
      ctx.lineTo(node.x, node.y);
      ctx.stroke();

      ctx.strokeStyle = danger
        ? "rgba(255, 190, 110, 0.35)"
        : "rgba(154, 107, 255, 0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(v.x, v.y);
      ctx.lineTo(node.x, node.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderNodes(ctx, elapsed) {
    for (const node of this.nodes) {
      const pulse = 0.85 + Math.sin(elapsed * 2.4 + node.x * 0.01) * 0.15;
      const danger = node.pressure > 0.72;
      const color = this.systemReady
        ? "#6ee7b7"
        : danger
        ? "#f59e0b"
        : "#9a6bff";

      // Ambient quartz node glow
      const glowRadius = 92 * pulse;
      const grad = ctx.createRadialGradient(
        node.x,
        node.y,
        8,
        node.x,
        node.y,
        glowRadius
      );
      grad.addColorStop(
        0,
        danger
          ? "rgba(217, 130, 43, 0.45)"
          : this.systemReady
          ? "rgba(110, 231, 183, 0.42)"
          : "rgba(154, 107, 255, 0.5)"
      );
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(node.x, node.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Containment housing
      ctx.save();
      ctx.translate(node.x, node.y);
      ctx.fillStyle = "#171422";
      ctx.strokeStyle = "rgba(216, 213, 204, 0.35)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pressure indicator gauge arc around node
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, node.radius + 7, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        node.radius + 7,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * node.pressure
      );
      ctx.stroke();

      // Rotating inner hexagonal quartz crystal
      ctx.save();
      ctx.rotate(elapsed * (danger ? 0.9 : 0.3));
      ctx.fillStyle = danger
        ? "rgba(245, 158, 11, 0.32)"
        : this.systemReady
        ? "rgba(110, 231, 183, 0.3)"
        : "rgba(154, 107, 255, 0.34)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const r = 18 + (i % 2 === 0 ? 5 : -2);
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Node ID & live pressure BAR indicator
      ctx.font = "bold 11px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(216, 213, 204, 0.85)";
      ctx.fillText(node.id, 0, -node.radius - 16);

      ctx.fillStyle = color;
      ctx.fillText(`${this.nodeBar(node).toFixed(1)} BAR`, 0, node.radius + 24);

      if (this.systemReady && (node.inRange || node.hovered)) {
        ctx.fillStyle = "#a7f3d0";
        ctx.fillText("[E / CLICK] SEAL", 0, node.radius + 39);
      }

      ctx.restore();
    }

    // Seal flash shockwave rings
    if (this.lastSealFlash > 0) {
      const progress = 1 - this.lastSealFlash / 0.9;
      for (const node of this.nodes) {
        ctx.save();
        ctx.strokeStyle = `rgba(167, 243, 208, ${this.lastSealFlash})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 40 + progress * 130, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  renderValves(ctx, elapsed) {
    for (const v of this.valves) {
      const node = this.nodes[v.nodeIndex];
      const active = v.inRange || v.hovered;
      const danger = node.pressure > 0.72;
      const ringColor = v.turning
        ? "#6ee7b7"
        : danger
        ? "#d9822b"
        : "#9a6bff";

      ctx.save();
      ctx.translate(v.x, v.y);

      // Base mounting plate
      ctx.fillStyle = "#1a1824";
      ctx.strokeStyle = active || v.selected ? "#e2d9f3" : "#443d56";
      ctx.lineWidth = active || v.selected ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, v.radius + 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Dashed selector ring for the keyboard-targeted valve
      if (v.selected) {
        ctx.save();
        ctx.rotate(-elapsed * 0.8);
        ctx.strokeStyle = "rgba(110, 231, 183, 0.78)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, v.radius + 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Local pressure arc
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        v.radius + 11,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * node.pressure
      );
      ctx.stroke();

      // Rotating wheel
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

      // Label & prompt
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
