import type {
  FloatingText,
  Particle,
  Pickup,
  PlayerCar,
  RoadLayout,
  SceneryProp,
  SkidMark,
  TrafficCar,
} from './types';

export interface RenderSceneState {
  layout: RoadLayout;
  scrollOffset: number;
  time: number;
  shakeX: number;
  shakeY: number;
  speedRatio: number; // 0..1.5 normalized for speed lines & subtle feel
  player: PlayerCar;
  traffic: TrafficCar[];
  pickups: Pickup[];
  scenery: SceneryProp[];
  particles: Particle[];
  skidMarks: SkidMark[];
  floatingTexts: FloatingText[];
  crashFlash: number; // 0..1
  playerDestroyed: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function renderGameScene(ctx: CanvasRenderingContext2D, state: RenderSceneState): void {
  const { layout, scrollOffset, time, shakeX, shakeY, speedRatio } = state;
  const { width, height, roadLeft, roadRight, roadWidth, laneWidth, scale } = layout;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. Grass shoulders with scrolling mowed turf bands
  drawGrassBackground(ctx, width, height, roadLeft, roadRight, scrollOffset, scale);

  // 2. Gravel aprons & red/cream rumble curbs
  drawRoadShoulders(ctx, height, roadLeft, roadRight, scrollOffset, scale);

  // 3. Asphalt highway surface with worn tire tracks and road markings
  drawAsphalt(ctx, height, roadLeft, roadWidth, laneWidth, scrollOffset, scale);

  // 4. Tire skid marks under cars
  drawSkidMarks(ctx, state.skidMarks);

  // 5. Collectible pickups (coins & fuel cans)
  for (let i = 0; i < state.pickups.length; i++) {
    const p = state.pickups[i];
    if (!p.collected) {
      drawPickup(ctx, p, time);
    }
  }

  // 6. Traffic cars
  for (let i = 0; i < state.traffic.length; i++) {
    drawTrafficCar(ctx, state.traffic[i], time);
  }

  // 7. Player GT coupe
  drawPlayerCar(ctx, state.player, speedRatio, state.playerDestroyed, time);

  // 8. Roadside scenery (trees, bushes, mile markers) with sunlit shadows
  drawScenery(ctx, state.scenery, roadLeft, roadRight, scale);

  // 9. Speed lines when moving fast
  if (speedRatio > 0.65) {
    drawSpeedLines(ctx, roadLeft, roadRight, height, speedRatio, time, scale);
  }

  // 10. Particles (sparks, smoke, coin bursts, exhaust)
  drawParticles(ctx, state.particles);

  // 11. Floating score & fuel popups
  drawFloatingTexts(ctx, state.floatingTexts);

  // 12. Soft edge vignette on wide desktop screens for visual framing
  drawViewportVignette(ctx, width, height);

  // 13. Impact flash overlay on collision
  if (state.crashFlash > 0.01) {
    ctx.fillStyle = `rgba(255, 244, 214, ${state.crashFlash * 0.45})`;
    ctx.fillRect(-30, -30, width + 60, height + 60);
  }

  ctx.restore();
}

function drawGrassBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  roadLeft: number,
  roadRight: number,
  scrollOffset: number,
  scale: number
): void {
  // Base meadow green
  ctx.fillStyle = '#2d6a3e';
  ctx.fillRect(-24, -24, width + 48, height + 48);

  // Alternating mowed grass stripes scrolling downward
  const stripeH = Math.max(44, 72 * scale);
  const startY = -stripeH * 2 + (scrollOffset % (stripeH * 2));
  ctx.fillStyle = '#347948';
  for (let y = startY; y < height + stripeH; y += stripeH * 2) {
    ctx.fillRect(-24, y, roadLeft + 24, stripeH);
    ctx.fillRect(roadRight, y, width - roadRight + 24, stripeH);
  }

  // Subtle sun-dappled outer lawn depth gradient
  const leftGrad = ctx.createLinearGradient(0, 0, Math.max(1, roadLeft), 0);
  leftGrad.addColorStop(0, 'rgba(12, 34, 20, 0.34)');
  leftGrad.addColorStop(1, 'rgba(12, 34, 20, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, roadLeft, height);

  const rightSpan = Math.max(1, width - roadRight);
  const rightGrad = ctx.createLinearGradient(roadRight, 0, width, 0);
  rightGrad.addColorStop(0, 'rgba(12, 34, 20, 0)');
  rightGrad.addColorStop(1, 'rgba(12, 34, 20, 0.34)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(roadRight, 0, rightSpan, height);
}

function drawRoadShoulders(
  ctx: CanvasRenderingContext2D,
  height: number,
  roadLeft: number,
  roadRight: number,
  scrollOffset: number,
  scale: number
): void {
  const gravelW = 14 * scale;
  const curbW = 10 * scale;

  // Compact sandy gravel strip hugging curbs
  ctx.fillStyle = '#a69672';
  ctx.fillRect(roadLeft - curbW - gravelW, -24, gravelW, height + 48);
  ctx.fillRect(roadRight + curbW, -24, gravelW, height + 48);

  // Subtle dark border separating grass and gravel
  ctx.fillStyle = 'rgba(20, 44, 25, 0.35)';
  ctx.fillRect(roadLeft - curbW - gravelW - 2 * scale, -24, 2 * scale, height + 48);
  ctx.fillRect(roadRight + curbW + gravelW, -24, 2 * scale, height + 48);

  // Alternating red & cream arcade rumble strips
  const blockH = 30 * scale;
  const startY = -blockH * 2 + (scrollOffset % (blockH * 2));
  for (let y = startY; y < height + blockH; y += blockH) {
    const isRed = Math.round((y - startY) / blockH) % 2 === 0;
    ctx.fillStyle = isRed ? '#d63638' : '#f4f0e6';
    ctx.fillRect(roadLeft - curbW, y, curbW, blockH + 0.5);
    ctx.fillRect(roadRight, y, curbW, blockH + 0.5);
  }

  // Guardrail posts outside gravel strip
  const postSpacing = 92 * scale;
  const postStartY = -postSpacing + (scrollOffset % postSpacing);
  const railOffset = curbW + gravelW + 6 * scale;

  // Thin continuous steel guardrail beam
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.fillRect(roadLeft - railOffset - 3 * scale + 3 * scale, -24, 4 * scale, height + 48);
  ctx.fillRect(roadRight + railOffset + 3 * scale, -24, 4 * scale, height + 48);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(roadLeft - railOffset - 2 * scale, -24, 4 * scale, height + 48);
  ctx.fillRect(roadRight + railOffset - 2 * scale, -24, 4 * scale, height + 48);

  for (let y = postStartY; y < height + postSpacing; y += postSpacing) {
    // Left post shadow & reflector
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(roadLeft - railOffset - 4 * scale + 2 * scale, y + 2 * scale, 7 * scale, 10 * scale);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(roadLeft - railOffset - 4 * scale, y, 7 * scale, 10 * scale);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(roadLeft - railOffset - 1 * scale, y + 2 * scale, 3 * scale, 6 * scale);

    // Right post shadow & reflector
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(roadRight + railOffset - 3 * scale + 2 * scale, y + 2 * scale, 7 * scale, 10 * scale);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(roadRight + railOffset - 3 * scale, y, 7 * scale, 10 * scale);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(roadRight + railOffset - 2 * scale, y + 2 * scale, 3 * scale, 6 * scale);
  }
}

function drawAsphalt(
  ctx: CanvasRenderingContext2D,
  height: number,
  roadLeft: number,
  roadWidth: number,
  laneWidth: number,
  scrollOffset: number,
  scale: number
): void {
  // Base warm charcoal asphalt
  ctx.fillStyle = '#2f343c';
  ctx.fillRect(roadLeft, -24, roadWidth, height + 48);

  // Subtle asphalt tonal variation bands moving at road speed
  const bandH = 38 * scale;
  const bandStart = -bandH * 2 + (scrollOffset % (bandH * 2));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  for (let y = bandStart; y < height + bandH; y += bandH * 2) {
    ctx.fillRect(roadLeft, y, roadWidth, bandH);
  }

  // Worn tire track strips down each lane for crisp tactile depth
  for (let lane = 0; lane < 3; lane++) {
    const laneCenter = roadLeft + laneWidth * (lane + 0.5);
    const trackOffset = laneWidth * 0.19;
    const trackWidth = laneWidth * 0.14;
    ctx.fillStyle = 'rgba(15, 18, 24, 0.18)';
    ctx.fillRect(laneCenter - trackOffset - trackWidth / 2, -24, trackWidth, height + 48);
    ctx.fillRect(laneCenter + trackOffset - trackWidth / 2, -24, trackWidth, height + 48);
  }

  // Subtle side contact shadow from curbs onto asphalt
  const edgeShade = ctx.createLinearGradient(roadLeft, 0, roadLeft + 18 * scale, 0);
  edgeShade.addColorStop(0, 'rgba(0,0,0,0.22)');
  edgeShade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(roadLeft, -24, 18 * scale, height + 48);

  const rightShade = ctx.createLinearGradient(roadLeft + roadWidth - 18 * scale, 0, roadLeft + roadWidth, 0);
  rightShade.addColorStop(0, 'rgba(0,0,0,0)');
  rightShade.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = rightShade;
  ctx.fillRect(roadLeft + roadWidth - 18 * scale, -24, 18 * scale, height + 48);

  // Crisp solid white outer lane lines
  const edgeLineW = Math.max(3, 5 * scale);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(roadLeft + 6 * scale, -24, edgeLineW, height + 48);
  ctx.fillRect(roadLeft + roadWidth - 6 * scale - edgeLineW, -24, edgeLineW, height + 48);

  // Scrolling dashed lane dividers
  const dashLen = 46 * scale;
  const gapLen = 44 * scale;
  const cycle = dashLen + gapLen;
  const dashW = Math.max(3, 5.5 * scale);
  const startY = -cycle + (scrollOffset % cycle);

  ctx.fillStyle = '#fde68a';
  for (let lane = 1; lane < 3; lane++) {
    const x = roadLeft + laneWidth * lane - dashW / 2;
    for (let y = startY; y < height + cycle; y += cycle) {
      drawRoundedRect(ctx, x, y, dashW, dashLen, dashW * 0.45);
      ctx.fill();
    }
  }
}

function drawSkidMarks(ctx: CanvasRenderingContext2D, skidMarks: SkidMark[]): void {
  for (let i = 0; i < skidMarks.length; i++) {
    const m = skidMarks[i];
    const alpha = Math.max(0, (m.life / m.maxLife) * 0.36);
    ctx.fillStyle = `rgba(15, 17, 22, ${alpha})`;
    ctx.fillRect(m.x - m.width / 2, m.y - 6, m.width, 16);
  }
}

function drawPickup(ctx: CanvasRenderingContext2D, p: Pickup, time: number): void {
  const bob = Math.sin(time * 5 + p.phase) * 3;
  ctx.save();
  ctx.translate(p.x, p.y + bob);

  if (p.kind === 'coin') {
    const spin = Math.cos(time * 4.8 + p.phase);
    const scaleX = Math.max(0.24, Math.abs(spin));
    const r = p.radius;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 7 - bob * 0.4, r * 0.85 * scaleX, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle golden aura ring
    const aura = 0.22 + 0.12 * Math.sin(time * 6 + p.phase);
    ctx.fillStyle = `rgba(250, 204, 21, ${aura})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(scaleX, 1);

    // Outer coin rim
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright gold face
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.fill();

    // Highlight crescent
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.22, r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Embossed center mark
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = Math.max(1.8, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp "$" / center bar
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-r * 0.12, -r * 0.36, r * 0.24, r * 0.72);
  } else {
    // Classic bright red Fuel Jerry Can with pulsing golden beacon ring
    const r = p.radius;
    const w = r * 1.55;
    const h = r * 1.85;
    const pulse = 1 + Math.sin(time * 7 + p.phase) * 0.14;

    // Ground glow beacon for instant high-speed visibility
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.42 + 0.25 * Math.sin(time * 7 + p.phase)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    drawRoundedRect(ctx, -w / 2 + 4, -h / 2 + 7 - bob * 0.35, w, h, 5);
    ctx.fill();

    // Nozzle / cap top-right
    ctx.fillStyle = '#e2e8f0';
    ctx.save();
    ctx.translate(w * 0.22, -h * 0.54);
    ctx.rotate(0.28);
    drawRoundedRect(ctx, -w * 0.16, -h * 0.14, w * 0.32, h * 0.22, 2);
    ctx.fill();
    ctx.restore();

    // Dark handle cutout outline top-left
    ctx.fillStyle = '#991b1b';
    drawRoundedRect(ctx, -w / 2, -h / 2, w, h, 5);
    ctx.fill();

    // Main jerry can body
    ctx.fillStyle = '#ef4444';
    drawRoundedRect(ctx, -w / 2 + 1.5, -h / 2 + 3, w - 3, h - 5, 4);
    ctx.fill();

    // Top-left specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    drawRoundedRect(ctx, -w / 2 + 4, -h / 2 + 6, w * 0.22, h - 14, 2);
    ctx.fill();

    // Handle groove
    ctx.fillStyle = '#7f1d1d';
    drawRoundedRect(ctx, -w * 0.3, -h * 0.36, w * 0.44, h * 0.14, 2);
    ctx.fill();

    // Crisp yellow fuel droplet emblem
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.08);
    ctx.bezierCurveTo(w * 0.28, h * 0.12, w * 0.24, h * 0.32, 0, h * 0.32);
    ctx.bezierCurveTo(-w * 0.24, h * 0.32, -w * 0.28, h * 0.12, 0, -h * 0.08);
    ctx.fill();

    // Embossed 'F' / highlight on droplet
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, h * 0.18, w * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawTrafficCar(ctx: CanvasRenderingContext2D, car: TrafficCar, time: number): void {
  const { width: w, height: h } = car;
  ctx.save();
  ctx.translate(car.x, car.y);

  // Soft sunlit drop shadow (cast down-right)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  drawRoundedRect(ctx, -w / 2 + 5, -h / 2 + 8, w, h, w * 0.22);
  ctx.fill();

  // Four rubber wheels tucked cleanly under wheel arches
  const wheelW = w * 0.16;
  const wheelH = h * 0.2;
  ctx.fillStyle = '#111827';
  drawRoundedRect(ctx, -w / 2 - wheelW * 0.25, -h * 0.32, wheelW, wheelH, 3);
  ctx.fill();
  drawRoundedRect(ctx, w / 2 - wheelW * 0.75, -h * 0.32, wheelW, wheelH, 3);
  ctx.fill();
  drawRoundedRect(ctx, -w / 2 - wheelW * 0.25, h * 0.14, wheelW, wheelH, 3);
  ctx.fill();
  drawRoundedRect(ctx, w / 2 - wheelW * 0.75, h * 0.14, wheelW, wheelH, 3);
  ctx.fill();

  // Side mirrors
  ctx.fillStyle = car.bodyColor;
  drawRoundedRect(ctx, -w / 2 - w * 0.08, -h * 0.16, w * 0.11, h * 0.06, 2);
  ctx.fill();
  drawRoundedRect(ctx, w / 2 - w * 0.03, -h * 0.16, w * 0.11, h * 0.06, 2);
  ctx.fill();

  // Main chassis silhouette
  ctx.fillStyle = car.bodyColor;
  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, car.kind === 'van' ? w * 0.14 : w * 0.24);
  ctx.fill();

  // Subtle chassis rim outline for crisp vector pop
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Accent striping for coupe & van
  if (car.kind === 'coupe') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-w * 0.12, -h * 0.48, w * 0.24, h * 0.96);
  } else if (car.kind === 'van') {
    ctx.fillStyle = car.accentColor;
    ctx.fillRect(-w * 0.45, -h * 0.18, w * 0.08, h * 0.56);
    ctx.fillRect(w * 0.37, -h * 0.18, w * 0.08, h * 0.56);
  }

  // Front windshield
  const windshieldTop = car.kind === 'van' ? -h * 0.38 : -h * 0.25;
  const windshieldH = car.kind === 'van' ? h * 0.17 : h * 0.19;
  ctx.fillStyle = '#1e293b';
  drawRoundedRect(ctx, -w * 0.37, windshieldTop, w * 0.74, windshieldH, 4);
  ctx.fill();

  // Windshield diagonal glass sheen
  ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.28, windshieldTop + 2);
  ctx.lineTo(-w * 0.05, windshieldTop + 2);
  ctx.lineTo(-w * 0.18, windshieldTop + windshieldH - 2);
  ctx.lineTo(-w * 0.32, windshieldTop + windshieldH - 2);
  ctx.closePath();
  ctx.fill();

  // Roof cabin panel
  const roofTop = car.kind === 'van' ? -h * 0.19 : -h * 0.06;
  const roofH = car.kind === 'van' ? h * 0.62 : car.kind === 'suv' ? h * 0.38 : h * 0.28;
  ctx.fillStyle = car.roofColor;
  drawRoundedRect(ctx, -w * 0.34, roofTop, w * 0.68, roofH, car.kind === 'van' ? 4 : 6);
  ctx.fill();

  // Roof details per vehicle type
  if (car.kind === 'taxi') {
    // Classic cab roof sign
    ctx.fillStyle = '#1e293b';
    drawRoundedRect(ctx, -w * 0.18, roofTop + roofH * 0.32, w * 0.36, h * 0.09, 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    drawRoundedRect(ctx, -w * 0.13, roofTop + roofH * 0.36, w * 0.26, h * 0.05, 1.5);
    ctx.fill();
  } else if (car.kind === 'suv') {
    // Silver roof rails
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-w * 0.28, roofTop + 4, 2.5, roofH - 8);
    ctx.fillRect(w * 0.28 - 2.5, roofTop + 4, 2.5, roofH - 8);
    ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.fillRect(-w * 0.28, roofTop + roofH * 0.28, w * 0.56, 2);
    ctx.fillRect(-w * 0.28, roofTop + roofH * 0.72, w * 0.56, 2);
  } else if (car.kind === 'van') {
    // Cargo roof ribs
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.fillRect(-w * 0.25, roofTop + roofH * 0.16, w * 0.5, 2.5);
    ctx.fillRect(-w * 0.25, roofTop + roofH * 0.46, w * 0.5, 2.5);
    ctx.fillRect(-w * 0.25, roofTop + roofH * 0.74, w * 0.5, 2.5);
  }

  // Rear window (except solid cargo van)
  if (car.kind !== 'van') {
    const rearY = roofTop + roofH - 1;
    ctx.fillStyle = '#1e293b';
    drawRoundedRect(ctx, -w * 0.32, rearY, w * 0.64, h * 0.13, 3);
    ctx.fill();
  }

  // Front headlights
  ctx.fillStyle = '#fef9c3';
  drawRoundedRect(ctx, -w * 0.38, -h / 2 + 2, w * 0.2, h * 0.055, 2);
  ctx.fill();
  drawRoundedRect(ctx, w * 0.18, -h / 2 + 2, w * 0.2, h * 0.055, 2);
  ctx.fill();

  // Rear brake / taillights
  const brakeGlow = car.braking || Math.sin(time * 2 + car.id) > 0.92;
  ctx.fillStyle = brakeGlow ? '#ff4d4f' : '#dc2626';
  drawRoundedRect(ctx, -w * 0.38, h / 2 - h * 0.06, w * 0.22, h * 0.048, 2);
  ctx.fill();
  drawRoundedRect(ctx, w * 0.16, h / 2 - h * 0.06, w * 0.22, h * 0.048, 2);
  ctx.fill();

  ctx.restore();
}

function drawPlayerCar(
  ctx: CanvasRenderingContext2D,
  car: PlayerCar,
  speedRatio: number,
  destroyed: boolean,
  time: number
): void {
  const { width: w, height: h } = car;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.tilt);

  // Subtle forward headlight cones when driving fast
  if (!destroyed) {
    const coneAlpha = 0.08 + Math.min(0.08, speedRatio * 0.05);
    const leftCone = ctx.createLinearGradient(0, -h / 2, 0, -h * 1.9);
    leftCone.addColorStop(0, `rgba(254, 249, 195, ${coneAlpha})`);
    leftCone.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = leftCone;
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, -h * 0.46);
    ctx.lineTo(-w * 0.85, -h * 1.9);
    ctx.lineTo(w * 0.05, -h * 1.9);
    ctx.lineTo(-w * 0.15, -h * 0.46);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.15, -h * 0.46);
    ctx.lineTo(-w * 0.05, -h * 1.9);
    ctx.lineTo(w * 0.85, -h * 1.9);
    ctx.lineTo(w * 0.36, -h * 0.46);
    ctx.closePath();
    ctx.fill();
  }

  // Contact drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  drawRoundedRect(ctx, -w / 2 + 5, -h / 2 + 8, w, h, w * 0.25);
  ctx.fill();

  // Slightly turned front wheels following tilt for dynamic feel
  const wheelW = w * 0.18;
  const wheelH = h * 0.2;
  ctx.fillStyle = '#0f172a';
  ctx.save();
  ctx.translate(-w / 2 + wheelW * 0.2, -h * 0.26);
  ctx.rotate(car.tilt * 0.9);
  drawRoundedRect(ctx, -wheelW / 2, -wheelH / 2, wheelW, wheelH, 3);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(w / 2 - wheelW * 0.2, -h * 0.26);
  ctx.rotate(car.tilt * 0.9);
  drawRoundedRect(ctx, -wheelW / 2, -wheelH / 2, wheelW, wheelH, 3);
  ctx.fill();
  ctx.restore();

  // Rear wheels
  drawRoundedRect(ctx, -w / 2 - wheelW * 0.25, h * 0.14, wheelW, wheelH, 3);
  ctx.fill();
  drawRoundedRect(ctx, w / 2 - wheelW * 0.75, h * 0.14, wheelW, wheelH, 3);
  ctx.fill();

  // Side mirrors
  ctx.fillStyle = destroyed ? '#451a1a' : '#b91c1c';
  drawRoundedRect(ctx, -w / 2 - w * 0.09, -h * 0.16, w * 0.12, h * 0.06, 2);
  ctx.fill();
  drawRoundedRect(ctx, w / 2 - w * 0.03, -h * 0.16, w * 0.12, h * 0.06, 2);
  ctx.fill();

  // Sculpted GT coupe body
  ctx.fillStyle = destroyed ? '#475569' : '#e11d2e';
  drawRoundedRect(ctx, -w / 2, -h / 2, w, h, w * 0.27);
  ctx.fill();

  ctx.strokeStyle = destroyed ? '#1e293b' : '#7f1d1d';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Twin cream racing stripes
  if (!destroyed) {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-w * 0.13, -h * 0.48, w * 0.085, h * 0.95);
    ctx.fillRect(w * 0.045, -h * 0.48, w * 0.085, h * 0.95);
  }

  // Hood vents
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  drawRoundedRect(ctx, -w * 0.3, -h * 0.34, w * 0.12, h * 0.08, 2);
  ctx.fill();
  drawRoundedRect(ctx, w * 0.18, -h * 0.34, w * 0.12, h * 0.08, 2);
  ctx.fill();

  // Tinted wraparound windshield
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, -w * 0.38, -h * 0.22, w * 0.76, h * 0.2, 5);
  ctx.fill();

  // Glass specular highlight
  ctx.fillStyle = 'rgba(241, 245, 249, 0.38)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.2);
  ctx.lineTo(-w * 0.06, -h * 0.2);
  ctx.lineTo(-w * 0.18, -h * 0.03);
  ctx.lineTo(-w * 0.34, -h * 0.03);
  ctx.closePath();
  ctx.fill();

  // Cabin roof
  ctx.fillStyle = destroyed ? '#334155' : '#be123c';
  drawRoundedRect(ctx, -w * 0.33, -h * 0.03, w * 0.66, h * 0.25, 6);
  ctx.fill();

  // Roof continuation of racing stripes
  if (!destroyed) {
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-w * 0.13, -h * 0.03, w * 0.085, h * 0.25);
    ctx.fillRect(w * 0.045, -h * 0.03, w * 0.085, h * 0.25);
  }

  // Rear window
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, -w * 0.3, h * 0.21, w * 0.6, h * 0.12, 3);
  ctx.fill();

  // GT rear wing spoiler
  ctx.fillStyle = '#1e293b';
  drawRoundedRect(ctx, -w * 0.48, h * 0.36, w * 0.96, h * 0.085, 3);
  ctx.fill();
  ctx.fillStyle = destroyed ? '#64748b' : '#dc2626';
  drawRoundedRect(ctx, -w * 0.48, h * 0.36, w * 0.09, h * 0.09, 2);
  ctx.fill();
  drawRoundedRect(ctx, w * 0.39, h * 0.36, w * 0.09, h * 0.09, 2);
  ctx.fill();

  // Front headlights
  ctx.fillStyle = '#fef08a';
  drawRoundedRect(ctx, -w * 0.37, -h / 2 + 2.5, w * 0.19, h * 0.055, 2);
  ctx.fill();
  drawRoundedRect(ctx, w * 0.18, -h / 2 + 2.5, w * 0.19, h * 0.055, 2);
  ctx.fill();

  // Rear taillights + brake glow flare
  const braking = car.throttle === 'brake';
  if (braking && !destroyed) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.beginPath();
    ctx.arc(-w * 0.28, h / 2 - 2, w * 0.22, 0, Math.PI * 2);
    ctx.arc(w * 0.28, h / 2 - 2, w * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = braking ? '#ff6b6b' : '#b91c1c';
  drawRoundedRect(ctx, -w * 0.39, h / 2 - h * 0.048, w * 0.22, h * 0.045, 2);
  ctx.fill();
  drawRoundedRect(ctx, w * 0.17, h / 2 - h * 0.048, w * 0.22, h * 0.045, 2);
  ctx.fill();

  // Exhaust flame flicker when accelerating hard
  if (car.throttle === 'accel' && !destroyed) {
    const flameLen = h * (0.09 + Math.abs(Math.sin(time * 42)) * 0.09);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.22, h / 2);
    ctx.lineTo(-w * 0.16, h / 2 + flameLen);
    ctx.lineTo(-w * 0.1, h / 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.1, h / 2);
    ctx.lineTo(w * 0.16, h / 2 + flameLen);
    ctx.lineTo(w * 0.22, h / 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-w * 0.16, h / 2 + 2, 2.5, 0, Math.PI * 2);
    ctx.arc(w * 0.16, h / 2 + 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawScenery(
  ctx: CanvasRenderingContext2D,
  scenery: SceneryProp[],
  roadLeft: number,
  roadRight: number,
  scale: number
): void {
  for (let i = 0; i < scenery.length; i++) {
    const prop = scenery[i];
    const x = prop.side === -1 ? roadLeft - prop.offsetX * scale : roadRight + prop.offsetX * scale;
    const y = prop.y;
    const s = prop.size * scale;

    if (x < -s * 2 || x > ctx.canvas.width + s * 2) continue;

    ctx.save();
    ctx.translate(x, y);

    if (prop.kind === 'pine') {
      // Sunlit cast shadow
      ctx.fillStyle = 'rgba(10, 32, 16, 0.3)';
      ctx.beginPath();
      ctx.ellipse(s * 0.28, s * 0.32, s * 0.72, s * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // Layered evergreen vector cone
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = prop.variant > 0.5 ? '#166534' : '#15803d';
      ctx.beginPath();
      ctx.arc(-s * 0.05, -s * 0.05, s * 0.52, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(-s * 0.1, -s * 0.12, s * 0.26, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'oak') {
      ctx.fillStyle = 'rgba(10, 32, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(s * 0.26, s * 0.3, s * 0.8, s * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1f5f30';
      ctx.beginPath();
      ctx.arc(-s * 0.25, s * 0.1, s * 0.45, 0, Math.PI * 2);
      ctx.arc(s * 0.26, s * 0.1, s * 0.44, 0, Math.PI * 2);
      ctx.arc(0, -s * 0.22, s * 0.48, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = prop.variant > 0.5 ? '#3a9b4e' : '#43a854';
      ctx.beginPath();
      ctx.arc(-s * 0.16, -s * 0.12, s * 0.38, 0, Math.PI * 2);
      ctx.arc(s * 0.14, 0, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'bush') {
      ctx.fillStyle = 'rgba(10, 32, 16, 0.22)';
      ctx.beginPath();
      ctx.ellipse(s * 0.2, s * 0.2, s * 0.55, s * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#256b3a';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(-s * 0.12, -s * 0.12, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'flower') {
      ctx.fillStyle = prop.variant > 0.5 ? '#fef08a' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.18, 0, Math.PI * 2);
      ctx.arc(s * 0.32, s * 0.18, s * 0.15, 0, Math.PI * 2);
      ctx.arc(-s * 0.26, s * 0.28, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'sign') {
      // Crisp highway marker post
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(3, 3, s * 0.72, s * 0.22);
      ctx.fillStyle = '#047857';
      drawRoundedRect(ctx, -s * 0.36, -s * 0.12, s * 0.72, s * 0.24, 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawSpeedLines(
  ctx: CanvasRenderingContext2D,
  roadLeft: number,
  roadRight: number,
  height: number,
  speedRatio: number,
  time: number,
  scale: number
): void {
  const intensity = Math.min(1, (speedRatio - 0.65) / 0.75);
  const count = Math.floor(6 + intensity * 10);
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.12 + intensity * 0.22})`;
  ctx.lineWidth = Math.max(1.5, 2 * scale);

  for (let i = 0; i < count; i++) {
    const seed = i * 97.3;
    const isLeft = i % 2 === 0;
    const xOffset = (12 + ((seed * 13) % 42)) * scale;
    const x = isLeft ? roadLeft - xOffset : roadRight + xOffset;
    const lineLen = (48 + ((seed * 7) % 68)) * scale * (0.8 + intensity * 0.6);
    const speed = 1100 + ((seed * 31) % 600);
    const y = ((time * speed + seed * 19) % (height + lineLen * 2)) - lineLen;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + lineLen);
    ctx.stroke();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;

    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'spark') {
      ctx.fillRect(-p.size * 1.4, -p.size * 0.35, p.size * 2.8, p.size * 0.7);
    } else {
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }
}

function drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < texts.length; i++) {
    const ft = texts[i];
    const t = ft.life / ft.maxLife;
    const alpha = t < 0.3 ? t / 0.3 : 1;
    ctx.globalAlpha = Math.max(0, alpha);
    const fontSize = Math.round(22 * ft.scale);
    ctx.font = `800 ${fontSize}px "Barlow Condensed", sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();
}

function drawViewportVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const grad = ctx.createRadialGradient(
    width / 2,
    height * 0.5,
    Math.min(width, height) * 0.35,
    width / 2,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(8, 22, 13, 0.36)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}
