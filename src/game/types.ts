export type GamePhase = 'TITLE' | 'PLAYING' | 'GAME_OVER';

export type GameOverReason = 'crash' | 'fuel' | null;

export type LaneIndex = 0 | 1 | 2;

export type VehicleKind = 'sedan' | 'taxi' | 'suv' | 'van' | 'coupe' | 'hatchback';

export interface RoadLayout {
  width: number;
  height: number;
  roadWidth: number;
  laneWidth: number;
  roadLeft: number;
  roadRight: number;
  shoulderWidth: number;
  scale: number;
}

export interface PlayerCar {
  lane: LaneIndex;
  x: number; // world X relative to road center in logical units (-1, 0, 1 lane centers scaled by laneWidth)
  y: number; // screen Y pixel position
  targetLaneX: number;
  vx: number;
  tilt: number; // steering angle in radians
  width: number;
  height: number;
  speed: number; // forward road speed (px/sec scaled)
  throttle: 'idle' | 'accel' | 'brake';
  fuel: number; // 0..100
  wheelPhase: number;
  exhaustTimer: number;
}

export interface TrafficCar {
  id: number;
  lane: LaneIndex;
  x: number; // offset from road center in logical units (relative to roadWidth)
  y: number; // screen Y pixel coordinate
  width: number;
  height: number;
  speed: number; // own forward speed (slower than player's highway scroll)
  kind: VehicleKind;
  bodyColor: string;
  accentColor: string;
  roofColor: string;
  wheelPhase: number;
  laneShiftOffset: number;
  braking: boolean;
}

export type PickupKind = 'coin' | 'fuel';

export interface Pickup {
  id: number;
  kind: PickupKind;
  lane: LaneIndex;
  x: number; // offset from road center in logical units
  y: number; // screen Y pixel coordinate
  radius: number;
  phase: number;
  collected: boolean;
}

export interface Particle {
  x: number; // screen X
  y: number; // screen Y
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'rect' | 'spark';
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  x: number; // screen X
  y: number; // screen Y
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface SceneryProp {
  side: -1 | 1;
  offsetX: number; // distance outward from road edge in px units (relative to scale)
  y: number;
  kind: 'pine' | 'oak' | 'bush' | 'sign' | 'flower';
  size: number;
  variant: number;
}

export interface SkidMark {
  x: number;
  y: number;
  width: number;
  life: number;
  maxLife: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  isNewBest: boolean;
  fuel: number;
  speedKmh: number;
  level: number;
  coins: number;
  distanceMeters: number;
  gameOverReason: GameOverReason;
  muted: boolean;
  levelBannerText: string | null;
  levelBannerId: number;
}

export const STORAGE_KEYS = {
  HIGH_SCORE: 'apex_highway_high_score_v1',
  MUTED: 'apex_highway_muted_v1',
} as const;

export const GAME_CONSTANTS = {
  LANE_COUNT: 3,
  SCORE_PER_LEVEL: 500,
  COIN_SCORE: 50,
  FUEL_PICKUP_AMOUNT: 38,
  BASE_CRUISE_SPEED: 380,
  MAX_ACCEL_BONUS: 195,
  BRAKE_PENALTY: 165,
  SPEED_PER_LEVEL: 58,
  MAX_LEVEL_SPEED_BONUS: 460,
  LANE_SWITCH_STIFFNESS: 18,
  PLAYER_WIDTH_RATIO: 0.48, // fraction of laneWidth
  PLAYER_ASPECT: 1.92,
  HIGHWAY_WIDTH_DESKTOP: 468,
  HIGHWAY_MAX_WIDTH_RATIO: 0.88,
  LOW_FUEL_THRESHOLD: 22,
} as const;

export const TRAFFIC_PRESETS: ReadonlyArray<{
  kind: VehicleKind;
  bodyColor: string;
  accentColor: string;
  roofColor: string;
  widthRatio: number;
  aspect: number;
  speedRange: [number, number];
}> = [
  {
    kind: 'taxi',
    bodyColor: '#F59E0B',
    accentColor: '#1E293B',
    roofColor: '#FBBF24',
    widthRatio: 0.46,
    aspect: 1.9,
    speedRange: [130, 195],
  },
  {
    kind: 'sedan',
    bodyColor: '#2563EB',
    accentColor: '#93C5FD',
    roofColor: '#3B82F6',
    widthRatio: 0.46,
    aspect: 1.88,
    speedRange: [150, 225],
  },
  {
    kind: 'hatchback',
    bodyColor: '#10B981',
    accentColor: '#A7F3D0',
    roofColor: '#34D399',
    widthRatio: 0.45,
    aspect: 1.72,
    speedRange: [140, 210],
  },
  {
    kind: 'suv',
    bodyColor: '#475569',
    accentColor: '#CBD5E1',
    roofColor: '#64748B',
    widthRatio: 0.51,
    aspect: 2.02,
    speedRange: [125, 185],
  },
  {
    kind: 'van',
    bodyColor: '#F8FAFC',
    accentColor: '#0284C7',
    roofColor: '#E2E8F0',
    widthRatio: 0.53,
    aspect: 2.18,
    speedRange: [105, 160],
  },
  {
    kind: 'coupe',
    bodyColor: '#EA580C',
    accentColor: '#FED7AA',
    roofColor: '#F97316',
    widthRatio: 0.47,
    aspect: 1.92,
    speedRange: [185, 250],
  },
];
