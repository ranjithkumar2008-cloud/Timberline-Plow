import { getLevelForRound, UPGRADE_DEFS } from './levels';
import {
  InputState,
  LevelDef,
  PlowStats,
  PriorityCurbProgress,
  RectZone,
  SimEvent,
  SimState,
  SnowCell,
  SnowmanState,
  UpgradeKey,
  UpgradeLevels,
  WeatherKind,
  WeatherState,
} from './types';

export interface WeatherProfile {
  kind: WeatherKind;
  label: string;
  density: number;
  speedMultiplier: number;
  visibility: number;
  fogDensity: number;
  fogColorHex: number;
  keyLightScale: number;
}

export const WEATHER_PROFILES: Record<WeatherKind, WeatherProfile> = {
  calm: {
    kind: 'calm',
    label: 'Clear Dusk',
    density: 0.12,
    speedMultiplier: 1.0,
    visibility: 1.0,
    fogDensity: 0.011,
    fogColorHex: 0x1b283c,
    keyLightScale: 1.0,
  },
  flurry: {
    kind: 'flurry',
    label: 'Snow Flurry',
    density: 0.48,
    speedMultiplier: 0.92,
    visibility: 0.78,
    fogDensity: 0.0185,
    fogColorHex: 0x223249,
    keyLightScale: 0.88,
  },
  squall: {
    kind: 'squall',
    label: 'Winter Squall',
    density: 0.78,
    speedMultiplier: 0.84,
    visibility: 0.56,
    fogDensity: 0.0245,
    fogColorHex: 0x2b3c54,
    keyLightScale: 0.72,
  },
  whiteout: {
    kind: 'whiteout',
    label: 'Heavy Whiteout',
    density: 1.0,
    speedMultiplier: 0.75,
    visibility: 0.36,
    fogDensity: 0.0315,
    fogColorHex: 0x384b63,
    keyLightScale: 0.55,
  },
};

export function getWeatherProfile(kind: WeatherKind): WeatherProfile {
  return WEATHER_PROFILES[kind];
}

export function pickNextWeatherKind(
  current: WeatherKind,
  round: number,
  rng: () => number = Math.random,
): WeatherKind {
  const stormBias = Math.min(0.25, Math.max(0, round - 1) * 0.05);
  const allCandidates: { kind: WeatherKind; weight: number }[] = [
    { kind: 'calm', weight: Math.max(0.15, 0.32 - stormBias * 0.5) },
    { kind: 'flurry', weight: 0.34 },
    { kind: 'squall', weight: 0.24 + stormBias * 0.5 },
    { kind: 'whiteout', weight: 0.14 + stormBias },
  ];
  const candidates = allCandidates.filter((c) => c.kind !== current);

  const total = candidates.reduce((acc, c) => acc + c.weight, 0);
  let roll = Math.max(0, Math.min(0.999999, rng())) * total;
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) return c.kind;
  }
  return candidates[candidates.length - 1].kind;
}

export function rollWeatherDuration(
  kind: WeatherKind,
  rng: () => number = Math.random,
): number {
  const t = Math.max(0, Math.min(1, rng()));
  switch (kind) {
    case 'calm':
      return 9 + t * 4;
    case 'flurry':
      return 11 + t * 5;
    case 'squall':
      return 10 + t * 5;
    case 'whiteout':
      return 8 + t * 4;
  }
}

export function makeWeatherState(
  kind: WeatherKind,
  duration: number,
  eventCount: number,
): WeatherState {
  const profile = getWeatherProfile(kind);
  return {
    kind: profile.kind,
    label: profile.label,
    density: profile.density,
    speedMultiplier: profile.speedMultiplier,
    visibility: profile.visibility,
    timeRemaining: duration,
    totalDuration: duration,
    eventCount,
  };
}

export const DEFAULT_UPGRADES: UpgradeLevels = {
  bladeWidth: 0,
  engineBoost: 0,
  heatedTires: 0,
  saltMelter: 0,
};

export const CELL_SIZE = 1.0;

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const def = UPGRADE_DEFS.find((u) => u.key === key);
  if (!def) return 9999;
  return def.baseCost + currentLevel * def.costStep;
}

