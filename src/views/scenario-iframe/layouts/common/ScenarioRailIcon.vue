<script setup lang="ts">
defineProps<{
  type: "objects" | "quality";
}>();
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.7"
    aria-hidden="true"
  >
    <path v-if="type === 'objects'" d="M8 4H4v4m12-4h4v4m0 8v4h-4M8 20H4v-4" />
    <g v-else>
      <path d="M19.5 15.5a8 8 0 1 0-3.2 3.2L21 20l-1.5-4.5Z" />
      <circle cx="8.5" cy="11.5" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="12" cy="11.5" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="11.5" r="0.7" fill="currentColor" stroke="none" />
    </g>
  </svg>
</template>
