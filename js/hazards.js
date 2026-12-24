export class CrystalHazardSystem {
  constructor() {
    this.hazards = [];
    this.playerHitFlash = 0;
    this.warningState = "safe"; // "safe" | "caution" | "danger"
    this.nearestThreat = null;
    this.playerPos = { x: 0, y: 0 };
  }

  build(width, height, level = 1) {
    const cx = width * 0.5;
    const cy = height * 0.46;
    const rx = Math.min(width * 0.22, 220);
    const ry = Math.min(height * 0.19, 120);

    const spots =
      level === 2
        ? [
            { x: cx - rx * 0.65, y: cy - ry * 0.1, offset: 0.0 },
            { x: cx + rx * 0.65, y: cy - ry * 0.1, offset: 2.2 },
            { x: cx, y: cy - ry * 0.65, offset: 4.1 },
            { x: cx, y: cy + ry * 0.85, offset: 5.5 },
          ]
        : [
            { x: cx - rx * 0.55, y: cy + ry * 0.45, offset: 0.5 },
            { x: cx + rx * 0.55, y: cy - ry * 0.35, offset: 3.6 },
          ];

    this.hazards = spots.map((s, idx) => ({
      id: `SHARD-${idx + 1}`,
      x: s.x,
      y: s.y,
      radius: level === 2 ? 58 : 54,
      cycleOffset: s.offset,
      cycleDuration: level === 2 ? 6.5 : 7.5,
      state: "dormant", // "dormant" | "charging" | "active"
      intensity: 0,
    }));
    this.playerHitFlash = 0;
  }

  update(dt, elapsed, player, autoclave) {
    if (this.playerHitFlash > 0) {
      this.playerHitFlash = Math.max(0, this.playerHitFlash - dt * 3);
    }

    this.playerPos.x = player.x;
    this.playerPos.y = player.y;
    this.warningState = "safe";
    this.nearestThreat = null;
    let closestThreatDist = Infinity;

    for (const h of this.hazards) {
      const phase = ((elapsed + h.cycleOffset) % h.cycleDuration) / h.cycleDuration;

      if (phase < 0.52) {
        h.state = "dormant";
        h.intensity = 0;
      } else if (phase < 0.76) {
        h.state = "charging";
        h.intensity = (phase - 0.52) / 0.24;
      } else {
        h.state = "active";
        h.intensity = 1;
      }

      const dx = player.x - h.x;
      const dy = player.y - h.y;
      const dist = Math.hypot(dx, dy);

      // Proximity hazard detection for positioning awareness
      if (h.state === "active" && dist < h.radius + 54) {
        this.warningState = "danger";
        if (dist < closestThreatDist) {
          closestThreatDist = dist;
          this.nearestThreat = h;
        }
      } else if (
        this.warningState !== "danger" &&
        h.state === "charging" &&
        dist < h.radius + 48
      ) {
        this.warningState = "caution";
        if (dist < closestThreatDist) {
          closestThreatDist = dist;
          this.nearestThreat = h;
        }
      }

      // Check player overlap when danger zone is active
      if (h.state === "active" && dist < h.radius) {
        this.playerHitFlash = 1;
        // Push player gently outward from the resonant field
        const safeDist = Math.max(dist, 0.001);
        player.x += (dx / safeDist) * 140 * dt;
        player.y += (dy / safeDist) * 140 * dt;
        // Resonant disruption spikes node pressure slightly
        for (const node of autoclave.nodes) {
          node.pressure = Math.min(1, node.pressure + 0.08 * dt);
        }
      }
    }
  }

  render(ctx, elapsed) {
    for (const h of this.hazards) {
      ctx.save();
      ctx.translate(h.x, h.y);

      if (h.state === "charging") {
        // Pulsing telegraph danger ring
        const pulse = 0.4 + Math.sin(elapsed * 14) * 0.25;
        ctx.strokeStyle = `rgba(244, 114, 182, ${pulse})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Growing inner warning fill
        ctx.fillStyle = `rgba(217, 70, 239, ${0.14 * h.intensity})`;
        ctx.beginPath();
        ctx.arc(0, 0, h.radius * h.intensity, 0, Math.PI * 2);
        ctx.fill();
      } else if (h.state === "active") {
        // Active resonant danger zone
        const flicker = 0.85 + Math.sin(elapsed * 22) * 0.15;
        const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, h.radius);
        grad.addColorStop(0, `rgba(244, 63, 94, ${0.46 * flicker})`);
        grad.addColorStop(0.65, `rgba(217, 70, 239, ${0.28 * flicker})`);
        grad.addColorStop(1, "rgba(244, 63, 94, 0.04)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(251, 113, 133, ${0.85 * flicker})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Animated resonant crystal shard cluster in center
      const jitter =
        h.state === "charging"
          ? Math.sin(elapsed * 40) * 1.5
          : h.state === "active"
          ? Math.sin(elapsed * 55) * 2.2
          : 0;
      ctx.rotate(elapsed * (h.state === "active" ? 1.8 : h.state === "charging" ? 0.7 : 0.25));
      ctx.translate(jitter, 0);

      const shardColor =
        h.state === "active"
          ? "#fb7185"
          : h.state === "charging"
          ? "#e879f9"
          : "rgba(139, 92, 246, 0.55)";

      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        ctx.fillStyle = shardColor;
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(14, 0);
        ctx.lineTo(0, 4);
        ctx.lineTo(-4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    // Diegetic player warning indicator when near a charging or active shard
    if (this.warningState !== "safe" && this.nearestThreat) {
      const isDanger = this.warningState === "danger";
      const pulse = 0.65 + Math.sin(elapsed * (isDanger ? 18 : 10)) * 0.35;
      const { x, y } = this.playerPos;

      ctx.save();
      ctx.translate(x, y);

      // Warning ring around player
      ctx.strokeStyle = isDanger
        ? `rgba(244, 63, 94, ${pulse})`
        : `rgba(251, 191, 36, ${pulse})`;
      ctx.lineWidth = isDanger ? 2.5 : 1.8;
      if (!isDanger) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional safe-evade arrow pointing away from nearest hazard
      const awayAngle = Math.atan2(
        y - this.nearestThreat.y,
        x - this.nearestThreat.x
      );
      ctx.save();
      ctx.rotate(awayAngle);
      ctx.fillStyle = isDanger ? "#fb7185" : "#fbbf24";
      ctx.beginPath();
      ctx.moveTo(34, 0);
      ctx.lineTo(27, -5);
      ctx.lineTo(27, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Warning label above player
      ctx.font = "bold 9px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = isDanger ? "#fda4af" : "#fde68a";
      ctx.fillText(isDanger ? "! DANGER !" : "HAZARD NEAR", 0, -30);

      ctx.restore();
    }

    // Subtle crimson vignette flash if player touches an active shard
    if (this.playerHitFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(244, 63, 94, ${this.playerHitFlash * 0.22})`;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
  }
}
