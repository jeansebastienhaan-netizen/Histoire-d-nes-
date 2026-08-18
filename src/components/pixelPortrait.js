// Moteur de portraits pixel « hi-bit » — JS pur, sans DOM.
// Produit un buffer RGBA à résolution logique (W×H), à mettre à l'échelle en
// nearest-neighbor (image-rendering: pixelated) côté rendu.
//
// Principe pixel art : chaque couleur de base a une rampe (ombre → base →
// lumière), la lumière vient du haut-droite, les transitions douces sont
// tramées (dithering en damier). Expressions : neutre / emu / rejoui / surpris.

export const PW = 44
export const PH = 52

function hexToRgb(hex) {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}
function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}
const BLACK = [16, 12, 26]
const WHITE = [255, 250, 240]
// Rampe à 5 crans autour d'une couleur de base.
function ramp(hex) {
  const base = hexToRgb(hex)
  return {
    deep: mix(base, BLACK, 0.42),
    shadow: mix(base, BLACK, 0.22),
    base,
    light: mix(base, WHITE, 0.2),
    hi: mix(base, WHITE, 0.42),
  }
}

function makeBuf() {
  return { w: PW, h: PH, px: new Uint8ClampedArray(PW * PH * 4) }
}
function put(buf, x, y, c, a = 255) {
  x = Math.round(x)
  y = Math.round(y)
  if (x < 0 || y < 0 || x >= buf.w || y >= buf.h) return
  const i = (y * buf.w + x) * 4
  const na = a / 255
  buf.px[i] = buf.px[i] * (1 - na) + c[0] * na
  buf.px[i + 1] = buf.px[i + 1] * (1 - na) + c[1] * na
  buf.px[i + 2] = buf.px[i + 2] * (1 - na) + c[2] * na
  buf.px[i + 3] = Math.min(255, buf.px[i + 3] + a)
}
function rect(buf, x0, y0, x1, y1, c, a) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(buf, x, y, c, a)
}
function inEllipse(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx
  const dy = (y - cy) / ry
  return dx * dx + dy * dy <= 1
}
function disc(buf, cx, cy, r, c, a) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(buf, x, y, c, a)
}
// Damier de dithering entre deux crans (t = proportion du cran clair).
function dither(x, y) {
  return (x + y) % 2 === 0
}

