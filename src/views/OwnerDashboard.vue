<script setup>
defineOptions({ name: 'OwnerDashboardView' })
import { computed, onMounted, ref } from 'vue'
import api from '../services/api'
import NotificationLink from '../components/NotificationLink.vue'

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']
const today = new Date()

const dashboard = ref({ gyms: [] })
const selectedGymId = ref(null)
const selectedDate = ref(toDateKey(today))
const calendarMonth = ref(new Date(today.getFullYear(), today.getMonth(), 1))
const loading = ref(true)
const saving = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const editingTimeslotId = ref(null)
const form = ref({ startTime: '10:00', endTime: '11:00', capacity: 10, active: true })
const reservationStatusFilter = ref('ALL')
const processingReservationId = ref(null)
const reservationAction = ref({ reservationId: null, status: 'APPROVED', reason: '' })

const selectedGym = computed(() =>
  dashboard.value.gyms.find((gym) => gym.gymId === Number(selectedGymId.value)),
)
const selectedDayLabel = computed(() => DAY_LABELS[parseDate(selectedDate.value).getDay()])
const selectedSlots = computed(() =>
  (selectedGym.value?.timeSlots ?? [])
    .filter((slot) => slot.slotDate === selectedDate.value)
    .sort((left, right) => left.startTime.localeCompare(right.startTime)),
)
const selectedReservations = computed(() =>
  (selectedGym.value?.reservations ?? []).filter(
    (reservation) =>
      reservationStatusFilter.value === 'ALL' ||
      reservation.status === reservationStatusFilter.value,
  ),
)
const reservationCounts = computed(() => {
  const reservations = selectedGym.value?.reservations ?? []
  return {
    READY: reservations.filter((reservation) => reservation.status === 'READY').length,
    APPROVED: reservations.filter((reservation) => reservation.status === 'APPROVED').length,
    REJECTED: reservations.filter((reservation) => reservation.status === 'REJECTED').length,
    CANCEL: reservations.filter((reservation) => reservation.status === 'CANCEL').length,
  }
})
const monthTitle = computed(
  () => `${calendarMonth.value.getFullYear()}년 ${calendarMonth.value.getMonth() + 1}월`,
)
const calendarDays = computed(() => {
  const year = calendarMonth.value.getFullYear()
  const month = calendarMonth.value.getMonth()
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  const cellCount = Math.ceil((first.getDay() + last.getDate()) / 7) * 7
  return Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(year, month, index - first.getDay() + 1)
    const key = toDateKey(date)
    const slots = slotsForDate(date)
    return {
      key,
      number: date.getDate(),
      outside: date.getMonth() !== month,
      today: key === toDateKey(today),
      selected: key === selectedDate.value,
      activeCount: slots.filter((slot) => slot.active).length,
      pausedCount: slots.filter((slot) => !slot.active).length,
    }
  })
})

onMounted(loadDashboard)

