<script setup>
defineOptions({ name: 'GymDetailView' })

import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { loadGym as loadGymDetail } from '../services/gyms'
import api from '../services/api'
import NotificationLink from '../components/NotificationLink.vue'

setWorkerUrl(workerUrl)

const OPEN_FREE_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const gym = ref(null)
const loading = ref(true)
const errorMessage = ref('')
const mapElement = ref(null)
const reservationDate = ref(toDateKey(new Date()))
const availability = ref([])
const availabilityLoading = ref(false)
const reservationError = ref('')
const reservationMessage = ref('')
const pendingTimeslotId = ref(null)
let map
let marker

watch(() => route.params.gymId, loadGym, { immediate: true })
onBeforeUnmount(destroyMap)

async function loadGym(gymId) {
  loading.value = true
  errorMessage.value = ''
  gym.value = null
  destroyMap()

  try {
    const foundGym = await loadGymDetail(String(gymId))
    if (!foundGym) {
      errorMessage.value = '요청한 암장 정보를 찾지 못했어요.'
      return
    }
    gym.value = foundGym
    loading.value = false
    await loadAvailability()
    await nextTick()
    initializeMap(foundGym)
  } catch {
    errorMessage.value = '암장 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요.'
  } finally {
    loading.value = false
  }
}

function toDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatTime(value) {
  return value?.slice(0, 5) ?? ''
}

async function loadAvailability() {
  if (!gym.value) return
  availabilityLoading.value = true
  reservationError.value = ''
  reservationMessage.value = ''
  try {
    const { data } = await api.get(`/gyms/${gym.value.gymId}/availability`, {
      params: { date: reservationDate.value },
    })
    availability.value = data
  } catch {
    availability.value = []
    reservationError.value = '예약 시간대를 불러오지 못했어요.'
  } finally {
    availabilityLoading.value = false
  }
}

async function reserve(slot) {
  pendingTimeslotId.value = slot.timeslotId
  reservationError.value = ''
  reservationMessage.value = ''
  try {
    await api.post('/reservations', { timeslotId: slot.timeslotId })
    reservationMessage.value = '예약이 완료되었어요. 내 예약에서 확인할 수 있어요.'
    await loadAvailability()
    reservationMessage.value = '예약이 완료되었어요. 내 예약에서 확인할 수 있어요.'
  } catch (error) {
    reservationError.value =
      error.response?.data?.message ??
      (error.response?.status === 409
        ? '이미 예약했거나 정원이 마감되었어요.'
        : '예약하지 못했어요.')
  } finally {
    pendingTimeslotId.value = null
  }
}

function initializeMap(selectedGym) {
  map = new Map({
    container: mapElement.value,
    style: OPEN_FREE_MAP_STYLE,
    center: [selectedGym.longitude, selectedGym.latitude],
    zoom: 14.5,
    attributionControl: true,
  })
  map.addControl(new NavigationControl({ showCompass: false }), 'top-right')

  const element = document.createElement('span')
  element.className = 'gym-detail-map-marker'
  element.setAttribute('aria-hidden', 'true')
  element.innerHTML =
    '<span class="gym-detail-map-marker-shape"><span aria-hidden="true">▲</span></span>'
  marker = new Marker({ element, anchor: 'bottom' })
    .setLngLat([selectedGym.longitude, selectedGym.latitude])
    .addTo(map)
}

function destroyMap() {
  marker?.remove()
  marker = undefined
  map?.remove()
  map = undefined
}

async function logout() {
  await auth.logout()
  await router.replace('/login')
}
</script>

