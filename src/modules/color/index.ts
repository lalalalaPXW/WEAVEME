import { converter, differenceCiede2000, formatHex, type Rgb } from 'culori'

/** Channels are normalized to 0–1. Only opaque project colors are supported. */
export type SRGB = Pick<Rgb, 'r' | 'g' | 'b'>
export type OKLCH = { l: number; c: number; h: number }
export type MappedColor = {
  hex: string
  srgb: SRGB
  warning: 'chroma-reduced' | null
}

const toRgb = converter('rgb')
const toOklch = converter('oklch')
const difference = differenceCiede2000()

function unit(x: number) {
  return Number.isFinite(x) && x >= 0 && x <= 1
}

export function hexToSrgb(hex: string): SRGB {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new RangeError('请使用 #RRGGBB 色值')
  const { r, g, b } = toRgb(hex)!
  return { r, g, b }
}

export function srgbToHex({ r, g, b }: SRGB): string {
  if (![r, g, b].every(unit)) throw new RangeError('sRGB 分量超出范围')
  return formatHex({ mode: 'rgb', r, g, b }).toUpperCase()
}

export function hexToOklch(hex: string): OKLCH {
  const { l, c, h } = toOklch({ mode: 'rgb', ...hexToSrgb(hex) })
  return { l: Math.min(1, Math.max(0, l)), c, h: h ?? 0 }
}

export function mapToSrgb({ l, c, h }: OKLCH): MappedColor {
  if (!unit(l) || !Number.isFinite(c) || c < 0 || !Number.isFinite(h)) {
    throw new RangeError('OKLCH 参数无效')
  }
  const convert = (chroma: number) => toRgb({ mode: 'oklch', l, c: chroma, h: h % 360 })
  // Allow matrix round-off at the sRGB boundary, e.g. pure red.
  const inGamut = ({ r, g, b }: Rgb) =>
    [r, g, b].every(x => x >= -1e-6 && x <= 1 + 1e-6)
  let rgb = convert(c)
  const reduced = !inGamut(rgb)
  if (reduced) {
    let low = 0
    let high = Math.min(c, 1)
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2
      if (inGamut(convert(mid))) low = mid
      else high = mid
    }
    rgb = convert(low)
  }
  const hex = formatHex(rgb).toUpperCase()
  return { hex, srgb: hexToSrgb(hex), warning: reduced ? 'chroma-reduced' : null }
}

/** Base, adjacent hues (−30°, +30°), complement. Neutrals stay neutral. */
export function palette(hex: string): string[] {
  const { l, c, h } = hexToOklch(hex)
  return [0, -30, 30, 180].map(offset => mapToSrgb({ l, c, h: h + offset }).hex)
}

export function deltaE2000(left: string, right: string): number {
  return difference({ mode: 'rgb', ...hexToSrgb(left) }, { mode: 'rgb', ...hexToSrgb(right) })
}
