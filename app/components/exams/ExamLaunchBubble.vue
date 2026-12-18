<script setup lang="ts">
// Inline by default (sits next to the search field). Pass `floating` for the old fixed bubble.
defineProps<{ floating?: boolean }>()
const open = ref(false)
</script>

<template>
  <div :class="floating ? 'fixed right-6 z-30 bottom-6' : 'shrink-0'">
    <button
      type="button"
      :class="
        floating
          ? 'grid h-14 w-14 md:h-16 md:w-16 place-items-center rounded-full border border-purple-300/50 bg-white/80 text-purple-700 shadow-lg backdrop-blur-md transition hover:bg-purple-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600 active:scale-95 dark:border-white/15 dark:bg-purple-800/90 dark:text-purple-200 dark:hover:bg-purple-700'
          : 'field grid size-10 place-items-center cursor-pointer text-island-accent hover:bg-island-accent/10 active:scale-95 dark:text-island-lilac dark:hover:bg-white/12'
      "
      aria-label="Mở màn hình luyện đề"
      title="Luyện đề"
      @click="open = true"
    >
      <span
        class="i-solar:document-add-linear block"
        :class="floating ? 'text-xl md:text-2xl' : 'text-xl'"
        aria-hidden="true"
      />
    </button>

    <ClientOnly>
      <ExamCheckInDialog v-model:open="open" />
    </ClientOnly>
  </div>
</template>
