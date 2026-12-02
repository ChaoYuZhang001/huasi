import {isRoofedHall} from './openworld-architecture.js';

// Reconcile authored building groups with the final terrain/pad surface.
// The whitebox is assembled from independent GLB groups, so a later terrain
// edit can leave a hall below the ground or inside a river even when its box
// dimensions are valid.  Stable flat sites are moved as one group; steep
// sites keep their authored terraces and retaining walls.
export function repairBuildingSites(buildingSpecs, bodyBoxes, heightfield, {
  waterY = -3.5,
  minGround = waterY + 0.45,
  townMinGround = waterY + 1.2,
  maxShift = 8.0,
  shiftTolerance = 1.25,
  maxLocalSlope = 1.8,
  retainingThreshold = 0.35
} = {}) {
  const invalidRoots = new Set();
  let shifted = 0;
  let submerged = 0;
  let retainingWalls = 0;
  let steppedSites = 0;
  let townSitesRaised = 0;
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
    const corners = [
      [cx - insetX, cz - insetZ], [cx + insetX, cz - insetZ],
      [cx - insetX, cz + insetZ], [cx + insetX, cz + insetZ]
    ];
    const samples = [[cx, cz], ...corners]
      .map(([x, z]) => heightfield.sampleFloor(x, z, 240)).filter(Number.isFinite);
    if (samples.length < 3) continue;
    const siteY = median(samples);
    const localSlope = Math.max(...samples) - Math.min(...samples);
    const isTown = /town-campus|三四镇/.test(spec.path || '');
    const requiredGround = isTown ? townMinGround : minGround;
    if (siteY < requiredGround) {
      spec.__siteInvalid = 'submerged';
      invalidRoots.add(spec.root);
      submerged++;
      continue;
    }
    if (isTown && siteY >= townMinGround) townSitesRaised++;

    // A four-corner audit catches the diagonal edge of a mountain terrace,
    // which a centre-only sample can miss.  Existing architecture generation
    // supplies the actual stone podium.  These annotations tell it how deep
    // the bedrock wall and approach stair should be for this repaired site.
    const cornerFloors = corners
      .map(([x, z]) => heightfield.sampleFloor(x, z, 240))
      .filter(Number.isFinite);
    const cornerMin = cornerFloors.length ? Math.min(...cornerFloors) : siteY;
    const cornerMax = cornerFloors.length ? Math.max(...cornerFloors) : siteY;
    const cornerDelta = cornerMax - cornerMin;
    const sideFloors = cornerFloors.length >= 4 ? {
      north: (cornerFloors[0] + cornerFloors[1]) * 0.5,
      south: (cornerFloors[2] + cornerFloors[3]) * 0.5,
      west: (cornerFloors[0] + cornerFloors[2]) * 0.5,
      east: (cornerFloors[1] + cornerFloors[3]) * 0.5
    } : {north: siteY, south: siteY, west: siteY, east: siteY};
    const stairSide = Object.entries(sideFloors).sort((a, b) => a[1] - b[1])[0][0];
    if (cornerDelta > retainingThreshold) {
      const wallHeight = Math.max(1.2, cornerDelta + 0.55);
      const steps = Math.max(1, Math.ceil(cornerDelta / 0.18));
      spec.__siteRepair = {
        retainingWall: true,
        retainingWallHeight: wallHeight,
        bedrockDepth: Math.max(2.4, wallHeight + 1.2, siteY - cornerMin + 1.2),
        foundationY: cornerMin,
        localSlope,
        stairSteps: steps,
        stairSide,
        cornerMin,
        cornerMax,
        cornerDelta
      };
      retainingWalls++;
      steppedSites++;
    } else {
      spec.__siteRepair = {
        retainingWall: false,
        retainingWallHeight: 1.2,
        bedrockDepth: Math.max(2.4, siteY - cornerMin + 1.2),
        foundationY: cornerMin,
        localSlope,
        stairSteps: 1,
        stairSide,
        cornerMin,
        cornerMax,
        cornerDelta
      };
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
    retainingWalls,
    steppedSites,
    townSitesRaised,
    invalidRoots: invalidRoots.size,
    validBuildings: (buildingSpecs || []).filter(spec => !spec.__siteInvalid).length
  };
}
