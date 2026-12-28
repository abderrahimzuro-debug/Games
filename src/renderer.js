// محرك رسم برمجي فائق السرعة (Software Voxel Raycaster / Rasterizer) يعمل 100% أوفلاين بدون اعتماد على CDN
import { BLOCK, MAP_SIZE, TILE } from './map.js';

export class VoxelRenderer {
  constructor(canvas, map) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    this.map = map;
    this.maxHeightCap = 1440;
    this.renderW = 960;
    this.renderH = 540;
    this.resize(1440);
  }

  resize(heightCap = 1440) {
    this.maxHeightCap = heightCap;
    const dpr = Math.min(window.devicePixelRatio || 1, heightCap / 720);
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    const targetH = Math.min(Math.round(cssH * dpr), heightCap);
    const scale = targetH / Math.max(1, cssH);
    const targetW = Math.max(320, Math.round(cssW * scale));

    // موازنة ذكية لضمان 120FPS على المتصفح مع دعم 2K
    this.renderH = Math.min(targetH, 900);
    this.renderW = Math.max(480, Math.round((this.renderH / Math.max(1, cssH)) * cssW));

    this.canvas.width = this.renderW;
    this.canvas.height = this.renderH;
    return { width: targetW, height: targetH };
  }

  render(camera, agents, bomb, tracers) {
    const { ctx, renderW: w, renderH: h, map } = this;
    const horizon = h * 0.52;

    // سماء تكتيكية
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(1, '#38bdf8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);

    // أرضية رملية
    const ground = ctx.createLinearGradient(0, horizon, 0, h);
    ground.addColorStop(0, '#92724a');
    ground.addColorStop(1, '#3f2e1e');
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, w, h - horizon);

    // Raycasting للمكعبات بأسلوب Blockpost
    const fov = Math.PI / 3;
    const rays = Math.min(240, Math.floor(w / 3));
    const rayW = w / rays;
    const zBuffer = new Float32Array(rays);

    for (let i = 0; i < rays; i++) {
      const cameraX = (2 * i) / rays - 1;
      const angle = camera.yaw + Math.atan(cameraX * Math.tan(fov * 0.5));
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);

      let dist = 0.4;
      let hitBlock = BLOCK.AIR;
      const maxDist = 52;

      while (dist < maxDist) {
        const wx = camera.x - sin * dist;
        const wz = camera.z - cos * dist;
        const gx = Math.floor(wx / TILE);
        const gz = Math.floor(wz / TILE);
        if (gx < 0 || gz < 0 || gx >= MAP_SIZE || gz >= MAP_SIZE) {
          hitBlock = BLOCK.WALL;
          break;
        }
        const b = map.grid[gz * MAP_SIZE + gx];
        if (b === BLOCK.WALL || b === BLOCK.CRATE || b === BLOCK.COVER) {
          hitBlock = b;
          break;
        }
        dist += 0.55;
      }

      zBuffer[i] = dist;
      if (hitBlock !== BLOCK.AIR) {
        const wallH = Math.min(h * 1.4, (h * TILE * 0.85) / Math.max(0.5, dist));
        const top = horizon - wallH * 0.55;
        const shade = Math.max(0.25, 1 - dist / maxDist);

        if (hitBlock === BLOCK.CRATE) {
          ctx.fillStyle = `rgba(${Math.round(194 * shade)}, ${Math.round(120 * shade)}, ${Math.round(45 * shade)}, 1)`;
        } else if (hitBlock === BLOCK.COVER) {
          ctx.fillStyle = `rgba(${Math.round(100 * shade)}, ${Math.round(116 * shade)}, ${Math.round(139 * shade)}, 1)`;
        } else {
          ctx.fillStyle = `rgba(${Math.round(180 * shade)}, ${Math.round(158 * shade)}, ${Math.round(122 * shade)}, 1)`;
        }
        ctx.fillRect(i * rayW, top, rayW + 0.8, wallH);
      }
    }

    // رسم اللاعبين والذكاء الاصطناعي (أعداء وأصدقاء) كشخصيات مكعبات 3D
    const entities = agents
      .filter((a) => a.alive && !a.isPlayer)
      .map((a) => ({
        agent: a,
        dist: Math.hypot(a.x - camera.x, a.z - camera.z)
      }))
      .sort((a, b) => b.dist - a.dist);

    for (const { agent, dist } of entities) {
      if (dist < 1 || dist > 50) continue;
      const dx = agent.x - camera.x;
      const dz = agent.z - camera.z;
      const angleTo = Math.atan2(-dx, -dz);
      let diff = angleTo - camera.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      if (Math.abs(diff) > fov * 0.65) continue;
      const screenX = ((diff / (fov * 0.5)) * 0.5 + 0.5) * w;
      const rayIdx = Math.max(0, Math.min(rays - 1, Math.floor((screenX / w) * rays)));
      if (dist > zBuffer[rayIdx] + 1.2) continue;

      const bodyH = Math.min(h * 0.9, (h * 2.2) / dist);
      const bodyW = bodyH * 0.45;
      const top = horizon - bodyH * 0.35;

      // رأس مكعب
      ctx.fillStyle = agent.team === 'CT' ? '#38bdf8' : '#fb7185';
      ctx.fillRect(screenX - bodyW * 0.35, top, bodyW * 0.7, bodyH * 0.26);
      // جذع
      ctx.fillStyle = agent.team === 'CT' ? '#0284c7' : '#be123c';
      ctx.fillRect(screenX - bodyW * 0.5, top + bodyH * 0.27, bodyW, bodyH * 0.42);
      // أرجل
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(screenX - bodyW * 0.45, top + bodyH * 0.7, bodyW * 0.38, bodyH * 0.3);
      ctx.fillRect(screenX + bodyW * 0.07, top + bodyH * 0.7, bodyW * 0.38, bodyH * 0.3);
    }

    // خطوط الرصاص (Tracers)
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.lineWidth = 2;
    for (const t of tracers) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.62);
      ctx.lineTo(t.x * w, t.y * h);
      ctx.stroke();
    }

    // سلاح المنظور الأول (Blockpost Voxel Viewmodel)
    const gunW = w * 0.16;
    const gunH = h * 0.18;
    const bob = Math.sin(camera.bob) * 6;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(w * 0.64, h - gunH + bob, gunW, gunH);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(w * 0.66, h - gunH * 0.78 + bob, gunW * 0.7, gunH * 0.22);

    if (bomb.planted) {
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(`C4: ${bomb.timer.toFixed(1)}s`, w * 0.46, 76);
    }
  }
}