async function loadDashboard() {
  loading.value = true
  errorMessage.value = ''
  try {
    const response = await api.get('/owner/dashboard')
    dashboard.value = response.data
    selectedGymId.value = response.data.gyms[0]?.gymId ?? null
  } catch (error) {
    errorMessage.value =
      error.response?.status === 403
        ? '담당 암장이 있는 관리인만 이용할 수 있어요.'
        : '관리인 대시보드를 불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

function parseDate(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function toDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function slotsForDate(date) {
  const slotDate = toDateKey(date)
  return (selectedGym.value?.timeSlots ?? []).filter((slot) => slot.slotDate === slotDate)
}

function moveMonth(amount) {
  calendarMonth.value = new Date(
    calendarMonth.value.getFullYear(),
    calendarMonth.value.getMonth() + amount,
    1,
  )
}

function selectCalendarDate(day) {
  selectedDate.value = day.key
  const date = parseDate(day.key)
  if (day.outside) calendarMonth.value = new Date(date.getFullYear(), date.getMonth(), 1)
  cancelEditing()
}

function changeGym() {
  cancelEditing()
  errorMessage.value = ''
  successMessage.value = ''
  reservationStatusFilter.value = 'ALL'
  cancelReservationAction()
}

function statusLabel(status) {
  return {
    READY: '대기',
    APPROVED: '승인',
    REJECTED: '거절',
    CANCEL: '취소',
    DONE: '완료',
  }[status]
}

function beginReservationAction(reservation, status) {
  reservationAction.value = { reservationId: reservation.reservationId, status, reason: '' }
  errorMessage.value = ''
  successMessage.value = ''
}

function cancelReservationAction() {
  reservationAction.value = { reservationId: null, status: 'APPROVED', reason: '' }
}

async function processReservation() {
  const action = reservationAction.value
  if (!selectedGym.value || !action.reservationId || processingReservationId.value) return
  if (action.status === 'REJECTED' && !action.reason.trim()) {
    errorMessage.value = '거절 사유를 입력해주세요.'
    return
  }
  processingReservationId.value = action.reservationId
  errorMessage.value = ''
  successMessage.value = ''
  try {
    const response = await api.patch(
      `/owner/gyms/${selectedGym.value.gymId}/reservations/${action.reservationId}/status`,
      { status: action.status, reason: action.reason.trim() || null },
    )
    selectedGym.value.reservations = selectedGym.value.reservations.map((reservation) =>
      reservation.reservationId === response.data.reservationId ? response.data : reservation,
    )
    selectedGym.value.timeSlots = selectedGym.value.timeSlots.map((slot) =>
      slot.timeslotId === response.data.timeslotId
        ? { ...slot, reservedCount: response.data.reservedCount }
        : slot,
    )
    successMessage.value = `예약을 ${statusLabel(action.status)} 처리했습니다.`
    cancelReservationAction()
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message ?? '예약 상태를 변경하지 못했습니다. 다시 시도해주세요.'
  } finally {
    processingReservationId.value = null
  }
}

function editSlot(slot) {
  editingTimeslotId.value = slot.timeslotId
  form.value = {
    startTime: slot.startTime.slice(0, 5),
    endTime: slot.endTime.slice(0, 5),
    capacity: slot.capacity,
    active: slot.active,
  }
  errorMessage.value = ''
  successMessage.value = ''
}

function cancelEditing() {
  editingTimeslotId.value = null
  form.value = { startTime: '10:00', endTime: '11:00', capacity: 10, active: true }
}

async function saveSlot() {
  if (!selectedGym.value || saving.value) return
  saving.value = true
  errorMessage.value = ''
  successMessage.value = ''
  const request = {
    slotDate: selectedDate.value,
    startTime: form.value.startTime,
    endTime: form.value.endTime,
    capacity: Number(form.value.capacity),
    active: form.value.active,
  }
  try {
    if (editingTimeslotId.value) {
      const response = await api.patch(
        `/owner/gyms/${selectedGym.value.gymId}/timeslots/${editingTimeslotId.value}`,
        request,
      )
      selectedGym.value.timeSlots = selectedGym.value.timeSlots.map((slot) =>
        slot.timeslotId === editingTimeslotId.value ? response.data : slot,
      )
      successMessage.value = '예약 시간대를 수정했습니다.'
    } else {
      const response = await api.post(`/owner/gyms/${selectedGym.value.gymId}/timeslots`, request)
      selectedGym.value.timeSlots.push(response.data)
      successMessage.value = '예약 시간대를 등록했습니다.'
    }
    cancelEditing()
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message ??
      (error.response?.status === 409
        ? '같은 날짜에 겹치는 예약 시간대가 있습니다.'
        : '예약 시간대를 저장하지 못했습니다.')
  } finally {
    saving.value = false
  }
}

async function deleteSlot(slot) {
  if (saving.value || !selectedGym.value) return
  if (
    !window.confirm(
      `${slot.startTime.slice(0, 5)}~${slot.endTime.slice(0, 5)} 시간대를 삭제할까요?`,
    )
  )
    return
  saving.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    await api.delete(`/owner/gyms/${selectedGym.value.gymId}/timeslots/${slot.timeslotId}`)
    selectedGym.value.timeSlots = selectedGym.value.timeSlots.filter(
      (current) => current.timeslotId !== slot.timeslotId,
    )
    if (editingTimeslotId.value === slot.timeslotId) cancelEditing()
    successMessage.value = '예약 시간대를 삭제했습니다.'
  } catch (error) {
    errorMessage.value =
      error.response?.data?.message ?? '예약 내역이 있는 시간대는 접수를 중지해주세요.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="owner-dashboard-page">
    <header class="owner-dashboard-header">
      <div>
        <span>CLIMBERS’ HUB OWNER</span>
        <h1>관리인 대시보드</h1>
        <p>담당 암장의 기본 정보와 날짜별 예약 시간대를 관리하세요.</p>
      </div>
      <nav>
        <RouterLink to="/">라운지</RouterLink>
        <NotificationLink />
        <RouterLink to="/account">내 계정</RouterLink>
      </nav>
    </header>

    <p v-if="errorMessage" class="owner-notice error" role="alert">{{ errorMessage }}</p>
    <p v-if="successMessage" class="owner-notice success" role="status">{{ successMessage }}</p>

    <section v-if="loading" class="owner-empty-state" aria-live="polite">
      담당 암장을 불러오는 중입니다…
    </section>
    <section v-else-if="dashboard.gyms.length === 0" class="owner-empty-state">
      <strong>관리인으로 지정된 암장이 없습니다.</strong>
      <p>관리자에게 암장 관리인 지정을 요청해주세요.</p>
      <RouterLink to="/account">내 계정으로 돌아가기</RouterLink>
    </section>

    <template v-else>
      <section class="owner-gym-summary">
        <label>
          <span>담당 암장</span>
          <select v-model="selectedGymId" @change="changeGym">
            <option v-for="gym in dashboard.gyms" :key="gym.gymId" :value="gym.gymId">
              {{ gym.name }}
            </option>
          </select>
        </label>
        <dl v-if="selectedGym">
          <div>
            <dt>주소</dt>
            <dd>{{ selectedGym.address }}</dd>
          </div>
          <div>
            <dt>전화</dt>
            <dd>{{ selectedGym.phone || '등록되지 않음' }}</dd>
          </div>
          <div>
            <dt>운영시간</dt>
            <dd>{{ selectedGym.openHours || '등록되지 않음' }}</dd>
          </div>
          <div>
            <dt>암장 상태</dt>
            <dd>
              <span :class="['owner-status-pill', selectedGym.active ? 'open' : 'closed']">
                {{ selectedGym.active ? '운영 활성' : '운영 비활성' }}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <section v-if="selectedGym" class="owner-dashboard-grid">
        <article class="owner-calendar-card">
          <div class="owner-calendar-heading">
            <div>
              <span>RESERVATION CALENDAR</span>
              <h2>{{ monthTitle }}</h2>
            </div>
            <div class="owner-month-controls">
              <button type="button" aria-label="이전 달" @click="moveMonth(-1)">←</button>
              <button
                type="button"
                @click="calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1)"
              >
                오늘
              </button>
              <button type="button" aria-label="다음 달" @click="moveMonth(1)">→</button>
            </div>
          </div>
          <div class="owner-weekdays" aria-hidden="true">
            <span v-for="label in DAY_LABELS" :key="label">{{ label }}</span>
          </div>
          <div class="owner-calendar-grid">
            <button
              v-for="day in calendarDays"
              :key="day.key"
              type="button"
              :class="{ outside: day.outside, today: day.today, selected: day.selected }"
              :aria-label="`${day.key}, 접수 중 ${day.activeCount}개, 중지 ${day.pausedCount}개`"
              @click="selectCalendarDate(day)"
            >
              <span>{{ day.number }}</span>
              <small v-if="day.activeCount" class="active">접수 {{ day.activeCount }}</small>
              <small v-if="day.pausedCount" class="paused">중지 {{ day.pausedCount }}</small>
            </button>
          </div>
          <p class="owner-calendar-guide">
            날짜를 선택하면 그 날짜에만 적용되는 예약 운영 시간을 관리합니다.
          </p>
        </article>

        <aside class="owner-schedule-panel">
          <section class="owner-schedule-card">
            <div class="owner-schedule-heading">
              <div>
                <span>SELECTED DATE</span>
                <h2>{{ selectedDate }} ({{ selectedDayLabel }})</h2>
              </div>
              <strong>{{ selectedSlots.length }}개</strong>
            </div>
            <p v-if="selectedSlots.length === 0" class="owner-slot-empty">
              선택한 날짜에 등록된 시간대가 없습니다.
            </p>
            <ul v-else class="owner-slot-list">
              <li v-for="slot in selectedSlots" :key="slot.timeslotId">
                <div>
                  <strong>{{ slot.startTime.slice(0, 5) }}~{{ slot.endTime.slice(0, 5) }}</strong>
                  <small>현재 예약 {{ slot.reservedCount }} / 정원 {{ slot.capacity }}명</small>
                </div>
                <span :class="['owner-status-pill', slot.active ? 'open' : 'closed']">
                  {{ slot.active ? '접수 중' : '접수 중지' }}
                </span>
                <div class="owner-slot-actions">
                  <button type="button" :disabled="saving" @click="editSlot(slot)">수정</button>
                  <button type="button" class="delete" :disabled="saving" @click="deleteSlot(slot)">
                    삭제
                  </button>
                </div>
              </li>
            </ul>
          </section>

          <section class="owner-schedule-card">
            <div class="owner-schedule-heading">
              <div>
                <span>{{ editingTimeslotId ? 'EDIT TIME SLOT' : 'NEW TIME SLOT' }}</span>
                <h2>
                  {{ editingTimeslotId ? '시간대 수정' : `${selectedDate} 시간대 등록` }}
                </h2>
              </div>
              <button
                v-if="editingTimeslotId"
                type="button"
                class="owner-cancel-edit"
                @click="cancelEditing"
              >
                취소
              </button>
            </div>
            <form class="owner-slot-form" @submit.prevent="saveSlot">
              <div class="owner-time-fields">
                <label
                  ><span>시작 시간</span><input v-model="form.startTime" type="time" required
                /></label>
                <label
                  ><span>종료 시간</span><input v-model="form.endTime" type="time" required
                /></label>
              </div>
              <label
                ><span>예약 정원</span
                ><input v-model.number="form.capacity" type="number" min="1" max="1000" required
              /></label>
              <label class="owner-active-toggle">
                <input v-model="form.active" type="checkbox" />
                <span>예약 접수 활성화</span>
              </label>
              <button class="owner-save-slot" type="submit" :disabled="saving">
                {{ saving ? '저장 중…' : editingTimeslotId ? '시간대 수정' : '시간대 등록' }}
              </button>
            </form>
          </section>
        </aside>
      </section>

      <section v-if="selectedGym" class="owner-reservation-management">
        <div class="owner-reservation-heading">
          <div>
            <span>RESERVATION REQUESTS</span>
            <h2>예약 처리</h2>
            <p>담당 암장의 예약 신청을 확인하고 승인·거절·취소할 수 있습니다.</p>
          </div>
          <label>
            <span>상태 필터</span>
            <select v-model="reservationStatusFilter">
              <option value="ALL">전체</option>
              <option value="READY">대기 {{ reservationCounts.READY }}</option>
              <option value="APPROVED">승인 {{ reservationCounts.APPROVED }}</option>
              <option value="REJECTED">거절 {{ reservationCounts.REJECTED }}</option>
              <option value="CANCEL">취소 {{ reservationCounts.CANCEL }}</option>
            </select>
          </label>
        </div>

        <p v-if="selectedReservations.length === 0" class="owner-slot-empty">
          선택한 조건에 해당하는 예약이 없습니다.
        </p>
        <div v-else class="owner-reservation-list">
          <article
            v-for="reservation in selectedReservations"
            :key="reservation.reservationId"
            class="owner-reservation-item"
          >
            <div class="owner-reservation-time">
              <strong>{{ reservation.reservationDate }}</strong>
              <span
                >{{ reservation.startTime.slice(0, 5) }}~{{ reservation.endTime.slice(0, 5) }}</span
              >
              <small
                >현재 예약 {{ reservation.reservedCount }} / 정원
                {{ reservation.capacity }}명</small
              >
            </div>
            <div class="owner-reservation-member">
              <strong>{{ reservation.memberName }}</strong>
              <span>{{ reservation.memberLoginId }}</span>
              <small>{{
                reservation.memberEmail || reservation.memberPhone || '연락처 없음'
              }}</small>
            </div>
            <div class="owner-reservation-decision">
              <span :class="['owner-reservation-status', reservation.status.toLowerCase()]">
                {{ statusLabel(reservation.status) }}
              </span>
              <small v-if="reservation.decisionReason">{{ reservation.decisionReason }}</small>
            </div>
            <div class="owner-reservation-actions">
              <template v-if="reservation.status === 'READY'">
                <button type="button" @click="beginReservationAction(reservation, 'APPROVED')">
                  승인
                </button>
                <button
                  type="button"
                  class="reject"
                  @click="beginReservationAction(reservation, 'REJECTED')"
                >
                  거절
                </button>
                <button
                  type="button"
                  class="cancel"
                  @click="beginReservationAction(reservation, 'CANCEL')"
                >
                  취소
                </button>
              </template>
              <button
                v-else-if="reservation.status === 'APPROVED'"
                type="button"
                class="cancel"
                @click="beginReservationAction(reservation, 'CANCEL')"
              >
                예약 취소
              </button>
            </div>

            <form
              v-if="reservationAction.reservationId === reservation.reservationId"
              class="owner-reservation-reason"
              @submit.prevent="processReservation"
            >
              <label>
                <span>
                  {{ statusLabel(reservationAction.status) }} 사유
                  {{ reservationAction.status === 'REJECTED' ? '(필수)' : '(선택)' }}
                </span>
                <textarea
                  v-model="reservationAction.reason"
                  maxlength="500"
                  :required="reservationAction.status === 'REJECTED'"
                  :placeholder="`${statusLabel(reservationAction.status)} 사유를 입력하세요`"
                ></textarea>
              </label>
              <div>
                <button type="button" @click="cancelReservationAction">닫기</button>
                <button
                  type="submit"
                  :disabled="processingReservationId === reservation.reservationId"
                >
                  {{
                    processingReservationId === reservation.reservationId
                      ? '처리 중…'
                      : `${statusLabel(reservationAction.status)} 확정`
                  }}
                </button>
              </div>
            </form>
          </article>
        </div>
      </section>
    </template>
  </main>
</template>
