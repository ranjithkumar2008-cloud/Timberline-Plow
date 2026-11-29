import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from './levels';
import {
  computeSnowIntensityParams,
  createRoundState,
  DEFAULT_UPGRADES,
  getPlowStats,
  getUpgradeCost,
  makeWeatherState,
  pickNextWeatherKind,
  purchaseUpgrade,
  stepSimulation,
} from './simulation';
import { sanitizeCareerSave } from './storage';
import { InputState } from './types';

const IDLE_INPUT: InputState = {
  throttle: 0,
  steer: 0,
  boost: false,
  boostJustPressed: false,
};

test('spawn starts on open road with clear snow ahead and survives idle ticks', () => {
  const state = createRoundState({
    round: 1,
    score: 0,
    bestScore: 0,
    snowBucks: 0,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });

  assert.ok(state.cells.length > 200, 'Should generate substantial road snow cells');
  assert.equal(state.outcome, 'none');

  for (let i = 0; i < 30; i++) {
    stepSimulation(state, IDLE_INPUT, DEFAULT_UPGRADES, 1 / 60);
  }
  assert.equal(state.outcome, 'none');
  assert.equal(Math.round(state.plow.x), Math.round(state.level.spawn.x));
});

test('driving forward clears snow cells, increases score, snowBucks, and clearedPct', () => {
  const state = createRoundState({
    round: 1,
    score: 0,
    bestScore: 0,
    snowBucks: 0,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });

  const driveInput: InputState = {
    throttle: 1,
    steer: 0,
    boost: false,
    boostJustPressed: false,
  };

  for (let i = 0; i < 90; i++) {
    stepSimulation(state, driveInput, DEFAULT_UPGRADES, 1 / 30);
  }

  assert.ok(state.clearedSnowUnits > 10, `Expected cleared snow > 10, got ${state.clearedSnowUnits}`);
  assert.ok(state.clearedPct > 1, `Expected clearedPct > 1%, got ${state.clearedPct}`);
  assert.ok(state.score > 0, 'Score should increase when clearing snow');
  assert.ok(state.snowBucks > 0, 'Snow Bucks should be awarded when clearing snow');
});

test('drifting while clearing snow escalates combo multiplier cleanly', () => {
  const state = createRoundState({
    round: 1,
    score: 0,
    bestScore: 0,
    snowBucks: 0,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });

  // Accelerate up Central Ave then initiate boost-steer drift across Maple St
  for (let i = 0; i < 35; i++) {
    stepSimulation(
      state,
      { throttle: 1, steer: 0, boost: true, boostJustPressed: i === 0 },
      DEFAULT_UPGRADES,
      1 / 30,
    );
  }
  for (let i = 0; i < 45; i++) {
    stepSimulation(
      state,
      { throttle: 1, steer: 1, boost: true, boostJustPressed: false },
      DEFAULT_UPGRADES,
      1 / 30,
    );
  }

  assert.ok(state.peakCombo >= 2, `Expected peakCombo >= 2 from drift clearing, got ${state.peakCombo}`);
});

test('priority curb completion grants +4s time bonus and completes curb tracker', () => {
  const state = createRoundState({
    round: 1,
    score: 0,
    bestScore: 0,
    snowBucks: 0,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });

  const curb = state.priorityProgress[0];
  assert.ok(curb && curb.totalCells > 0);

  // Position truck directly behind the first priority curb and drive through it
  state.plow.x = curb.x - 2.5;
  state.plow.z = curb.z;
  state.plow.heading = Math.PI / 2; // facing +X
  state.timeRemaining = 40;

  let curbCompleted = false;
  for (let i = 0; i < 60; i++) {
    const events = stepSimulation(
      state,
      { throttle: 1, steer: 0, boost: false, boostJustPressed: false },
      DEFAULT_UPGRADES,
      1 / 30,
    );
    if (events.some((e) => e.type === 'curb_complete')) {
      curbCompleted = true;
    }
  }

  assert.equal(curbCompleted, true);
  assert.equal(curb.completed, true);
  assert.ok(state.timeRemaining > 40, 'Time remaining should increase from +4s curb bonus');
});

