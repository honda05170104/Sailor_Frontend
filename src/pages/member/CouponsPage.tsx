import { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'

import { EmptyCard, Skeleton } from '../../components/Dashboard'
import {
  ItemAmount,
  ItemCard,
  ItemChip,
  ItemChips,
  ItemList,
  ItemMeta,
  ItemName,
  ItemTop,
} from '../../components/ItemCard'
import PageLayout from '../../components/PageLayout'
import { useAppDispatch, useAppSelector } from '../../customHooks/useApp'
import { getCoupons } from '../../redux/features/user'
import type { Coupon } from '../../utils/user'

type CouponTab = 'all' | 'monetary' | 'function'

const STATUS_LABELS: Record<string, string> = {
  available: '可使用',
  used: '已使用',
  expired: '已過期',
}

const TABS: { key: CouponTab; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'monetary', label: '折抵券' },
  { key: 'function', label: '功能券' },
]

const TabBar = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.35rem;
  margin-bottom: 0.9rem;
  padding: 0.3rem;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
`

const TabButton = styled.button<{ $active: boolean }>`
  appearance: none;
  border: 0;
  border-radius: 10px;
  padding: 0.55rem 0.5rem;
  font-size: 0.84rem;
  font-weight: ${({ $active }) => ($active ? 700 : 500)};
  color: ${({ $active }) => ($active ? '#111113' : '#d1d1d6')};
  background: ${({ $active }) => ($active ? '#ffffff' : 'transparent')};
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
`

function isFunctionCoupon(coupon: Coupon) {
  return coupon.type === 'function'
}

function formatDate(value?: string | null) {
  if (!value?.trim()) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}/${month}/${day}`
}

function formatCouponValue(coupon: Coupon) {
  if (isFunctionCoupon(coupon)) return '功能券'
  if (coupon.type === 'percent') return `${coupon.value}%`
  return `$${(coupon.value ?? 0).toLocaleString()}`
}

function statusLabel(status?: string) {
  if (!status?.trim()) return '優惠券'
  return STATUS_LABELS[status] ?? status
}

function couponMeta(coupon: Coupon) {
  const parts: string[] = []
  if (!isFunctionCoupon(coupon)) {
    if (coupon.minSpend) parts.push(`滿 $${coupon.minSpend.toLocaleString()}`)
    else parts.push('無消費門檻')
  }

  if (coupon.status === 'used' && coupon.usedAt) {
    parts.push(`${formatDate(coupon.usedAt)} 使用`)
  } else if (coupon.expiresAt) {
    parts.push(`${formatDate(coupon.expiresAt)} 到期`)
  }

  return parts.join(' · ')
}

function sortCoupons(coupons: Coupon[]) {
  return [...coupons].sort((a, b) => {
    const order = (status: string) => (status === 'available' ? 0 : 1)
    return order(a.status) - order(b.status)
  })
}

function CouponCard({ coupon }: { coupon: Coupon }) {
  const muted = coupon.status !== 'available'
  const meta = couponMeta(coupon)

  return (
    <ItemCard $muted={muted}>
      <ItemTop>
        <div>
          <ItemName>{coupon.name}</ItemName>
          {coupon.description?.trim() ? <ItemMeta>{coupon.description}</ItemMeta> : null}
          {meta ? <ItemMeta>{meta}</ItemMeta> : null}
        </div>
        <ItemAmount>{formatCouponValue(coupon)}</ItemAmount>
      </ItemTop>
      <ItemChips>
        <ItemChip>{statusLabel(coupon.status)}</ItemChip>
        <ItemChip>{isFunctionCoupon(coupon) ? '功能券' : '折抵券'}</ItemChip>
      </ItemChips>
    </ItemCard>
  )
}

export default function CouponsPage() {
  const dispatch = useAppDispatch()
  const { data, loading } = useAppSelector((state) => state.userReducer.getCoupons)
  const [activeTab, setActiveTab] = useState<CouponTab>('all')
  const coupons = useMemo(() => sortCoupons(data?.coupons ?? []), [data?.coupons])

  const counts = useMemo(() => {
    let monetary = 0
    let func = 0
    for (const coupon of coupons) {
      if (isFunctionCoupon(coupon)) func += 1
      else monetary += 1
    }
    return { all: coupons.length, monetary, function: func }
  }, [coupons])

  const filteredCoupons = useMemo(() => {
    if (activeTab === 'monetary') return coupons.filter((coupon) => !isFunctionCoupon(coupon))
    if (activeTab === 'function') return coupons.filter((coupon) => isFunctionCoupon(coupon))
    return coupons
  }, [activeTab, coupons])

  useEffect(() => {
    void dispatch(getCoupons())
  }, [dispatch])

  const pending = loading && !data

  const emptyText =
    activeTab === 'function'
      ? '尚無功能券'
      : activeTab === 'monetary'
        ? '尚無折抵券'
        : '尚無優惠券'

  return (
    <PageLayout title="優惠券" nav busy={pending}>
      {!pending && coupons.length > 0 ? (
        <TabBar role="tablist" aria-label="優惠券種類">
          {TABS.map((tab) => (
            <TabButton
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              $active={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label} ({counts[tab.key]})
            </TabButton>
          ))}
        </TabBar>
      ) : null}

      {pending ? (
        <ItemList>
          <Skeleton $variant="wide" />
          <Skeleton $variant="wide" />
        </ItemList>
      ) : filteredCoupons.length ? (
        <ItemList>
          {filteredCoupons.map((coupon) => (
            <CouponCard key={coupon.id} coupon={coupon} />
          ))}
        </ItemList>
      ) : (
        <EmptyCard>{emptyText}</EmptyCard>
      )}
    </PageLayout>
  )
}