export function getPlowStats(upgrades: UpgradeLevels): PlowStats {
  return {
    bladeWidth: 2.8 + upgrades.bladeWidth * 0.5,
    bladeDepth: 1.15 + upgrades.bladeWidth * 0.1,
    maxSpeed: 12.6 + upgrades.engineBoost * 1.5,
    boostSpeed: 17.5 + upgrades.engineBoost * 1.9,
    accel: 24 + upgrades.engineBoost * 3.5,
    turnRate: 2.85 + upgrades.heatedTires * 0.22,
    driftGrip: 4.8 + upgrades.heatedTires * 0.65,
    iceGrip: 1.5 + upgrades.heatedTires * 0.6,
    comboGraceTime: 3.6 + upgrades.heatedTires * 0.55,
    meltRadius: upgrades.saltMelter > 0 ? 1.1 + upgrades.saltMelter * 0.45 : 0,
    coinMultiplier: 1 + upgrades.saltMelter * 0.25,
  };
}

export function purchaseUpgrade(
  upgrades: UpgradeLevels,
  snowBucks: number,
  key: UpgradeKey,
): { upgrades: UpgradeLevels; snowBucks: number; purchased: boolean } {
  const def = UPGRADE_DEFS.find((u) => u.key === key);
  if (!def) return { upgrades, snowBucks, purchased: false };
  const current = upgrades[key];
  if (current >= def.maxLevel) return { upgrades, snowBucks, purchased: false };
  const cost = getUpgradeCost(key, current);
  if (snowBucks < cost) return { upgrades, snowBucks, purchased: false };
  return {
    upgrades: { ...upgrades, [key]: current + 1 },
    snowBucks: snowBucks - cost,
    purchased: true,
  };
}

function pointInZone(x: number, z: number, zone: RectZone): boolean {
  return Math.abs(x - zone.x) <= zone.halfW && Math.abs(z - zone.z) <= zone.halfD;
}

function pointInBuilding(x: number, z: number, level: LevelDef, margin = 0.2): boolean {
  for (const b of level.buildings) {
    if (Math.abs(x - b.x) <= b.w * 0.5 + margin && Math.abs(z - b.z) <= b.d * 0.5 + margin) {
      return true;
    }
  }
  return false;
}

export function initSnowGrid(level: LevelDef): {
  cells: SnowCell[];
  cellLookup: Map<string, number>;
  totalSnowUnits: number;
  priorityProgress: PriorityCurbProgress[];
} {
  const cells: SnowCell[] = [];
  const cellLookup = new Map<string, number>();
  const maxG = Math.floor(level.arenaHalfSize / CELL_SIZE);
  let totalSnowUnits = 0;

  const curbCounts = new Map<string, number>();
  for (const c of level.priorityCurbs) {
    curbCounts.set(c.id, 0);
  }

  for (let gx = -maxG; gx <= maxG; gx++) {
    for (let gz = -maxG; gz <= maxG; gz++) {
      const x = gx * CELL_SIZE;
      const z = gz * CELL_SIZE;

      const onRoad = level.roads.some((r) => pointInZone(x, z, r));
      if (!onRoad) continue;
      if (pointInBuilding(x, z, level, 0.25)) continue;

      const isDeep = level.deepDrifts.some((d) => pointInZone(x, z, d));
      const priorityZone = level.priorityCurbs.find((p) => pointInZone(x, z, p)) ?? null;
      const initialDepth = isDeep ? 2 : 1;
      const index = cells.length;

      cells.push({
        index,
        gx,
        gz,
        x,
        z,
        initialDepth,
        depth: initialDepth,
        isDeep,
        priorityId: priorityZone ? priorityZone.id : null,
      });

      cellLookup.set(`${gx},${gz}`, index);
      totalSnowUnits += initialDepth;

      if (priorityZone) {
        curbCounts.set(priorityZone.id, (curbCounts.get(priorityZone.id) ?? 0) + 1);
      }
    }
  }

  const priorityProgress: PriorityCurbProgress[] = level.priorityCurbs.map((c) => ({
    id: c.id,
    label: c.label,
    x: c.x,
    z: c.z,
    totalCells: curbCounts.get(c.id) ?? 0,
    clearedCells: 0,
    completed: false,
  }));

  return { cells, cellLookup, totalSnowUnits, priorityProgress };
}

