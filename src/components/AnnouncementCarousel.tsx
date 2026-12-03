import { openAnnouncement } from './AnnouncementModal'
import ImageCarousel, { type CarouselSlide } from './ImageCarousel'

type Announcement = {
  src: string
  alt: string
  href?: string
  modal?: boolean
}

const ANNOUNCEMENTS: Announcement[] = [
  {
    src: '/announcement/announcement-thursday-points-2x.jpg',
    alt: '每週四點數雙倍送，消費滿 100 元回饋點數，週四加倍',
  },
  {
    src: '/announcement/announcement-black-pet-birthday.jpg',
    alt: '黑卡會員填寫我的寵物，建檔滿一年後於寵物生日月送一張優惠券',
    href: '/pets',
  },
  {
    src: '/announcement/announcement-member-launch-black.jpg',
    alt: '水手會員系統正式上線，註冊即享 50 元折價券，舊會員直升黑卡',
    modal: true,
  },
]

const slides: CarouselSlide[] = ANNOUNCEMENTS.map((item) => ({
  id: item.src,
  src: item.src,
  alt: item.alt,
  href: item.href,
  onClick: item.modal ? openAnnouncement : undefined,
}))

export default function AnnouncementCarousel() {
  return <ImageCarousel title="公告" slides={slides} emptyText="尚無公告" />
}
