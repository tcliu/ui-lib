// Pure SVG ink geometry used by the icon viewport spec: parse path primitives
// (including arc sweep extrema), collect painted points, and derive stroked
// ink outlines so each glyph rendering can be compared with its viewport box.
// No filesystem or test-runner access lives here.

// The ink box has to be exact: a curve can reach past its endpoints, so cubic
// and quadratic control points are collected (a superset of the curve, so the
// box is only ever widened) along with the axis extrema an ellipse arc sweeps
// through.
const ARITY = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7 }

function arcPoints(x1, y1, rx, ry, largeArc, sweep, x2, y2) {
  // Endpoint -> center parameterization for an axis-aligned arc (SVG spec).
  let dx = (x1 - x2) / 2
  let dy = (y1 - y2) / 2
  const lambda = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)
  if (lambda > 1) {
    const scale = Math.sqrt(lambda)
    rx *= scale
    ry *= scale
    dx /= scale
    dy /= scale
  }
  const rx2 = rx * rx
  const ry2 = ry * ry
  const numerator = rx2 * ry2 - rx2 * dy * dy - ry2 * dx * dx
  const denominator = rx2 * dy * dy + ry2 * dx * dx
  const factor = (largeArc === sweep ? -1 : 1) * Math.sqrt(Math.max(0, numerator / denominator))
  const cx = factor * ((rx * dy) / ry) + (x1 + x2) / 2
  const cy = factor * ((-ry * dx) / rx) + (y1 + y2) / 2
  const start = Math.atan2((y1 - cy) / ry, (x1 - cx) / rx)
  const end = Math.atan2((y2 - cy) / ry, (x2 - cx) / rx)
  const TAU = Math.PI * 2
  let delta = end - start
  if (sweep === 1) while (delta < 0) delta += TAU
  else while (delta > 0) delta -= TAU

  const points = [
    [x1, y1],
    [x2, y2],
  ]
  for (let quadrant = 0; quadrant < 4; quadrant += 1) {
    const angle = (quadrant * Math.PI) / 2
    const offset = (((angle - start) % TAU) + TAU) % TAU
    const swept = delta >= 0 ? offset <= delta : offset >= TAU + delta
    if (swept) points.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)])
  }
  return points
}

function pathPoints(d) {
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d+\.?\d*|\.\d+)/g) ?? []
  const points = []
  let cmd = null
  let x = 0
  let y = 0
  let cubic = null
  let quadratic = null
  for (let i = 0; i < tokens.length;) {
    const token = tokens[i]
    if (/[A-Za-z]/.test(token)) {
      cmd = token === 'Z' || token === 'z' ? null : token
      i += 1
      continue
    }
    if (!cmd) throw new Error(`number without a command in "${d}"`)
    const arity = ARITY[cmd.toLowerCase()] ?? 0
    const args = tokens.slice(i, i + arity).map(Number)
    if (args.length !== arity || args.some(Number.isNaN)) throw new Error(`bad arguments for ${cmd} in "${d}"`)
    i += arity
    const relative = cmd === cmd.toLowerCase()
    const upper = cmd.toUpperCase()
    const atX = k => (relative ? x + args[k] : args[k])
    const atY = k => (relative ? y + args[k] : args[k])
    // Each command resolves every coordinate from the pre-command current
    // point, so relative arguments never compound.
    switch (upper) {
      case 'M':
      case 'L': {
        x = atX(0)
        y = atY(1)
        points.push([x, y])
        cubic = quadratic = null
        break
      }
      case 'H': {
        x = atX(0)
        points.push([x, y])
        cubic = quadratic = null
        break
      }
      case 'V': {
        y = atY(0)
        points.push([x, y])
        cubic = quadratic = null
        break
      }
      case 'C': {
        // Bezier control points bound the curve, so they stand in for it.
        const c1 = [atX(0), atY(1)]
        const c2 = [atX(2), atY(3)]
        points.push(c1, c2)
        cubic = c2
        quadratic = null
        x = atX(4)
        y = atY(5)
        points.push([x, y])
        break
      }
      case 'S': {
        const c1 = cubic ? [2 * x - cubic[0], 2 * y - cubic[1]] : [x, y]
        const c2 = [atX(0), atY(1)]
        points.push(c1, c2)
        cubic = c2
        quadratic = null
        x = atX(2)
        y = atY(3)
        points.push([x, y])
        break
      }
      case 'Q': {
        const c1 = [atX(0), atY(1)]
        points.push(c1)
        quadratic = c1
        cubic = null
        x = atX(2)
        y = atY(3)
        points.push([x, y])
        break
      }
      case 'T': {
        const c1 = quadratic ? [2 * x - quadratic[0], 2 * y - quadratic[1]] : [x, y]
        points.push(c1)
        quadratic = c1
        cubic = null
        x = atX(0)
        y = atY(1)
        points.push([x, y])
        break
      }
      case 'A': {
        const end = [atX(5), atY(6)]
        points.push(...arcPoints(x, y, args[0], args[1], args[3], args[4], end[0], end[1]))
        cubic = quadratic = null
        x = end[0]
        y = end[1]
        break
      }
      default:
        throw new Error(`unsupported command ${cmd} in "${d}"`)
    }
  }
  return points
}