<template>
  <main class="board-shell gym-profile-page">
    <header class="board-header">
      <RouterLink :to="{ name: 'home' }" class="board-brand" aria-label="Climbers’ Hub 홈">
        <span class="board-brand-mark" aria-hidden="true">△</span>
        <span>climbers’ hub<span>.</span></span>
      </RouterLink>
      <nav class="board-nav" aria-label="주요 메뉴">
        <RouterLink :to="{ name: 'home' }">라운지</RouterLink>
        <RouterLink :to="{ name: 'gyms' }" class="active">암장 지도</RouterLink>
        <RouterLink :to="{ name: 'my-reservations' }">내 예약</RouterLink>
        <NotificationLink />
        <RouterLink :to="{ name: 'account' }">내 계정</RouterLink>
        <button type="button" @click="logout">로그아웃</button>
      </nav>
      <RouterLink class="board-member" :to="{ name: 'account' }">
        <span class="board-avatar" aria-hidden="true">{{
          Array.from(auth.member?.name ?? 'C')[0]
        }}</span>
        <span
          ><strong>{{ auth.member?.name }}</strong
          ><small>암장 정보 확인 중</small></span
        >
      </RouterLink>
    </header>

    <section v-if="loading" class="gym-profile-state" aria-live="polite">
      <span></span>
      <strong>암장 정보를 불러오는 중이에요</strong>
    </section>

    <section v-else-if="errorMessage" class="gym-profile-state gym-profile-error" role="alert">
      <span aria-hidden="true">!</span>
      <strong>{{ errorMessage }}</strong>
      <RouterLink :to="{ name: 'gyms' }">암장 지도로 돌아가기</RouterLink>
    </section>

    <template v-else-if="gym">
      <section class="gym-profile-hero">
        <div class="gym-profile-breadcrumb">
          <RouterLink :to="{ name: 'gyms' }">서울 암장 지도</RouterLink>
          <span aria-hidden="true">/</span>
          <span>암장 상세</span>
        </div>
        <div class="gym-profile-heading">
          <div>
            <span class="gym-profile-label">SEOUL CLIMBING SPOT</span>
            <h1>{{ gym.name }}</h1>
            <p>{{ gym.address }}</p>
          </div>
          <RouterLink :to="{ name: 'gyms' }" class="gym-profile-back">
            <span aria-hidden="true">←</span> 지도에서 다시 보기
          </RouterLink>
        </div>
        <div class="gym-profile-tags">
          <span>{{ gym.description }}</span>
          <span>DB 검증 완료</span>
        </div>
      </section>

      <section class="gym-profile-layout">
        <article class="gym-profile-info">
          <div class="gym-profile-section-heading">
            <span>VISIT INFORMATION</span>
            <h2>방문 정보</h2>
          </div>
          <dl>
            <div>
              <dt>주소</dt>
              <dd>{{ gym.address }}</dd>
            </div>
            <div>
              <dt>전화번호</dt>
              <dd>{{ gym.phone || '공개된 전화번호가 없어요' }}</dd>
            </div>
            <div>
              <dt>클라이밍 유형</dt>
              <dd>{{ gym.description }}</dd>
            </div>
            <div>
              <dt>위치 좌표</dt>
              <dd>{{ gym.latitude.toFixed(5) }}, {{ gym.longitude.toFixed(5) }}</dd>
            </div>
          </dl>

          <dl>
            <div>
              <dt>운영시간</dt>
              <dd>{{ gym.openHours || '확인된 운영시간이 없어요' }}</dd>
            </div>
            <div>
              <dt>가격</dt>
              <dd>{{ gym.pricingInfo || '가격 정보 준비 중' }}</dd>
            </div>
          </dl>
        </article>

        <article class="gym-profile-map-card">
          <div class="gym-profile-map-heading">
            <div>
              <span>LOCATION</span>
              <h2>지도 위치</h2>
            </div>
            <span class="gym-live-badge"><i></i> SEOUL</span>
          </div>
          <div ref="mapElement" class="gym-profile-map" :aria-label="`${gym.name} 위치 지도`"></div>
        </article>

        <article class="gym-profile-reservation">
          <div class="reservation-heading">
            <div>
              <span class="gym-profile-label">BOOK A SESSION</span>
              <h2>방문할 날짜와 시간대를 선택하세요.</h2>
              <p>관리인이 열어둔 시간대만 표시되며 남은 정원을 실시간으로 확인해요.</p>
            </div>
            <label class="reservation-date">
              <span>예약 날짜</span>
              <input
                v-model="reservationDate"
                type="date"
                :min="toDateKey(new Date())"
                @change="loadAvailability"
              />
            </label>
          </div>
          <p v-if="reservationMessage" class="reservation-feedback success" role="status">
            {{ reservationMessage }}
          </p>
          <p v-if="reservationError" class="reservation-feedback error" role="alert">
            {{ reservationError }}
          </p>
          <p v-if="availabilityLoading" class="reservation-empty">시간대를 확인하고 있어요…</p>
          <p v-else-if="availability.length === 0" class="reservation-empty">
            선택한 날짜에는 예약 가능한 시간대가 없어요.
          </p>
          <div v-else class="reservation-slot-list">
            <article v-for="slot in availability" :key="slot.timeslotId" class="reservation-slot">
              <div>
                <strong>{{ formatTime(slot.startTime) }} — {{ formatTime(slot.endTime) }}</strong>
                <span>남은 자리 {{ slot.remainingCapacity }} / {{ slot.capacity }}</span>
              </div>
              <button
                type="button"
                :disabled="
                  slot.alreadyReserved ||
                  slot.remainingCapacity === 0 ||
                  pendingTimeslotId === slot.timeslotId
                "
                @click="reserve(slot)"
              >
                {{
                  slot.alreadyReserved
                    ? '예약 완료'
                    : slot.remainingCapacity === 0
                      ? '마감'
                      : pendingTimeslotId === slot.timeslotId
                        ? '예약 중…'
                        : '예약하기'
                }}
              </button>
            </article>
          </div>
        </article>
      </section>

      <p class="gym-data-note">
        공개된 장소 정보를 바탕으로 표시하며 운영시간·가격·휴무일은 실제 암장 안내를 확인해주세요.
      </p>
    </template>
  </main>
</template>
