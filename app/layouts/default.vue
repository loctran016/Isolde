<script setup lang="ts">
const route = useRoute()
const pageTitle = computed(() => (route.meta.title as string) ?? '')
const pageTitleIcon = computed(() => (route.meta.titleIcon as string) ?? '')
import { ScrollAreaRoot, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from 'reka-ui'
import { useMediaQuery } from '@vueuse/core'

useHead({
  htmlAttrs: {
    class: 'scrollbar-none',
  },
})

// ---- Header label: the short name of the current island (falls back to the page title) ----
const current = computed(() =>
  ISLANDS.find((i) =>
    i.path === '/' ? route.path === '/' : route.path === i.path || route.path.startsWith(i.path + '/'),
  ),
)
const barLabel = computed(() => current.value?.navLabel ?? pageTitle.value)

// ---- Header capsule: full at the top, shrinks to a small pill while scrolling down,
// opens again on scroll up, tap, or (mouse only) hover ----
const compact = ref(false)
const scrolled = ref(false) // content has moved under the header -> show the edge fade
const far = ref(false) // scrolled far enough that the pill may collapse again
let lastY = 0
let travel = 0 // signed distance scrolled in the current direction
const COLLAPSE_AFTER = 40 // px scrolled down in one go before the capsule shrinks
const EXPAND_AFTER = 160 // px scrolled up in one go before it opens again (a small nudge up does nothing)

function onScroll(e: Event) {
  const y = Math.max(0, (e.target as HTMLElement).scrollTop)
  const dy = y - lastY
  lastY = y
  scrolled.value = y > 16
  far.value = y > 100
  if (y <= 16) {
    compact.value = false
    travel = 0
    return
  }
  travel = Math.sign(dy) === Math.sign(travel) ? travel + dy : dy
  if (travel > COLLAPSE_AFTER && y > 100) compact.value = true
  else if (travel < -EXPAND_AFTER) compact.value = false
}

// Touch screens have no hover, so tap and scroll-up are the real triggers; hover is a desktop extra
const canHover = useMediaQuery('(hover: hover) and (pointer: fine)')
const onEnter = () => {
  if (canHover.value) compact.value = false
}
const onLeave = () => {
  if (canHover.value && far.value) compact.value = true
}
watch(
  () => route.path,
  () => {
    compact.value = false
  },
)
</script>

<template>
  <div
    class="w-full bg-island-mist text-island-ink dark:bg-island-night dark:text-gray-100 font-sans app-shell flex flex-col overflow-hidden"
  >
    <ScrollAreaRoot
      style="
        --scrollbar-size: 18px;
        --header-total: calc(var(--header-height) + env(safe-area-inset-top, 0px));
      "
      class="relative flex-1 min-h-0 [--header-height:4.5rem]"
    >
      <ScrollAreaViewport class="w-full h-full" style="overflow-y: scroll" @scroll="onScroll">
        <header class="sticky top-0 z-20">
          <!-- Status-bar strip (installed app only): tinted, but no backdrop-filter -->
          <div class="h-[env(safe-area-inset-top)] bg-white/40 dark:bg-island-night/40" />

          <!-- Edge fade: keeps scrolled content from showing sharp edges around the capsule -->
          <div
            aria-hidden="true"
            class="edge-fade pointer-events-none absolute inset-x-0 transition-opacity duration-300"
            :class="scrolled ? 'opacity-100' : 'opacity-0'"
            style="top: env(safe-area-inset-top, 0px); height: calc(var(--header-height) + 1.25rem)"
          />

          <!-- Floating capsule: one glass surface. Full = logo + nav; compact = logo + current island label.
               The wrappers match the page's width so it lines up with the panel below. -->
          <div class="relative h-[var(--header-height)] flex items-center">
            <div class="w-full mx-auto px-4 sm:max-w-9/10 xl:max-w-5/6">
              <div class="mx-auto max-w-6xl px-3 md:px-6">
                <div
                  class="topbar topbar-morph relative ml-auto overflow-hidden"
                  :class="compact ? 'w-[10.5rem] h-10' : 'w-full h-[3.25rem]'"
                  @mouseenter="onEnter"
                  @mouseleave="onLeave"
                >
                  <!-- Full -->
                  <div
                    class="absolute inset-0 flex items-center justify-between gap-2 pl-4 pr-1.5 sm:pl-5 transition-opacity duration-200"
                    :class="compact ? 'opacity-0 pointer-events-none' : 'opacity-100 delay-100'"
                    :inert="compact"
                  >
                    <NuxtLink to="/" aria-label="Trang chủ" class="shrink-0 block">
                      <img src="/logo-mark.svg" alt="" class="logo-glow h-6 sm:h-7 w-auto block" />
                    </NuxtLink>
                    <NavBar bare class="shrink-0" />
                  </div>

                  <!-- Compact: tap to open -->
                  <button
                    type="button"
                    class="absolute inset-0 flex items-center gap-2 px-3.5 text-left cursor-pointer transition-opacity duration-200"
                    :class="compact ? 'opacity-100 delay-100' : 'opacity-0 pointer-events-none'"
                    :inert="!compact"
                    :aria-expanded="!compact"
                    aria-label="Mở thanh điều hướng"
                    @click="compact = false"
                  >
<img src="/logo-mark.svg" alt="" class="logo-glow h-5 w-auto shrink-0 block" />
                    <span class="min-w-0 flex-1 truncate font-head text-sm leading-none">
                      {{ barLabel }}
                    </span>
                    <span class="i-solar:alt-arrow-down-linear shrink-0 text-xs opacity-60" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main
          class="mx-auto px-4 sm:max-w-9/10 xl:max-w-5/6 h-full w-full min-h-[calc(100dvh-var(--header-total))]"
        >
          <slot />
        </main>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar
        style="top: var(--header-total)"
        class="absolute right-0 bottom-0 flex select-none touch-none p-0.5 z-20 transition-colors duration-[160ms] ease-out data-[orientation=vertical]:w-2 data-[orientation=horizontal]:flex-col data-[orientation=horizontal]:h-2"
        orientation="vertical"
      >
        <ScrollAreaThumb
          class="flex-1 bg-island-accent/35 hover:bg-island-accent/65 dark:bg-island-lilac/30 dark:hover:bg-island-lilac/60 rounded-full relative before:content-empty before:absolute before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-full before:h-full before:min-w-44px before:min-h-44px"
        />
      </ScrollAreaScrollbar>
    </ScrollAreaRoot>

    <PwaToast />
    <NuxtPwaAssets />
  </div>
</template>

<style>
html,
body,
#__nuxt {
  width: 100%;
  height: 100%;
  margin: 0;
  overscroll-behavior: none;
}

