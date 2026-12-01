<script setup>
defineOptions({ name: 'AdminGymReviewsView' })

import { computed, onMounted, ref, watch } from 'vue'
import api from '../services/api'

const data = ref({ gyms: [], pendingCount: 0, verifiedCount: 0, rejectedCount: 0 })
const selectedGymId = ref(null)
const statusFilter = ref('PENDING')
const query = ref('')
const loading = ref(true)
const saving = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const form = ref(emptyForm())

const filteredGyms = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return data.value.gyms.filter((gym) => {
    const statusMatches =
      statusFilter.value === 'ALL' || gym.verificationStatus === statusFilter.value
    const keywordMatches =
      !keyword ||
      `${gym.name} ${gym.address} ${gym.externalId ?? ''}`.toLowerCase().includes(keyword)
    return statusMatches && keywordMatches
  })
})

const selectedGym = computed(() =>
  data.value.gyms.find((gym) => gym.gymId === Number(selectedGymId.value)),
)

onMounted(loadGyms)
watch(selectedGymId, fillForm)
watch([statusFilter, query], ensureVisibleSelection)

function emptyForm() {
  return {
    name: '',
    description: '',
    address: '',
    phone: '',
    latitude: null,
    longitude: null,
    openHours: '',
    pricingInfo: '',
  }
}

