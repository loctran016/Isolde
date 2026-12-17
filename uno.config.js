import { defineConfig, presetWind4, presetIcons, presetTypography } from 'unocss'
import { presetScrollbar } from 'unocss-preset-scrollbar'

export default defineConfig({
  presets: [
    presetWind4({
      preflights: {
        reset: true,
      },
    }),
    presetIcons(),
    presetScrollbar(),
    presetTypography(),
  ],
  preflights: [
    {
      getCSS: () =>
        `:root{--font-sans:"Inter",ui-sans-serif,system-ui,sans-serif;--font-head:"Space Grotesk",ui-sans-serif,system-ui,sans-serif}`,
    },
  ],
  rules: [
    // Viền sáng mảnh ở mép trên + bóng đổ sâu, tạo cảm giác tấm kính nổi (dùng với dark:)
    [
      'glass-shadow',
      {
        'box-shadow':
          'inset 0 1px 0 rgb(255 255 255 / 0.10), 0 24px 60px -24px rgb(0 0 0 / 0.5)',
      },
    ],
  ],
  theme: {
    colors: {
      // Notes Island: tím chàm đậm + MỘT màu nhấn
      island: {
        night: '#1b1635', // nền trang (dark), indigo sáng hơn bản cũ
        panel: '#262049', // (dành cho chỗ cần nền đặc, glass dùng white/6)
        tile: '#2f2759', // (dành cho chỗ cần nền đặc, glass dùng white/5)
        accent: '#7c3aed', // màu nhấn duy nhất: chip active, nút FAB, hover, trang hiện tại
        lilac: '#c4b5fd', // phiên bản sáng của accent, dùng cho icon/viền trên nền tối
        mist: '#f6f1fc', // nền trang light (trắng ngả tím rất nhạt)
        ink: '#24143f', // màu chữ chính ở light mode (tím đen)
      },
    },
    font: {
      sans: '"Inter", ui-sans-serif, system-ui, sans-serif',
      head: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif',
    },
  },
  shortcuts: {
    card: 'rounded-2xl bg-white/45 dark:bg-stone-800/50 backdrop-blur-xl backdrop-saturate-150 border border-white/40 dark:border-white/10 p-4 lg:p-6',
    'card-title':
      'font-semibold font-head flex items-center leading-none gap-1 ml-1 lg:ml-2  lg:text-lg',

    // ---- Notes Island (bản mới của `card`, dùng island-* thay stone-800) ----
    panel:
      'rounded-3xl bg-white/60 dark:bg-white/6 backdrop-blur-2xl backdrop-saturate-150 border border-white/70 dark:border-white/12 shadow-xl shadow-island-accent/10 dark:glass-shadow p-4 lg:p-6',

    // Thẻ con trong panel (ghi chú, mục danh sách...)
    tile: 'rounded-xl border transition-colors duration-200',
    'tile-idle':
      'bg-white/70 border-island-accent/15 hover:bg-white/90 hover:border-island-accent/40 dark:bg-island-night/30 dark:border-white/10 dark:hover:bg-island-night/20 dark:hover:border-white/20',
    'tile-pinned': 'bg-white/90 border-island-accent/60 dark:bg-island-accent/15 dark:border-island-lilac/50',

    // Ô nhập (tìm kiếm...)
    field:
      'rounded-lg border border-island-accent/20 bg-white/70 outline-none transition-colors placeholder:text-stone-500 focus:border-island-accent dark:border-white/10 dark:bg-white/5 dark:placeholder:text-white/55 dark:focus:border-island-lilac',

    // Chip / pill lọc: nền mờ không viền, chỉ chip đang chọn mới đặc màu
    pill: 'inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm border transition-colors cursor-pointer whitespace-nowrap',
    'pill-idle':
      'border-transparent bg-island-accent/10 text-island-ink/80 hover:bg-island-accent/20 dark:bg-white/6 dark:text-white/80 dark:hover:bg-white/12',
    'pill-active': 'border-island-accent bg-island-accent text-white',
    // Riêng mục "Sách" giữ tông hồng để phân biệt với ghi chú
    'pill-book-idle':
      'border-transparent bg-pink-500/10 text-island-ink/80 hover:bg-pink-500/20 dark:bg-pink-300/10 dark:text-pink-100/90 dark:hover:bg-pink-300/20',
    'pill-book-active': 'border-pink-600 bg-pink-600 text-white',

    // Hàng lọc cấp 2 (nhóm con): đang chọn thì nền nhạt có viền, nhẹ hơn chip cấp 1
    'topic-active':
      'border-island-accent/60 bg-island-accent/20 text-purple-800 dark:border-island-lilac/50 dark:bg-island-accent/35 dark:text-white',
    'topic-book-active':
      'border-pink-500/60 bg-pink-500/20 text-pink-800 dark:border-pink-300/50 dark:bg-pink-400/25 dark:text-white',

    // Header dạng viên kính nổi (chứa tiêu đề + navbar)
    topbar:
      'rounded-full border backdrop-blur-2xl backdrop-saturate-150 bg-white/85 border-white/70 shadow-lg shadow-island-accent/10 dark:bg-island-night/70 dark:border-white/12 dark:glass-shadow',

    // Thanh điều hướng
    'navbar-bare': 'flex gap-1 sm:gap-1.5 items-center justify-center text-lg',
    navbar:
      'flex gap-1 sm:gap-1.5 items-center justify-center rounded-full border backdrop-blur-md p-.75 sm:p-1 text-lg bg-white/75 dark:bg-island-night/45 shadow-sm shadow-island-accent/10 dark:shadow-none',
    'nav-active': 'bg-island-accent/15 text-island-accent dark:bg-island-accent/30 dark:text-island-lilac',
    'nav-hover':
      'hover:bg-island-accent/15 hover:text-island-accent dark:hover:bg-island-accent/25 dark:hover:text-island-lilac',
  },
})