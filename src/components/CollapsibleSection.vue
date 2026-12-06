<script setup lang="ts">
import { ref } from 'vue'

const props = withDefaults(defineProps<{ title: string; open?: boolean }>(), { open: true })
const isOpen = ref(props.open)
</script>

<template>
  <section class="section" :class="{ collapsed: !isOpen }">
    <div class="section-head">
      <button class="section-toggle" type="button" @click="isOpen = !isOpen">
        <span class="section-caret">▾</span>
        <span class="section-title">{{ title }}</span>
      </button>
      <div class="section-actions" @click.stop>
        <slot name="actions" />
      </div>
    </div>
    <div v-show="isOpen" class="section-body">
      <slot />
    </div>
  </section>
</template>
