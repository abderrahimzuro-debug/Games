// ذكاء اصطناعي لفرق الأعداء والأصدقاء (تغطية، تقدم نحو المواقع، استهداف)
import { TILE } from './map.js';

export function createAgent({ id, team, x, z, isPlayer = false }) {
  return {
    id,
    team,
    isPlayer,
    x,
    z,
    yaw: team === 'CT' ? 0 : Math.PI,
    hp: 100,
    alive: true,
    ammo: 30,
    reserve: 90,
    fireCooldown: 0,
    targetId: null,
    waypoint: { x: 48 + (Math.random() - 0.5) * 16, z: 24 + (Math.random() - 0.5) * 16 },
    strafeDir: Math.random() < 0.5 ? -1 : 1,
    strafeTimer: 1.2
  };
}

export function updateAI(agent, agents, map, dt, difficulty, onShoot) {
  if (!agent.alive || agent.isPlayer) return;

  agent.fireCooldown = Math.max(0, agent.fireCooldown - dt);
  agent.strafeTimer -= dt;
  if (agent.strafeTimer <= 0) {
    agent.strafeDir *= -1;
    agent.strafeTimer = 0.8 + Math.random() * 1.4;
  }

  // البحث عن أقرب عدو حي
  let enemy = null;
  let bestDist = Infinity;
  for (const other of agents) {
    if (!other.alive || other.team === agent.team) continue;
    const d = Math.hypot(other.x - agent.x, other.z - agent.z);
    if (d < bestDist) {
      bestDist = d;
      enemy = other;
    }
  }

  const speed = difficulty === 'hard' ? 7.4 : 5.8;

  if (enemy && bestDist < 42) {
    const dx = enemy.x - agent.x;
    const dz = enemy.z - agent.z;
    agent.yaw = Math.atan2(-dx, -dz);

    // حركة Strafe تكتيكية
    const sx = -dz / (bestDist || 1);
    const sz = dx / (bestDist || 1);
    const nx = agent.x + sx * agent.strafeDir * speed * 0.45 * dt;
    const nz = agent.z + sz * agent.strafeDir * speed * 0.45 * dt;
    if (!map.isSolid(nx, agent.z)) agent.x = nx;
    if (!map.isSolid(agent.x, nz)) agent.z = nz;

    if (agent.fireCooldown <= 0) {
      agent.fireCooldown = difficulty === 'hard' ? 0.16 : 0.28;
      const spread = difficulty === 'hard' ? 0.045 : 0.11;
      onShoot(agent, enemy, spread);
    }
  } else {
    // التقدم نحو نقطة تكتيكية
    const tx = agent.waypoint.x;
    const tz = agent.waypoint.z;
    const dx = tx - agent.x;
    const dz = tz - agent.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.0) {
      agent.waypoint = {
        x: (16 + Math.random() * 64),
        z: (14 + Math.random() * 66)
      };
    } else {
      agent.yaw = Math.atan2(-dx, -dz);
      const nx = agent.x + (dx / dist) * speed * dt;
      const nz = agent.z + (dz / dist) * speed * dt;
      if (!map.isSolid(nx, agent.z)) agent.x = nx;
      if (!map.isSolid(agent.x, nz)) agent.z = nz;
    }
  }

  // حدود الخريطة
  const maxW = TILE * 46;
  agent.x = Math.max(TILE * 2, Math.min(maxW, agent.x));
  agent.z = Math.max(TILE * 2, Math.min(maxW, agent.z));
}
