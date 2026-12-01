import { abs, buffer, clamp, dt, exp, floor, fract, max, min, mix, picture, scene, shader, sin, size, smoothstep, sqrt, step, time, values, vec2, vec3, vec4 } from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// Mount Everest as flat 2D illustration: crisp low-poly peaks with solid lit and shaded
// faces, flat falling snow, a flat sun or moon. Everything still moves.
//   level -> how hard it snows (session context)
//   wx    -> how stormy the weather is (5-hour usage), with a slow random drift
//   tod   -> hour of day, 0 to 24: night, sunrise, day, sunset, night
//   the wind drifts by itself, stronger as the weather worsens
const v = values({ level: [0, 100], tod: [0, 24], wx: [0, 100] })

function hash(x: number, y: number): number {
  return fract(sin(x * 127.1 + y * 311.7) * 43758.5453)
}

// Round stars with a soft glow. The centre sits well inside its cell so the glow is never cut square.
function starLayer(sx: number, sy: number, cell: number, chance: number, seed: number, core: number, glow: number): number {
  const gx = floor(sx / cell)
  const gy = floor(sy / cell)
  const h = hash(gx + seed, gy)
  const cx = (0.3 + 0.4 * hash(gx, gy + seed + 5)) * cell
  const cy = (0.3 + 0.4 * hash(gx + 7, gy + seed)) * cell
  const dx = sx - gx * cell - cx
  const dy = sy - gy * cell - cy
  const d = sqrt(dx * dx + dy * dy)
  const mag = 0.4 + 0.6 * hash(gx + 3, gy + seed + 3)
  const beat = 0.8 + 0.2 * sin(time * (0.5 + 1.3 * hash(gx, gy + 1)) + h * 40)
  const rg = glow * (0.6 + 0.4 * mag)
  const body = smoothstep(core, core * 0.35, d) + exp(-(d * d) / (rg * rg)) * 0.4

  return step(1 - chance, h) * body * mag * beat
}

// A snowflake as the eye sees it: a soft white blob, a bright core fading to nothing.
// Far flakes are small and crisp, near ones large and soft, like out-of-focus bokeh.
function puff(x: number, y: number, r: number, soft: number): number {
  const d = sqrt(x * x + y * y)
  const t = smoothstep(r, r * (1 - soft), d)

  return t * t * (3 - 2 * t) * 0.5 + t * smoothstep(r * 0.45, 0, d) * 0.5
}

// Snow offset, accumulated frame by frame so changes of wind or speed never make flakes jump.
const drift: Buffer = buffer({ size: [1, 1], float: 32 }, p => {
  const prev = drift.at(vec2(0, 0))
  const lvl = v.level
  const ww = clamp(v.wx * 0.01 + 0.18 * sin(time * 0.05) + 0.12 * sin(time * 0.113 + 1.7), 0, 1)
  const windX = 14 + ww * 70

  return vec4(prev.x + windX * dt, prev.y + (24 + lvl * 0.4) * dt, 0, 1)
})

// Palette for night, dawn and day, blended by the hour.
function pal(n: vec3, d: vec3, w: vec3, k: number, ag: number): vec3 {
  return vec3(mix(vec3(mix(n, d, k)), w, ag * 0.8))
}