// ------- Dessin d'un visage -------
function drawFace(buf, spec, expr) {
  const skin = ramp(spec.skin || '#e8b088')
  const cx = 22
  const headCy = 23
  const rx = 13
  const ry = 16

  // Cou + épaules (base d'habit neutre pour cadrer le buste)
  const cloth = ramp(spec.cloth || '#3a3450')
  rect(buf, 15, 44, 29, PH - 1, skin.shadow)
  for (let y = 47; y < PH; y++)
    for (let x = 4; x < PW - 4; x++) {
      if (inEllipse(x, y, cx, 60, 22, 16)) put(buf, x, y, dither(x, y) ? cloth.base : cloth.shadow)
    }
  // Col
  rect(buf, 16, 46, 28, 48, cloth.light)

  // Tête : base, puis ombrage
  for (let y = 4; y < 46; y++)
    for (let x = 4; x < PW - 4; x++) {
      if (!inEllipse(x, y, cx, headCy, rx, ry)) continue
      // lumière haut-droite → ombre bas-gauche
      const nx = (x - cx) / rx
      const ny = (y - headCy) / ry
      const lightDir = -nx * 0.6 + -ny * 0.8 // >0 vers le haut-droite
      let c
      if (lightDir > 0.55) c = skin.hi
      else if (lightDir > 0.15) c = skin.light
      else if (lightDir > -0.35) c = skin.base
      else if (lightDir > -0.7) c = dither(x, y) ? skin.base : skin.shadow
      else c = skin.shadow
      put(buf, x, y, c)
    }
  // Oreilles
  disc(buf, 8, 27, 3, skin.base)
  disc(buf, 36, 27, 3, skin.light)
  disc(buf, 8, 27, 1.4, skin.shadow)
  disc(buf, 36, 27, 1.4, skin.shadow)

  // Joue ombrée (menton)
  for (let y = 34; y < 44; y++)
    for (let x = 4; x < PW - 4; x++)
      if (inEllipse(x, y, cx, headCy, rx, ry) && y > 36 && dither(x, y)) put(buf, x, y, skin.shadow, 90)

  // ------- Yeux -------
  const eyeY = 27
  const eyeL = 16
  const eyeR = 28
  const dark = [26, 20, 34]
  const closed = expr === 'cligne'
  const drawEye = (ex, wide, happy) => {
    if (closed) {
      // œil fermé : trait horizontal
      rect(buf, ex - 2, eyeY, ex + 2, eyeY, dark)
      return
    }
    if (happy) {
      // œil rieur : arc en U ouvert vers le haut « ‿ » (plus bas au centre)
      for (let dx = -2; dx <= 2; dx++) put(buf, ex + dx, eyeY + (2 - Math.abs(dx)) * 0.6, dark)
      return
    }
    const h = wide ? 3 : 2
    const w = 2
    // blanc léger
    rect(buf, ex - w, eyeY - 1, ex + w, eyeY + h - 2, [242, 238, 230])
    // pupille
    rect(buf, ex - 1, eyeY - 1, ex + 1, eyeY + h - 3, dark)
    // reflet
    put(buf, ex + 1, eyeY - 1, WHITE)
  }
  const wide = expr === 'surpris'
  const happy = expr === 'rejoui'
  drawEye(eyeL, wide, happy)
  drawEye(eyeR, wide, happy)

  // Sourcils
  const brow = ramp(spec.hair || '#5a3a22').deep
  const browY = expr === 'surpris' ? 22 : 23
  rect(buf, eyeL - 2, browY, eyeL + 2, browY, brow)
  rect(buf, eyeR - 2, browY, eyeR + 2, browY, brow)
  if (expr === 'emu') {
    // sourcils légèrement relevés au centre
    put(buf, eyeL + 2, browY - 1, brow)
    put(buf, eyeR - 2, browY - 1, brow)
  }

  // Nez
  put(buf, cx, 31, skin.shadow)
  put(buf, cx - 1, 32, skin.shadow, 120)

  // ------- Bouche -------
  const mouth = [150, 70, 66]
  if (expr === 'rejoui') {
    // sourire franc « ∪ » : plus bas au centre
    for (let dx = -3; dx <= 3; dx++) put(buf, cx + dx, 35 + (3 - Math.abs(dx)) * 0.5, mouth)
    rect(buf, cx - 1, 36, cx + 1, 36, [200, 120, 110]) // bouche ouverte suggérée
  } else if (expr === 'surpris') {
    disc(buf, cx, 37, 1.6, mouth)
  } else if (expr === 'emu') {
    // petit sourire doux
    for (let dx = -2; dx <= 2; dx++) put(buf, cx + dx, 35 + (2 - Math.abs(dx)) * 0.4, mouth)
  } else {
    // neutre : léger sourire, jamais une ligne triste
    for (let dx = -2; dx <= 2; dx++) put(buf, cx + dx, 36 + (2 - Math.abs(dx)) * 0.25, mouth)
  }

  // Rougeur (ému, réjoui, ou trait 'joues')
  if (expr === 'emu' || expr === 'rejoui' || spec.extra === 'joues') {
    disc(buf, 13, 33, 2, [230, 150, 150], 90)
    disc(buf, 31, 33, 2, [230, 150, 150], 90)
  }
}

