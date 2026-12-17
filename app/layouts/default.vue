<script setup lang="ts">
const route = useRoute()
const pageTitle = computed(() => (route.meta.title as string) ?? '')
const pageTitleIcon = computed(() => (route.meta.titleIcon as string) ?? '')
import { ScrollAreaRoot, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from 'reka-ui'

useHead({
  htmlAttrs: {
    class: 'scrollbar-none',
  },
})
</script>

<template>
  <div
    class="w-full bg-island-mist text-island-ink dark:bg-island-night dark:text-gray-100 font-sans app-shell flex flex-col overflow-hidden"
  >
    <img
      src="/blob-bg.svg"
      alt=""
      aria-hidden="true"
      class="fixed inset-0 w-full h-full object-cover object-top-left z-0 opacity-40 dark:opacity-60 pointer-events-none"
    />

    <ScrollAreaRoot
      style="
        --scrollbar-size: 18px;
        --header-total: calc(var(--header-height) + env(safe-area-inset-top, 0px));
      "
      class="relative flex-1 min-h-0 [--header-height:4.5rem]"
    >
      <ScrollAreaViewport class="w-full h-full" style="overflow-y: scroll">
        <header class="sticky top-0 z-20">
          <!-- Status-bar strip (installed app only): tinted, but no backdrop-filter -->
          <div class="h-[env(safe-area-inset-top)] bg-white/40 dark:bg-island-night/40" />

          <!-- Floating capsule: one glass surface holding the title and the nav.
               The two wrappers match the page's width so the capsule lines up with the panel below. -->
          <div class="h-[var(--header-height)] flex items-center">
            <div class="w-full mx-auto px-4 sm:max-w-9/10 xl:max-w-5/6">
              <div class="mx-auto max-w-6xl px-3 md:px-6">
                <div class="topbar flex items-center justify-between gap-4 py-1.5 pl-5 pr-1.5">
                  <span class="min-w-0 truncate font-head text-lg lg:text-xl tracking-wide leading-none">
                    {{ pageTitle }}
                  </span>
                  <NavBar bare class="shrink-0" />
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

/* Safety net: if any gap ever shows, it matches the page instead of being white */
html {
  background-color: #f6f1fc; /* island-mist; use #fff7ed (orange-50) in the note layout */
}
html.dark {
  background-color: #1b1635; /* island-night; use #0f172a (slate-900) in the note layout */
}
</style>
