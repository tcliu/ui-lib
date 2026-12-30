export type Point = [number, number]

export interface InkBox {
  x0: number
  x1: number
  y0: number
  y1: number
}

export interface StrokeStyle {
  stroke: number
  linecap: 'butt' | 'round'
  linejoin: 'miter' | 'round'
}

export function geometryPoints(markup: string): Point[]
export function variantInkPoints(body: string, style: StrokeStyle): Point[]
export function boxOf(points: readonly Point[]): InkBox
export function paddedInkBox(markup: string, half: number): InkBox
