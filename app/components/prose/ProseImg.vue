<script setup lang="ts">
const props = defineProps<{
  src?: string
  alt?: string
  width?: string | number
  height?: string | number
}>()

</script>

<template>
  <img
    v-if="src?.startsWith('/api/content/book-media?')"
    :src="src"
    :alt="alt"
    :width="width"
    :height="height"
    loading="lazy"
  />
  <NuxtImg
    v-else
    :src="resolved"
    :alt="alt"
    :width="width"
    :height="height"
    loading="lazy"
    format="webp"
    sizes="sm:100vw lg:75ch"
  />
</template>
