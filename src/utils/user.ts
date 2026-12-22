import { requestJson } from './api'
import { setAuthToken } from './auth'
import { clearRegisterStore, getRegisterStore } from './liff'

export type VipTier = {
  id: string
  name: string
  slug: string
  rank: number
  minSpend: number
  pointsRate?: number
  discountPercent: number
  description?: string
  /** Upgrade, retain, and downgrade lines. Separate from perks. */
  rules?: string[]
  benefits?: string[]
  createdAt?: string
  updatedAt?: string
}

export type UserTag = {
  id?: string
  name?: string
  slug?: string
}

export type Pet = {
  id: string
  name: string
  species: string
  speciesNote?: string
  birthday: string
  photoUrl: string
  photoUrls?: string[]
  createdAt?: string
  updatedAt?: string
}

export type PetFields = {
  name: string
  species: string
  speciesNote?: string
  birthday: string
  /** Existing remote URLs to keep on update. */
  photoUrls?: string[]
  /** New files to upload (field name: photos). */
  photos?: File[]
}

export function petSpeciesLabel(pet: Pick<Pet, 'species' | 'speciesNote'>) {
  const note = String(pet.speciesNote || '').trim()
  if (pet.species === '其他' && note) return `其他（${note}）`
  return pet.species || '—'
}

export function petCoverUrl(pet: Pick<Pet, 'photoUrl' | 'photoUrls'>) {
  if (Array.isArray(pet.photoUrls) && pet.photoUrls.length) return pet.photoUrls[0]
  return pet.photoUrl || ''
}

export function petPhotoList(pet: Pick<Pet, 'photoUrl' | 'photoUrls'>) {
  if (Array.isArray(pet.photoUrls) && pet.photoUrls.length) return pet.photoUrls
  return pet.photoUrl ? [pet.photoUrl] : []
}

export type GetPetsResponse = {
  pets: Pet[]
}

export type SavePetResponse = {
  pet: Pet
}

export type Gender = 'male' | 'female' | 'undisclosed'

export const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: 'male', label: '男' },
  { value: 'female', label: '女' },
  { value: 'undisclosed', label: '不願透露' },
]

export function genderLabel(gender?: string) {
  return GENDER_OPTIONS.find((option) => option.value === gender)?.label
}

export type UserProfile = {
  id: string
  lineUserId: string
  displayName: string
  realName?: string
  mobile?: string
  birthday?: string
  /** 生理性別；舊會員可能是空字串 */
  gender?: Gender | ''
  address?: string
  avatarUrl: string
  avatarSource?: 'line' | null
  vip?: VipTier | null
  nextVip?: VipTier | null
  spendToNext?: number
  /** 金卡／黑卡或舊會員保護截止日；一般會員為 null */
  vipExpiresAt?: string | null
  /** 會員效期無限；為 true 時 vipExpiresAt 為 null */
  vipExpiresForever?: boolean
  vipProgress?: {
    yearSpend?: number
    nextVip?: VipTier | null
    spendToNext?: number
    vipExpiresAt?: string | null
    vipExpiresForever?: boolean
    goldProtectExpiresAt?: string | null
  } | null
  prepaidFeed?: number
  storedCredit?: number
  totalSpend?: number
  couponCount?: number
  tags?: UserTag[]
  pets?: Pet[]
  profileCompleteness?: {
    isComplete: boolean
    missing: string[]
    completedCount: number
    totalRequired: number
  }
  createdAt?: string
  updatedAt?: string
}

export type LoginWithLineResponse = {
  token: string
  user: UserProfile
  isNew: boolean
}

export type GetUserResponse = {
  user: UserProfile
  tagOptions?: UserTag[]
}

export type UpdateUserPayload = {
  mobile: string
  birthday: string
  gender: Gender
}

export type TransactionItem = {
  name: string
  sku?: string
  barcode?: string
  unitPrice: number
  quantity: number
  subtotal: number
}

export type TransactionBranch = {
  id: string
  name: string
  type?: string
}

export type Transaction = {
  id: string
  user?: string
  branch?: TransactionBranch
  txnNo?: string
  pickupNo?: string
  orderNo?: string
  customerName?: string
  customerMobile?: string
  source?: string
  orderStatus?: string
  orderStatusLabel?: string
  paymentStatus?: string
  shippingStatus?: string
  tags?: string
  paymentMethod?: string
  totalAmount: number
  invoice?: string
  staff?: string
  note?: string
  externalOrderId?: string
  items?: TransactionItem[]
  importedAt?: string
  createdAt?: string
  updatedAt?: string
}

