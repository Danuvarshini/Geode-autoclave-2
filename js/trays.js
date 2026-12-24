export class TraySystem {
  constructor() {
    this.trays = [];
    this.completedCount = 0;
  }

  build(width, height, level = 1) {
    const cx = width * 0.5;
    const cy = height * 0.46;

    if (level === 2) {
      const spreadX = Math.min(width * 0.31, 320);
      const topY = cy - Math.min(height * 0.27, 170);
      const botY = cy + Math.min(height * 0.31, 190);
      this.trays = [
        this._createTray("TRAY-01", cx - spreadX * 0.55, topY),
        this._createTray("TRAY-02", cx, topY - 12),
        this._createTray("TRAY-03", cx + spreadX * 0.55, topY),
        this._createTray("TRAY-04", cx - spreadX * 0.42, botY),
        this._createTray("TRAY-05", cx + spreadX * 0.42, botY),
      ];
    } else {
      const spreadX = Math.min(width * 0.28, 285);
      const topY = cy - Math.min(height * 0.24, 150);
      const botY = cy + Math.min(height * 0.27, 168);

      this.trays = [
        this._createTray("TRAY-01", cx - spreadX * 0.52, topY),
        this._createTray("TRAY-02", cx + spreadX * 0.52, topY),
        this._createTray("TRAY-03", cx, botY),
      ];
    }
    this.completedCount = 0;
  }

  _createTray(id, x, y) {
    return {
      id,
      x,
      y,
      w: 84,
      h: 42,
      progress: 0, // 0..1
      sterilized: false,
      flash: 0,
    };
  }

  update(dt, steamSystem) {
    let done = 0;

    for (const tray of this.trays) {
      if (tray.flash > 0) {
        tray.flash = Math.max(0, tray.flash - dt * 3.8);
      }
      if (tray.blockTimer > 0) {
        tray.blockTimer = Math.max(0, tray.blockTimer - dt);
      }

      const halfW = tray.w * 0.5;
      const halfH = tray.h * 0.5;

      // Check interaction with moving steam projectiles
      for (let i = steamSystem.projectiles.length - 1; i >= 0; i--) {
        const p = steamSystem.projectiles[i];
        const hitX = p.x + p.radius > tray.x - halfW && p.x - p.radius < tray.x + halfW;
        const hitY = p.y + p.radius > tray.y - halfH && p.y - p.radius < tray.y + halfH;

        if (hitX && hitY) {
          // Prevent direct steam-to-tray contact: projectile must rebound off a bumper first
          const allowed = p.hasBounced;
          if (allowed && !tray.sterilized) {
            const isL2 = this.trays.length >= 5;
            const gain = p.isHot ? (isL2 ? 0.13 : 0.16) : (isL2 ? 0.075 : 0.1);
            tray.progress = Math.min(1, tray.progress + gain);
            tray.flash = 1;
            if (tray.progress >= 1) {
              tray.sterilized = true;
            }
          } else if (!allowed && !tray.sterilized) {
            tray.blockTimer = 0.45;
          }

          // Accurate AABB reflection off the nearest tray face
          const dx = p.x - tray.x;
          const dy = p.y - tray.y;
          if (Math.abs(dx / halfW) > Math.abs(dy / halfH)) {
            p.vx = -p.vx;
            p.x = tray.x + (dx >= 0 ? halfW + p.radius + 1 : -halfW - p.radius - 1);
          } else {
            p.vy = -p.vy;
            p.y = tray.y + (dy >= 0 ? halfH + p.radius + 1 : -halfH - p.radius - 1);
          }
          p.bounces += 1;
          steamSystem._spawnSparks(
            p.x,
            p.y,
            !allowed
              ? "148, 163, 184"
              : tray.sterilized
              ? "110, 231, 183"
              : "205, 175, 255"
          );
        }
      }

      if (tray.sterilized) done += 1;
    }

    this.completedCount = done;
  }

  render(ctx, elapsed) {
    for (const tray of this.trays) {
      const halfW = tray.w * 0.5;
      const halfH = tray.h * 0.5;
      const done = tray.sterilized;
      const accent = done ? "#6ee7b7" : tray.flash > 0 ? "#f5d0fe" : "#9a6bff";

      ctx.save();
      ctx.translate(tray.x, tray.y);

      // Glow when hit or sterilized
      if (done || tray.flash > 0) {
        const pulse = done ? 0.25 + Math.sin(elapsed * 3) * 0.08 : tray.flash * 0.4;
        ctx.fillStyle = done
          ? `rgba(110, 231, 183, ${pulse})`
          : `rgba(186, 130, 255, ${pulse})`;
        ctx.beginPath();
        ctx.roundRect(-halfW - 6, -halfH - 6, tray.w + 12, tray.h + 12, 8);
        ctx.fill();
      }

      // Sealed tray metallic casing
      ctx.fillStyle = "#191624";
      ctx.strokeStyle = accent;
      ctx.lineWidth = done || tray.flash > 0 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, tray.w, tray.h, 5);
      ctx.fill();
      ctx.stroke();

      // Corner seal bolts
      ctx.fillStyle = "rgba(216, 213, 204, 0.5)";
      const bx = halfW - 6;
      const by = halfH - 6;
      for (const sx of [-bx, bx]) {
        for (const sy of [-by, by]) {
          ctx.beginPath();
          ctx.arc(sx, sy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Progress bar inside tray
      const barW = tray.w - 20;
      const barH = 8;
      ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
      ctx.fillRect(-barW * 0.5, 4, barW, barH);

      ctx.fillStyle = done ? "#6ee7b7" : "#a855f7";
      ctx.fillRect(-barW * 0.5, 4, barW * tray.progress, barH);

      // Tray ID & percentage text
      ctx.font = "bold 9px 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = done ? "#a7f3d0" : "rgba(216, 213, 204, 0.85)";
      const pct = Math.round(tray.progress * 100);
      ctx.fillText(done ? `${tray.id} · STERILE` : `${tray.id} · ${pct}%`, 0, -4);

      if (tray.blockTimer > 0 && !done) {
        ctx.fillStyle = "rgba(248, 113, 113, 0.9)";
        ctx.fillText("BOUNCE REQUIRED", 0, -halfH - 8);
      }

      ctx.restore();
    }
  }
}
