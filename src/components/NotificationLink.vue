<script setup>
import { onMounted, ref } from 'vue'
import api from '../services/api'

const unreadCount = ref(0)

onMounted(async () => {
  try {
    const { data } = await api.get('/notifications/unread-count')
    unreadCount.value = data.unreadCount
  } catch {
    unreadCount.value = 0
  }
})
</script>

<template>
  <RouterLink :to="{ name: 'notifications' }" class="notification-nav-link">
    알림
    <span
      v-if="unreadCount"
      class="notification-nav-badge"
      :aria-label="`읽지 않은 알림 ${unreadCount}개`"
    >
      {{ unreadCount > 99 ? '99+' : unreadCount }}
    </span>
  </RouterLink>
</template>