// A mask stencil defines what shows through, not painted ink, so its shapes
// must not enter the measured artwork bounds.
function paintedMarkup(markup) {
  return markup.replace(/<mask\b[\s\S]*?<\/mask>/g, '')
}

// Every painted point of one icon, in viewBox units.
export function geometryPoints(markup) {
  const visible = paintedMarkup(markup)
  const points = []
  for (const [, d] of visible.matchAll(/<path\b[^>]*\sd="([^"]*)"/g)) points.push(...pathPoints(d))
  for (const [, attrs] of visible.matchAll(/<circle\b([^>]*)>/g)) {
    const cx = Number(attrs.match(/\scx="([^"]*)"/)[1])
    const cy = Number(attrs.match(/\scy="([^"]*)"/)[1])
    const r = Number(attrs.match(/\sr="([^"]*)"/)[1])
    points.push([cx - r, cy - r], [cx + r, cy + r])
  }
  for (const [, attrs] of visible.matchAll(/<rect\b([^>]*)>/g)) {
    const x = Number(attrs.match(/\sx="([^"]*)"/)[1])
    const y = Number(attrs.match(/\sy="([^"]*)"/)[1])
    const w = Number(attrs.match(/\swidth="([^"]*)"/)[1])
    const h = Number(attrs.match(/\sheight="([^"]*)"/)[1])
    points.push([x, y], [x + w, y + h])
  }
  for (const [, attrs] of visible.matchAll(/<line\b([^>]*)>/g)) {
    points.push(
      [Number(attrs.match(/\sx1="([^"]*)"/)[1]), Number(attrs.match(/\sy1="([^"]*)"/)[1])],
      [Number(attrs.match(/\sx2="([^"]*)"/)[1]), Number(attrs.match(/\sy2="([^"]*)"/)[1])],
    )
  }
  return points
}

// The exact ink outline of a stroked polyline: each segment's band corners
// plus the cap/join extensions — a disc at a round cap or join, a miter tip at
// a mitred corner. The chevron family's bold variant is flat-ended and
// mitred, so its box is tighter than the padded bound would suggest.
function strokedInkPoints(points, half, cap, join) {
  const ink = []
  const disc = (x, y) => ink.push([x - half, y - half], [x + half, y + half])
  for (let i = 0; i < points.length - 1; i += 1) {
    const [ax, ay] = points[i]
    const [bx, by] = points[i + 1]
    const length = Math.hypot(bx - ax, by - ay)
    if (length === 0) continue
    const nx = (-(by - ay) / length) * half
    const ny = ((bx - ax) / length) * half
    ink.push([ax + nx, ay + ny], [ax - nx, ay - ny], [bx + nx, by + ny], [bx - nx, by - ny])
  }
  if (cap === 'round') {
    disc(points[0][0], points[0][1])
    disc(points[points.length - 1][0], points[points.length - 1][1])
  }
  for (let i = 1; i < points.length - 1; i += 1) {
    const [vx, vy] = points[i]
    if (join === 'round') {
      disc(vx, vy)
      continue
    }
    const [px, py] = points[i - 1]
    const [qx, qy] = points[i + 1]
    const l1 = Math.hypot(px - vx, py - vy)
    const l2 = Math.hypot(qx - vx, qy - vy)
    const bx = (px - vx) / l1 + (qx - vx) / l2
    const by = (py - vy) / l1 + (qy - vy) / l2
    const span = Math.hypot(bx, by)
    if (span === 0) continue
    // |u1+u2| = 2·cos(θ/2); the miter reaches half/sin(θ/2) from the vertex.
    const miter = half / Math.sqrt(1 - (span / 2) ** 2)
    ink.push([vx + (bx / span) * miter, vy + (by / span) * miter])
    ink.push([vx - (bx / span) * miter, vy - (by / span) * miter])
  }
  return ink
}

// Every painted point of one rendering: a stroked path contributes its stroke
// outline, a filled one its own geometry, and the other primitives their own
// band around the shape.
export function variantInkPoints(body, style) {
  const visible = paintedMarkup(body)
  const half = style.stroke / 2
  if (half === 0) return geometryPoints(visible)
  const ink = []
  for (const [, d] of visible.matchAll(/<path\b[^>]*\sd="([^"]*)"/g)) {
    for (const part of d.matchAll(/M[^M]*/g)) {
      ink.push(...strokedInkPoints(pathPoints(part[0]), half, style.linecap, style.linejoin))
    }
  }
  const rest = visible.replace(/<path\b[^>]*\/>/g, '')
  for (const [x, y] of geometryPoints(rest)) ink.push([x - half, y - half], [x + half, y + half])
  return ink
}

// The axis-aligned ink box of a point set.
export function boxOf(points) {
  const xs = points.map(p => p[0])
  const ys = points.map(p => p[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

// A glyph's ink box: its painted points padded by half its stroke — the
// conservative bound used for curved glyphs and rounded strokes.
export function paddedInkBox(markup, half) {
  const { x0, x1, y0, y1 } = boxOf(geometryPoints(markup))
  return { x0: x0 - half, x1: x1 + half, y0: y0 - half, y1: y1 + half }
}
