import { describe, expect, it } from 'vitest'
import { deltaE2000, hexToOklch, hexToSrgb, mapToSrgb, palette, srgbToHex } from '../src/modules/color'

describe('M08 color', () => {
  it.each(['#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#304B3B'])(
    'round trips %s without gamut warnings',
    hex => {
      expect(srgbToHex(hexToSrgb(hex))).toBe(hex)
      expect(mapToSrgb(hexToOklch(hex))).toEqual({ hex, srgb: hexToSrgb(hex), warning: null })
    },
  )

  it('reduces excessive chroma while preserving lightness and hue within quantization error', () => {
    const result = mapToSrgb({ l: 0.65, c: 0.6, h: 30 })
    expect(result.warning).toBe('chroma-reduced')
    const mapped = hexToOklch(result.hex)
    expect(mapped.c).toBeLessThan(0.6)
    expect(mapped.l).toBeCloseTo(0.65, 2)
    expect(mapped.h).toBeCloseTo(30, 0)
  })

  it('generates adjacent and complementary colors', () => {
    const colors = palette('#304b3b')
    expect(colors[0]).toBe('#304B3B')
    const hues = colors.map(hex => hexToOklch(hex).h)
    for (const [index, angle] of [0, -30, 30, 180].entries()) {
      const error = (hues[index]! - hues[0]! - angle + 540) % 360 - 180
      expect(Math.abs(error)).toBeLessThan(2)
    }
    expect(new Set(palette('#888888')).size).toBe(1)
  })

  it('compares opaque colors using CIEDE2000', () => {
    expect(deltaE2000('#ffffff', '#FFFFFF')).toBe(0)
    expect(deltaE2000('#000000', '#FFFFFF')).toBeCloseTo(100, 3)
    expect(deltaE2000('#777777', '#888888')).toBeCloseTo(6.47, 1)
  })

  it('rejects unsupported inputs', () => {
    expect(() => palette('#12345600')).toThrow(RangeError)
    expect(() => srgbToHex({ r: 2, g: 0, b: 0 })).toThrow(RangeError)
    expect(() => mapToSrgb({ l: 0.5, c: -1, h: 10 })).toThrow(RangeError)
  })
})
