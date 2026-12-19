<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useData, withBase } from 'vitepress'

const { page, localeIndex } = useData()
const topic = computed(() => {
  if (page.value.isNotFound) return ''
  return page.value.relativePath.replace(/^go\//, '').replace(/^index\.md$/, '').replace(/\.md$/, '.html')
})
const preference = 'lukk-docs.backend'
const editions = [
  { id: 'root', name: 'PHP', path: '/' },
  { id: 'go', name: 'Go', path: '/go/' },
]

function remember(id: string) {
  try { localStorage.setItem(preference, id) }
  catch { /* The URL still selects the backend when storage is disabled. */ }
}

// Only the site entrance uses the preference. A shared topic URL always wins.
onMounted(() => {
  if (location.pathname !== withBase('/') || location.hash || location.search) return
  try {
    if (localStorage.getItem(preference) === 'go') location.replace(withBase('/go/'))
  } catch { /* Storage is optional. */ }
})
</script>

<template>
  <nav class="backend-switch" aria-label="Backend">
    <a v-for="edition in editions" :key="edition.id"
      :href="withBase(edition.path + topic)"
      :aria-current="localeIndex === edition.id ? 'page' : undefined"
      @click="remember(edition.id)"
    >{{ edition.name }}</a>
  </nav>
</template>

<style scoped>
.backend-switch {
  display: inline-flex;
  flex: none;
  gap: 2px;
  padding: 3px;
  margin-inline-start: 24px;
  background: var(--vp-c-bg-alt);
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
}
a {
  min-width: 52px;
  padding: 0 10px;
  border-radius: 6px;
  text-align: center;
  font-size: 13px;
  line-height: 28px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}
a:hover { color: var(--vp-c-brand-1); }
a[aria-current] {
  color: var(--vp-c-brand-1);
  background: var(--vp-c-bg);
  box-shadow: 0 1px 3px #0002, 0 0 0 1px var(--vp-c-divider);
}
a:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }

@media (max-width: 767px) {
  .backend-switch { margin-inline: 8px auto; }
  a { min-width: 46px; line-height: 32px; }
}
</style>
