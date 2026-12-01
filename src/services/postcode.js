const POSTCODE_SCRIPT = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
let loader

function postcodeConstructor() {
  return window.kakao?.Postcode ?? window.daum?.Postcode
}

export function loadPostcode() {
  if (postcodeConstructor()) return Promise.resolve(postcodeConstructor())
  if (loader) return loader
  loader = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${POSTCODE_SCRIPT}"]`)
    const script = existing ?? document.createElement('script')
    script.addEventListener('load', () => {
      const Postcode = postcodeConstructor()
      if (Postcode) resolve(Postcode)
      else reject(new Error('Kakao postcode service is unavailable'))
    })
    script.addEventListener('error', () => reject(new Error('Kakao postcode script failed')))
    if (!existing) {
      script.src = POSTCODE_SCRIPT
      script.async = true
      document.head.append(script)
    }
  }).catch((error) => {
    loader = undefined
    throw error
  })
  return loader
}

export async function openPostcode(oncomplete) {
  const Postcode = await loadPostcode()
  new Postcode({ oncomplete }).open()
}