const everest = picture(p => {
  const scl = max(size.x / 1200, size.y / 800)
  const offX = (size.x - 1200 * scl) * 0.5
  const offY = (size.y - 800 * scl) * 0.5
  const sx = (p.uv.x * size.x - offX) / scl
  const sy = ((1 - p.uv.y) * size.y - offY) / scl

  const tod = v.tod
  const level = v.level
  const w = clamp(v.wx * 0.01 + 0.18 * sin(time * 0.05) + 0.12 * sin(time * 0.113 + 1.7), 0, 1)
  const storm = smoothstep(0.5, 1, w)
  const k = smoothstep(4.6, 7.4, tod) * (1 - smoothstep(16.6, 19.4, tod))
  const dawnGlow = smoothstep(4.8, 6.2, tod) * (1 - smoothstep(7.6, 9.4, tod))
  const duskGlow = smoothstep(15.6, 17.6, tod) * (1 - smoothstep(19.0, 20.4, tod))
  const ag = max(dawnGlow, duskGlow)
  const night = 1 - k
  const grey = vec3(0.5, 0.54, 0.62)

  // Sky: flat bands.
  const hz = floor(clamp(sy / 640, 0, 1) * 6) / 6
  const skyTop = pal(vec3(0.02, 0.04, 0.12), vec3(0.05, 0.26, 0.66), vec3(0.22, 0.2, 0.5), k, ag)
  const skyLow = pal(vec3(0.06, 0.09, 0.22), vec3(0.34, 0.6, 0.88), vec3(0.95, 0.55, 0.42), k, ag)
  let col = vec3(mix(skyTop, skyLow, hz))
  col = vec3(mix(col, grey * (0.3 + 0.7 * k), storm * 0.7))

  // Stars (night): round, a soft glow each, uneven brightness, a slow gentle twinkle.
  const starWarm = vec3(mix(vec3(0.82, 0.9, 1), vec3(1, 0.93, 0.82), fract(floor(sx / 24) * 0.37 + floor(sy / 24) * 0.61)))
  const stars = clamp(starLayer(sx, sy, 24, 0.05, 1, 1.9, 7) + starLayer(sx, sy, 10, 0.012, 9, 0.9, 2.6), 0, 1)
  col = vec3(mix(col, starWarm, stars * night * (1 - storm) * smoothstep(560, 220, sy)))

  // Aurora (night): two flat curtains in three bands of brightness, brighter as the context fills.
  const yc1 = 190 + 38 * sin(sx * 0.006 + time * 0.15) + 18 * sin(sx * 0.014 - time * 0.1)
  const yc2 = 270 + 30 * sin(sx * 0.005 - time * 0.12 + 2) + 14 * sin(sx * 0.012 + time * 0.09)
  const ray = 0.75 + 0.25 * sin(sx * 0.17 + 3 * sin(time * 0.3))
  const u1 = sy - yc1
  const u2 = sy - yc2
  const au1 = smoothstep(-95, -2, u1) * (1 - smoothstep(-2, 9, u1))
  const au2 = smoothstep(-70, -2, u2) * (1 - smoothstep(-2, 8, u2)) * 0.7
  const aq = floor(clamp(max(au1, au2) * ray, 0, 1) * 3 + 0.5) / 3
  const auCol = vec3(mix(vec3(0.2, 0.92, 0.62), vec3(0.58, 0.36, 0.92), smoothstep(120, 300, sy)))
  col = vec3(mix(col, auCol, aq * 0.6 * (0.4 + 0.6 * level * 0.01) * night * (1 - storm)))

  // Sun (rising from the left) and moon: flat discs with flat halos.
  const arc = clamp(1 - ((tod - 12) / 7.2) * ((tod - 12) / 7.2), 0, 1)
  const sunX = 120 + (tod - 4.8) * 66
  const sunY = 540 - 440 * arc
  const sdx = sx - sunX
  const sdy = sy - sunY
  const sd = sqrt(sdx * sdx + sdy * sdy)
  const sunUp = smoothstep(4.8, 5.6, tod) * (1 - smoothstep(18.4, 19.2, tod)) * (1 - 0.85 * storm)
  const sunC = vec3(mix(vec3(1, 0.95, 0.7), vec3(1, 0.72, 0.5), ag))
  col = vec3(mix(col, sunC, smoothstep(92, 90, sd) * 0.12 * sunUp))
  col = vec3(mix(col, sunC, smoothstep(62, 60, sd) * 0.22 * sunUp))
  col = vec3(mix(col, sunC, smoothstep(37, 35, sd) * sunUp))
  const mdx = sx - 230
  const mdy = sy - 150
  const md = sqrt(mdx * mdx + mdy * mdy)
  const moon = smoothstep(28, 26, md) * night * (1 - storm)
  col = vec3(mix(col, vec3(0.92, 0.94, 1), moon))
  col = vec3(mix(col, vec3(0.78, 0.82, 0.94), moon * smoothstep(7, 6, sqrt((sx - 222) * (sx - 222) + (sy - 142) * (sy - 142)))))


  // The Everest massif, traced from the reference photo. The SVG layer holds five flat tones,
  // encoded in the red channel; each is painted in the colours of the hour and the weather.
  const sm = scene.sample(p.uv)
  const m = clamp((sm.a - 0.97) / 0.03, 0, 1)
  const e = clamp(((sm.r / max(m, 0.02)) * 255 - 40) / 50 + 1, 1, 5)
  const c1 = pal(vec3(0.07, 0.09, 0.19), vec3(0.14, 0.18, 0.32), vec3(0.26, 0.22, 0.38), k, ag)
  const c2 = pal(vec3(0.15, 0.2, 0.36), vec3(0.28, 0.36, 0.6), vec3(0.46, 0.4, 0.64), k, ag)
  const c3 = pal(vec3(0.24, 0.3, 0.55), vec3(0.58, 0.69, 0.9), vec3(0.78, 0.62, 0.78), k, ag)
  const c4 = pal(vec3(0.48, 0.58, 0.84), vec3(0.88, 0.93, 1), vec3(1, 0.76, 0.72), k, ag)
  const c5 = pal(vec3(0.62, 0.72, 0.92), vec3(1, 1, 1), vec3(1, 0.88, 0.8), k, ag)
  let face = vec3(mix(c1, c2, clamp(e - 1, 0, 1)))
  face = vec3(mix(face, c3, clamp(e - 2, 0, 1)))
  face = vec3(mix(face, c4, clamp(e - 3, 0, 1)))
  face = vec3(mix(face, c5, clamp(e - 4, 0, 1)))
  face = vec3(mix(face, grey * (0.2 + 0.55 * k), storm * 0.35))
  // Alpenglow: at sunrise and sunset the high faces catch pink-orange while the lower slopes stay cold.
  face = vec3(mix(face, vec3(1, 0.56, 0.42), ag * 0.4 * clamp(e - 3, 0, 1) * (1 - storm)))
  col = vec3(mix(col, face, m))

  // Avalanche: a slab breaks near the summit and slides down the face, trailing a powder cloud.
  // It happens more often and runs longer as the 5-hour usage rises.
  const period = 34 - 24 * clamp(v.wx * 0.01, 0, 1)
  const ph = fract(time / period)
  const rx = sx - 640
  const ry = sy - 240
  const along = rx * 0.2095 + ry * 0.9777
  const across = rx * 0.9777 - ry * 0.2095
  const front = ph * 560
  const tail = max(0, front - 170)
  const wob = 4 * sin(along * 0.045 + time)
  const slab = step(tail, along) * step(along, front) * smoothstep(7 + along * 0.1, 4 + along * 0.1, abs(across + wob))
  const runOn = 1 - smoothstep(0.42, 0.62, ph)
  const slabCol = pal(vec3(0.3, 0.38, 0.62), vec3(0.62, 0.72, 0.92), vec3(0.85, 0.66, 0.8), k, ag)
  col = vec3(mix(col, slabCol, slab * m * runOn * 0.9))
  const cdx = (sx - 640) - (front - 30) * 0.2095
  const cdy = (sy - 240) - (front - 30) * 0.9777
  const cr = 16 + ph * 70
  const cloud = smoothstep(cr, cr - 6, sqrt(cdx * cdx + cdy * cdy)) * step(0.02, ph) * (1 - smoothstep(0.5, 0.95, ph))
  col = vec3(mix(col, vec3(mix(vec3(0.7, 0.78, 0.95), vec3(1, 1, 1), k)), cloud * 0.65 * step(0.3, along + 400)))

  // Snowfall, driven by the context fill: three layers of soft snowflakes, nearer ones bigger and
  // faster. Nothing at 0%, a blizzard near 100%.
  const dens = level * 0.0011
  const off = drift.at(vec2(0, 0))
  let snow = 0

  const ua = sx - off.x * 0.5
  const va = sy - off.y * 0.55
  const ga = floor(ua / 16)
  const gb = floor(va / 16)
  const ax = fract(ua / 16) - (0.3 + 0.4 * hash(ga, gb + 7))
  const ay = fract(va / 16) - 0.5
  snow = max(snow, step(hash(ga, gb), dens) * puff(ax, ay, 0.15 + 0.07 * hash(ga + 5, gb), 0.45) * (0.55 + 0.45 * hash(ga, gb + 9)))

  const ub = sx - off.x * 0.8
  const vb = sy - off.y * 0.9
  const gc = floor(ub / 28)
  const gd = floor(vb / 28)
  const bx = fract(ub / 28) - (0.3 + 0.4 * hash(gc + 4, gd))
  const by = fract(vb / 28) - 0.5
  snow = max(snow, step(hash(gc + 11, gd), dens * 0.8) * puff(bx, by, 0.17 + 0.08 * hash(gc + 6, gd), 0.75) * (0.5 + 0.4 * hash(gc, gd + 13)))

  const uc = sx - off.x * 1.2
  const vc = sy - off.y * 1.4
  const ge = floor(uc / 52)
  const gf = floor(vc / 52)
  const ex = fract(uc / 52) - (0.3 + 0.4 * hash(ge, gf + 2))
  const ey = fract(vc / 52) - 0.5
  snow = max(snow, step(hash(ge + 23, gf), dens * 0.55) * puff(ex, ey, 0.17 + 0.09 * hash(ge + 8, gf), 0.95) * (0.4 + 0.3 * hash(ge, gf + 17)))

  col = vec3(mix(col, vec3(1, 1, 1), snow * (0.45 + 0.55 * k)))

  // Storm veil: a flat grey band across the scene.
  col = vec3(mix(col, grey * (0.3 + 0.6 * k), smoothstep(0.82, 1, w) * 0.28))

  return vec4(col, 1)
})

export default shader({ fps: 30, passes: [drift, everest] })
