// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. The world is a dawn valley seen from
// just behind the aeroplane: sky, sun and ridge layers, a perspective valley floor with
// strips, lakes, pines and the refuge hut, rings hanging in the air, and the bush plane
// itself banking in the middle of it. The HUD and the six lit dials sit on top, unrotated.

import { FIELD, FONT, MISSIONS, PALETTE, PLANE } from './config.js';
import { createNoise, createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

const M_TO_FT = 3.28084;
const MS_TO_KT = 1.94384;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const ridgeNoise = createNoise(createRandom(20261126), 256);
  const starRandom = createRandom(777);
  const stars = [];
  for (let i = 0; i < 70; i += 1) {
    stars.push({ x: starRandom() * FIELD.width, y: starRandom() * 240, r: 0.6 + starRandom() * 1.3, a: 0.25 + starRandom() * 0.5 });
  }
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    const key = size + (baseline || 'alphabetic');
    if (!fonts.has(key)) fonts.set(key, `${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function glassPanel(x, y, w, h) {
    roundRect(x, y, w, h, 12);
    context.fillStyle = PALETTE.glass;
    context.fill();
    context.strokeStyle = PALETTE.glassEdge;
    context.lineWidth = 1.5;
    context.stroke();
  }

  // --- the world ----------------------------------------------------------

  function drawSky(vx, hy) {
    const sky = context.createLinearGradient(0, 0, 0, hy + 60);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(0.85, PALETTE.skyLow);
    sky.addColorStop(1, PALETTE.horizonGlow);
    context.fillStyle = sky;
    context.fillRect(-40, -40, FIELD.width + 80, hy + 100);
    for (const star of stars) {
      context.fillStyle = `rgba(244, 234, 217, ${star.a})`;
      context.fillRect(star.x, star.y, star.r, star.r);
    }
  }

  /** The sun, low over the ridge — drawn after the far ridge so it is never hidden by it. */
  function drawSun(vx, hy) {
    const sunX = vx - 300;
    const sunY = hy - 152;
    const halo = context.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
    halo.addColorStop(0, 'rgba(255, 154, 77, 0.55)');
    halo.addColorStop(1, 'rgba(255, 154, 77, 0)');
    context.fillStyle = halo;
    context.fillRect(sunX - 150, sunY - 150, 300, 300);
    context.fillStyle = PALETTE.sunCore;
    context.beginPath();
    context.arc(sunX, sunY, 26, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.sunHalo;
    context.beginPath();
    context.arc(sunX, sunY, 30, 0, Math.PI * 2);
    context.globalAlpha = 0.35;
    context.fill();
    context.globalAlpha = 1;
  }

  /** One ridge layer: a jagged silhouette with snow on its high peaks. */
  function drawRidge(vx, hy, layer, plane) {
    const offset = plane.distance * 0.0012 * layer.parallax + (plane.heading - 90) * layer.shift;
    const baseY = hy + layer.drop;
    const peaks = [];
    for (let x = -80; x <= FIELD.width + 80; x += 44) {
      const n = ridgeNoise(x * 0.004 + offset + layer.seed);
      const height = layer.height * (0.35 + 0.65 * Math.max(0, n));
      peaks.push({ x, y: baseY - height });
    }
    context.fillStyle = layer.color;
    context.beginPath();
    context.moveTo(-80, baseY + 60);
    for (const p of peaks) context.lineTo(p.x, p.y);
    context.lineTo(FIELD.width + 80, baseY + 60);
    context.closePath();
    context.fill();
    // Snow caps on the peaks that clear the snow line.
    context.fillStyle = PALETTE.snow;
    for (let i = 0; i < peaks.length; i += 1) {
      const p = peaks[i];
      if (p.y > baseY - layer.height * 0.72) continue;
      const w = 34 + (i % 3) * 10;
      context.beginPath();
      context.moveTo(p.x - w / 2, p.y + 24);
      context.lineTo(p.x, p.y);
      context.lineTo(p.x + w / 2, p.y + 24);
      context.lineTo(p.x + w / 5, p.y + 16);
      context.lineTo(p.x - w / 6, p.y + 20);
      context.closePath();
      context.fill();
    }
  }

  /** Project a point in the valley onto the screen. Returns { x, y, p } (p = nearness). */
  function makeProject(plane, vx, hy) {
    return function project(distance, lateral, alt) {
      const d = Math.max(0, distance - plane.distance);
      const p = 1 / (1 + d / 180);
      const relLat = lateral - plane.lateral;
      return {
        x: vx + relLat * 1.15 * p,
        y: hy + (plane.alt - alt) * 1.5 * p + 26 * p,
        p,
      };
    };
  }

  function drawGround(terrain, plane, project, vx, hy) {
    // The valley floor: warm lit band at the horizon falling to dark foreground.
    const g = context.createLinearGradient(0, hy, 0, FIELD.height);
    g.addColorStop(0, PALETTE.valleyLit);
    g.addColorStop(0.45, PALETTE.valleyFloor);
    g.addColorStop(1, '#241d18');
    context.fillStyle = g;
    context.beginPath();
    context.moveTo(0, FIELD.height);
    context.lineTo(FIELD.width, FIELD.height);
    context.lineTo(FIELD.width, hy + 34);
    context.lineTo(0, hy + 34);
    context.closePath();
    context.fill();
    // Slope wedges left and right, rising toward the ridge walls.
    const slope = (left) => {
      const grad = context.createLinearGradient(left ? 0 : FIELD.width, hy, vx, FIELD.height);
      grad.addColorStop(0, PALETTE.rock);
      grad.addColorStop(1, '#1c2233');
      context.fillStyle = grad;
      context.beginPath();
      if (left) {
        context.moveTo(0, hy + 30);
        context.lineTo(vx - 150, hy + 8);
        context.lineTo(vx - 330, FIELD.height);
        context.lineTo(0, FIELD.height);
      } else {
        context.moveTo(FIELD.width, hy + 30);
        context.lineTo(vx + 150, hy + 8);
        context.lineTo(vx + 330, FIELD.height);
        context.lineTo(FIELD.width, FIELD.height);
      }
      context.closePath();
      context.fill();
    };
    slope(true);
    slope(false);
    // Frozen lakes: pale ovals on the floor.
    for (const lake of terrain.lakes) {
      if (lake.distance < plane.distance - 50 || lake.distance > plane.distance + 1600) continue;
      const c = project(lake.distance, lake.lateral, lake.alt);
      const rx = lake.radius * 1.15 * c.p;
      context.fillStyle = PALETTE.lake;
      context.beginPath();
      context.ellipse(c.x, c.y, Math.max(2, rx), Math.max(1.5, rx * 0.3), 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = PALETTE.lakeLine;
      context.lineWidth = 1;
      context.stroke();
    }
  }

  function drawStrip(strip, plane, project) {
    if (strip.distance < plane.distance - 200 || strip.distance > plane.distance + 1800) return;
    const half = strip.length / 2;
    const near = project(strip.distance - half, strip.lateral, strip.alt);
    const far = project(strip.distance + half, strip.lateral, strip.alt);
    const nearL = project(strip.distance - half, strip.lateral - 13, strip.alt);
    const nearR = project(strip.distance - half, strip.lateral + 13, strip.alt);
    const farL = project(strip.distance + half, strip.lateral - 13, strip.alt);
    const farR = project(strip.distance + half, strip.lateral + 13, strip.alt);
    context.fillStyle = PALETTE.strip;
    context.beginPath();
    context.moveTo(nearL.x, nearL.y);
    context.lineTo(farL.x, farL.y);
    context.lineTo(farR.x, farR.y);
    context.lineTo(nearR.x, nearR.y);
    context.closePath();
    context.fill();
    // Centreline dashes and the threshold bars.
    context.strokeStyle = PALETTE.stripLine;
    context.lineWidth = Math.max(1, 3 * near.p);
    context.beginPath();
    const steps = 6;
    for (let i = 0; i < steps; i += 1) {
      const d0 = strip.distance - half + (i / steps) * strip.length;
      const d1 = d0 + strip.length / steps / 2;
      const a = project(d0, strip.lateral, strip.alt);
      const b = project(d1, strip.lateral, strip.alt);
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
    }
    context.stroke();
    // Windsock at the strip's near end.
    const sock = project(strip.distance - half - 18, strip.lateral + 26, strip.alt + 6);
    context.strokeStyle = '#d8d2c2';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(sock.x, sock.y);
    context.lineTo(sock.x, sock.y - 16 * sock.p - 6);
    context.stroke();
    context.fillStyle = PALETTE.target;
    context.beginPath();
    context.moveTo(sock.x, sock.y - 16 * sock.p - 6);
    context.lineTo(sock.x + 14 * sock.p + 4, sock.y - 14 * sock.p - 4);
    context.lineTo(sock.x, sock.y - 10 * sock.p - 2);
    context.closePath();
    context.fill();
    return { near, far };
  }

  function drawHut(terrain, plane, project) {
    const hut = terrain.hut;
    if (hut.distance < plane.distance - 80 || hut.distance > plane.distance + 1600) return;
    const c = project(hut.distance, hut.lateral, hut.alt);
    const s = Math.max(0.25, c.p * 2.2);
    // The refuge hut: stone base, steep snow roof, one lit window.
    context.fillStyle = '#6b5a48';
    context.fillRect(c.x - 16 * s, c.y - 14 * s, 32 * s, 14 * s);
    context.fillStyle = PALETTE.snow;
    context.beginPath();
    context.moveTo(c.x - 20 * s, c.y - 14 * s);
    context.lineTo(c.x, c.y - 30 * s);
    context.lineTo(c.x + 20 * s, c.y - 14 * s);
    context.closePath();
    context.fill();
    context.fillStyle = '#ffd9a0';
    context.fillRect(c.x - 3 * s, c.y - 10 * s, 6 * s, 7 * s);
    // The drop target: an orange ring on the snow beside the hut.
    const t = project(hut.distance + 10, hut.lateral - 40, hut.alt);
    context.strokeStyle = PALETTE.target;
    context.lineWidth = Math.max(2, 5 * t.p);
    context.beginPath();
    context.ellipse(t.x, t.y, 46 * t.p + 6, 14 * t.p + 2, 0, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.target;
    context.beginPath();
    context.arc(t.x, t.y, Math.max(2, 5 * t.p), 0, Math.PI * 2);
    context.fill();
  }

  function drawPines(terrain, plane, project) {
    for (const pine of terrain.pines) {
      if (pine.distance < plane.distance - 40 || pine.distance > plane.distance + 1500) continue;
      const c = project(pine.distance, pine.lateral, pine.alt);
      const h = pine.size * c.p * 2.4;
      if (h < 2) continue;
      const lit = pine.lateral < 0;
      context.fillStyle = lit ? PALETTE.pineLit : PALETTE.pine;
      context.beginPath();
      context.moveTo(c.x - h * 0.42, c.y);
      context.lineTo(c.x, c.y - h);
      context.lineTo(c.x + h * 0.42, c.y);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(232, 236, 247, 0.75)';
      context.beginPath();
      context.moveTo(c.x - h * 0.2, c.y - h * 0.55);
      context.lineTo(c.x, c.y - h);
      context.lineTo(c.x + h * 0.2, c.y - h * 0.55);
      context.closePath();
      context.fill();
    }
  }

  function drawRing(ring, plane, project, next) {
    if (ring.distance < plane.distance - 30 || ring.distance > plane.distance + 1800) return;
    const c = project(ring.distance, ring.lateral, ring.alt);
    const r = Math.max(4, ring.radius * 3.4 * c.p);
    const color = ring.passed ? PALETTE.ringDone : next ? PALETTE.ring : 'rgba(255, 176, 58, 0.55)';
    context.strokeStyle = color;
    context.lineWidth = Math.max(2, 7 * c.p + 1.5);
    context.beginPath();
    context.arc(c.x, c.y, r, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 0.25;
    context.lineWidth = Math.max(3, 14 * c.p + 2);
    context.beginPath();
    context.arc(c.x, c.y, r, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
    if (next) {
      text(`${Math.round((ring.distance - plane.distance) / 100) / 10} km`, c.x, c.y - r - 10, 18, PALETTE.amber, 'center', 'alphabetic');
    }
  }

  function drawCrates(flight, plane, project) {
    for (const crate of flight.state.fallingCrates) {
      if (crate.landed) {
        const c = project(crate.distance, crate.lateral, terrainFloorOf(crate));
        context.fillStyle = '#8a6a3c';
        context.fillRect(c.x - 6, c.y - 8, 12, 8);
        continue;
      }
      const c = project(crate.distance, crate.lateral, crate.alt);
      // Parachute canopy, then the crate swinging under it.
      context.fillStyle = '#e8e0cc';
      context.beginPath();
      context.arc(c.x, c.y - 12, 12, Math.PI, 0);
      context.closePath();
      context.fill();
      context.strokeStyle = '#8a6a3c';
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(c.x - 11, c.y - 12);
      context.lineTo(c.x - 5, c.y + 2);
      context.moveTo(c.x + 11, c.y - 12);
      context.lineTo(c.x + 5, c.y + 2);
      context.stroke();
      context.fillStyle = '#a87c3f';
      context.fillRect(c.x - 6, c.y, 12, 10);
    }
    function terrainFloorOf(crate) {
      return crate.alt;
    }
  }

  function drawFog(hy) {
    context.fillStyle = PALETTE.fog;
    context.fillRect(-40, hy + 150, FIELD.width + 80, 24);
    context.fillStyle = PALETTE.fogDeep;
    context.fillRect(-40, hy + 250, FIELD.width + 80, 36);
  }

  // --- the aeroplane ------------------------------------------------------

  /** The bush plane from just behind and above: high wing, cream-and-red fuselage, skis. */
  function drawPlane(plane, time) {
    const cx = FIELD.width / 2;
    const cy = 498 + Math.sin(time * 1.7) * 2 - plane.pitch * 60;
    context.save();
    context.translate(cx, cy);
    context.rotate(plane.roll * 0.9);
    // Propeller disc, a faint blur at the far nose.
    const prop = 0.35 + 0.65 * Math.abs(Math.sin(plane.propAngle));
    context.fillStyle = `rgba(220, 225, 235, ${0.10 + 0.10 * prop})`;
    context.beginPath();
    context.ellipse(0, -118, 14, 52, 0, 0, Math.PI * 2);
    context.fill();
    // Tail fin and stabiliser (the far end, up-screen).
    context.fillStyle = PALETTE.planeRed;
    context.beginPath();
    context.moveTo(-8, -96);
    context.lineTo(0, -148);
    context.lineTo(10, -96);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.planeDark;
    context.beginPath();
    context.moveTo(-64, -92);
    context.lineTo(64, -92);
    context.lineTo(52, -78);
    context.lineTo(-52, -78);
    context.closePath();
    context.fill();
    // Fuselage: wide at the near end, tapering to the tail.
    const fus = context.createLinearGradient(-34, 0, 34, 0);
    fus.addColorStop(0, PALETTE.planeRed);
    fus.addColorStop(0.35, PALETTE.planeCream);
    fus.addColorStop(0.65, PALETTE.planeCream);
    fus.addColorStop(1, PALETTE.planeRed);
    context.fillStyle = fus;
    context.beginPath();
    context.moveTo(-30, 52);
    context.quadraticCurveTo(-36, -30, -14, -92);
    context.lineTo(14, -92);
    context.quadraticCurveTo(36, -30, 30, 52);
    context.quadraticCurveTo(0, 64, -30, 52);
    context.closePath();
    context.fill();
    // Cabin windows and the red cheatline.
    context.fillStyle = '#20283a';
    roundRect(-22, -58, 44, 20, 6);
    context.fill();
    context.fillStyle = PALETTE.planeRed;
    context.fillRect(-32, -8, 64, 7);
    // High wing across the top, with nav lights at the tips.
    context.fillStyle = PALETTE.planeCream;
    context.beginPath();
    context.moveTo(-150, -66);
    context.lineTo(150, -66);
    context.lineTo(138, -44);
    context.lineTo(-138, -44);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.planeRed;
    context.fillRect(-150, -66, 150, 6);
    context.fillRect(0, -66, 150, 6);
    context.fillStyle = '#ff5a4d';
    context.beginPath();
    context.arc(-150, -55, 5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#7ee787';
    context.beginPath();
    context.arc(150, -55, 5, 0, Math.PI * 2);
    context.fill();
    // Skis under the belly.
    context.fillStyle = PALETTE.planeDark;
    roundRect(-26, 58, 20, 10, 4);
    context.fill();
    roundRect(6, 58, 20, 10, 4);
    context.fill();
    context.restore();
  }

  /** Cockpit view: the nose, the prop blur and the glareshield over the world. */
  function drawCockpitFrame(plane) {
    // Nose cowling at the bottom centre, prop blur above it.
    context.fillStyle = '#3a2e26';
    context.beginPath();
    context.moveTo(FIELD.width / 2 - 190, FIELD.height);
    context.quadraticCurveTo(FIELD.width / 2, 480, FIELD.width / 2 + 190, FIELD.height);
    context.closePath();
    context.fill();
    context.fillStyle = `rgba(220, 225, 235, ${0.08 + 0.06 * Math.abs(Math.sin(plane.propAngle))})`;
    context.beginPath();
    context.ellipse(FIELD.width / 2, 430, 26, 150, 0, 0, Math.PI * 2);
    context.fill();
    // Windshield posts.
    context.fillStyle = '#141824';
    context.fillRect(0, 0, 26, FIELD.height);
    context.fillRect(FIELD.width - 26, 0, 26, FIELD.height);
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(FIELD.width, 0);
    context.lineTo(FIELD.width, 26);
    context.lineTo(0, 26);
    context.closePath();
    context.fill();
  }

  // --- instruments --------------------------------------------------------

  function drawDial(cx, cy, r, label, valueText, fraction, ticks, danger) {
    // Lit face.
    const glow = context.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    glow.addColorStop(0, '#2a3352');
    glow.addColorStop(1, PALETTE.dialFace);
    context.fillStyle = glow;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.dialGlow;
    context.globalAlpha = 0.85;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
    // Ticks around the rim.
    context.strokeStyle = PALETTE.muted;
    context.lineWidth = 1.5;
    for (let i = 0; i < ticks; i += 1) {
      const a = (-210 + (i / (ticks - 1)) * 240) * (Math.PI / 180);
      const x0 = cx + Math.cos(a) * (r - 4);
      const y0 = cy + Math.sin(a) * (r - 4);
      const x1 = cx + Math.cos(a) * (r - 11);
      const y1 = cy + Math.sin(a) * (r - 11);
      context.beginPath();
      context.moveTo(x0, y0);
      context.lineTo(x1, y1);
      context.stroke();
    }
    // Needle.
    const angle = (-210 + Math.max(0, Math.min(1, fraction)) * 240) * (Math.PI / 180);
    context.strokeStyle = danger ? PALETTE.red : PALETTE.needle;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(cx + Math.cos(angle) * (r - 14), cy + Math.sin(angle) * (r - 14));
    context.stroke();
    context.fillStyle = PALETTE.needle;
    context.beginPath();
    context.arc(cx, cy, 4, 0, Math.PI * 2);
    context.fill();
    text(label, cx, cy + r + 16, 14, PALETTE.muted, 'center', 'alphabetic');
    text(valueText, cx, cy + 6, 15, PALETTE.text, 'center', 'alphabetic');
  }

  function drawDials(plane, flight, big) {
    const r = big ? 46 : 34;
    const y = big ? FIELD.height - 108 : FIELD.height - 58;
    const gap = big ? 118 : 92;
    const cx0 = FIELD.width / 2 - gap * 2.5;
    const altFt = Math.round(plane.alt * M_TO_FT);
    const spdKt = Math.round(plane.speed * MS_TO_KT);
    const vsFpm = Math.round(plane.verticalSpeed * M_TO_FT * 60);
    const hdg = ((Math.round(plane.heading) % 360) + 360) % 360;
    const fuelFrac = plane.fuel / PLANE.fuelCapacity;
    const rpmFrac = plane.engineOut ? 0.05 : 0.2 + plane.throttle * 0.8;
    drawDial(cx0, y, r, 'AIRSPEED kt', String(spdKt), spdKt / 120, 7, plane.stalled);
    drawDial(cx0 + gap, y, r, 'ALT ft', String(altFt), Math.min(1, altFt / 9000), 7, false);
    drawDial(cx0 + gap * 2, y, r, 'HEADING', `${hdg}°`, hdg / 360, 12, false);
    drawDial(cx0 + gap * 3, y, r, 'VERT fpm', String(vsFpm), Math.min(1, Math.max(0, (vsFpm + 1200) / 2400)), 7, vsFpm < -900);
    drawDial(cx0 + gap * 4, y, r, 'FUEL', `${Math.round(fuelFrac * 100)}%`, fuelFrac, 7, fuelFrac < 0.2);
    drawDial(cx0 + gap * 5, y, r, 'RPM', `${Math.round(rpmFrac * 100)}%`, rpmFrac, 7, false);
    if (big) {
      // Glareshield above the big dials.
      context.fillStyle = '#141824';
      context.fillRect(0, FIELD.height - 178, FIELD.width, 26);
    }
  }

  // --- HUD ----------------------------------------------------------------

  function drawHud(plane, flight, terrain, wind, camera, muted) {
    const altFt = Math.round(plane.alt * M_TO_FT);
    const aglFt = Math.max(0, Math.round((plane.alt - terrain.floorAt(plane.distance)) * M_TO_FT));
    const spdKt = Math.round(plane.speed * MS_TO_KT);
    const hdg = ((Math.round(plane.heading) % 360) + 360) % 360;
    // Left glass: the three numbers that matter most, each in its own column.
    glassPanel(16, 14, 360, 100);
    text('ALT', 34, 40, 13, PALETTE.muted, 'left', 'alphabetic');
    text(`${altFt}`, 34, 76, 28, PALETTE.text, 'left', 'alphabetic');
    text(`${aglFt} AGL`, 34, 96, 13, PALETTE.muted, 'left', 'alphabetic');
    text('SPD', 158, 40, 13, PALETTE.muted, 'left', 'alphabetic');
    text(`${spdKt}`, 158, 76, 28, PALETTE.text, 'left', 'alphabetic');
    text('kt', 206, 76, 15, PALETTE.muted, 'left', 'alphabetic');
    text('HDG', 268, 40, 13, PALETTE.muted, 'left', 'alphabetic');
    text(`${String(hdg).padStart(3, '0')}°`, 268, 76, 28, PALETTE.text, 'left', 'alphabetic');
    // Right glass: fuel, throttle, clock, score.
    glassPanel(FIELD.width - 346, 14, 330, 100);
    const fuelFrac = plane.fuel / PLANE.fuelCapacity;
    text('FUEL', FIELD.width - 328, 40, 13, fuelFrac < 0.2 ? PALETTE.red : PALETTE.muted, 'left', 'alphabetic');
    context.fillStyle = '#20283a';
    roundRect(FIELD.width - 328, 48, 130, 12, 6);
    context.fill();
    context.fillStyle = fuelFrac < 0.2 ? PALETTE.red : PALETTE.amber;
    if (fuelFrac > 0) {
      roundRect(FIELD.width - 328, 48, Math.max(8, 130 * fuelFrac), 12, 6);
      context.fill();
    }
    text('THR', FIELD.width - 182, 40, 13, PALETTE.muted, 'left', 'alphabetic');
    context.fillStyle = '#20283a';
    roundRect(FIELD.width - 182, 48, 130, 12, 6);
    context.fill();
    context.fillStyle = PALETTE.green;
    if (plane.throttle > 0) {
      roundRect(FIELD.width - 182, 48, Math.max(8, 130 * plane.throttle), 12, 6);
      context.fill();
    }
    const mm = Math.floor(Math.max(0, flight.state.timeLeft) / 60);
    const ss = Math.floor(Math.max(0, flight.state.timeLeft) % 60);
    text(`TIME ${mm}:${String(ss).padStart(2, '0')}`, FIELD.width - 328, 96, 16, flight.state.timeLeft < 30 ? PALETTE.red : PALETTE.text, 'left', 'alphabetic');
    text(`SCORE ${flight.state.score}`, FIELD.width - 130, 96, 16, PALETTE.amber, 'right', 'alphabetic');
    // Centre: mission name and what is left to do.
    const mission = flight.state.mission;
    let objective = '';
    if (mission.id === 0) objective = flight.state.pickedUp ? 'Climber aboard — land at BASE' : 'Land on the HIGH strip (6.2 km)';
    else if (mission.id === 1) objective = `Crates on target: ${flight.state.cratesHit}/${mission.crates} — then land at BASE`;
    else objective = `Rings: ${flight.state.ringsPassed}/${mission.rings} — then land at BASE`;
    text(mission.name.toUpperCase(), FIELD.width / 2, 34, 20, PALETTE.text, 'center', 'alphabetic');
    text(objective, FIELD.width / 2, 58, 15, PALETTE.muted, 'center', 'alphabetic');
    // Wind arrow and stall warning.
    const windArrow = wind.cross > 1 ? '→' : wind.cross < -1 ? '←' : '·';
    text(`WIND ${windArrow} ${Math.abs(Math.round(wind.cross * 1.94))} kt`, FIELD.width / 2, 84, 14, PALETTE.muted, 'center', 'alphabetic');
    if (plane.stalled && !plane.onGround) {
      text('STALL — NOSE DOWN, THROTTLE UP', FIELD.width / 2, 150, 26, PALETTE.red, 'center', 'alphabetic');
    }
    if (plane.onGround && plane.landedStrip) {
      text(`ON ${plane.landedStrip.name} STRIP — refuelling… throttle up to depart`, FIELD.width / 2, 640, 17, PALETTE.green, 'center', 'alphabetic');
    }
    if (flight.state.messageTime > 0) {
      text(flight.state.message, FIELD.width / 2, 116, 18, PALETTE.amber, 'center', 'alphabetic');
    }
    text(camera === 'cockpit' ? 'VIEW COCKPIT [C]' : 'VIEW CHASE [C]', 16, FIELD.height - 16, 13, PALETTE.muted, 'left', 'alphabetic');
    text(muted ? 'SOUND OFF [M]' : 'SOUND ON [M]', FIELD.width - 16, FIELD.height - 16, 13, PALETTE.muted, 'right', 'alphabetic');
  }

  // --- panels -------------------------------------------------------------

  function drawPanel(title, lines, prompt, accent) {
    const width = 780;
    const height = 150 + lines.length * 30 + 66;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    glassPanel(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 12);
    context.stroke();
    text(title, FIELD.width / 2, y + 60, 40, PALETTE.text, 'center', 'alphabetic');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 108 + i * 30, 17, PALETTE.muted, 'center', 'alphabetic');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 20, PALETTE.amber, 'center', 'alphabetic');
  }

  function drawTitle(flight, bestTimes) {
    const mission = flight.state.mission;
    const lines = [
      'A bush plane, a dawn valley, three sorties. Fly smooth, mind the fuel,',
      'land soft on the mountain strips — the ridges forgive nothing.',
      '',
      `1 — ${MISSIONS[0].name}   ${bestTimes[0] ? `best ${bestTimes[0]}` : 'not flown yet'}`,
      `2 — ${MISSIONS[1].name}   ${bestTimes[1] ? `best ${bestTimes[1]}` : 'not flown yet'}`,
      `3 — ${MISSIONS[2].name}   ${bestTimes[2] ? `best ${bestTimes[2]}` : 'not flown yet'}`,
      '',
      `Selected: ${mission.name} — ${mission.goal}`,
      'W/S or ↑/↓ throttle · A/D or ←/→ turn · X drop crate · C camera · P pause',
    ];
    drawPanel('ALPINE DAWN RESCUE', lines, 'Press Space or click to fly — 1, 2 or 3 picks a mission');
  }

  // --- the frame ----------------------------------------------------------

  /** Paint one frame: the valley, the plane, the instruments, then the HUD or a panel. */
  function draw(view) {
    const { plane, flight, terrain, screen, best, camera, time, wind, muted } = view;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const vx = FIELD.width / 2 + (plane.heading - 90) * 6 - plane.lateral * 0.05;
    const hy = 308 + plane.pitch * 260 - (plane.alt - terrain.floorAt(plane.distance)) * 0.12;
    const project = makeProject(plane, vx, hy);

    // The world tilts with the bank; the HUD never does.
    context.save();
    context.translate(FIELD.width / 2, 430);
    context.rotate(-plane.roll * 0.25);
    context.translate(-FIELD.width / 2, -430);
    drawSky(vx, hy);
    drawRidge(vx, hy, { color: PALETTE.ridgeFar, height: 210, drop: -14, parallax: 0.4, shift: 1.2, seed: 3 }, plane);
    drawSun(vx, hy);
    drawRidge(vx, hy, { color: PALETTE.ridgeMid, height: 150, drop: 2, parallax: 0.8, shift: 2.4, seed: 41 }, plane);
    drawRidge(vx, hy, { color: PALETTE.ridgeNear, height: 96, drop: 16, parallax: 1.4, shift: 4, seed: 97 }, plane);
    drawGround(terrain, plane, project, vx, hy);
    for (const strip of terrain.strips) drawStrip(strip, plane, project);
    drawHut(terrain, plane, project);
    drawPines(terrain, plane, project);
    const nextRing = terrain.rings.find((r) => !r.passed && r.distance > plane.distance - 20);
    for (const ring of terrain.rings) {
      if (flight.state.mission.rings > 0) drawRing(ring, plane, project, ring === nextRing);
    }
    drawCrates(flight, plane, project);
    // Distance markers for the strips, so the pilot can see home and the goal.
    for (const strip of terrain.strips) {
      if (strip.distance < plane.distance - 100 || strip.distance > plane.distance + 2000) continue;
      const m = project(strip.distance, strip.lateral, strip.alt + 40);
      text(`${strip.name} ${Math.round((strip.distance - plane.distance) / 100) / 10} km`, m.x, m.y, 16, PALETTE.text, 'center', 'alphabetic');
    }
    drawFog(hy);
    context.restore();

    if (screen === SCREEN_TITLE) {
      drawPlane({ ...plane, roll: 0, pitch: 0, propAngle: plane.propAngle }, time);
      drawDials(plane, flight, false);
      drawTitle(flight, best);
      return;
    }
    if (camera === 'cockpit') {
      drawCockpitFrame(plane);
      drawDials(plane, flight, true);
    } else {
      drawPlane(plane, time);
      drawDials(plane, flight, false);
    }
    drawHud(plane, flight, terrain, wind, camera, muted);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The valley waits. The fuel does not burn while you think.'], 'Press P to keep flying');
    } else if (screen === SCREEN_OVER) {
      drawPanel('Down in the valley', [`Score ${flight.state.score}`, flight.state.message], 'Press Space to fly again — R restarts the mission', PALETTE.red);
    } else if (screen === SCREEN_COMPLETE) {
      const mission = flight.state.mission;
      const mins = Math.floor(flight.state.elapsed / 60);
      const secs = Math.floor(flight.state.elapsed % 60);
      const bestLine = best[mission.id] ? `Best time for ${mission.name}: ${best[mission.id]}` : '';
      drawPanel('Mission complete', [`Score ${flight.state.score}`, `Time ${mins}:${String(secs).padStart(2, '0')} — ${mission.name}`, bestLine], 'Press Space to fly again', PALETTE.green);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
