<script setup>
defineOptions({ name: 'MyReservationsView' })

import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import api from '../services/api'
import NotificationLink from '../components/NotificationLink.vue'

const auth = useAuthStore()
const router = useRouter()
const reservations = ref([])
const loading = ref(true)
const errorMessage = ref('')
const cancelingId = ref(null)

const activeReservations = computed(() =>
  reservations.value.filter(
    (reservation) => ['READY', 'APPROVED'].includes(reservation.status) && isUpcoming(reservation),
  ),
)
const historyReservations = computed(() =>
  reservations.value.filter(
    (reservation) => reservation.status !== 'READY' || !isUpcoming(reservation),
  ),
)

onMounted(loadReservations)

async function loadReservations() {
  loading.value = true
  errorMessage.value = ''
  try {
    const { data } = await api.get('/reservations/me')
    reservations.value = data
  } catch {
    errorMessage.value = '예약 내역을 불러오지 못했어요.'
  } finally {
    loading.value = false
  }
}

async function cancelReservation(reservation) {
  if (!window.confirm(`${reservation.gymName} 예약을 취소할까요?`)) return
  cancelingId.value = reservation.reservationId
  errorMessage.value = ''
  try {
    const { data } = await api.patch(`/reservations/${reservation.reservationId}/cancel`)
    reservations.value = reservations.value.map((item) =>
      item.reservationId === data.reservationId ? data : item,
    )
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message ?? '예약을 취소하지 못했어요. 잠시 후 다시 시도해주세요.'
  } finally {
    cancelingId.value = null
  }
}

function formatDate(value) {
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date(`${value}T00:00:00`))
}

function formatTime(value) {
  return value?.slice(0, 5) ?? ''
}

function isUpcoming(reservation) {
  return new Date(`${reservation.reservationDate}T${reservation.startTime}`) > new Date()
}

function statusLabel(status) {
  return {
    READY: '승인 대기',
    APPROVED: '승인됨',
    REJECTED: '거절됨',
    CANCEL: '취소됨',
    DONE: '완료',
  }[status]
}

async function logout() {
  await auth.logout()
  await router.replace('/login')
}
</script>

<template>
  <main class="board-shell reservation-page">
    <header class="board-header">
      <RouterLink :to="{ name: 'home' }" class="board-brand" aria-label="Climbers’ Hub 홈">
        <span class="board-brand-mark" aria-hidden="true">△</span>
        <span>climbers’ hub<span>.</span></span>
      </RouterLink>
      <nav class="board-nav" aria-label="주요 메뉴">
        <RouterLink :to="{ name: 'home' }">라운지</RouterLink>
        <RouterLink :to="{ name: 'gyms' }">암장 지도</RouterLink>
        <RouterLink :to="{ name: 'my-reservations' }" class="active">내 예약</RouterLink>
        <NotificationLink />
        <RouterLink v-if="auth.member?.gymOwner" :to="{ name: 'owner-dashboard' }">
          관리인 대시보드
        </RouterLink>
        <RouterLink :to="{ name: 'account' }">내 계정</RouterLink>
        <button type="button" @click="logout">로그아웃</button>
      </nav>
    </header>

    <section class="reservation-page-hero">
      <p>MY BOOKINGS</p>
      <h1>내 예약</h1>
      <span>예정된 방문과 지난 예약을 한곳에서 확인하세요.</span>
    </section>

    <p v-if="errorMessage" class="owner-notice error" role="alert">{{ errorMessage }}</p>
    <section v-if="loading" class="reservation-page-state">예약 내역을 불러오는 중이에요…</section>
    <template v-else>
      <section class="reservation-group">
        <div class="reservation-group-title">
          <h2>예정된 예약</h2>
          <span>{{ activeReservations.length }}건</span>
        </div>
        <p v-if="activeReservations.length === 0" class="reservation-page-state">
          예정된 예약이 없어요. 암장 상세에서 원하는 시간대를 예약해보세요.
        </p>
        <div v-else class="my-reservation-list">
          <article v-for="reservation in activeReservations" :key="reservation.reservationId">
            <div class="my-reservation-date">
              <strong>{{ formatDate(reservation.reservationDate) }}</strong>
              <span
                >{{ formatTime(reservation.startTime) }} —
                {{ formatTime(reservation.endTime) }}</span
              >
            </div>
            <div class="my-reservation-gym">
              <strong>{{ reservation.gymName }}</strong>
              <span>{{ reservation.gymAddress }}</span>
            </div>
            <span :class="['reservation-status', reservation.status.toLowerCase()]">
              {{ statusLabel(reservation.status) }}
            </span>
            <button
              type="button"
              :disabled="cancelingId === reservation.reservationId"
              @click="cancelReservation(reservation)"
            >
              {{ cancelingId === reservation.reservationId ? '취소 중…' : '예약 취소' }}
            </button>
          </article>
        </div>
      </section>

      <section class="reservation-group history">
        <div class="reservation-group-title">
          <h2>취소·완료 내역</h2>
          <span>{{ historyReservations.length }}건</span>
        </div>
        <p v-if="historyReservations.length === 0" class="reservation-page-state">
          아직 지난 예약 내역이 없어요.
        </p>
        <div v-else class="my-reservation-list">
          <article v-for="reservation in historyReservations" :key="reservation.reservationId">
            <div class="my-reservation-date">
              <strong>{{ formatDate(reservation.reservationDate) }}</strong>
              <span
                >{{ formatTime(reservation.startTime) }} —
                {{ formatTime(reservation.endTime) }}</span
              >
            </div>
            <div class="my-reservation-gym">
              <strong>{{ reservation.gymName }}</strong>
              <span>{{ reservation.gymAddress }}</span>
            </div>
            <div class="my-reservation-result">
              <span :class="['reservation-status', reservation.status.toLowerCase()]">{{
                reservation.status === 'READY' || reservation.status === 'APPROVED'
                  ? '지난 예약'
                  : statusLabel(reservation.status)
              }}</span>
              <small v-if="reservation.decisionReason">{{ reservation.decisionReason }}</small>
            </div>
          </article>
        </div>
      </section>
    </template>
  </main>
</template>
