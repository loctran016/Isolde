import { nextTick, onMounted, ref, watch, type Ref, type WatchSource } from 'vue'
import { useResizeObserver } from '@vueuse/core'

/**
 * Lays chips out with flex-wrap: fill the first row, then the second. Only when two rows are
 * not enough is the list made wider than the screen (the parent then scrolls sideways).
 *
 * `box` is the full-width parent, `list` the flex-wrap element holding the chips.
 */
export function useTwoRows(
  box: Ref<HTMLElement | undefined>,
  list: Ref<HTMLElement | undefined>,
  deps: WatchSource,
  { gap = 8, buttonSpace = 40 } = {},
) {
  const width = ref<number>() // px; undefined = as wide as the screen
  const overflow = ref(false)
  const ready = ref(false)

  const countRows = (chips: number[], limit: number) => {
    let rows = 1
    let used = 0
    for (const w of chips) {
      if (used && used + gap + w > limit) {
        rows++
        used = w
      } else used += (used ? gap : 0) + w
    }
    return rows
  }

  function measure() {
    if (!box.value || !list.value) return
    // +0.5 absorbs sub-pixel rounding
    const chips = [...list.value.children].map((c) => Math.ceil(c.getBoundingClientRect().width + 0.5))
    const full = box.value.clientWidth
    overflow.value = countRows(chips, full) > 2
    width.value = undefined
    if (overflow.value) {
      // narrowest width that still fits in two rows, so both rows are as full as possible
      let low = full - buttonSpace // room taken by the "show all" button
      let high = chips.reduce((sum, w) => sum + w + gap, 0)
      while (low < high) {
        const mid = Math.floor((low + high) / 2)
        if (countRows(chips, mid) > 2) low = mid + 1
        else high = mid
      }
      width.value = low
    }
    ready.value = true
  }

  useResizeObserver(box, measure)
  watch(deps, () => nextTick(measure))
  onMounted(() => {
    nextTick(measure)
    document.fonts?.ready.then(measure) // chip widths change when the web font arrives
  })

  return { width, overflow, ready }
}