test('victory triggers when clearedPct meets targetPct and defeat triggers at 0s', () => {
  const winState = createRoundState({
    round: 1,
    score: 100,
    bestScore: 100,
    snowBucks: 20,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });

  // Manually clear cells just shy of targetPct, then clear remaining needed cells
  const neededUnits = Math.ceil((winState.targetPct / 100) * winState.totalSnowUnits);
  let cleared = 0;
  for (const cell of winState.cells) {
    if (cleared >= neededUnits) break;
    cleared += cell.depth;
    cell.depth = 0;
  }
  winState.clearedSnowUnits = cleared;

  stepSimulation(winState, IDLE_INPUT, DEFAULT_UPGRADES, 1 / 60);
  assert.equal(winState.outcome, 'victory');
  assert.equal(winState.blocksCleared, 1);
  assert.ok(winState.snowBucks > 20);

  const loseState = createRoundState({
    round: 1,
    score: 0,
    bestScore: 0,
    snowBucks: 0,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });
  loseState.timeRemaining = 0.01;
  stepSimulation(loseState, IDLE_INPUT, DEFAULT_UPGRADES, 0.05);
  assert.equal(loseState.outcome, 'defeat');
});

test('purchaseUpgrade validates funds, caps maxLevel, and scales plow stats', () => {
  const baseStats = getPlowStats(DEFAULT_UPGRADES);
  const cost = getUpgradeCost('bladeWidth', 0);

  const failed = purchaseUpgrade(DEFAULT_UPGRADES, cost - 1, 'bladeWidth');
  assert.equal(failed.purchased, false);
  assert.equal(failed.upgrades.bladeWidth, 0);

  const bought = purchaseUpgrade(DEFAULT_UPGRADES, cost + 25, 'bladeWidth');
  assert.equal(bought.purchased, true);
  assert.equal(bought.upgrades.bladeWidth, 1);
  assert.equal(bought.snowBucks, 25);

  const upgradedStats = getPlowStats(bought.upgrades);
  assert.ok(upgradedStats.bladeWidth > baseStats.bladeWidth);
});

test('computeSnowIntensityParams scales snowfall, wind, spray, and drift plumes with combo and drift', () => {
  const idle = computeSnowIntensityParams({
    multiplier: 1,
    isDrifting: false,
    isBoosting: false,
    speed: 0,
  });
  const cruising = computeSnowIntensityParams({
    multiplier: 2,
    isDrifting: false,
    isBoosting: false,
    speed: 10,
  });
  const driftingCombo = computeSnowIntensityParams({
    multiplier: 5,
    isDrifting: true,
    isBoosting: true,
    speed: 16,
  });

  assert.equal(idle.roosterTailPerSec, 0);
  assert.equal(idle.streakMotesPerSec, 0);
  assert.ok(cruising.intensity > idle.intensity);
  assert.ok(cruising.windSpeed > idle.windSpeed);
  assert.ok(cruising.streakMotesPerSec > 0);
  assert.ok(driftingCombo.intensity > cruising.intensity);
  assert.ok(driftingCombo.fallSpeed > cruising.fallSpeed);
  assert.ok(driftingCombo.sprayBurstScale > cruising.sprayBurstScale);
  assert.ok(driftingCombo.roosterTailPerSec > 40);
  assert.ok(driftingCombo.flakeSize > idle.flakeSize);
});

test('all 5 campaign districts generate valid snow grids, safe spawns, and priority curbs', () => {
  assert.equal(LEVELS.length, 5);
  for (let round = 1; round <= LEVELS.length; round++) {
    const state = createRoundState({
      round,
      score: 0,
      bestScore: 0,
      snowBucks: 0,
      blocksCleared: 0,
      upgrades: { ...DEFAULT_UPGRADES },
    });

    assert.ok(
      state.cells.length > 250,
      `District ${round} (${state.level.name}) should generate > 250 snow cells, got ${state.cells.length}`,
    );
    assert.ok(
      state.priorityProgress.length >= 2,
      `District ${round} should have at least 2 priority curbs`,
    );
    for (const curb of state.priorityProgress) {
      assert.ok(curb.totalCells > 0, `Curb ${curb.id} in district ${round} must cover road snow cells`);
    }

    for (let i = 0; i < 30; i++) {
      stepSimulation(state, IDLE_INPUT, DEFAULT_UPGRADES, 1 / 60);
    }
    assert.equal(state.outcome, 'none');
    assert.equal(Math.round(state.plow.x), Math.round(state.level.spawn.x));
    assert.equal(Math.round(state.plow.z), Math.round(state.level.spawn.z));
  }
});

