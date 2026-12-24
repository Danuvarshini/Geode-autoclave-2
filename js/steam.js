export class SteamSystem {
  constructor() {
    this.bumpers = [];
    this.projectiles = [];
    this.sparks = [];
    this.emitTimer = 0;
  }

  build(width, height, level = 1) {
    const cx = width * 0.5;
    const cy = height * 0.46;
    const spanX = Math.min(width * 0.31, 310);
    const spanY = Math.min(height * 0.25, 165);

    // Angled crystal-reinforced bumper walls inside the arena
    this.bumpers = [
      this._makeBumper(cx - 58, cy - spanY * 0.92, cx + 58, cy - spanY * 0.92), // top horizontal deflector
      this._makeBumper(cx - spanX, cy - 110, cx - spanX * 0.68, cy - 155), // upper-left angled
      this._makeBumper(cx + spanX * 0.68, cy - 155, cx + spanX, cy - 110), // upper-right angled
      this._makeBumper(cx - spanX * 0.72, cy + 128, cx - spanX * 0.22, cy + 158), // lower-left angled
      this._makeBumper(cx + spanX * 0.22, cy + 158, cx + spanX * 0.72, cy + 128), // lower-right angled
      this._makeBumper(cx - 46, cy - 52, cx + 46, cy + 52), // center diagonal splitter
    ];

    if (level === 2) {
      // Extra cross-deflector & side bumpers for Level 2 challenge area
      this.bumpers.push(
        this._makeBumper(cx + 46, cy - 52, cx - 46, cy + 52),
        this._makeBumper(cx - spanX * 1.05, cy - 30, cx - spanX * 0.85, cy + 30),
        this._makeBumper(cx + spanX * 0.85, cy - 30, cx + spanX * 1.05, cy + 30)
      );
    }
  }

  _makeBumper(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    return {
      x1,
      y1,
      x2,
      y2,
      nx: -dy / len,
      ny: dx / len,
      flash: 0,
    };
  }

  spawnProjectile(x, y, angle, speed = 260, isHot = false) {
    if (this.projectiles.length > 42) {
      this.projectiles.shift();
    }
    this.projectiles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: isHot ? 7 : 6,
      life: 4.5,
      maxLife: 4.5,
      bounces: 0,
      maxBounces: 6,
      isHot,
      trail: [],
    });
  }

  update(dt, width, height, autoclave) {
    // Decay bumper hit flashes
    for (const b of this.bumpers) {
      if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 3.5);
    }

    // Periodic steam projectile emission from autoclave nodes & active valves
    this.emitTimer += dt;
    if (this.emitTimer >= 0.95) {
      this.emitTimer = 0;
      for (const node of autoclave.nodes) {
        if (node.pressure > 0.35) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 210 + node.pressure * 140;
          this.spawnProjectile(
            node.x + Math.cos(angle) * (node.radius + 8),
            node.y + Math.sin(angle) * (node.radius + 8),
            angle,
            speed,
            node.pressure > 0.72
          );
        }
      }
    }

    // Venting a valve fires directed steam projectiles across the arena
    for (const v of autoclave.valves) {
      if (v.turning && Math.random() < 0.22) {
        const aimAngle = v.angle + (Math.random() - 0.5) * 0.45;
        this.spawnProjectile(
          v.x + Math.cos(aimAngle) * (v.radius + 10),
          v.y + Math.sin(aimAngle) * (v.radius + 10),
          aimAngle,
          290,
          false
        );
      }
    }

    const padX = Math.max(60, width * 0.08);
    const padY = Math.max(58, height * 0.1);

    // Update projectiles and handle rebounds
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0 || p.bounces > p.maxBounces) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Record trail
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 12) p.trail.shift();

      // Sub-stepped integration to prevent tunneling through angled bumper walls
      const speed = Math.hypot(p.vx, p.vy);
      const subSteps = Math.max(1, Math.min(4, Math.ceil((speed * dt) / (p.radius * 0.8))));
      const subDt = dt / subSteps;

      for (let s = 0; s < subSteps; s++) {
        p.x += p.vx * subDt;
        p.y += p.vy * subDt;

        // Rebound against angled bumper walls
        for (const b of this.bumpers) {
          if (this._resolveBumperBounce(p, b)) {
            b.flash = 1;
            p.bounces += 1;
            p.hasBounced = true;
            this._spawnSparks(p.x, p.y, p.isHot ? "245, 180, 90" : "205, 175, 255");
            break;
          }
        }

        // Accurate circle-to-circle collision against both/all quartz autoclave nodes
        for (const node of autoclave.nodes) {
          const dx = p.x - node.x;
          const dy = p.y - node.y;
          const dist = Math.hypot(dx, dy);
          const minDist = p.radius + node.radius + 4;
          if (dist < minDist && dist > 0.0001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const dot = p.vx * nx + p.vy * ny;
            if (dot < 0) {
              p.vx -= 2 * dot * nx;
              p.vy -= 2 * dot * ny;
            }
            p.x = node.x + nx * (minDist + 0.5);
            p.y = node.y + ny * (minDist + 0.5);
            p.bounces += 1;
            this._spawnSparks(p.x, p.y, "154, 107, 255");
          }
        }
      }

      // Soft rebound against outer cave perimeter box
      if (p.x - p.radius < padX) {
        p.x = padX + p.radius;
        p.vx = Math.abs(p.vx);
        p.bounces += 1;
      } else if (p.x + p.radius > width - padX) {
        p.x = width - padX - p.radius;
        p.vx = -Math.abs(p.vx);
        p.bounces += 1;
      }

      if (p.y - p.radius < padY) {
        p.y = padY + p.radius;
        p.vy = Math.abs(p.vy);
        p.bounces += 1;
      } else if (p.y + p.radius > height - padY) {
        p.y = height - padY - p.radius;
        p.vy = -Math.abs(p.vy);
        p.bounces += 1;
      }
    }

    // Update rebound sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }
  }

  _resolveBumperBounce(p, b) {
    const abx = b.x2 - b.x1;
    const aby = b.y2 - b.y1;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq === 0) return false;

    const apx = p.x - b.x1;
    const apy = p.y - b.y1;
    const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq));

    const closestX = b.x1 + t * abx;
    const closestY = b.y1 + t * aby;
    const dx = p.x - closestX;
    const dy = p.y - closestY;
    const dist = Math.hypot(dx, dy);

    const hitDist = p.radius + 5;
    if (dist < hitDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      const dot = p.vx * nx + p.vy * ny;

      // Only reflect if moving toward the bumper
      if (dot < 0) {
        p.vx -= 2 * dot * nx;
        p.vy -= 2 * dot * ny;

        // Clamp rebound speed within a realistic range with slight bumper impulse
        const spd = Math.hypot(p.vx, p.vy) || 1;
        const targetSpd = Math.max(190, Math.min(420, spd * 1.04));
        p.vx = (p.vx / spd) * targetSpd;
        p.vy = (p.vy / spd) * targetSpd;

        // Push cleanly outside bumper thickness to prevent double-hits
        p.x = closestX + nx * (hitDist + 0.8);
        p.y = closestY + ny * (hitDist + 0.8);
        return true;
      }
    }
    return false;
  }

  _spawnSparks(x, y, tint) {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 90;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        tint,
      });
    }
  }

  renderBumpers(ctx) {
    ctx.save();
    for (const b of this.bumpers) {
      // Base steel bumper beam
      ctx.lineCap = "round";
      ctx.strokeStyle = b.flash > 0 ? "#ffffff" : "#3a354b";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // Inner glowing crystal deflector edge
      ctx.strokeStyle =
        b.flash > 0
          ? `rgba(220, 195, 255, ${0.65 + b.flash * 0.35})`
          : "rgba(154, 107, 255, 0.72)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // End caps
      ctx.fillStyle = "#c9c4d6";
      ctx.beginPath();
      ctx.arc(b.x1, b.y1, 4, 0, Math.PI * 2);
      ctx.arc(b.x2, b.y2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderProjectiles(ctx) {
    ctx.save();
    for (const p of this.projectiles) {
      const alpha = Math.min(1, p.life / 0.8);
      const baseRgb = p.hasBounced
        ? p.isHot
          ? "251, 191, 36"
          : "167, 139, 250"
        : "180, 190, 208";

      // Fading steam trail
      if (p.trail.length > 1) {
        for (let i = 1; i < p.trail.length; i++) {
          const tAlpha = (i / p.trail.length) * 0.38 * alpha;
          ctx.strokeStyle = `rgba(${baseRgb}, ${tAlpha})`;
          ctx.lineWidth = (i / p.trail.length) * p.radius * 1.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
          ctx.lineTo(p.trail[i].x, p.trail[i].y);
          ctx.stroke();
        }
      }

      // Outer steam halo
      ctx.fillStyle = `rgba(${baseRgb}, ${0.32 * alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Bright pressurized core elongated along velocity vector
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.fillStyle = p.isHot
        ? `rgba(255, 220, 160, ${alpha})`
        : `rgba(245, 248, 255, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * 1.35, p.radius * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Rebound sparks
    for (const s of this.sparks) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = `rgba(${s.tint}, ${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
