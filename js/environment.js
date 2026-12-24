// Deterministic pseudo-random helper so the cave layout stays stable across resizes
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Environment {
  constructor() {
    this.width = 0;
    this.height = 0;
    this.centerX = 0;
    this.centerY = 0;
    this.arenaRx = 0;
    this.arenaRy = 0;

    this.wallPoints = [];
    this.innerLedgePoints = [];
    this.floorCracks = [];
    this.crystals = [];
    this.obstacles = [];
    this.motes = [];
  }

  build(width, height) {
    this.width = width;
    this.height = height;
    this.centerX = width * 0.5;
    this.centerY = height * 0.5;

    // Single-screen elliptical geode arena with rocky perimeter
    const marginX = Math.max(54, width * 0.065);
    const marginY = Math.max(52, height * 0.08);
    this.arenaRx = width * 0.5 - marginX;
    this.arenaRy = height * 0.5 - marginY;

    const rand = mulberry32(40917);

    // Build jagged outer cave wall and slightly recessed rocky ledge
    this.wallPoints = [];
    this.innerLedgePoints = [];
    const segments = 52;
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const jag = 0.88 + rand() * 0.2;
      const wx = this.centerX + Math.cos(angle) * this.arenaRx * jag;
      const wy = this.centerY + Math.sin(angle) * this.arenaRy * jag;
      this.wallPoints.push({ x: wx, y: wy, angle });

      const ledgeJag = jag - (0.045 + rand() * 0.03);
      this.innerLedgePoints.push({
        x: this.centerX + Math.cos(angle) * this.arenaRx * ledgeJag,
        y: this.centerY + Math.sin(angle) * this.arenaRy * ledgeJag,
      });
    }

    // Subtle rocky floor cracks radiating around the chamber
    this.floorCracks = [];
    for (let i = 0; i < 18; i++) {
      const a = rand() * Math.PI * 2;
      const dist = (0.2 + rand() * 0.58) * Math.min(this.arenaRx, this.arenaRy);
      const sx = this.centerX + Math.cos(a) * dist;
      const sy = this.centerY + Math.sin(a) * dist;
      const pts = [{ x: sx, y: sy }];
      let ca = a + (rand() - 0.5) * 1.4;
      let cx = sx;
      let cy = sy;
      const steps = 3 + Math.floor(rand() * 3);
      for (let s = 0; s < steps; s++) {
        ca += (rand() - 0.5) * 0.9;
        const len = 18 + rand() * 34;
        cx += Math.cos(ca) * len;
        cy += Math.sin(ca) * len;
        pts.push({ x: cx, y: cy });
      }
      this.floorCracks.push(pts);
    }

    // Wall-mounted glowing purple quartz crystal clusters
    this.crystals = [];
    const clusterCount = 14;
    for (let i = 0; i < clusterCount; i++) {
      const idx = Math.floor((i / clusterCount) * this.wallPoints.length);
      const wp = this.wallPoints[idx];
      // Point inward toward center
      const inward = Math.atan2(this.centerY - wp.y, this.centerX - wp.x);
      this.crystals.push(
        this._makeCluster(
          wp.x + Math.cos(inward) * 6,
          wp.y + Math.sin(inward) * 6,
          inward,
          0.95 + rand() * 0.65,
          rand
        )
      );
    }

    // Interior crystal pillar obstacles framing the arena
    this.obstacles = [];
    const pillarAngles = [
      Math.PI * 0.22,
      Math.PI * 0.78,
      Math.PI * 1.25,
      Math.PI * 1.75,
    ];
    for (let i = 0; i < pillarAngles.length; i++) {
      const a = pillarAngles[i];
      const px = this.centerX + Math.cos(a) * this.arenaRx * 0.46;
      const py = this.centerY + Math.sin(a) * this.arenaRy * 0.48;
      const radius = 26;
      this.obstacles.push({ x: px, y: py, radius });
      this.crystals.push(
        this._makeCluster(px, py, a + Math.PI, 1.05, rand, true)
      );
    }

    // Ambient floating crystalline dust motes
    this.motes = [];
    const moteCount = 38;
    for (let i = 0; i < moteCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 0.85;
      this.motes.push({
        x: this.centerX + Math.cos(a) * this.arenaRx * r,
        y: this.centerY + Math.sin(a) * this.arenaRy * r,
        vx: (rand() - 0.5) * 10,
        vy: -4 - rand() * 10,
        size: 1 + rand() * 2,
        phase: rand() * Math.PI * 2,
        alpha: 0.2 + rand() * 0.45,
      });
    }
  }

  _makeCluster(x, y, baseAngle, scale, rand, radial = false) {
    const shards = [];
    const count = radial ? 6 : 3 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i++) {
      const angle = radial
        ? (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.35
        : baseAngle + (rand() - 0.5) * 0.9;
      const length = (radial ? 20 : 28) * scale + rand() * 24 * scale;
      const width = (6 + rand() * 7) * scale;
      shards.push({
        angle,
        length,
        width,
        hueShift: rand() * 0.25,
      });
    }
    return {
      x,
      y,
      scale,
      phase: rand() * Math.PI * 2,
      glowRadius: (radial ? 85 : 105) * scale,
      shards,
    };
  }

  update(dt) {
    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      // Wrap motes gently back inside the arena
      const dx = (m.x - this.centerX) / this.arenaRx;
      const dy = (m.y - this.centerY) / this.arenaRy;
      if (dx * dx + dy * dy > 0.92 || m.y < this.centerY - this.arenaRy) {
        m.y = this.centerY + this.arenaRy * 0.72;
        m.x = this.centerX + (dx * this.arenaRx * 0.65);
      }
    }
  }

  resolvePlayerCollisions(player, playerRadius) {
    // 1. Keep player inside elliptical rocky arena
    const dx = player.x - this.centerX;
    const dy = player.y - this.centerY;
    const safeRx = Math.max(40, this.arenaRx * 0.84 - playerRadius);
    const safeRy = Math.max(40, this.arenaRy * 0.84 - playerRadius);
    const normDist = Math.hypot(dx / safeRx, dy / safeRy);
    if (normDist > 1) {
      player.x = this.centerX + dx / normDist;
      player.y = this.centerY + dy / normDist;
    }

    // 2. Push player out of interior crystal pillars
    for (const obs of this.obstacles) {
      const ox = player.x - obs.x;
      const oy = player.y - obs.y;
      const dist = Math.hypot(ox, oy);
      const minDist = obs.radius + playerRadius;
      if (dist > 0 && dist < minDist) {
        const push = minDist - dist;
        player.x += (ox / dist) * push;
        player.y += (oy / dist) * push;
      }
    }
  }

  renderFloor(ctx, elapsed) {
    // Deep basalt exterior
    ctx.fillStyle = "#060509";
    ctx.fillRect(0, 0, this.width, this.height);

    // Clip and paint rocky cave floor
    ctx.save();
    this._tracePolygon(ctx, this.wallPoints);
    const floorGrad = ctx.createRadialGradient(
      this.centerX,
      this.centerY * 0.92,
      24,
      this.centerX,
      this.centerY,
      Math.max(this.arenaRx, this.arenaRy) * 1.05
    );
    floorGrad.addColorStop(0, "#1d1928");
    floorGrad.addColorStop(0.55, "#12101a");
    floorGrad.addColorStop(1, "#0a090f");
    ctx.fillStyle = floorGrad;
    ctx.fill();

    // Subtle rocky mineral floor cracks
    ctx.clip();
    ctx.strokeStyle = "rgba(154, 107, 255, 0.08)";
    ctx.lineWidth = 1.25;
    for (const crack of this.floorCracks) {
      ctx.beginPath();
      ctx.moveTo(crack[0].x, crack[0].y);
      for (let i = 1; i < crack.length; i++) {
        ctx.lineTo(crack[i].x, crack[i].y);
      }
      ctx.stroke();
    }

    // Concentric industrial autoclave floor rings
    ctx.strokeStyle = "rgba(216, 213, 204, 0.06)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY * 0.92, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(this.centerX, this.centerY * 0.92, 168, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner rocky ledge ridge
    ctx.save();
    this._tracePolygon(ctx, this.innerLedgePoints);
    ctx.strokeStyle = "rgba(58, 49, 78, 0.55)";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();

    // Thick jagged cave wall rim
    ctx.save();
    this._tracePolygon(ctx, this.wallPoints);
    ctx.strokeStyle = "#221d2e";
    ctx.lineWidth = 18;
    ctx.lineJoin = "bevel";
    ctx.stroke();

    ctx.strokeStyle = "#3f3557";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Draw crystal base halos underneath entities
    for (const cluster of this.crystals) {
      const pulse = 0.8 + Math.sin(elapsed * 1.9 + cluster.phase) * 0.2;
      const r = cluster.glowRadius * pulse;
      const grad = ctx.createRadialGradient(
        cluster.x,
        cluster.y,
        4,
        cluster.x,
        cluster.y,
        r
      );
      grad.addColorStop(0, "rgba(168, 108, 255, 0.34)");
      grad.addColorStop(0.5, "rgba(116, 62, 212, 0.12)");
      grad.addColorStop(1, "rgba(116, 62, 212, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cluster.x, cluster.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  renderCrystals(ctx, elapsed) {
    // Draw rocky bases for interior pillars first
    for (const obs of this.obstacles) {
      ctx.save();
      ctx.fillStyle = "#191522";
      ctx.strokeStyle = "#382f4c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Draw faceted purple quartz shards
    for (const cluster of this.crystals) {
      const pulse = 0.85 + Math.sin(elapsed * 2.1 + cluster.phase) * 0.15;
      for (const s of cluster.shards) {
        ctx.save();
        ctx.translate(cluster.x, cluster.y);
        ctx.rotate(s.angle);

        const len = s.length;
        const w = s.width;

        // Dark outer crystal facet
        ctx.beginPath();
        ctx.moveTo(0, -w * 0.55);
        ctx.lineTo(len * 0.72, -w * 0.42);
        ctx.lineTo(len, 0);
        ctx.lineTo(len * 0.72, w * 0.42);
        ctx.lineTo(0, w * 0.55);
        ctx.closePath();

        const shardGrad = ctx.createLinearGradient(0, 0, len, 0);
        shardGrad.addColorStop(0, "#4c2882");
        shardGrad.addColorStop(0.55, `rgba(154, 96, 255, ${0.88 * pulse})`);
        shardGrad.addColorStop(1, `rgba(226, 198, 255, ${0.95 * pulse})`);
        ctx.fillStyle = shardGrad;
        ctx.fill();

        // Crisp glowing edge highlight
        ctx.strokeStyle = `rgba(220, 190, 255, ${0.55 * pulse})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Center facet ridge line
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len * 0.92, 0);
        ctx.strokeStyle = `rgba(255, 240, 255, ${0.42 * pulse})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  renderMotes(ctx, elapsed) {
    ctx.save();
    for (const m of this.motes) {
      const flicker = 0.55 + Math.sin(elapsed * 2.5 + m.phase) * 0.45;
      ctx.fillStyle = `rgba(202, 166, 255, ${m.alpha * flicker})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _tracePolygon(ctx, pts) {
    if (!pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
  }
}
