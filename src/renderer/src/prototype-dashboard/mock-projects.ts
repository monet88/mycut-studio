import type { DashboardProject } from './types'

type CoverKind = 'film' | 'audio' | 'talk' | 'travel'

const coverArt: Record<CoverKind, string> = {
  film:
    '<g fill="none" stroke="#f8fafc" stroke-width="8" stroke-linejoin="round"><rect x="46" y="66" width="148" height="108" rx="20"/><path d="M106 96v48l42-24z" fill="#f8fafc" stroke="none"/></g>',
  audio:
    '<g fill="#f8fafc"><rect x="55" y="102" width="14" height="38" rx="7"/><rect x="81" y="78" width="14" height="86" rx="7"/><rect x="107" y="58" width="14" height="126" rx="7"/><rect x="133" y="88" width="14" height="66" rx="7"/><rect x="159" y="70" width="14" height="102" rx="7"/></g>',
  talk:
    '<g fill="#f8fafc"><path d="M48 66h94a18 18 0 0 1 18 18v42a18 18 0 0 1-18 18h-38l-26 24v-24H48a18 18 0 0 1-18-18V84a18 18 0 0 1 18-18Z" opacity=".94"/><path d="M122 108h68a16 16 0 0 1 16 16v28a16 16 0 0 1-16 16h-8v20l-22-20h-38a16 16 0 0 1-16-16v-28a16 16 0 0 1 16-16Z" opacity=".65"/></g>',
  travel:
    '<g><circle cx="170" cy="72" r="24" fill="#fef3c7" opacity=".9"/><path d="M0 204 68 110l40 52 28-34 104 128H0Z" fill="#0f172a" opacity=".52"/><path d="M24 240 98 146l38 50 44-54 90 110H24Z" fill="#f8fafc" opacity=".34"/></g>',
}

function makeCover(kind: CoverKind, from: string, middle: string, to: string): string {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">',
    '<defs>',
    `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset=".52" stop-color="${middle}"/><stop offset="1" stop-color="${to}"/></linearGradient>`,
    '<radialGradient id="glow" cx=".15" cy=".1" r=".9"><stop stop-color="#ffffff" stop-opacity=".28"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>',
    '</defs>',
    '<rect width="240" height="240" fill="url(#g)"/>',
    '<rect width="240" height="240" fill="url(#glow)"/>',
    '<circle cx="214" cy="222" r="86" fill="#ffffff" opacity=".07"/>',
    '<circle cx="22" cy="214" r="54" fill="#000000" opacity=".12"/>',
    coverArt[kind],
    '<rect y="184" width="240" height="56" fill="url(#fade)"/>',
    '<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".28"/></linearGradient></defs>',
    '</svg>',
  ].join('')

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export const mockProjects: DashboardProject[] = [
  {
    id: 'review-tai-nghe-2026',
    name: 'Review tai nghe 2026',
    thumbnailUrl: makeCover('audio', '#0e7490', '#2563eb', '#1e1b4b'),
    duration: 412,
    sizeFormatted: '182.4 MB',
    createdAt: '2026-12-18T03:20:00.000Z',
    updatedAt: '2026-12-23T07:40:00.000Z',
  },
  {
    id: 'vlog-da-lat-cuoi-tuan',
    name: 'Vlog Đà Lạt cuối tuần',
    thumbnailUrl: makeCover('travel', '#0f766e', '#0d9488', '#164e63'),
    duration: 738,
    sizeFormatted: '1.2 GB',
    createdAt: '2026-12-12T09:10:00.000Z',
    updatedAt: '2026-12-23T05:15:00.000Z',
  },
  {
    id: 'catcut-product-launch',
    name: 'CatCut product launch',
    thumbnailUrl: makeCover('film', '#6d28d9', '#4f46e5', '#0f172a'),
    duration: 186,
    sizeFormatted: '96.8 MB',
    createdAt: '2026-12-20T02:00:00.000Z',
    updatedAt: '2026-12-22T16:05:00.000Z',
  },
  {
    id: 'tiktok-recap-q4',
    name: 'TikTok recap Q4',
    thumbnailUrl: makeCover('talk', '#be185d', '#db2777', '#4c1d95'),
    duration: 92,
    sizeFormatted: '48.2 MB',
    createdAt: '2026-12-10T08:45:00.000Z',
    updatedAt: '2026-12-22T11:30:00.000Z',
  },
  {
    id: 'huong-dan-nau-pho',
    name: 'Hướng dẫn nấu phở',
    thumbnailUrl: makeCover('film', '#b45309', '#d97706', '#7c2d12'),
    duration: 512,
    sizeFormatted: '310.5 MB',
    createdAt: '2026-12-09T04:00:00.000Z',
    updatedAt: '2026-12-21T14:20:00.000Z',
  },
  {
    id: 'podcast-tap-12',
    name: 'Podcast tập 12',
    thumbnailUrl: makeCover('audio', '#0369a1', '#0891b2', '#0c4a6e'),
    duration: 1914,
    sizeFormatted: '642.1 MB',
    createdAt: '2026-12-08T12:15:00.000Z',
    updatedAt: '2026-12-21T06:50:00.000Z',
  },
  {
    id: 'gaming-highlights',
    name: 'Gaming highlights',
    thumbnailUrl: makeCover('film', '#4338ca', '#7c3aed', '#172554'),
    duration: 367,
    sizeFormatted: '1.8 GB',
    createdAt: '2026-12-06T07:25:00.000Z',
    updatedAt: '2026-12-20T09:05:00.000Z',
  },
  {
    id: 'du-lich-hoi-an',
    name: 'Du lịch Hội An',
    thumbnailUrl: makeCover('travel', '#be123c', '#ea580c', '#713f12'),
    duration: 654,
    sizeFormatted: '790.3 MB',
    createdAt: '2026-12-05T03:35:00.000Z',
    updatedAt: '2026-12-19T10:40:00.000Z',
  },
  {
    id: 'danh-gia-may-anh-moi',
    name: 'Đánh giá máy ảnh mới',
    thumbnailUrl: makeCover('talk', '#047857', '#0d9488', '#134e4a'),
    duration: 288,
    sizeFormatted: '203.9 MB',
    createdAt: '2026-12-04T13:10:00.000Z',
    updatedAt: '2026-12-18T15:25:00.000Z',
  },
  {
    id: 'morning-routine-2027',
    name: 'Morning routine 2027',
    thumbnailUrl: makeCover('travel', '#1d4ed8', '#2563eb', '#0f172a'),
    duration: 145,
    sizeFormatted: '57.4 MB',
    createdAt: '2026-12-03T01:50:00.000Z',
    updatedAt: '2026-12-17T08:12:00.000Z',
  },
  {
    id: 'su-kien-ra-mat-san-pham',
    name: 'Sự kiện ra mắt sản phẩm',
    thumbnailUrl: makeCover('talk', '#9f1239', '#be123c', '#3b0764'),
    duration: 1022,
    sizeFormatted: '1.5 GB',
    createdAt: '2026-12-02T05:20:00.000Z',
    updatedAt: '2026-12-15T12:05:00.000Z',
  },
  {
    id: 'tong-hop-cuoi-nam',
    name: 'Tổng hợp cuối năm',
    thumbnailUrl: makeCover('audio', '#a16207', '#ca8a04', '#422006'),
    duration: 455,
    sizeFormatted: '388.6 MB',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-12T09:30:00.000Z',
  },
]
