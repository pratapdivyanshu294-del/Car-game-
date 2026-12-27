import { renderGameScene } from './renderer';
import { SoundEngine } from './sound';
import {
  GAME_CONSTANTS,
  STORAGE_KEYS,
  TRAFFIC_PRESETS,
  type FloatingText,
  type GameOverReason,
  type GamePhase,
  type HudSnapshot,
  type LaneIndex,
  type Particle,
  type Pickup,
  type PlayerCar,
  type RoadLayout,
  type SceneryProp,
  type SkidMark,
  type TrafficCar,
} from './types';

function readStoredHighScore(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.HIGH_SCORE);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredHighScore(score: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.HIGH_SCORE, String(Math.floor(score)));
  } catch {
    // Ignore storage quota errors
  }
}

function readStoredMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.MUTED) === '1';
  } catch {
    return false;
  }
}

function writeStoredMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.MUTED, muted ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

export class RacingGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private sound: SoundEngine;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private time = 0;
  private hudEmitTimer = 0;
  private disposed = false;

  private layout: RoadLayout;
  private phase: GamePhase = 'TITLE';
  private gameOverReason: GameOverReason = null;
  private gameOverRevealTimer = 0;
  private pendingGameOver = false;
  private playerDestroyed = false;

  private score = 0;
  private highScore = 0;
  private isNewBest = false;
  private level = 1;
  private coins = 0;
  private distanceMeters = 0;
  private scrollOffset = 0;

  private levelBannerText: string | null = null;
  private levelBannerId = 0;
  private levelBannerTimer = 0;

  private shakeIntensity = 0;
  private shakeX = 0;
  private shakeY = 0;
  private crashFlash = 0;

  private player: PlayerCar;
  private traffic: TrafficCar[] = [];
  private pickups: Pickup[] = [];
  private scenery: SceneryProp[] = [];
  private particles: Particle[] = [];
  private skidMarks: SkidMark[] = [];
  private floatingTexts: FloatingText[] = [];

  private nextEntityId = 1;
  private trafficSpawnTimer = 0.7;
  private coinSpawnTimer = 1.6;
  private fuelSpawnTimer = 5.4;
  private lowFuelBeepTimer = 0;
  private demoSteerCooldown = 0;

  private keysHeld = {
    up: false,
    down: false,
  };

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    this.highScore = readStoredHighScore();
    this.sound = new SoundEngine(readStoredMuted());

    this.layout = this.computeLayout(window.innerWidth, window.innerHeight);
    this.player = this.createInitialPlayer();
    this.seedScenery();
    this.seedTitleTraffic();

    this.resize();
    this.bindEvents();
    this.emitHud();
  }

  private computeLayout(width: number, height: number): RoadLayout {
    const safeW = Math.max(320, width);
    const safeH = Math.max(420, height);
    const maxAllowedRoad = safeW * GAME_CONSTANTS.HIGHWAY_MAX_WIDTH_RATIO;
    const roadWidth = Math.min(GAME_CONSTANTS.HIGHWAY_WIDTH_DESKTOP, Math.max(258, maxAllowedRoad));
    const laneWidth = roadWidth / GAME_CONSTANTS.LANE_COUNT;
    const roadLeft = (safeW - roadWidth) / 2;
    const roadRight = roadLeft + roadWidth;
    const scale = roadWidth / GAME_CONSTANTS.HIGHWAY_WIDTH_DESKTOP;

    return {
      width: safeW,
      height: safeH,
      roadWidth,
      laneWidth,
      roadLeft,
      roadRight,
      shoulderWidth: roadLeft,
      scale,
    };
  }

  private laneCenterX(lane: LaneIndex): number {
    return this.layout.roadLeft + this.layout.laneWidth * (lane + 0.5);
  }

  private createInitialPlayer(): PlayerCar {
    const width = this.layout.laneWidth * GAME_CONSTANTS.PLAYER_WIDTH_RATIO;
    const height = width * GAME_CONSTANTS.PLAYER_ASPECT;
    const startX = this.laneCenterX(1);
    const startY = this.computePlayerY(height);

    return {
      lane: 1,
      x: startX,
      y: startY,
      targetLaneX: startX,
      vx: 0,
      tilt: 0,
      width,
      height,
      speed: GAME_CONSTANTS.BASE_CRUISE_SPEED,
      throttle: 'idle',
      fuel: 100,
      wheelPhase: 0,
      exhaustTimer: 0,
    };
  }

  private computePlayerY(carHeight: number): number {
    // Keep player clearly above mobile touch controls while preserving long sightline ahead
    const bottomReserve = this.layout.width < 640 ? 124 : 92;
    return Math.min(this.layout.height - bottomReserve - carHeight * 0.5, this.layout.height * 0.77);
  }

  private seedScenery(): void {
    this.scenery = [];
    const totalHeight = this.layout.height + 240;
    const rows = Math.max(10, Math.ceil(totalHeight / 95));

    for (let i = 0; i < rows; i++) {
      const y = -120 + (i / rows) * totalHeight + Math.random() * 35;
      this.spawnSceneryRowAt(y);
    }
  }

  private spawnSceneryRowAt(y: number): void {
    const sides: Array<-1 | 1> = [-1, 1];
    for (const side of sides) {
      // Inner shoulder detail near guardrail
      const innerRoll = Math.random();
      if (innerRoll < 0.35) {
        this.scenery.push({
          side,
          offsetX: 66 + Math.random() * 44,
          y,
          kind: innerRoll < 0.16 ? 'bush' : 'flower',
          size: 16 + Math.random() * 14,
          variant: Math.random(),
        });
      } else if (side === 1 && innerRoll > 0.91) {
        this.scenery.push({
          side: 1,
          offsetX: 52,
          y,
          kind: 'sign',
          size: 24,
          variant: Math.random(),
        });
      }

      // Outer trees framing the highway
      const treeCount = 1 + (Math.random() > 0.45 ? 1 : 0);
      for (let t = 0; t < treeCount; t++) {
        const dist = 84 + t * 92 + Math.random() * 120;
        this.scenery.push({
          side,
          offsetX: dist,
          y: y + (Math.random() - 0.5) * 48,
          kind: Math.random() > 0.42 ? 'pine' : 'oak',
          size: 30 + Math.random() * 20,
          variant: Math.random(),
        });
      }

      // Far wide-screen forest fill
      if (Math.random() > 0.35) {
        this.scenery.push({
          side,
          offsetX: 280 + Math.random() * 290,
          y: y + (Math.random() - 0.5) * 60,
          kind: Math.random() > 0.48 ? 'oak' : 'pine',
          size: 34 + Math.random() * 22,
          variant: Math.random(),
        });
      }
    }
  }

  private seedTitleTraffic(): void {
    this.traffic = [];
    this.pickups = [];
    this.spawnTrafficCar(0, this.layout.height * 0.28);
    this.spawnTrafficCar(2, this.layout.height * 0.52);
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public startRace(): void {
    this.sound.unlock();
    this.phase = 'PLAYING';
    this.gameOverReason = null;
    this.pendingGameOver = false;
    this.gameOverRevealTimer = 0;
    this.playerDestroyed = false;

    this.score = 0;
    this.isNewBest = false;
    this.level = 1;
    this.coins = 0;
    this.distanceMeters = 0;
    this.levelBannerText = null;
    this.levelBannerTimer = 0;

    this.shakeIntensity = 0;
    this.crashFlash = 0;

    this.traffic = [];
    this.pickups = [];
    this.particles = [];
    this.skidMarks = [];
    this.floatingTexts = [];

    this.player = this.createInitialPlayer();
    this.trafficSpawnTimer = 0.65;
    this.coinSpawnTimer = 1.4;
    this.fuelSpawnTimer = 5.2;
    this.lowFuelBeepTimer = 0;
    this.keysHeld.up = false;
    this.keysHeld.down = false;

    // Seed one friendly coin line ahead so the first 2 seconds feel instantly rewarding
    this.spawnCoinLine(1);

    this.sound.startEngine();
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.unlock();
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    writeStoredMuted(next);
    if (!next && this.phase === 'PLAYING' && !this.pendingGameOver) {
      this.sound.startEngine();
    }
    this.emitHud();
  }

  public shiftLane(direction: -1 | 1): void {
    if (this.phase !== 'PLAYING' || this.pendingGameOver) return;
    this.sound.unlock();
    const nextLane = Math.max(0, Math.min(2, this.player.lane + direction)) as LaneIndex;
    if (nextLane !== this.player.lane) {
      this.player.lane = nextLane;
      this.player.targetLaneX = this.laneCenterX(nextLane);
      this.sound.playLaneSwitch(direction);
    }
  }

  public setThrottle(control: 'up' | 'down', active: boolean): void {
    this.keysHeld[control] = active;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const key = e.key.toLowerCase();

    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) {
      e.preventDefault();
    }

    if (this.phase === 'TITLE' || this.phase === 'GAME_OVER') {
      if ((key === 'enter' || key === ' ') && !e.repeat) {
        this.startRace();
      }
      return;
    }

    if (key === 'm' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if ((key === 'arrowleft' || key === 'a') && !e.repeat) {
      this.shiftLane(-1);
    } else if ((key === 'arrowright' || key === 'd') && !e.repeat) {
      this.shiftLane(1);
    } else if (key === 'arrowup' || key === 'w') {
      this.keysHeld.up = true;
    } else if (key === 'arrowdown' || key === 's') {
      this.keysHeld.down = true;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const key = e.key.toLowerCase();
    if (key === 'arrowup' || key === 'w') {
      this.keysHeld.up = false;
    } else if (key === 'arrowdown' || key === 's') {
      this.keysHeld.down = false;
    }
  };

  private handleWindowBlur = (): void => {
    this.keysHeld.up = false;
    this.keysHeld.down = false;
  };

  private resize = (): void => {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const prevRoadLeft = this.layout.roadLeft;
    const prevRoadWidth = this.layout.roadWidth;

    this.layout = this.computeLayout(width, height);
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Remap player and existing road entities proportionally on resize
    if (this.player) {
      const normalizedPlayerX = prevRoadWidth > 0 ? (this.player.x - prevRoadLeft) / prevRoadWidth : 0.5;
      this.player.width = this.layout.laneWidth * GAME_CONSTANTS.PLAYER_WIDTH_RATIO;
      this.player.height = this.player.width * GAME_CONSTANTS.PLAYER_ASPECT;
      this.player.x = this.layout.roadLeft + normalizedPlayerX * this.layout.roadWidth;
      this.player.targetLaneX = this.laneCenterX(this.player.lane);
      this.player.y = this.computePlayerY(this.player.height);
    }

    for (const car of this.traffic) {
      car.x = this.laneCenterX(car.lane);
    }

    for (const pickup of this.pickups) {
      pickup.x = this.laneCenterX(pickup.lane);
      pickup.radius = this.layout.laneWidth * (pickup.kind === 'fuel' ? 0.165 : 0.145);
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('resize', this.resize);
  }

  private update(dt: number): void {
    this.time += dt;

    // Decay impact flash & camera shake
    this.crashFlash = Math.max(0, this.crashFlash - dt * 2.8);
    if (this.shakeIntensity > 0.1) {
      this.shakeX = (Math.random() * 2 - 1) * this.shakeIntensity;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.008, dt);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeIntensity = 0;
    }

    if (this.levelBannerTimer > 0) {
      this.levelBannerTimer -= dt;
      if (this.levelBannerTimer <= 0) {
        this.levelBannerText = null;
      }
    }

    if (this.phase === 'TITLE') {
      this.updateTitleAttract(dt);
    } else if (this.phase === 'PLAYING') {
      this.updatePlaying(dt);
    } else {
      this.updateGameOverIdle(dt);
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateSkidMarks(dt);

    // Emit HUD snapshot at ~15Hz during gameplay for smooth responsive meters
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.065) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateTitleAttract(dt: number): void {
    const cruise = 250 * this.layout.scale;
    this.player.speed = cruise;
    this.player.throttle = 'idle';
    this.scrollOffset += cruise * dt;

    this.updateScenery(dt, cruise);
    this.updateTraffic(dt, cruise, false);

    // Subtle autopilot weaving around approaching traffic on the title screen
    this.demoSteerCooldown = Math.max(0, this.demoSteerCooldown - dt);
    if (this.demoSteerCooldown <= 0) {
      const threat = this.traffic.find(
        (c) => c.lane === this.player.lane && c.y < this.player.y && c.y > this.player.y - this.player.height * 3.1
      );
      if (threat) {
        const candidates: LaneIndex[] = [0, 1, 2].filter(
          (l) =>
            l !== this.player.lane &&
            !this.traffic.some(
              (c) => c.lane === l && Math.abs(c.y - this.player.y) < this.player.height * 2.4
            )
        ) as LaneIndex[];
        if (candidates.length > 0) {
          this.player.lane = candidates[Math.floor(Math.random() * candidates.length)];
          this.player.targetLaneX = this.laneCenterX(this.player.lane);
          this.demoSteerCooldown = 0.65;
        }
      }
    }

    this.updatePlayerSteering(dt);

    this.trafficSpawnTimer -= dt;
    if (this.trafficSpawnTimer <= 0) {
      this.spawnFairTrafficWave(1);
      this.trafficSpawnTimer = 1.15 + Math.random() * 0.55;
    }
  }

  private updatePlaying(dt: number): void {
    // Handle dramatic brief reveal delay after collision or running out of fuel
    if (this.pendingGameOver) {
      const decelerate = this.gameOverReason === 'crash' ? 0 : Math.max(0, this.player.speed - 290 * dt);
      this.player.speed = decelerate;
      this.scrollOffset += decelerate * dt;
      this.updateScenery(dt, decelerate);
      this.updateTraffic(dt, decelerate, false);
      this.player.throttle = 'brake';

      if (this.gameOverReason === 'crash' && Math.random() < 0.45) {
        this.spawnSmokePuff(
          this.player.x + (Math.random() - 0.5) * 18,
          this.player.y - this.player.height * 0.25
        );
      }

      this.gameOverRevealTimer -= dt;
      if (this.gameOverRevealTimer <= 0) {
        this.phase = 'GAME_OVER';
        this.pendingGameOver = false;
        this.emitHud();
      }
      return;
    }

    // 1. Speed tier scaling every 500 points
    const newLevel = Math.floor(this.score / GAME_CONSTANTS.SCORE_PER_LEVEL) + 1;
    if (newLevel > this.level) {
      this.level = newLevel;
      this.levelBannerText = `Level ${this.level} · Speed Up`;
      this.levelBannerId += 1;
      this.levelBannerTimer = 2.0;
      this.sound.playLevelUp();
      this.spawnFloatingText(this.player.x, this.player.y - this.player.height * 0.9, `SPEED UP!`, '#fde047', 1.25);
    }

    const levelSpeedBonus = Math.min(
      GAME_CONSTANTS.MAX_LEVEL_SPEED_BONUS,
      (this.level - 1) * GAME_CONSTANTS.SPEED_PER_LEVEL
    );
    let targetSpeed = GAME_CONSTANTS.BASE_CRUISE_SPEED + levelSpeedBonus;
    if (this.keysHeld.up && !this.keysHeld.down) {
      targetSpeed += GAME_CONSTANTS.MAX_ACCEL_BONUS;
      this.player.throttle = 'accel';
    } else if (this.keysHeld.down && !this.keysHeld.up) {
      targetSpeed = Math.max(175, targetSpeed - GAME_CONSTANTS.BRAKE_PENALTY);
      this.player.throttle = 'brake';
    } else {
      this.player.throttle = 'idle';
    }

    const scaledTarget = targetSpeed * this.layout.scale;
    const accelLerp = 1 - Math.exp(-5.5 * dt);
    this.player.speed += (scaledTarget - this.player.speed) * accelLerp;

    const normalizedSpeed = this.player.speed / (GAME_CONSTANTS.BASE_CRUISE_SPEED * this.layout.scale);
    this.sound.updateEngine(normalizedSpeed, this.player.throttle);

    // 2. Scroll world & update distance/score
    this.scrollOffset += this.player.speed * dt;
    const logicalSpeed = this.player.speed / Math.max(0.55, this.layout.scale);
    this.distanceMeters += (logicalSpeed / 18) * dt;
    this.score += (logicalSpeed / 108) * 10.5 * dt;

    // 3. Fuel consumption (slightly higher when flooring throttle)
    const burnRate =
      this.player.throttle === 'accel' ? 4.45 : this.player.throttle === 'brake' ? 2.65 : 3.45;
    this.player.fuel = Math.max(0, this.player.fuel - burnRate * dt);

    if (this.player.fuel <= GAME_CONSTANTS.LOW_FUEL_THRESHOLD && this.player.fuel > 0) {
      this.lowFuelBeepTimer -= dt;
      if (this.lowFuelBeepTimer <= 0) {
        this.sound.playLowFuelBeep();
        this.lowFuelBeepTimer = 1.35;
      }
    } else {
      this.lowFuelBeepTimer = 0.25;
    }

    if (this.player.fuel <= 0) {
      this.triggerGameOver('fuel');
      return;
    }

    // 4. Smooth steering & visual juice
    this.updatePlayerSteering(dt);

    // Subtle exhaust puff & brake skid marks
    this.player.exhaustTimer -= dt;
    if (this.player.exhaustTimer <= 0 && this.player.throttle !== 'brake') {
      this.player.exhaustTimer = this.player.throttle === 'accel' ? 0.045 : 0.11;
      const side = Math.random() > 0.5 ? -1 : 1;
      this.particles.push({
        x: this.player.x + side * this.player.width * 0.16,
        y: this.player.y + this.player.height * 0.52,
        vx: (Math.random() - 0.5) * 16,
        vy: this.player.speed * 0.25 + 30,
        size: 3 + Math.random() * 2.5,
        life: 0.28,
        maxLife: 0.28,
        color: this.player.throttle === 'accel' ? '#cbd5e1' : '#e2e8f0',
        shape: 'circle',
        rotation: 0,
        vRot: 0,
      });
    }

    if (this.player.throttle === 'brake' && Math.random() < 0.72) {
      this.skidMarks.push({
        x: this.player.x - this.player.width * 0.34,
        y: this.player.y + this.player.height * 0.32,
        width: 4,
        life: 0.7,
        maxLife: 0.7,
      });
      this.skidMarks.push({
        x: this.player.x + this.player.width * 0.34,
        y: this.player.y + this.player.height * 0.32,
        width: 4,
        life: 0.7,
        maxLife: 0.7,
      });
    }

    // 5. Update world entities
    this.updateScenery(dt, this.player.speed);
    this.updateTraffic(dt, this.player.speed, true);
    this.updatePickups(dt, this.player.speed);

    // 6. Spawners
    this.trafficSpawnTimer -= dt;
    if (this.trafficSpawnTimer <= 0) {
      this.spawnFairTrafficWave(this.level);
      const paceTightening = Math.min(0.48, (this.level - 1) * 0.065);
      this.trafficSpawnTimer = Math.max(0.56, 1.18 - paceTightening) + Math.random() * 0.28;
    }

    this.coinSpawnTimer -= dt;
    if (this.coinSpawnTimer <= 0) {
      if (Math.random() < 0.58) {
        this.spawnCoinLine(this.pickSafePickupLane());
      } else {
        this.spawnSinglePickup('coin', this.pickSafePickupLane(), -this.layout.laneWidth * 0.8);
      }
      this.coinSpawnTimer = 2.4 + Math.random() * 1.9;
    }

    this.fuelSpawnTimer -= dt;
    if (this.fuelSpawnTimer <= 0) {
      this.spawnSinglePickup('fuel', this.pickSafePickupLane(), -this.layout.laneWidth * 0.9);
      // Generous reliability when fuel runs low so player skill determines survival
      if (this.player.fuel < 30) {
        this.fuelSpawnTimer = 3.2 + Math.random() * 1.2;
      } else if (this.player.fuel < 55) {
        this.fuelSpawnTimer = 4.5 + Math.random() * 1.5;
      } else {
        this.fuelSpawnTimer = 6.2 + Math.random() * 2.0;
      }
    }
  }

  private updateGameOverIdle(dt: number): void {
    // Keep subtle smoke rising after a crash so the frozen scene feels alive
    if (this.gameOverReason === 'crash' && Math.random() < 0.2) {
      this.spawnSmokePuff(
        this.player.x + (Math.random() - 0.5) * 20,
        this.player.y - this.player.height * 0.22
      );
    }
    void dt;
  }

  private updatePlayerSteering(dt: number): void {
    const targetX = this.laneCenterX(this.player.lane);
    this.player.targetLaneX = targetX;
    const dx = targetX - this.player.x;
    const lerp = 1 - Math.exp(-GAME_CONSTANTS.LANE_SWITCH_STIFFNESS * dt);
    const prevX = this.player.x;
    this.player.x += dx * lerp;
    this.player.vx = (this.player.x - prevX) / Math.max(0.001, dt);

    // Subtle crisp banking angle proportional to horizontal velocity
    const targetTilt = Math.max(-0.24, Math.min(0.24, this.player.vx * 0.00058));
    this.player.tilt += (targetTilt - this.player.tilt) * (1 - Math.exp(-16 * dt));
  }

  private updateScenery(dt: number, scrollSpeed: number): void {
    for (let i = this.scenery.length - 1; i >= 0; i--) {
      this.scenery[i].y += scrollSpeed * dt;
      if (this.scenery[i].y > this.layout.height + 120) {
        this.scenery.splice(i, 1);
      }
    }

    // Keep spawning fresh rows above the top edge
    let highestY = this.layout.height;
    for (let i = 0; i < this.scenery.length; i++) {
      if (this.scenery[i].y < highestY) highestY = this.scenery[i].y;
    }
    while (highestY > -95) {
      highestY -= 92;
      this.spawnSceneryRowAt(highestY);
    }
  }

  private updateTraffic(dt: number, roadSpeed: number, checkCollisions: boolean): void {
    const playerHitW = this.player.width * 0.78;
    const playerHitH = this.player.height * 0.82;

    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const car = this.traffic[i];
      car.braking = false;

      // Prevent same-lane traffic from overlapping each other (simple arcade cruise control)
      for (let j = 0; j < this.traffic.length; j++) {
        if (i === j) continue;
        const ahead = this.traffic[j];
        if (ahead.lane === car.lane && ahead.y < car.y) {
          const gap = car.y - car.height / 2 - (ahead.y + ahead.height / 2);
          if (gap < car.height * 0.65 && car.speed > ahead.speed) {
            car.speed = ahead.speed;
            car.braking = true;
          }
        }
      }

      const relSpeed = roadSpeed - car.speed * this.layout.scale;
      car.y += relSpeed * dt;

      if (car.y > this.layout.height + car.height * 1.4 || car.y < -car.height * 4) {
        this.traffic.splice(i, 1);
        continue;
      }

      if (checkCollisions && !this.pendingGameOver) {
        const hitW = car.width * 0.8;
        const hitH = car.height * 0.82;
        const overlapX = Math.abs(this.player.x - car.x) < (playerHitW + hitW) * 0.5;
        const overlapY = Math.abs(this.player.y - car.y) < (playerHitH + hitH) * 0.5;

        if (overlapX && overlapY) {
          this.triggerCrashExplosion(car);
          return;
        }
      }
    }
  }

  private updatePickups(dt: number, roadSpeed: number): void {
    const pHalfW = this.player.width * 0.56;
    const pHalfH = this.player.height * 0.56;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.y += roadSpeed * dt;

      if (p.y > this.layout.height + 60 || p.collected) {
        this.pickups.splice(i, 1);
        continue;
      }

      const overlapX = Math.abs(this.player.x - p.x) < pHalfW + p.radius * 0.9;
      const overlapY = Math.abs(this.player.y - p.y) < pHalfH + p.radius * 0.9;
      if (overlapX && overlapY) {
        p.collected = true;
        if (p.kind === 'coin') {
          this.coins += 1;
          this.score += GAME_CONSTANTS.COIN_SCORE;
          this.sound.playCoin();
          this.spawnCoinBurst(p.x, p.y);
          this.spawnFloatingText(p.x, p.y - 12, `+${GAME_CONSTANTS.COIN_SCORE}`, '#fde047', 1.0);
        } else {
          this.player.fuel = Math.min(100, this.player.fuel + GAME_CONSTANTS.FUEL_PICKUP_AMOUNT);
          this.sound.playFuel();
          this.spawnFuelBurst(p.x, p.y);
          this.spawnFloatingText(p.x, p.y - 14, `+FUEL`, '#86efac', 1.08);
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  private spawnFairTrafficWave(level: number): void {
    const minClearY = this.player.height * 2.55;
    // Check which lanes are already occupied near the top spawn band
    const occupiedLanes = new Set<LaneIndex>();
    for (const c of this.traffic) {
      if (c.y < minClearY) {
        occupiedLanes.add(c.lane);
      }
    }

    const available: LaneIndex[] = ([0, 1, 2] as LaneIndex[]).filter((l) => !occupiedLanes.has(l));
    if (available.length <= 1) {
      // Never spawn a 3-lane impassable wall!
      return;
    }

    // Occasionally spawn 2 cars side-by-side in higher levels, always leaving at least 1 lane open
    const maxCarsThisWave = Math.min(available.length - 1, level >= 2 && Math.random() < 0.36 + Math.min(0.24, level * 0.04) ? 2 : 1);

    // Shuffle available lanes
    for (let i = available.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [available[i], available[j]] = [available[j], available[i]];
    }

    for (let k = 0; k < maxCarsThisWave; k++) {
      const lane = available[k];
      const staggerY = -this.player.height * (1.2 + k * 0.55 + Math.random() * 0.45);
      this.spawnTrafficCar(lane, staggerY);
    }
  }

  private spawnTrafficCar(lane: LaneIndex, y: number): void {
    const preset = TRAFFIC_PRESETS[Math.floor(Math.random() * TRAFFIC_PRESETS.length)];
    const width = this.layout.laneWidth * preset.widthRatio;
    const height = width * preset.aspect;
    const [minSpd, maxSpd] = preset.speedRange;
    const levelBoost = Math.min(125, (this.level - 1) * 18);
    const speed = minSpd + Math.random() * (maxSpd - minSpd) + levelBoost;

    this.traffic.push({
      id: this.nextEntityId++,
      lane,
      x: this.laneCenterX(lane),
      y,
      width,
      height,
      speed,
      kind: preset.kind,
      bodyColor: preset.bodyColor,
      accentColor: preset.accentColor,
      roofColor: preset.roofColor,
      wheelPhase: Math.random() * Math.PI * 2,
      laneShiftOffset: 0,
      braking: false,
    });
  }

  private pickSafePickupLane(): LaneIndex {
    const lanes: LaneIndex[] = [0, 1, 2];
    const safe = lanes.filter(
      (lane) => !this.traffic.some((c) => c.lane === lane && c.y < this.player.height * 1.4 && c.y > -this.player.height * 2.2)
    );
    const pool = safe.length > 0 ? safe : lanes;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private spawnSinglePickup(kind: 'coin' | 'fuel', lane: LaneIndex, y: number): void {
    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      lane,
      x: this.laneCenterX(lane),
      y,
      radius: this.layout.laneWidth * (kind === 'fuel' ? 0.165 : 0.145),
      phase: Math.random() * Math.PI * 2,
      collected: false,
    });
  }

  private spawnCoinLine(lane: LaneIndex): void {
    const count = 3 + (Math.random() > 0.55 ? 1 : 0);
    const spacing = Math.max(54, 72 * this.layout.scale);
    for (let i = 0; i < count; i++) {
      this.spawnSinglePickup('coin', lane, -spacing * (i + 1) - 20);
    }
  }

  private triggerCrashExplosion(other: TrafficCar): void {
    this.playerDestroyed = true;
    this.crashFlash = 1;
    this.shakeIntensity = 14;
    this.sound.playCrash();

    const cx = (this.player.x + other.x) * 0.5;
    const cy = (this.player.y + other.y) * 0.5;

    // Fiery spark & debris burst
    for (let i = 0; i < 34; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 290;
      const colors = ['#fde047', '#fb923c', '#ef4444', '#f8fafc', '#334155'];
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 5,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        color: colors[i % colors.length],
        shape: i % 3 === 0 ? 'spark' : i % 3 === 1 ? 'rect' : 'circle',
        rotation: angle,
        vRot: (Math.random() - 0.5) * 14,
      });
    }

    for (let i = 0; i < 12; i++) {
      this.spawnSmokePuff(cx + (Math.random() - 0.5) * 32, cy + (Math.random() - 0.5) * 28);
    }

    this.triggerGameOver('crash');
  }

  private triggerGameOver(reason: GameOverReason): void {
    if (this.pendingGameOver) return;
    this.gameOverReason = reason;
    this.pendingGameOver = true;
    this.gameOverRevealTimer = reason === 'crash' ? 0.52 : 0.65;

    if (reason === 'fuel') {
      this.sound.playOutOfFuel();
      this.spawnFloatingText(this.player.x, this.player.y - this.player.height * 0.8, 'EMPTY!', '#fca5a5', 1.2);
    }

    const finalScore = Math.floor(this.score);
    if (finalScore > this.highScore) {
      this.highScore = finalScore;
      this.isNewBest = true;
      writeStoredHighScore(finalScore);
    }

    this.emitHud();
  }

  private spawnCoinBurst(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 70 + Math.random() * 130;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 3 + Math.random() * 3,
        life: 0.32 + Math.random() * 0.16,
        maxLife: 0.48,
        color: i % 2 === 0 ? '#fde047' : '#fef9c3',
        shape: 'spark',
        rotation: angle,
        vRot: 0,
      });
    }
  }

  private spawnFuelBurst(x: number, y: number): void {
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const spd = 85 + Math.random() * 120;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 3.5 + Math.random() * 3,
        life: 0.38 + Math.random() * 0.16,
        maxLife: 0.54,
        color: i % 2 === 0 ? '#4ade80' : '#fef08a',
        shape: 'circle',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private spawnSmokePuff(x: number, y: number): void {
    this.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 32,
      vy: -35 - Math.random() * 48,
      size: 6 + Math.random() * 8,
      life: 0.65 + Math.random() * 0.55,
      maxLife: 1.2,
      color: Math.random() > 0.4 ? '#475569' : '#94a3b8',
      shape: 'circle',
      rotation: 0,
      vRot: 0,
    });
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
      scale,
    });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
      p.life -= dt;
      if (p.shape === 'circle' && p.maxLife > 0.8) {
        p.size += dt * 10;
      }
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 58 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private updateSkidMarks(dt: number): void {
    for (let i = this.skidMarks.length - 1; i >= 0; i--) {
      const m = this.skidMarks[i];
      m.y += this.player.speed * dt;
      m.life -= dt;
      if (m.life <= 0 || m.y > this.layout.height + 30) {
        this.skidMarks.splice(i, 1);
      }
    }
  }

  private render(): void {
    const speedRatio = this.player.speed / Math.max(1, GAME_CONSTANTS.BASE_CRUISE_SPEED * this.layout.scale);
    renderGameScene(this.ctx, {
      layout: this.layout,
      scrollOffset: this.scrollOffset,
      time: this.time,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      speedRatio,
      player: this.player,
      traffic: this.traffic,
      pickups: this.pickups,
      scenery: this.scenery,
      particles: this.particles,
      skidMarks: this.skidMarks,
      floatingTexts: this.floatingTexts,
      crashFlash: this.crashFlash,
      playerDestroyed: this.playerDestroyed,
    });
  }

  private emitHud(): void {
    const logicalSpeed = this.player.speed / Math.max(0.55, this.layout.scale);
    const speedKmh = Math.round(logicalSpeed * 0.28);

    this.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      highScore: Math.max(this.highScore, Math.floor(this.score)),
      isNewBest: this.isNewBest,
      fuel: Math.round(this.player.fuel),
      speedKmh,
      level: this.level,
      coins: this.coins,
      distanceMeters: Math.floor(this.distanceMeters),
      gameOverReason: this.gameOverReason,
      muted: this.sound.isMuted(),
      levelBannerText: this.levelBannerText,
      levelBannerId: this.levelBannerId,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('resize', this.resize);
    this.sound.dispose();
  }
}