export function createRoundState(params: {
  round: number;
  score: number;
  bestScore: number;
  snowBucks: number;
  blocksCleared: number;
  upgrades: UpgradeLevels;
  weatherRng?: () => number;
}): SimState {
  const level = getLevelForRound(params.round);
  const grid = initSnowGrid(level);
  const rng = params.weatherRng ?? Math.random;
  const initialWeatherDuration = Math.max(4.5, 6.2 - Math.max(0, params.round - 1) * 0.35 + rng() * 2.5);

  const snowmen: SnowmanState[] = level.props
    .filter((p) => p.type === 'snowman')
    .map((p, idx) => ({
      id: idx,
      x: p.x,
      z: p.z,
      wobble: 0,
      hitCooldown: 0,
    }));

  return {
    round: params.round,
    level,
    cellSize: CELL_SIZE,
    cells: grid.cells,
    cellLookup: grid.cellLookup,
    totalSnowUnits: grid.totalSnowUnits,
    clearedSnowUnits: 0,
    clearedPct: 0,
    targetPct: level.targetPct,
    timeRemaining: level.timeLimit,
    timeElapsed: 0,
    score: params.score,
    bestScore: params.bestScore,
    snowBucks: params.snowBucks,
    roundBucksEarned: 0,
    multiplier: 1,
    comboCharge: 0,
    comboTimer: 0,
    peakCombo: 1,
    driftStreak: 0,
    plow: {
      x: level.spawn.x,
      z: level.spawn.z,
      vx: 0,
      vz: 0,
      heading: level.spawn.heading,
      angularVel: 0,
      steerAngle: 0,
      boostEnergy: 100,
      isBoosting: false,
      isDrifting: false,
      onIce: false,
      inDeepSnow: false,
      wheelSpin: 0,
      bladeBounce: 0,
      bodyRoll: 0,
      bodyPitch: 0,
    },
    priorityProgress: grid.priorityProgress,
    snowmen,
    outcome: 'none',
    blocksCleared: params.blocksCleared,
    lastClearedCells: [],
    weather: makeWeatherState('calm', initialWeatherDuration, 0),
  };
}

function resolveCircleAABB(
  px: number,
  pz: number,
  radius: number,
  bx: number,
  bz: number,
  halfW: number,
  halfD: number,
): { nx: number; nz: number; pen: number } | null {
  const closestX = Math.max(bx - halfW, Math.min(px, bx + halfW));
  const closestZ = Math.max(bz - halfD, Math.min(pz, bz + halfD));
  const dx = px - closestX;
  const dz = pz - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) return null;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    return { nx: dx / dist, nz: dz / dist, pen: radius - dist };
  }
  // Center inside AABB: push out along shallowest axis
  const overlapX = halfW + radius - Math.abs(px - bx);
  const overlapZ = halfD + radius - Math.abs(pz - bz);
  if (overlapX < overlapZ) {
    return { nx: px >= bx ? 1 : -1, nz: 0, pen: overlapX };
  }
  return { nx: 0, nz: pz >= bz ? 1 : -1, pen: overlapZ };
}

