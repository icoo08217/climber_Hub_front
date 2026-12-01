<script setup>
defineOptions({ name: 'NotificationsView' })

import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import api from '../services/api'

const auth = useAuthStore()
const router = useRouter()
const notifications = ref([])
const loading = ref(true)
const pendingId = ref(null)
const readingAll = ref(false)
const errorMessage = ref('')

const unreadCount = computed(
  () => notifications.value.filter((notification) => !notification.read).length,
)

onMounted(loadNotifications)

async function loadNotifications() {
  loading.value = true
  errorMessage.value = ''
  try {
    const { data } = await api.get('/notifications')
    notifications.value = data.notifications
  } catch {
    errorMessage.value = '알림을 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

async function openNotification(notification) {
  if (pendingId.value) return
  pendingId.value = notification.notificationId
  errorMessage.value = ''
  try {
    if (!notification.read) {
      const { data } = await api.patch(`/notifications/${notification.notificationId}/read`)
      notifications.value = notifications.value.map((item) =>
        item.notificationId === data.notificationId ? data : item,
      )
    }
    await router.push({ name: 'my-reservations' })
  } catch {
    errorMessage.value = '알림을 읽음 처리하지 못했어요.'
  } finally {
    pendingId.value = null
  }
}

async function markAllRead() {
  if (!unreadCount.value || readingAll.value) return
  readingAll.value = true
  errorMessage.value = ''
  try {
    await api.patch('/notifications/read-all')
    const readAt = new Date().toISOString()
    notifications.value = notifications.value.map((notification) => ({
      ...notification,
      read: true,
      readAt: notification.readAt ?? readAt,
    }))
  } catch {
    errorMessage.value = '전체 읽음 처리에 실패했어요.'
  } finally {
    readingAll.value = false
  }
}

function typeLabel(type) {
  return {
    RESERVATION_APPROVED: '예약 승인',
    RESERVATION_REJECTED: '예약 거절',
    RESERVATION_CANCELLED: '예약 취소',
  }[type]
}

function typeClass(type) {
  return type.replace('RESERVATION_', '').toLowerCase()
}

function formatDate(value) {
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

async function logout() {
  await auth.logout()
  await router.replace('/login')
}
</script>

<template>
  <main class="board-shell notifications-page">
    <header class="board-header">
      <RouterLink :to="{ name: 'home' }" class="board-brand" aria-label="Climbers’ Hub 홈">
        <span class="board-brand-mark" aria-hidden="true">△</span>
        <span>climbers’ hub<span>.</span></span>
      </RouterLink>
      <nav class="board-nav" aria-label="주요 메뉴">
        <RouterLink :to="{ name: 'home' }">라운지</RouterLink>
        <RouterLink :to="{ name: 'gyms' }">암장 지도</RouterLink>
        <RouterLink :to="{ name: 'my-reservations' }">내 예약</RouterLink>
        <RouterLink :to="{ name: 'notifications' }" class="active">알림</RouterLink>
        <RouterLink :to="{ name: 'account' }">내 계정</RouterLink>
        <button type="button" @click="logout">로그아웃</button>
      </nav>
    </header>

    <section class="notifications-hero">
      <div>
        <p>NOTIFICATION CENTER</p>
        <h1>알림 센터</h1>
        <span>예약 처리 결과를 한곳에서 확인하세요.</span>
      </div>
      <button type="button" :disabled="!unreadCount || readingAll" @click="markAllRead">
        {{ readingAll ? '처리 중…' : `전체 읽음 (${unreadCount})` }}
      </button>
    </section>

    <p v-if="errorMessage" class="owner-notice error" role="alert">{{ errorMessage }}</p>
    <section v-if="loading" class="notifications-state">알림을 불러오는 중이에요…</section>
    <section v-else-if="notifications.length === 0" class="notifications-state">
      <strong>아직 받은 알림이 없어요.</strong>
      <p>관리인이 예약을 처리하면 이곳에서 알려드릴게요.</p>
    </section>
    <section v-else class="notifications-list" aria-label="내 알림 목록">
      <button
        v-for="notification in notifications"
        :key="notification.notificationId"
        type="button"
        :class="{ unread: !notification.read }"
        :disabled="pendingId === notification.notificationId"
        @click="openNotification(notification)"
      >
        <span :class="['notification-type', typeClass(notification.type)]">
          {{ typeLabel(notification.type) }}
        </span>
        <span class="notification-copy">
          <strong>{{ notification.title }}</strong>
          <span>{{ notification.message }}</span>
          <small>{{ formatDate(notification.createdAt) }}</small>
        </span>
        <i v-if="!notification.read" aria-label="읽지 않음"></i>
        <span class="notification-open">내 예약 보기 →</span>
      </button>
    </section>
  </main>
</template>
