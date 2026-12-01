<script setup>
import { nextTick, ref } from 'vue'
import { openPostcode } from '../services/postcode'

const postalCode = defineModel('postalCode', { default: '' })
const roadAddress = defineModel('roadAddress', { default: '' })
const detailAddress = defineModel('detailAddress', { default: '' })
defineProps({ idPrefix: { type: String, required: true }, disabled: Boolean })

const detailInput = ref(null)
const searching = ref(false)
const searchError = ref('')

async function searchAddress() {
  if (searching.value) return
  searching.value = true
  searchError.value = ''
  try {
    await openPostcode(async (data) => {
      postalCode.value = data.zonecode
      roadAddress.value = data.userSelectedType === 'R' ? data.roadAddress : data.jibunAddress
      await nextTick()
      detailInput.value?.focus()
    })
  } catch {
    searchError.value = '주소 검색창을 열지 못했어요. 인터넷 연결을 확인해주세요.'
  } finally {
    searching.value = false
  }
}
</script>

<template>
  <div class="hub-field">
    <label :for="`${idPrefix}-postal-code`">주소 <small>(선택)</small></label>
    <div class="address-search-row">
      <input
        :id="`${idPrefix}-postal-code`"
        v-model="postalCode"
        inputmode="numeric"
        maxlength="5"
        placeholder="우편번호"
        autocomplete="postal-code"
        readonly
      />
      <button type="button" :disabled="disabled || searching" @click="searchAddress">
        {{ searching ? '여는 중…' : '주소 검색' }}
      </button>
    </div>
    <input
      :id="`${idPrefix}-road-address`"
      v-model="roadAddress"
      maxlength="255"
      placeholder="검색한 기본 주소"
      autocomplete="address-line1"
      readonly
    />
    <input
      :id="`${idPrefix}-detail-address`"
      ref="detailInput"
      v-model.trim="detailAddress"
      maxlength="255"
      placeholder="상세 주소 (동·호수 등)"
      autocomplete="address-line2"
      :disabled="disabled || !roadAddress"
    />
    <small v-if="searchError" class="address-search-error" role="alert">{{ searchError }}</small>
    <small v-else>주소 검색 후 상세 주소는 직접 입력해주세요.</small>
  </div>
</template>