/* Base height for every display mode, so the scroll area is always constrained.
   The display-mode rules below override it. */
.app-shell {
  height: 100dvh;
}

@media (display-mode: browser) {
  html,
  body,
  #__nuxt {
    overflow: hidden;
  }

  /* Browser tab: follow the visible area as toolbars show and hide */
  .app-shell {
    position: fixed;
    inset: 0;
    height: auto;
  }
}

/* Installed app: 100vh is the full screen, including the home-indicator area */
@media (display-mode: standalone) {
  .app-shell {
    height: 100vh;
  }
}

/* Page background, painted once on the (non-scrolling) shell: film grain on top of four soft glows.
   Replaces the blurred blob SVG and the SVG-filter grain layer, which were re-rasterised while scrolling.
   Tune the glow strength with --g1..--g4 and the grain by editing the alpha of grain-*.png. */
:root {
  --g1: 0.1;
  --g2: 0.11;
  --g3: 0.11;
  --g4: 0.1;
  --grain: url('/grain-light.png');
}
html.dark {
  --g1: 0.12;
  --g2: 0.13;
  --g3: 0.13;
  --g4: 0.12;
  --grain: url('/grain-dark.png');
}
.app-shell {
  background-image:
    var(--grain),
    radial-gradient(ellipse 60% 45% at 6% 4%, rgb(236 72 153 / var(--g1)), transparent),
    radial-gradient(ellipse 55% 45% at 96% 26%, rgb(168 85 247 / var(--g2)), transparent),
    radial-gradient(ellipse 60% 45% at 4% 98%, rgb(99 102 241 / var(--g3)), transparent),
    radial-gradient(ellipse 55% 40% at 52% 104%, rgb(124 58 237 / var(--g4)), transparent);
  background-size: 48px 48px, auto, auto, auto, auto;
  background-repeat: repeat, no-repeat, no-repeat, no-repeat, no-repeat;
}

/* Soft glow behind the logo, dark mode only */
html.dark .logo-glow {
  filter: drop-shadow(0 0 6px rgb(156 21 255 / 0.4));
}

/* Capsule morph (full <-> compact) and the fade behind it */
.topbar-morph {
  transition:
    width 0.3s cubic-bezier(0.2, 0.8, 0.2, 1),
    height 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}
@media (prefers-reduced-motion: reduce) {
  .topbar-morph {
    transition: none;
  }
}
:root {
  --edge-fade: rgb(246 241 252 / 0.85); /* island-mist */
}
html.dark {
  --edge-fade: rgb(27 22 53 / 0.8); /* island-night */
}
.edge-fade {
  background: linear-gradient(to bottom, var(--edge-fade) 0%, var(--edge-fade) 55%, transparent 100%);
}

/* Safety net: if any gap ever shows, it matches the page instead of being white */
html {
  background-color: #f6f1fc; /* island-mist; use #fff7ed (orange-50) in the note layout */
}
html.dark {
  background-color: #1b1635; /* island-night; use #0f172a (slate-900) in the note layout */
}
</style>
