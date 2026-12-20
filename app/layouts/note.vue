<script setup lang="ts">
import { ScrollAreaRoot, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from 'reka-ui'

useHead({
  htmlAttrs: {
    class: 'scrollbar-none',
  },
})
</script>

<template>
  <div
    class="read-shell w-full h-dvh bg-orange-50 text-stone-900 dark:bg-slate-900 dark:text-slate-100 font-sans app-shell flex flex-col overflow-hidden"
  >
    <ScrollAreaRoot
      style="
        --scrollbar-size: 18px;
        --header-total: calc(var(--header-height) + env(safe-area-inset-top, 0px));
      "
      class="relative flex-1 min-h-0 [--header-height:4.5rem]"
    >
      <ScrollAreaViewport class="w-full h-full" style="overflow-y: scroll">
        <!-- Not sticky: it scrolls away so the reading area gets the whole screen -->
        <header class="z-20">
          <div class="h-[env(safe-area-inset-top)]" />

          <div class="h-[var(--header-height)] flex items-center">
            <div class="w-full md:max-w-95% lg:max-w-6xl mx-auto px-4">
              <div class="topbar flex h-[3.25rem] items-center justify-between gap-2 pl-4 pr-1.5 sm:pl-5">
                <NuxtLink to="/" aria-label="Trang chủ" class="shrink-0 block">
                  <img src="/logo-mark.svg" alt="" class="logo-glow h-6 sm:h-7 w-auto block" />
                </NuxtLink>
                <NavBar type="notes" bare class="shrink-0" />
              </div>
            </div>
          </div>
        </header>

        <main class="mx-auto h-full w-full min-h-[calc(100dvh-var(--header-total))]">
          <slot />
        </main>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar
        style="top: var(--header-total)"
        class="absolute right-0 bottom-0 flex select-none touch-none p-0.5 z-20 transition-colors duration-[160ms] ease-out data-[orientation=vertical]:w-2 data-[orientation=horizontal]:flex-col data-[orientation=horizontal]:h-2"
        orientation="vertical"
      >
        <ScrollAreaThumb
          class="flex-1 bg-stone-500/40 hover:bg-stone-500/70 dark:bg-stone-400/30 dark:hover:bg-stone-400/60 rounded-full relative before:content-empty before:absolute before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:w-full before:h-full before:min-w-44px before:min-h-44px"
        />
      </ScrollAreaScrollbar>
    </ScrollAreaRoot>

    <PwaToast />
    <NuxtPwaAssets />
  </div>
</template>

<style>
/* Reading layout: plain page colour plus a very light grain (about half of the home page's).
   Two classes beat the default layout's global .app-shell glows, whether or not it was loaded. */
.app-shell.read-shell {
  background-image: url('/grain-read-light.png');
  background-size: 48px 48px;
  background-repeat: repeat;
}
html.dark .app-shell.read-shell {
  background-image: url('/grain-read-dark.png');
}
html.dark .logo-glow {
  filter: drop-shadow(0 0 6px rgb(156 21 255 / 0.4));
}
</style>