export function stepSimulation(
  state: SimState,
  input: InputState,
  upgrades: UpgradeLevels,
  rawDt: number,
  weatherRng: () => number = Math.random,
): SimEvent[] {
  const events: SimEvent[] = [];
  state.lastClearedCells.length = 0;

  if (state.outcome !== 'none') return events;

  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return events;

  const stats = getPlowStats(upgrades);
  const plow = state.plow;

  state.timeElapsed += dt;
  state.timeRemaining = Math.max(0, state.timeRemaining - dt);

  // Random Weather Event transitions
  state.weather.timeRemaining -= dt;
  if (state.weather.timeRemaining <= 0 && state.timeRemaining > 0) {
    const nextKind = pickNextWeatherKind(state.weather.kind, state.round, weatherRng);
    const nextDuration = rollWeatherDuration(nextKind, weatherRng);
    state.weather = makeWeatherState(nextKind, nextDuration, state.weather.eventCount + 1);
    const label =
      nextKind === 'calm'
        ? 'Clear Dusk · Visibility Restored'
        : `${state.weather.label} · ${Math.round(state.weather.speedMultiplier * 100)}% Spd`;
    events.push({
      type: 'weather_change',
      x: plow.x,
      z: plow.z,
      intensity: state.weather.density,
      label,
    });
  }

  // Check if truck is currently on ice or in deep snow
  plow.onIce = state.level.icePatches.some(
    (p) => Math.abs(plow.x - p.x) <= p.halfW && Math.abs(plow.z - p.z) <= p.halfD,
  );
  const centerGx = Math.round(plow.x / state.cellSize);
  const centerGz = Math.round(plow.z / state.cellSize);
  const centerIdx = state.cellLookup.get(`${centerGx},${centerGz}`);
  plow.inDeepSnow = centerIdx !== undefined && state.cells[centerIdx].depth > 1.0;

  // Boost logic
  const wantsBoost = input.boost && Math.abs(input.throttle) > 0.05;
  if (wantsBoost && plow.boostEnergy > 8) {
    if (!plow.isBoosting && input.boostJustPressed) {
      events.push({ type: 'boost_start', x: plow.x, z: plow.z, intensity: 1 });
    }
    plow.isBoosting = true;
    plow.boostEnergy = Math.max(0, plow.boostEnergy - 32 * dt);
  } else {
    plow.isBoosting = false;
    plow.boostEnergy = Math.min(100, plow.boostEnergy + 18 * dt);
  }

  // Steering & Heading
  // Forward vector: (sin(heading), cos(heading))
  const fwdX = Math.sin(plow.heading);
  const fwdZ = Math.cos(plow.heading);
  const rightX = Math.cos(plow.heading);
  const rightZ = -Math.sin(plow.heading);

  const vForward = plow.vx * fwdX + plow.vz * fwdZ;
  const vLateral = plow.vx * rightX + plow.vz * rightZ;

  // Steering responsiveness scales with speed (reverse flips steering naturally)
  const speedNorm = Math.min(1, Math.abs(vForward) / 3.5);
  const reverseSign = vForward < -0.5 ? -1 : 1;
  const targetSteer = input.steer * (0.45 + 0.55 * speedNorm) * reverseSign;
  plow.steerAngle += (targetSteer - plow.steerAngle) * Math.min(1, 14 * dt);

  // Boost + turn gives snappier drift rotation
  const driftTurnBonus = plow.isBoosting ? 1.25 : 1.0;
  const targetAngVel = input.steer * stats.turnRate * (0.35 + 0.65 * speedNorm) * reverseSign * driftTurnBonus;
  plow.angularVel += (targetAngVel - plow.angularVel) * Math.min(1, 12 * dt);
  plow.heading += plow.angularVel * dt;

  // Recompute basis after heading update
  const nFwdX = Math.sin(plow.heading);
  const nFwdZ = Math.cos(plow.heading);
  const nRightX = Math.cos(plow.heading);
  const nRightZ = -Math.sin(plow.heading);

  let nextFwd = plow.vx * nFwdX + plow.vz * nFwdZ;
  let nextLat = plow.vx * nRightX + plow.vz * nRightZ;

  // Forward acceleration / braking (affected by deep snow & active weather density)
  const deepDrag = plow.inDeepSnow && !plow.isBoosting ? 0.74 : 1.0;
  const weatherDrag = plow.isBoosting
    ? 1 - (1 - state.weather.speedMultiplier) * 0.45
    : state.weather.speedMultiplier;
  const topSpeed = (plow.isBoosting ? stats.boostSpeed : stats.maxSpeed) * deepDrag * weatherDrag;
  const accelPower = (plow.isBoosting ? stats.accel * 1.5 : stats.accel) * deepDrag * weatherDrag;

  if (Math.abs(input.throttle) > 0.05) {
    const targetSpeed = input.throttle > 0 ? topSpeed * input.throttle : -topSpeed * 0.52;
    const rate = input.throttle * nextFwd < 0 ? accelPower * 1.9 : accelPower;
    if (nextFwd < targetSpeed) {
      nextFwd = Math.min(targetSpeed, nextFwd + rate * dt);
    } else if (nextFwd > targetSpeed) {
      nextFwd = Math.max(targetSpeed, nextFwd - rate * dt);
    }
  } else {
    // Rolling resistance
    const coastDamp = Math.exp(-3.4 * dt);
    nextFwd *= coastDamp;
    if (Math.abs(nextFwd) < 0.05) nextFwd = 0;
  }

  // Lateral grip vs Drift slip (storms make roads slightly slicker)
  const weatherGripScale = 1 - Math.max(0, state.weather.density - 0.12) * 0.14;
  const gripBase = (plow.onIce ? stats.iceGrip : stats.driftGrip) * weatherGripScale;
  const activeGrip = plow.isBoosting ? gripBase * 0.68 : gripBase;
  nextLat *= Math.exp(-activeGrip * dt);

  plow.vx = nFwdX * nextFwd + nRightX * nextLat;
  plow.vz = nFwdZ * nextFwd + nRightZ * nextLat;

  // Integrate position
  plow.x += plow.vx * dt;
  plow.z += plow.vz * dt;

  // Determine drifting state
  const speed = Math.hypot(plow.vx, plow.vz);
  plow.isDrifting = Math.abs(nextLat) > 1.85 && speed > 4.2;

  // Visual kinematics
  plow.wheelSpin += nextFwd * dt * 2.2;
  const targetRoll = -input.steer * Math.min(1, speed / 12) * 0.14 - Math.max(-1, Math.min(1, nextLat / 8)) * 0.1;
  plow.bodyRoll += (targetRoll - plow.bodyRoll) * Math.min(1, 10 * dt);
  const targetPitch = (plow.isBoosting ? -0.06 : 0) + (input.throttle < 0 ? 0.04 : 0);
  plow.bodyPitch += (targetPitch - plow.bodyPitch) * Math.min(1, 10 * dt);
  plow.bladeBounce *= Math.exp(-10 * dt);

  // Arena perimeter boundary collision
  const limit = state.level.arenaHalfSize - 1.25;
  let maxImpact = 0;
  if (plow.x < -limit) {
    maxImpact = Math.max(maxImpact, Math.abs(plow.vx));
    plow.x = -limit;
    plow.vx = Math.max(0, plow.vx) * 0.3;
  } else if (plow.x > limit) {
    maxImpact = Math.max(maxImpact, Math.abs(plow.vx));
    plow.x = limit;
    plow.vx = Math.min(0, plow.vx) * 0.3;
  }
  if (plow.z < -limit) {
    maxImpact = Math.max(maxImpact, Math.abs(plow.vz));
    plow.z = -limit;
    plow.vz = Math.max(0, plow.vz) * 0.3;
  } else if (plow.z > limit) {
    maxImpact = Math.max(maxImpact, Math.abs(plow.vz));
    plow.z = limit;
    plow.vz = Math.min(0, plow.vz) * 0.3;
  }

  // Building collisions
  const truckRadius = 1.15;
  for (const b of state.level.buildings) {
    const hit = resolveCircleAABB(plow.x, plow.z, truckRadius, b.x, b.z, b.w * 0.5, b.d * 0.5);
    if (hit) {
      plow.x += hit.nx * hit.pen;
      plow.z += hit.nz * hit.pen;
      const vn = plow.vx * hit.nx + plow.vz * hit.nz;
      if (vn < 0) {
        maxImpact = Math.max(maxImpact, -vn);
        plow.vx -= (1.15 * vn) * hit.nx;
        plow.vz -= (1.15 * vn) * hit.nz;
      }
    }
  }

  if (maxImpact > 3.0) {
    events.push({
      type: 'bump_wall',
      x: plow.x,
      z: plow.z,
      intensity: Math.min(1, maxImpact / 12),
    });
    if (maxImpact > 7.5 && state.multiplier > 1) {
      state.multiplier = Math.max(1, state.multiplier - 1);
      state.comboCharge = Math.max(0, state.multiplier - 1);
    }
  }

  // Snowman bumps (playful wobble + bonus snow burst)
  for (const sm of state.snowmen) {
    sm.hitCooldown = Math.max(0, sm.hitCooldown - dt);
    sm.wobble *= Math.exp(-5 * dt);
    const dx = plow.x - sm.x;
    const dz = plow.z - sm.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.55 && sm.hitCooldown <= 0) {
      sm.hitCooldown = 0.8;
      sm.wobble = 1.0;
      state.score += 75 * state.multiplier;
      events.push({ type: 'bump_snowman', x: sm.x, z: sm.z, intensity: 0.9 });
    }
  }

  // Sweep snow cells at blade position + optional melt aura
  const bladeCenterX = plow.x + nFwdX * 1.55;
  const bladeCenterZ = plow.z + nFwdZ * 1.55;
  const halfBladeW = stats.bladeWidth * 0.5;
  const halfBladeD = stats.bladeDepth * 0.5;
  const sweepRadius = Math.max(halfBladeW + 0.6, stats.meltRadius) + 0.6;
  const minGx = Math.floor((bladeCenterX - sweepRadius) / state.cellSize);
  const maxGx = Math.ceil((bladeCenterX + sweepRadius) / state.cellSize);
  const minGz = Math.floor((bladeCenterZ - sweepRadius) / state.cellSize);
  const maxGz = Math.ceil((bladeCenterZ + sweepRadius) / state.cellSize);

  let newlyCleared = 0;
  let deepCleared = 0;

  for (let gx = minGx; gx <= maxGx; gx++) {
    for (let gz = minGz; gz <= maxGz; gz++) {
      const idx = state.cellLookup.get(`${gx},${gz}`);
      if (idx === undefined) continue;
      const cell = state.cells[idx];
      if (cell.depth <= 0) continue;

      // Transform cell center into blade-local coordinates
      const relX = cell.x - bladeCenterX;
      const relZ = cell.z - bladeCenterZ;
      const localRight = relX * nRightX + relZ * nRightZ;
      const localFwd = relX * nFwdX + relZ * nFwdZ;

      const inBlade =
        Math.abs(localRight) <= halfBladeW + 0.35 &&
        Math.abs(localFwd) <= halfBladeD + 0.45;

      let inMelter = false;
      if (!inBlade && stats.meltRadius > 0) {
        const dTruck = Math.hypot(cell.x - plow.x, cell.z - plow.z);
        inMelter = dTruck <= stats.meltRadius;
      }

      if (inBlade || inMelter) {
        const clearedAmount = cell.depth;
        cell.depth = 0;
        state.clearedSnowUnits += clearedAmount;
        state.lastClearedCells.push(idx);
        newlyCleared += 1;
        if (cell.isDeep) {
          deepCleared += 1;
          plow.bladeBounce = Math.min(0.22, plow.bladeBounce + 0.1);
        }

        if (cell.priorityId) {
          const curb = state.priorityProgress.find((p) => p.id === cell.priorityId);
          if (curb && !curb.completed) {
            curb.clearedCells += 1;
            if (curb.clearedCells >= curb.totalCells && curb.totalCells > 0) {
              curb.completed = true;
              const curbBonus = 500 * state.multiplier;
              const bucksBonus = Math.round(35 * stats.coinMultiplier);
              state.score += curbBonus;
              state.snowBucks += bucksBonus;
              state.roundBucksEarned += bucksBonus;
              state.timeRemaining += 4;
              events.push({
                type: 'curb_complete',
                x: curb.x,
                z: curb.z,
                intensity: 1,
                label: `${curb.label} +4s`,
              });
            }
          }
        }
      }
    }
  }

  // Combo & Scoring updates
  if (newlyCleared > 0) {
    const driftFactor = plow.isDrifting ? 2.4 : 1.0;
    const prevMult = state.multiplier;
    state.comboCharge = Math.min(4.0, state.comboCharge + newlyCleared * 0.048 * driftFactor);
    state.multiplier = Math.min(5, 1 + Math.floor(state.comboCharge));
    state.comboTimer = stats.comboGraceTime;
    state.peakCombo = Math.max(state.peakCombo, state.multiplier);
    if (plow.isDrifting) {
      state.driftStreak += newlyCleared;
    }

    const basePts = (newlyCleared * 15 + deepCleared * 25) * state.multiplier;
    const driftPts = plow.isDrifting ? Math.round(basePts * 0.35) : 0;
    state.score += basePts + driftPts;

    const bucks = Math.max(
      1,
      Math.round((newlyCleared * 1.4 + deepCleared * 2.5) * (1 + (state.multiplier - 1) * 0.25) * stats.coinMultiplier),
    );
    state.snowBucks += bucks;
    state.roundBucksEarned += bucks;

    events.push({
      type: deepCleared > 0 ? 'deep_drift' : 'snow_cleared',
      x: bladeCenterX,
      z: bladeCenterZ,
      intensity: Math.min(1, newlyCleared / 4),
    });

    if (state.multiplier > prevMult) {
      events.push({
        type: 'combo_up',
        x: plow.x,
        z: plow.z,
        intensity: state.multiplier / 5,
        label: `${state.multiplier}x ${plow.isDrifting ? 'Clean Drift' : 'Combo'}`,
      });
    }
  } else if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) {
      state.multiplier = 1;
      state.comboCharge = 0;
      state.driftStreak = 0;
    }
  }

  state.clearedPct =
    state.totalSnowUnits > 0
      ? Math.min(100, (state.clearedSnowUnits / state.totalSnowUnits) * 100)
      : 100;

  state.bestScore = Math.max(state.bestScore, state.score);

  // Win / Loss evaluation
  if (state.clearedPct >= state.targetPct) {
    const timeBonus = Math.round(state.timeRemaining * 25);
    const bucksTimeBonus = Math.round(state.timeRemaining * 1.5 * stats.coinMultiplier);
    state.score += timeBonus;
    state.bestScore = Math.max(state.bestScore, state.score);
    state.snowBucks += bucksTimeBonus + 40;
    state.roundBucksEarned += bucksTimeBonus + 40;
    state.blocksCleared += 1;
    state.outcome = 'victory';
  } else if (state.timeRemaining <= 0) {
    state.outcome = 'defeat';
  }

  return events;
}

