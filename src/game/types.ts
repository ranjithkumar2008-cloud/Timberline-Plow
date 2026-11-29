export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type GameOutcome = 'none' | 'victory' | 'defeat';
export type WeatherKind = 'calm' | 'flurry' | 'squall' | 'whiteout';

export interface WeatherState {
  kind: WeatherKind;
  label: string;
  density: number; // 0..1 snow density severity
  speedMultiplier: number; // e.g. 1.0 down to 0.76
  visibility: number; // 1.0 down to 0.38
  timeRemaining: number; // seconds until next random weather roll
  totalDuration: number;
  eventCount: number;
}

export type UpgradeKey = 'bladeWidth' | 'engineBoost' | 'heatedTires' | 'saltMelter';

export type UpgradeLevels = Record<UpgradeKey, number>;

export interface UpgradeDefinition {
  key: UpgradeKey;
  name: string;
  effectLabel: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
}

export interface PlowStats {
  bladeWidth: number;
  bladeDepth: number;
  maxSpeed: number;
  boostSpeed: number;
  accel: number;
  turnRate: number;
  driftGrip: number;
  iceGrip: number;
  comboGraceTime: number;
  meltRadius: number;
  coinMultiplier: number;
}

export interface RectZone {
  id: string;
  label: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  style: 'cottage' | 'bakery' | 'brick' | 'cabin';
  roofColor: number;
  wallColor: number;
  rotationY?: number;
}

export interface PropDef {
  type: 'lamp' | 'pine' | 'snowman' | 'bench' | 'hydrant';
  x: number;
  z: number;
  rotationY?: number;
  scale?: number;
}

export interface IcePatchDef {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface LevelDef {
  id: string;
  name: string;
  subtitle: string;
  arenaHalfSize: number;
  timeLimit: number;
  targetPct: number;
  spawn: {
    x: number;
    z: number;
    heading: number;
  };
  roads: RectZone[];
  deepDrifts: RectZone[];
  icePatches: IcePatchDef[];
  priorityCurbs: RectZone[];
  buildings: BuildingDef[];
  props: PropDef[];
}

export interface SnowCell {
  index: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  initialDepth: number; // 1 = normal snow, 2 = deep drift
  depth: number; // 0 = cleared, >0 = remaining
  isDeep: boolean;
  priorityId: string | null;
}

export interface SnowmanState {
  id: number;
  x: number;
  z: number;
  wobble: number;
  hitCooldown: number;
}

export interface PlowState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number; // radians, 0 = +Z, PI/2 = +X
  angularVel: number;
  steerAngle: number;
  boostEnergy: number; // 0..100
  isBoosting: boolean;
  isDrifting: boolean;
  onIce: boolean;
  inDeepSnow: boolean;
  wheelSpin: number;
  bladeBounce: number;
  bodyRoll: number;
  bodyPitch: number;
}

export interface PriorityCurbProgress {
  id: string;
  label: string;
  x: number;
  z: number;
  totalCells: number;
  clearedCells: number;
  completed: boolean;
}

export interface SimEvent {
  type:
    | 'snow_cleared'
    | 'deep_drift'
    | 'combo_up'
    | 'curb_complete'
    | 'bump_wall'
    | 'bump_snowman'
    | 'boost_start'
    | 'weather_change';
  x: number;
  z: number;
  intensity: number;
  label?: string;
}

export interface SimState {
  round: number;
  level: LevelDef;
  cellSize: number;
  cells: SnowCell[];
  cellLookup: Map<string, number>; // "gx,gz" -> cell index
  totalSnowUnits: number;
  clearedSnowUnits: number;
  clearedPct: number;
  targetPct: number;
  timeRemaining: number;
  timeElapsed: number;
  score: number;
  bestScore: number;
  snowBucks: number;
  roundBucksEarned: number;
  multiplier: number;
  comboCharge: number; // 0..4
  comboTimer: number;
  peakCombo: number;
  driftStreak: number;
  plow: PlowState;
  priorityProgress: PriorityCurbProgress[];
  snowmen: SnowmanState[];
  outcome: GameOutcome;
  blocksCleared: number;
  lastClearedCells: number[]; // indices cleared this tick for visual sync
  weather: WeatherState;
}

export interface InputState {
  throttle: number; // -1..1
  steer: number; // -1..1 (left = +1 or -1 handled consistently)
  boost: boolean;
  boostJustPressed: boolean;
}

export interface HudSnapshot {
  round: number;
  levelName: string;
  clearedPct: number;
  targetPct: number;
  timeRemaining: number;
  score: number;
  bestScore: number;
  snowBucks: number;
  roundBucksEarned: number;
  multiplier: number;
  comboTimerRatio: number;
  isDrifting: boolean;
  isBoosting: boolean;
  boostEnergy: number;
  peakCombo: number;
  blocksCleared: number;
  curbsCompleted: number;
  curbsTotal: number;
  toastText: string | null;
  toastKey: number;
  weatherKind: WeatherKind;
  weatherLabel: string;
  weatherSpeedPct: number;
  weatherVisibilityPct: number;
}