// ------- Cheveux & coiffures -------
function drawHair(buf, spec) {
  const hair = ramp(spec.hair || '#5a3a22')
  const cx = 22
  const style = spec.style
  const top = (x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        if (inEllipse(x, y, cx, 23, 15, 17)) {
          const nx = (x - cx) / 15
          put(buf, x, y, nx > 0.2 ? hair.light : dither(x, y) ? hair.base : hair.shadow)
        }
  }
  switch (style) {
    case 'court':
      top(6, 5, 38, 14)
      break
    case 'bataille':
      top(5, 3, 39, 13)
      for (let i = 0; i < 8; i++) put(buf, 8 + i * 4, 4 + ((i * 3) % 3), hair.base)
      break
    case 'rase':
      top(7, 6, 37, 10)
      break
    case 'chignon':
      top(6, 5, 38, 13)
      disc(buf, cx, 4, 4, hair.base)
      disc(buf, cx + 1, 3, 2, hair.light)
      break
    case 'longs':
      top(5, 3, 39, 14)
      for (let y = 10; y < 46; y++) {
        rect(buf, 5, y, 8, y, dither(1, y) ? hair.base : hair.shadow)
        rect(buf, 36, y, 39, y, hair.light)
      }
      break
    case 'queue':
      top(6, 4, 38, 13)
      for (let y = 12; y < 40; y++) rect(buf, 37, y, 40, y, hair.base)
      break
    case 'boucles':
      top(6, 4, 38, 13)
      for (const [bx, by] of [[8, 6], [12, 4], [32, 4], [36, 6], [10, 10], [34, 10]]) disc(buf, bx, by, 2, hair.base)
      break
    case 'casquette': {
      const hat = ramp(spec.hat || '#4a5d3a')
      top(8, 8, 36, 12)
      for (let y = 3; y < 9; y++)
        for (let x = 6; x < 39; x++) if (inEllipse(x, y, cx, 10, 16, 9)) put(buf, x, y, x > cx ? hat.light : hat.base)
      rect(buf, 2, 9, 12, 10, hat.shadow) // visière
      break
    }
    case 'capuche': {
      const hat = ramp(spec.hat || '#5e6b52')
      for (let y = 2; y < 40; y++)
        for (let x = 3; x < PW - 3; x++) {
          const outer = inEllipse(x, y, cx, 22, 18, 20)
          const inner = inEllipse(x, y, cx, 24, 13, 17)
          if (outer && !inner && y < 34) put(buf, x, y, x > cx ? hat.light : dither(x, y) ? hat.base : hat.shadow)
        }
      top(8, 6, 36, 12)
      break
    }
    case 'voile': {
      const hat = ramp(spec.hat || '#8d93a8')
      for (let y = 2; y < 46; y++)
        for (let x = 2; x < PW - 2; x++) {
          const outer = inEllipse(x, y, cx, 24, 19, 22)
          const inner = inEllipse(x, y, cx, 25, 13, 17)
          if (outer && !inner) put(buf, x, y, x > cx ? hat.light : dither(x, y) ? hat.base : hat.shadow)
        }
      break
    }
    case 'plume': {
      const hat = ramp(spec.hat || '#3a5490')
      top(7, 7, 37, 12)
      for (let y = 3; y < 9; y++)
        for (let x = 5; x < 39; x++) if (inEllipse(x, y, cx, 9, 17, 8)) put(buf, x, y, x > cx ? hat.light : hat.base)
      // plume
      const feather = [235, 230, 218]
      for (let i = 0; i < 7; i++) put(buf, 36 + i * 0.4, 6 - i, feather)
      break
    }
    default:
      top(6, 5, 38, 13)
  }
}

