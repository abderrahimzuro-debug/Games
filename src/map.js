// خريطة مكعبات تكتيكية مستوحاة من Dust2 / Blockpost (أبعاد 48x48)
export const MAP_SIZE = 48;
export const TILE = 2.0;

export const BLOCK = {
  AIR: 0,
  SAND: 1,
  WALL: 2,
  CRATE: 3,
  SITE_A: 4,
  SITE_B: 5,
  COVER: 6
};

export function createMap() {
  const grid = new Uint8Array(MAP_SIZE * MAP_SIZE);
  const idx = (x, z) => z * MAP_SIZE + x;

  // أرضية رملية
  grid.fill(BLOCK.SAND);

  // جدران خارجية
  for (let i = 0; i < MAP_SIZE; i++) {
    grid[idx(i, 0)] = BLOCK.WALL;
    grid[idx(i, MAP_SIZE - 1)] = BLOCK.WALL;
    grid[idx(0, i)] = BLOCK.WALL;
    grid[idx(MAP_SIZE - 1, i)] = BLOCK.WALL;
  }

  // ممرات وتغطية تكتيكية
  const rect = (x0, z0, x1, z1, type) => {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (x > 0 && x < MAP_SIZE - 1 && z > 0 && z < MAP_SIZE - 1) {
          grid[idx(x, z)] = type;
        }
      }
    }
  };

  // Mid blocker
  rect(20, 18, 27, 29, BLOCK.WALL);
  // Site A (شمال شرق)
  rect(34, 8, 42, 16, BLOCK.SITE_A);
  rect(37, 11, 39, 13, BLOCK.CRATE);
  // Site B (شمال غرب)
  rect(6, 8, 14, 16, BLOCK.SITE_B);
  rect(9, 11, 11, 13, BLOCK.CRATE);
  // Cover blocks
  rect(15, 22, 17, 25, BLOCK.COVER);
  rect(30, 22, 32, 25, BLOCK.COVER);
  rect(22, 10, 25, 12, BLOCK.COVER);
  rect(22, 35, 25, 37, BLOCK.COVER);

  return {
    grid,
    isSolid(wx, wz) {
      const gx = Math.floor(wx / TILE);
      const gz = Math.floor(wz / TILE);
      if (gx < 0 || gz < 0 || gx >= MAP_SIZE || gz >= MAP_SIZE) return true;
      const b = grid[idx(gx, gz)];
      return b === BLOCK.WALL || b === BLOCK.CRATE || b === BLOCK.COVER;
    },
    getSite(wx, wz) {
      const gx = Math.floor(wx / TILE);
      const gz = Math.floor(wz / TILE);
      const b = grid[idx(gx, gz)];
      if (b === BLOCK.SITE_A) return 'A';
      if (b === BLOCK.SITE_B) return 'B';
      return null;
    }
  };
}
