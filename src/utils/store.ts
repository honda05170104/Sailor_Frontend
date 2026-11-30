import { requestJson } from './api'

export type Store = {
  id: string
  name: string
  address: string
  phone?: string
  lineUrl?: string
  hoursLabel?: string
  hours?: string
  visible?: boolean
}

export type GetStoresResponse = {
  stores: Store[]
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(
  /\/$/,
  '',
)

export function getStoresApi({ visible = true }: { visible?: boolean } = {}) {
  const params = new URLSearchParams({ visible: String(visible) })
  return requestJson<GetStoresResponse>(`${API_BASE_URL}/api/v1/stores?${params}`, {
    method: 'GET',
    errorMessage: '取得門市資料失敗',
  })
}

export function listedStores(stores?: Store[] | null) {
  return (stores ?? []).filter((store) => store.visible !== false)
}