export interface SnowIntensityParams {
  intensity: number; // 0..1.45 normalized intensity
  fallSpeed: number;
  windSpeed: number;
  flakeSize: number;
  flakeOpacity: number;
  activeFlakeRatio: number; // 0.35..1.0 proportion of snowflake pool drawn
  sprayBurstScale: number;
  roosterTailPerSec: number;
  streakMotesPerSec: number;
}

export function computeSnowIntensityParams(params: {
  multiplier: number;
  isDrifting: boolean;
  isBoosting: boolean;
  speed: number;
  weatherDensity?: number;
}): SnowIntensityParams {
  const comboNorm = Math.max(0, Math.min(1, (params.multiplier - 1) / 4));
  const speedNorm = Math.max(0, Math.min(1, params.speed / 16));
  const driftBonus = params.isDrifting ? 0.35 : 0;
  const boostBonus = params.isBoosting ? 0.22 : 0;
  const weatherNorm = Math.max(0, Math.min(1, params.weatherDensity ?? 0.12));

  const intensity = Math.min(
    1.45,
    comboNorm * 0.55 + speedNorm * 0.22 + driftBonus + boostBonus + weatherNorm * 0.52,
  );

  return {
    intensity,
    fallSpeed: 2.2 + intensity * 3.8 + weatherNorm * 2.4,
    windSpeed: 0.6 + intensity * 5.6 + weatherNorm * 4.5,
    flakeSize: 0.2 + intensity * 0.13 + weatherNorm * 0.08,
    flakeOpacity: Math.min(0.98, 0.68 + intensity * 0.18 + weatherNorm * 0.12),
    activeFlakeRatio: Math.min(1.0, 0.36 + weatherNorm * 0.54 + comboNorm * 0.1),
    sprayBurstScale: 1 + comboNorm * 0.85 + (params.isDrifting ? 0.45 : 0) + (params.isBoosting ? 0.25 : 0),
    roosterTailPerSec: params.isDrifting
      ? 26 + intensity * 34
      : params.isBoosting && speedNorm > 0.35
        ? 14 + intensity * 18
        : 0,
    streakMotesPerSec:
      params.multiplier >= 2 || params.isBoosting || weatherNorm >= 0.7
        ? 8 + intensity * 24 + weatherNorm * 10
        : 0,
  };
}


