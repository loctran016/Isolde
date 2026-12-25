<script setup lang="ts">
import { MotionConfig, motion } from 'motion-v'
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
import type { Kind } from '#shared/utils/kinds'

const props = defineProps<{
  items: { id: Kind; label: string; icon: string }[]
}>()
const model = defineModel<Kind>({ required: true })

const open = ref(false)
const active = computed(() => props.items.find((i) => i.id === model.value)!)

// Geometry in px. The items sit on a quarter circle, from "right of the button" to "below it"
const TRIGGER = 44
const ITEM = 68
const RADIUS = 104
const SIZE = TRIGGER / 2 + RADIUS + ITEM / 2

const spots = computed(() =>
  props.items.map((item, i) => {
    const angle = (i / Math.max(props.items.length - 1, 1)) * (Math.PI / 2)
    const x = Math.cos(angle) * RADIUS
    const y = Math.sin(angle) * RADIUS
    return { ...item, x, y, left: TRIGGER / 2 + x - ITEM / 2, top: TRIGGER / 2 + y - ITEM / 2 }
  }),
)
</script>

<template>
  <!-- modal=false: the page is not locked, and clicking the button again closes the menu -->
  <DropdownMenuRoot v-model:open="open" :modal="false">
    <DropdownMenuTrigger
      class="relative grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border border-stone-300/70 bg-stone-100 text-xl text-purple-700 transition-colors hover:bg-stone-200 dark:border-white/15 dark:bg-white/5 dark:text-island-lilac dark:hover:bg-white/10"
      :aria-label="`Đang xem ${active.label}. Đổi loại ghi chú`"
    >
      <span :class="active.icon" aria-hidden="true" />
      <span
        class="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-white text-xs text-stone-500 shadow-sm dark:bg-gray-900 dark:text-white/60"
        aria-hidden="true"
      >
        <span
          class="i-tabler-chevron-down transition-transform duration-200"
          :class="{ 'rotate-180': open }"
        />
      </span>
    </DropdownMenuTrigger>

    <DropdownMenuPortal>
      <!-- A transparent square whose top-left corner sits on the button; only the items take clicks -->
      <DropdownMenuContent
        side="bottom"
        align="start"
        :side-offset="-TRIGGER"
        :avoid-collisions="false"
        class="kind-menu relative z-50 !pointer-events-none outline-none"
        :style="{ width: `${SIZE}px`, height: `${SIZE}px` }"
      >
        <MotionConfig reduced-motion="user">
          <DropdownMenuRadioGroup v-model="model">
            <DropdownMenuRadioItem
              v-for="(s, i) in spots"
              :key="s.id"
              :value="s.id"
              :text-value="s.label"
              class="group absolute cursor-pointer rounded-full outline-none !pointer-events-auto"
              :style="{
                left: `${s.left}px`,
                top: `${s.top}px`,
                width: `${ITEM}px`,
                height: `${ITEM}px`,
              }"
            >
              <motion.div
                class="h-full w-full"
                :initial="{ x: -s.x, y: -s.y, scale: 0.3, opacity: 0 }"
                :animate="{ x: 0, y: 0, scale: 1, opacity: 1 }"
                :transition="{ type: 'spring', stiffness: 420, damping: 28, delay: i * 0.04 }"
              >
                <div
                  class="relative flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full border shadow-md transition-colors group-data-[highlighted]:ring-2 group-data-[highlighted]:ring-island-accent"
                  :class="
                    model === s.id
                      ? 'border-stone-400 bg-stone-200 font-semibold text-purple-800 dark:border-white/40 dark:bg-gray-700 dark:text-white'
                      : 'border-stone-300 bg-stone-50 text-stone-700 group-data-[highlighted]:bg-stone-100 dark:border-white/15 dark:bg-gray-900 dark:text-gray-200 dark:group-data-[highlighted]:bg-gray-800'
                  "
                >
                  <span :class="s.icon" class="text-xl" aria-hidden="true" />
                  <span class="whitespace-nowrap text-[11px] font-medium leading-tight">
                    {{ s.label }}
                  </span>
                </div>
              </motion.div>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </MotionConfig>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style>
/* reka's positioning wrapper is as large as the menu; without this it blocks the button under it */
[data-reka-popper-content-wrapper]:has(> .kind-menu) {
  pointer-events: none;
}
</style>