export type GetTransactionsResponse = {
  transactions: Transaction[]
}

export type GetVipsResponse = {
  vips: VipTier[]
}

export type CouponStatus = 'available' | 'used' | 'expired' | string

export type CouponType = 'amount' | 'percent' | 'function' | string

export type Coupon = {
  id: string
  couponId?: string
  name: string
  description?: string
  type: CouponType
  value: number
  minSpend?: number
  status: CouponStatus
  issuedAt?: string
  expiresAt?: string | null
  usedAt?: string | null
}

export type GetCouponsResponse = {
  couponCount: number
  coupons: Coupon[]
}

export function isProfileIncomplete(user?: Pick<UserProfile, 'mobile' | 'birthday'> | null) {
  return !user?.mobile?.trim() || !user?.birthday?.trim()
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(
  /\/$/,
  '',
)
const USER_PATH = '/api/v1/user'

function getEndpoint(path: string) {
  return `${API_BASE_URL}${USER_PATH}${path}`
}

export async function loginWithLineApi(accessToken: string) {
  const data = await requestJson<LoginWithLineResponse>(
    getEndpoint('/lineLogin'),
    {
      method: 'POST',
      body: JSON.stringify({ accessToken, storeId: getRegisterStore() }),
      errorMessage: 'LINE 登入失敗',
    },
  )

  if (!data?.token) {
    throw new Error('登入回應缺少 token')
  }

  setAuthToken(data.token)
  clearRegisterStore()
  return data
}

export async function getUserApi() {
  const storeId = getRegisterStore()
  const path = storeId != null ? `/getUser?storeId=${encodeURIComponent(String(storeId))}` : '/getUser'
  const data = await requestJson<GetUserResponse>(getEndpoint(path), {
    method: 'GET',
    auth: true,
    errorMessage: '取得使用者資料失敗',
  })
  if (storeId != null) clearRegisterStore()
  return data
}

export async function updateUserApi(payload: UpdateUserPayload) {
  return requestJson<GetUserResponse>(getEndpoint('/updateUser'), {
    method: 'POST',
    auth: true,
    body: JSON.stringify(payload),
    errorMessage: '更新資料失敗',
  })
}

export function getTransactionsApi() {
  return requestJson<GetTransactionsResponse>(getEndpoint('/getTransaction'), {
    method: 'GET',
    auth: true,
    errorMessage: '取得交易紀錄失敗',
  })
}

export function getVipsApi() {
  return requestJson<GetVipsResponse>(`${API_BASE_URL}/api/v1/vips`, {
    method: 'GET',
    errorMessage: '取得會員權益失敗',
  })
}

export function getCouponsApi() {
  return requestJson<GetCouponsResponse>(getEndpoint('/getCoupon'), {
    method: 'GET',
    auth: true,
    errorMessage: '取得優惠券失敗',
  })
}

function petFormData(payload: PetFields, id?: string) {
  const body = new FormData()
  if (id) body.set('id', id)
  body.set('name', payload.name)
  body.set('species', payload.species)
  body.set('speciesNote', payload.species === '其他' ? payload.speciesNote || '' : '')
  body.set('birthday', payload.birthday)
  if (payload.photoUrls) {
    body.set('photoUrls', JSON.stringify(payload.photoUrls))
  }
  for (const file of payload.photos ?? []) {
    body.append('photos', file)
  }
  return body
}

export function getPetsApi() {
  return requestJson<GetPetsResponse>(getEndpoint('/getPets'), {
    method: 'GET',
    auth: true,
    errorMessage: '取得寵物失敗',
  })
}

export function addPetApi(payload: PetFields) {
  return requestJson<SavePetResponse>(getEndpoint('/addPet'), {
    method: 'POST',
    auth: true,
    body: petFormData(payload),
    errorMessage: '新增寵物失敗',
  })
}

export function updatePetApi(id: string, payload: PetFields) {
  return requestJson<SavePetResponse>(getEndpoint('/updatePet'), {
    method: 'POST',
    auth: true,
    body: petFormData(payload, id),
    errorMessage: '更新寵物失敗',
  })
}

export function deletePetApi(id: string) {
  return requestJson<{ id: string }>(getEndpoint('/deletePet'), {
    method: 'POST',
    auth: true,
    body: JSON.stringify({ id }),
    errorMessage: '刪除寵物失敗',
  })
}

export function logoutApi() {
  return requestJson<null>(getEndpoint('/logout'), {
    method: 'POST',
    auth: true,
    errorMessage: '登出失敗',
  })
}
