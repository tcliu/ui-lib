// Shared modifier acceleration for numeric fields and sliders: one modifier
// moves ten steps, two a hundred, and all three a thousand, so a long range is
// reachable without repeating the gesture.
const STEP_MULTIPLIER = 10
const DOUBLE_STEP_MULTIPLIER = STEP_MULTIPLIER * 10
const MAX_STEP_MULTIPLIER = DOUBLE_STEP_MULTIPLIER * 10

export function stepMultiplier(event: {
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
}): number {
  const modifiers = Number(event.ctrlKey) + Number(event.altKey) + Number(event.shiftKey)
  if (modifiers >= 3) {
    return MAX_STEP_MULTIPLIER
  }
  if (modifiers === 2) {
    return DOUBLE_STEP_MULTIPLIER
  }
  return modifiers === 1 ? STEP_MULTIPLIER : 1
}
