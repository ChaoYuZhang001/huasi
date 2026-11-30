import {isRoofedHall} from './openworld-architecture.js';

// Reconcile authored building groups with the final terrain/pad surface.
// The whitebox is assembled from independent GLB groups, so a later terrain
// edit can leave a hall below the ground or inside a river even when its box
// dimensions are valid.  Stable flat sites are moved as one group; steep
// sites keep their authored terraces and retaining walls.
export function repairBuildingSites(buildingSpecs, bodyBoxes, heightfield, {
  waterY = -3.5,
  minGround = waterY + 0.45,
  maxShift = 8.0,
  shiftTolerance = 1.25,
  maxLocalSlope = 1.8
} = {}) {
  const invalidRoots = new Set();
  let shifted = 0;
  let submerged = 0;
  const median = values => {
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.5)];
  };
  for (const spec of buildingSpecs || []) {
    if (!spec?.root || !isRoofedHall(spec)) continue;
    const w = Math.max(2, spec.x1 - spec.x0), d = Math.max(2, spec.z1 - spec.z0);
    const insetX = Math.min(w * 0.34, Math.max(1.25, w * 0.18));
    const insetZ = Math.min(d * 0.34, Math.max(1.25, d * 0.18));
    const cx = (spec.x0 + spec.x1) * 0.5, cz = (spec.z0 + spec.z1) * 0.5;
    const samples = [
      [cx, cz], [cx - insetX, cz - insetZ], [cx + insetX, cz - insetZ],
      [cx - insetX, cz + insetZ], [cx + insetX, cz + insetZ]
    ].map(([x, z]) => heightfield.sampleFloor(x, z, 240)).filter(Number.isFinite);
    if (samples.length < 3) continue;
    const siteY = median(samples);
    const localSlope = Math.max(...samples) - Math.min(...samples);
    if (siteY < minGround) {
      spec.__siteInvalid = 'submerged';
      invalidRoots.add(spec.root);
      submerged++;
      continue;
    }
    const delta = siteY - spec.y0;
    if (localSlope <= maxLocalSlope && Math.abs(delta) > shiftTolerance && Math.abs(delta) <= maxShift) {
      spec.root.position.y += delta;
      spec.y0 += delta;
      spec.y1 += delta;
      spec.__siteShift = delta;
      shifted++;
      for (const box of bodyBoxes || []) {
        if (box.root !== spec.root) continue;
        box.y0 += delta;
        box.y1 += delta;
      }
    }
  }
  return {
    shifted,
    submerged,
    invalidRoots: invalidRoots.size,
    validBuildings: (buildingSpecs || []).filter(spec => !spec.__siteInvalid).length
  };
}
