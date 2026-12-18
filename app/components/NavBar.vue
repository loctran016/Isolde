<script setup lang="ts">
import { computed } from 'vue'
import { Separator } from 'reka-ui'
import { useMediaQuery } from '@vueuse/core'
// import { ISLANDS } from '~/utils/islands'

const props = defineProps({
  // bare: render without its own glass pill (when it sits inside another glass surface)
  bare: { type: Boolean, default: false },
  type: {
    validator(value, props) {
      // The value must match one of these strings
      return ['notes', 'default'].includes(value)
    },
    default() {
      return 'default'
    },
  },
})

const navItems = ISLANDS.filter((i) => i.key !== 'home' || true).map((i) => ({
  to: i.path,
  icon: i.titleIcon,
  label: i.navLabel,
}))

const { themePref, cycleTheme } = useTheme()

const iconClass = computed(() => {
  if (themePref.value === 'system') return 'i-tabler:device-laptop'
  if (themePref.value === 'dark') return 'i-mdi:weather-night'
  return 'i-mdi:white-balance-sunny'
})
const themeLabel = computed(() => {
  if (themePref.value === 'system') return 'Theme: system'
  if (themePref.value === 'dark') return 'Theme: dark'
  return 'Theme: light'
})
const buttonClass = computed(() => {
  if (themePref.value === 'system') return 'nav-hover'
  if (themePref.value === 'dark') return 'hover:bg-white/10 hover:text-white'
  if (themePref.value === 'light') return 'hover:bg-orange-100/50 hover:text-orange-500'
  return ''
})

const visibleNavItems = computed(() =>
  navItems.filter((item) => !['/musical', '/gallery', '/habit', '/medic'].includes(item.to)),
)

// --- Login link: only for signed-out users on screens below "laptop" (lg, 1024px) ---
const user = useSupabaseUser()
const isBelowLaptop = useMediaQuery('(max-width: 1023px)')
const showLogin = computed(() => !user.value && isBelowLaptop.value)
</script>
<template>
  <ul
    :class="
      props.bare
        ? 'navbar-bare'
        : [
            'navbar dark:border-white/12',
            props.type === 'notes' ? 'border-island-accent/20' : 'border-island-accent/10',
          ]
    "
  >
    <!-- Notes pages: one action, search. Island links live on the home page and the logo. -->
    <li v-if="props.type === 'notes'" class="text-island-ink/70 dark:text-white/75">
      <NoteSearch inline />
    </li>
    <template v-else>
      <li v-for="item in visibleNavItems" :key="item.to" class="text-island-ink/70 dark:text-white/75">
        <NuxtLink
          :to="item.to"
          :aria-label="item.label"
          :title="item.label"
          active-class="nav-active"
          class="block rounded-full transition-colors"
        >
          <IconNavBarWrapper>
            <div :class="item.icon" />
          </IconNavBarWrapper>
        </NuxtLink>
      </li>
    </template>
    <div class="i-solar:hand-stars-bold hidden" />
    <div class="i-mdi:weight-lifter hidden" />
    <div class="i-mdi:home hidden" />
    <div class="i-solar:health-bold hidden" />
    <div class="i-solar:notes-bold hidden" />
    <Separator
      class="bg-island-accent/20 dark:bg-white/15 self-stretch mx-.75 my-1.5 sm:mx-1 sm:my-2 data-[orientation=vertical]:w-px"
      decorative
      orientation="vertical"
    />

    <ClientOnly>
      <li>
        <button
          class="cursor-pointer duration-200 rounded-full p-2.5 flex items-center justify-center transition-all"
          :class="buttonClass"
          :aria-label="themeLabel"
          :title="themeLabel"
          @click="cycleTheme"
        >
          <div :class="iconClass" />
        </button>
      </li>
      <template #fallback>
        <li>
          <button
            class="rounded-full p-2.5 flex items-center justify-center cursor-progress"
            disabled
            aria-label="Loading theme"
          >
            <div class="i-tabler:device-laptop" />
          </button>
        </li>
      </template>
    </ClientOnly>
    <ClientOnly>
      <li v-if="showLogin">
        <NuxtLink
          to="/login"
          aria-label="Login"
          title="Login"
          active-class="nav-active"
          class="block rounded-full transition-colors"
        >
          <IconNavBarWrapper>
            <div class="i-solar:user-linear" />
          </IconNavBarWrapper>
        </NuxtLink>
      </li>
    </ClientOnly>
  </ul>
</template>
