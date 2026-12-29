// Multi-thumb pointer interaction and tooltip state for the shared Slider.
// The component keeps value snapping/emitting and keyboard handling; this
// controller owns the bound track/thumb refs, pointer-capture drag state,
// hover/focus tooltip visibility, and pointer-to-value mapping.
export interface SliderInteractionOptions {
  interactive: () => boolean
  single: () => boolean
  min: () => number
  max: () => number
  values: () => readonly number[]
  percents: () => readonly number[]
  thumb: () => number
  valueTooltip: () => ((value: number, index: number) => string) | undefined
  apply: (index: number, raw: number) => void
  onInteractionStart?: () => void
  onInteractionEnd?: () => void
}

export class SliderInteraction {
  trackRef = $state<HTMLDivElement | null>(null)
  thumbRefs = $state<(HTMLElement | null)[]>([])
  dragging = $state<{ index: number; pointerId: number } | null>(null)
  hoveredThumb = $state<number | null>(null)
  singleHovered = $state(false)
  singleDragging = $state(false)

  private readonly options: SliderInteractionOptions

  constructor(options: SliderInteractionOptions) {
    this.options = options
  }

  get tooltipIndex(): number | null {
    if (this.options.single()) {
      return this.singleHovered || this.singleDragging ? 0 : null
    }
    return this.dragging?.index ?? this.hoveredThumb
  }

  get tooltipValue(): number | undefined {
    const index = this.tooltipIndex
    if (index === null) {
      return undefined
    }
    return this.options.values()[index] ?? this.options.min()
  }

  get tooltipText(): string {
    const formatter = this.options.valueTooltip()
    const index = this.tooltipIndex
    const value = this.tooltipValue
    return formatter && index !== null && value !== undefined ? formatter(value, index) : ''
  }

  get tooltipRatio(): number {
    const index = this.tooltipIndex
    return index === null ? 0 : (this.options.percents()[index] ?? 0) / 100
  }

  handleSinglePointerDown = (): void => {
    this.singleDragging = true
    this.options.onInteractionStart?.()
  }

  handleSinglePointerUp = (): void => {
    this.singleDragging = false
    this.options.onInteractionEnd?.()
  }

  handleSingleFocus = (): void => {
    this.options.onInteractionStart?.()
  }

  handleSingleBlur = (): void => {
    this.options.onInteractionEnd?.()
  }

  handleSinglePointerEnter = (): void => {
    this.singleHovered = this.options.interactive()
  }

  handleSinglePointerLeave = (): void => {
    this.singleHovered = false
  }

  hoverThumb = (index: number): void => {
    if (this.options.interactive()) {
      this.hoveredThumb = index
    }
  }

  leaveThumb = (index: number): void => {
    if (this.hoveredThumb === index) {
      this.hoveredThumb = null
    }
  }

  private pointerRatio(clientX: number): number {
    const element = this.trackRef
    if (!element) {
      return 0
    }
    const rect = element.getBoundingClientRect()
    // The bar spans the track while thumb travel stays inset by half a thumb
    // so every extreme handle remains inside the control box.
    const thumb = this.options.thumb()
    const inset = thumb / 2
    const span = Math.max(0, rect.width - thumb)
    const ratio = span > 0 ? (clientX - rect.left - inset) / span : 0
    return Math.min(1, Math.max(0, ratio))
  }

  private rawPointerValue(clientX: number): number {
    const min = this.options.min()
    const max = this.options.max()
    return min + this.pointerRatio(clientX) * (max - min)
  }

  private startDrag(index: number, event: PointerEvent): void {
    if (
      !this.options.interactive() ||
      event.button !== 0 ||
      event.isPrimary === false ||
      (this.dragging && this.dragging.pointerId !== event.pointerId)
    ) {
      return
    }
    const pointerId = event.pointerId
    this.dragging = { index, pointerId }
    this.thumbRefs[index]?.focus()
    const captureTarget = event.currentTarget
    if (
      captureTarget instanceof Element &&
      typeof captureTarget.setPointerCapture === 'function' &&
      Number.isFinite(pointerId)
    ) {
      captureTarget.setPointerCapture(pointerId)
    }
    this.options.apply(index, this.rawPointerValue(event.clientX))
    event.preventDefault()
  }

  private nearestThumb(raw: number): number {
    const values = this.options.values()
    const min = this.options.min()
    let best = 0
    let bestDistance = Math.abs(raw - (values[0] ?? min))
    for (let index = 1; index < values.length; index += 1) {
      const distance = Math.abs(raw - (values[index] ?? min))
      if (
        distance < bestDistance ||
        (distance === bestDistance && raw > (values[best] ?? min))
      ) {
        best = index
        bestDistance = distance
      }
    }
    return best
  }

  handleTrackPointerDown = (event: PointerEvent): void => {
    if (!this.options.interactive()) {
      return
    }
    this.startDrag(this.nearestThumb(this.rawPointerValue(event.clientX)), event)
  }

  handleThumbPointerDown = (index: number, event: PointerEvent): void => {
    event.stopPropagation()
    this.startDrag(index, event)
  }

  handleWindowPointerMove = (event: PointerEvent): void => {
    if (
      !this.dragging ||
      !this.options.interactive() ||
      this.dragging.pointerId !== event.pointerId
    ) {
      return
    }
    this.options.apply(this.dragging.index, this.rawPointerValue(event.clientX))
  }

  handleWindowPointerUp = (event: PointerEvent): void => {
    this.singleDragging = false
    if (!this.dragging || this.dragging.pointerId !== event.pointerId) {
      return
    }
    this.dragging = null
  }

  handlePointerCaptureLost = (event: PointerEvent): void => {
    if (this.dragging && this.dragging.pointerId === event.pointerId) {
      this.dragging = null
    }
  }
}

export function useSliderInteraction(options: SliderInteractionOptions): SliderInteraction {
  return new SliderInteraction(options)
}