// ------- Accessoires par-dessus -------
function drawExtras(buf, spec) {
  const cx = 22
  const e = spec.extra
  const hair = ramp(spec.hair || '#3a2c1e')
  if (e === 'moustache') rect(buf, 17, 34, 27, 35, hair.base)
  if (e === 'moustachefine') {
    rect(buf, 17, 34, 20, 34, hair.base)
    rect(buf, 24, 34, 27, 34, hair.base)
  }
  if (e === 'bandeau') {
    const c = ramp(spec.extraColor || '#c23b3b')
    rect(buf, 6, 20, 38, 21, c.base)
    rect(buf, 6, 21, 38, 21, c.shadow)
  }
  if (e === 'diademe') {
    const c = ramp(spec.extraColor || '#f4d557')
    rect(buf, 12, 8, 32, 9, c.base)
    for (const x of [16, 22, 28]) put(buf, x, 7, c.hi)
    put(buf, 22, 6, WHITE)
  }
  if (e === 'casque') {
    const c = ramp(spec.extraColor || '#3fae66')
    disc(buf, 7, 27, 4, c.base)
    disc(buf, 37, 27, 4, c.base)
    disc(buf, 7, 27, 2, c.shadow)
    disc(buf, 37, 27, 2, c.shadow)
    for (let x = 8; x < 37; x++) if (inEllipse(x, 6, cx, 24, 16, 22)) put(buf, x, 6, c.base)
  }
  if (e === 'chale') {
    const c = ramp(spec.extraColor || '#7a4a8a')
    for (let y = 44; y < PH; y++) for (let x = 3; x < PW - 3; x++) if (inEllipse(x, y, cx, 58, 21, 15)) put(buf, x, y, dither(x, y) ? c.base : c.shadow)
  }
  if (e === 'meche') {
    const c = ramp('#a8763e')
    rect(buf, 14, 12, 18, 16, c.base)
  }
  if (e === 'lampe') {
    // reflet chaud de la lampe sur un côté du visage
    for (let y = 24; y < 42; y++) for (let x = 4; x < 12; x++) if (inEllipse(x, y, cx, 23, 13, 16)) put(buf, x, y, [240, 176, 96], 60)
  }
}

// ------- Mistiflouk (serpent) -------
function drawSnake(buf) {
  const g = ramp('#4f9f68')
  const cx = 22
  // corps ondulant
  for (let t = 0; t < 40; t++) {
    const x = 6 + t
    const y = 30 + Math.sin(t * 0.5) * 8
    disc(buf, x % PW, y, 3, g.base)
    put(buf, x % PW, y - 1, g.light)
  }
  // tête
  disc(buf, 30, 20, 5, g.base)
  disc(buf, 31, 19, 2, g.light)
  put(buf, 33, 19, [16, 12, 26]) // œil
  rect(buf, 35, 21, 38, 21, [224, 90, 90]) // langue
  put(buf, 39, 20, [224, 90, 90])
  put(buf, 39, 22, [224, 90, 90])
}

const EXPR = new Set(['neutre', 'emu', 'rejoui', 'surpris', 'cligne'])

export function drawPortrait(spec, expression = 'neutre') {
  const buf = makeBuf()
  const expr = EXPR.has(expression) ? expression : 'neutre'
  if (!spec) return buf
  if (spec.style === 'serpent') {
    drawSnake(buf)
    return buf
  }
  drawHair(buf, spec) // arrière (cheveux longs, capuche…)
  drawFace(buf, spec, expr)
  // Cheveux de devant redessinés pour couvrir le front proprement
  drawFrontHair(buf, spec)
  drawExtras(buf, spec)
  return buf
}

function drawFrontHair(buf, spec) {
  const hair = ramp(spec.hair || '#5a3a22')
  const cx = 22
  const style = spec.style
  // Frange : bande de cheveux sur le haut du front (sauf coiffures dégagées)
  if (['voile'].includes(style)) return
  const fringeBottom = style === 'rase' ? 9 : style === 'plume' ? 11 : 12
  for (let y = 6; y <= fringeBottom; y++)
    for (let x = 7; x < 38; x++)
      if (inEllipse(x, y, cx, 23, 14, 16)) {
        const nx = (x - cx) / 14
        put(buf, x, y, nx > 0.2 ? hair.light : dither(x, y) ? hair.base : hair.shadow)
      }
}
