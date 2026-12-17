<template>
  <!-- Colour is inherited: the <li> sets the idle colour and the active link (nav-active) overrides it -->
  <div
    class="text-inherit hover:text-island-accent hover:bg-island-accent/15 dark:hover:text-island-lilac dark:hover:bg-island-accent/25 duration-200 cursor-pointer rounded-full p-2.5 flex items-center justify-center"
  >
    <slot />
  </div>
</template>