test('sanitizeCareerSave clamps out-of-range values and restores defaults', () => {
  const clean = sanitizeCareerSave({
    bestScore: -50,
    highestDistrict: 99,
    snowBucks: -12,
    blocksCleared: -3,
    upgrades: {
      bladeWidth: 99,
      engineBoost: -2,
      heatedTires: 3,
      saltMelter: Number.NaN,
    },
  });

  assert.equal(clean.bestScore, 0);
  assert.equal(clean.highestDistrict, 50);
  assert.equal(clean.snowBucks, 0);
  assert.equal(clean.blocksCleared, 0);
  assert.equal(clean.upgrades.bladeWidth, 4);
  assert.equal(clean.upgrades.engineBoost, 0);
  assert.equal(clean.upgrades.heatedTires, 3);
  assert.equal(clean.upgrades.saltMelter, 0);

  const empty = sanitizeCareerSave(undefined);
  assert.equal(empty.highestDistrict, 1);
  assert.equal(empty.bestScore, 0);
});

test('random weather events transition cleanly and reduce speed and visibility in storms', () => {
  const nextFromCalm = pickNextWeatherKind('calm', 1, () => 0.95);
  assert.notEqual(nextFromCalm, 'calm');

  const calmState = createRoundState({
    round: 1,
    score: 0,
    bestScore: 0,
    snowBucks: 0,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });
  calmState.weather = makeWeatherState('calm', 60, 0);

  const stormState = createRoundState({
    round: 1,
    score: 0,
    bestScore: 0,
    snowBucks: 0,
    blocksCleared: 0,
    upgrades: { ...DEFAULT_UPGRADES },
  });
  stormState.weather = makeWeatherState('whiteout', 60, 1);

  assert.ok(stormState.weather.visibility < calmState.weather.visibility);
  assert.ok(stormState.weather.speedMultiplier < calmState.weather.speedMultiplier);

  const drive: InputState = { throttle: 1, steer: 0, boost: false, boostJustPressed: false };
  for (let i = 0; i < 45; i++) {
    stepSimulation(calmState, drive, DEFAULT_UPGRADES, 1 / 30);
    stepSimulation(stormState, drive, DEFAULT_UPGRADES, 1 / 30);
  }

  const calmSpeed = Math.hypot(calmState.plow.vx, calmState.plow.vz);
  const stormSpeed = Math.hypot(stormState.plow.vx, stormState.plow.vz);
  assert.ok(
    stormSpeed < calmSpeed * 0.85,
    `Whiteout top speed (${stormSpeed.toFixed(2)}) should be substantially slower than calm (${calmSpeed.toFixed(2)})`,
  );

  // Trigger a weather transition when timer expires
  calmState.weather.timeRemaining = 0.01;
  const events = stepSimulation(calmState, IDLE_INPUT, DEFAULT_UPGRADES, 0.03, () => 0.8);
  assert.ok(events.some((e) => e.type === 'weather_change'));
  assert.notEqual(calmState.weather.kind, 'calm');
  assert.equal(calmState.weather.eventCount, 1);

  const calmParticles = computeSnowIntensityParams({
    multiplier: 1,
    isDrifting: false,
    isBoosting: false,
    speed: 8,
    weatherDensity: 0.12,
  });
  const whiteoutParticles = computeSnowIntensityParams({
    multiplier: 1,
    isDrifting: false,
    isBoosting: false,
    speed: 8,
    weatherDensity: 1.0,
  });
  assert.ok(whiteoutParticles.activeFlakeRatio > calmParticles.activeFlakeRatio);
  assert.ok(whiteoutParticles.windSpeed > calmParticles.windSpeed);
  assert.ok(whiteoutParticles.fallSpeed > calmParticles.fallSpeed);
});



