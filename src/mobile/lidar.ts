/* which lidar rays always see the rider. the unit sits on the handlebar, so the rider's
   body and the bike fill much of the rear half of every rotation at under 0.6 m. a ray
   that reads that close in more than half of a ride's seconds is the rider, not the
   street, and is left out of "closest" figures, suggestions and the 3d dots. */
const SELF_DM = 6;
const cache = new WeakMap<number[][], boolean[]>();

export function selfRays(grid?: number[][]): boolean[] {
  if (!grid || !grid.length) return [];
  const hit = cache.get(grid);
  if (hit) return hit;
  const rays = grid[0].length;
  const out = Array.from({ length: rays }, (_, k) => grid.filter((row) => row[k] > 0 && row[k] <= SELF_DM).length / grid.length > 0.5);
  cache.set(grid, out);
  return out;
}