async function loadGyms() {
  loading.value = true
  errorMessage.value = ''
  try {
    const response = await api.get('/admin/gym-reviews')
    data.value = response.data
    selectedGymId.value = filteredGyms.value[0]?.gymId ?? null
    fillForm()
  } catch {
    errorMessage.value = '암장 검수 목록을 불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

function fillForm() {
  const gym = selectedGym.value
  if (!gym) {
    form.value = emptyForm()
    return
  }
  form.value = {
    name: gym.name ?? '',
    description: gym.description ?? '',
    address: gym.address ?? '',
    phone: gym.phone ?? '',
    latitude: gym.latitude,
    longitude: gym.longitude,
    openHours: gym.openHours ?? '',
    pricingInfo: gym.pricingInfo ?? '',
  }
  errorMessage.value = ''
  successMessage.value = ''
}

function ensureVisibleSelection() {
  if (!filteredGyms.value.some((gym) => gym.gymId === Number(selectedGymId.value))) {
    selectedGymId.value = filteredGyms.value[0]?.gymId ?? null
  }
}

function statusLabel(status) {
  return { PENDING: '검수 대기', VERIFIED: '검수 완료', REJECTED: '반려' }[status]
}

function nullable(value) {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

function replaceGym(updated) {
  data.value.gyms = data.value.gyms.map((gym) => (gym.gymId === updated.gymId ? updated : gym))
  data.value.pendingCount = data.value.gyms.filter(
    (gym) => gym.verificationStatus === 'PENDING',
  ).length
  data.value.verifiedCount = data.value.gyms.filter(
    (gym) => gym.verificationStatus === 'VERIFIED',
  ).length
  data.value.rejectedCount = data.value.gyms.filter(
    (gym) => gym.verificationStatus === 'REJECTED',
  ).length
}

async function saveDetails(showMessage = true) {
  if (!selectedGym.value || saving.value) return false
  const latitude = Number(form.value.latitude)
  const longitude = Number(form.value.longitude)
  if (
    !form.value.name.trim() ||
    !form.value.address.trim() ||
    form.value.latitude === '' ||
    form.value.latitude === null ||
    form.value.longitude === '' ||
    form.value.longitude === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    errorMessage.value = '암장 이름·주소와 유효한 위도·경도를 입력해주세요.'
    return false
  }
  saving.value = true
  errorMessage.value = ''
  if (showMessage) successMessage.value = ''
  try {
    const response = await api.patch(`/admin/gyms/${selectedGym.value.gymId}/details`, {
      name: form.value.name.trim(),
      description: nullable(form.value.description),
      address: form.value.address.trim(),
      phone: nullable(form.value.phone),
      latitude,
      longitude,
      openHours: nullable(form.value.openHours),
      pricingInfo: nullable(form.value.pricingInfo),
    })
    replaceGym(response.data)
    if (showMessage) successMessage.value = '암장 정보를 저장했습니다.'
    return true
  } catch (error) {
    errorMessage.value = error.response?.data?.message ?? '암장 정보를 저장하지 못했습니다.'
    return false
  } finally {
    saving.value = false
  }
}

async function review(status) {
  const gym = selectedGym.value
  if (!gym || saving.value) return
  const action = status === 'VERIFIED' ? '검수 완료' : '반려'
  if (!window.confirm(`${gym.name}을(를) ${action} 처리할까요?`)) return
  successMessage.value = ''
  if (!(await saveDetails(false))) return
  saving.value = true
  try {
    const response = await api.patch(`/admin/gyms/${gym.gymId}/verification`, { status })
    replaceGym(response.data)
    successMessage.value = `${response.data.name}을(를) ${action} 처리했습니다.`
    ensureVisibleSelection()
  } catch (error) {
    errorMessage.value = error.response?.data?.message ?? `암장을 ${action} 처리하지 못했습니다.`
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="gym-review-page">
    <header class="gym-review-header">
      <div>
        <span>ADMIN GYM REVIEW</span>
        <h1>암장 정보 검수</h1>
        <p>등록된 암장 정보를 확인하고 공개 여부를 결정하세요.</p>
      </div>
      <nav>
        <RouterLink to="/admin/gym-owners">암장 관리인 지정</RouterLink>
        <RouterLink to="/account">내 계정</RouterLink>
      </nav>
    </header>

    <p v-if="errorMessage" class="owner-notice error" role="alert">{{ errorMessage }}</p>
    <p v-if="successMessage" class="owner-notice success" role="status">{{ successMessage }}</p>

    <section v-if="loading" class="owner-empty-state">암장 검수 목록을 불러오는 중입니다…</section>
    <section v-else class="gym-review-layout">
      <aside class="gym-review-list-card">
        <div class="gym-review-counts">
          <button
            type="button"
            :class="{ active: statusFilter === 'PENDING' }"
            @click="statusFilter = 'PENDING'"
          >
            대기 <strong>{{ data.pendingCount }}</strong>
          </button>
          <button
            type="button"
            :class="{ active: statusFilter === 'VERIFIED' }"
            @click="statusFilter = 'VERIFIED'"
          >
            완료 <strong>{{ data.verifiedCount }}</strong>
          </button>
          <button
            type="button"
            :class="{ active: statusFilter === 'REJECTED' }"
            @click="statusFilter = 'REJECTED'"
          >
            반려 <strong>{{ data.rejectedCount }}</strong>
          </button>
          <button
            type="button"
            :class="{ active: statusFilter === 'ALL' }"
            @click="statusFilter = 'ALL'"
          >
            전체 <strong>{{ data.gyms.length }}</strong>
          </button>
        </div>
        <label class="gym-review-search">
          <span>암장 검색</span>
          <input v-model="query" type="search" placeholder="이름, 주소, 외부 ID" />
        </label>
        <p v-if="filteredGyms.length === 0" class="owner-slot-empty">
          조건에 맞는 암장이 없습니다.
        </p>
        <div v-else class="gym-review-list">
          <button
            v-for="gym in filteredGyms"
            :key="gym.gymId"
            type="button"
            :class="{ selected: gym.gymId === Number(selectedGymId) }"
            @click="selectedGymId = gym.gymId"
          >
            <span :class="['gym-review-status', gym.verificationStatus.toLowerCase()]">
              {{ statusLabel(gym.verificationStatus) }}
            </span>
            <strong>{{ gym.name }}</strong>
            <small>{{ gym.address }}</small>
          </button>
        </div>
      </aside>

      <section v-if="selectedGym" class="gym-review-editor">
        <div class="gym-review-editor-heading">
          <div>
            <span :class="['gym-review-status', selectedGym.verificationStatus.toLowerCase()]">
              {{ statusLabel(selectedGym.verificationStatus) }}
            </span>
            <h2>{{ selectedGym.name }}</h2>
          </div>
          <dl>
            <div>
              <dt>출처</dt>
              <dd>{{ selectedGym.externalSource }}</dd>
            </div>
            <div>
              <dt>외부 ID</dt>
              <dd>{{ selectedGym.externalId || '없음' }}</dd>
            </div>
          </dl>
        </div>

        <form class="gym-review-form" @submit.prevent="saveDetails(true)">
          <label
            ><span>암장 이름</span><input v-model="form.name" required maxlength="255"
          /></label>
          <label class="wide"
            ><span>설명</span><textarea v-model="form.description" maxlength="10000"></textarea>
          </label>
          <label class="wide"
            ><span>주소</span><input v-model="form.address" required maxlength="255"
          /></label>
          <label><span>전화번호</span><input v-model="form.phone" maxlength="255" /></label>
          <label><span>운영시간</span><input v-model="form.openHours" maxlength="255" /></label>
          <label
            ><span>위도</span
            ><input
              v-model.number="form.latitude"
              type="number"
              min="-90"
              max="90"
              step="any"
              required
          /></label>
          <label
            ><span>경도</span
            ><input
              v-model.number="form.longitude"
              type="number"
              min="-180"
              max="180"
              step="any"
              required
          /></label>
          <label class="wide"
            ><span>가격 정보</span
            ><textarea v-model="form.pricingInfo" maxlength="10000"></textarea>
          </label>
          <button class="gym-review-save" type="submit" :disabled="saving">
            {{ saving ? '저장 중…' : '암장 정보 저장' }}
          </button>
        </form>

        <div class="gym-review-actions">
          <div>
            <strong>검수 결과</strong>
            <span>입력한 정보를 저장한 뒤 공개 상태를 변경합니다.</span>
          </div>
          <button type="button" class="reject" :disabled="saving" @click="review('REJECTED')">
            반려 처리
          </button>
          <button type="button" class="verify" :disabled="saving" @click="review('VERIFIED')">
            검수 완료
          </button>
        </div>
      </section>
      <section v-else class="owner-empty-state">검수할 암장을 선택해주세요.</section>
    </section>
  </main>
</template>
