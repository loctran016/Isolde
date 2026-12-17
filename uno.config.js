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
  theme: {
    colors: {
      // Notes Island: tím chàm đậm + MỘT màu nhấn
      island: {
        night: '#150d28', // nền trang (dark)
        panel: '#1f1438', // khung lớn chứa nội dung (dark)
        tile: '#2b1a4f', // thẻ con bên trong khung (dark)
        accent: '#7c3aed', // màu nhấn duy nhất: chip active, nút FAB, hover, trang hiện tại
        lilac: '#c4b5fd', // phiên bản sáng của accent, dùng cho icon/viền trên nền tối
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
      'rounded-2xl bg-white/45 dark:bg-island-panel/70 backdrop-blur-xl backdrop-saturate-150 border border-white/40 dark:border-white/10 p-4 lg:p-6',

    // Thẻ con trong panel (ghi chú, mục danh sách...)
    tile: 'rounded-lg border transition-colors duration-200',
    'tile-idle':
      'bg-white/45 border-white/50 hover:bg-white/65 hover:border-island-accent/40 dark:bg-island-tile/60 dark:border-white/8 dark:hover:bg-island-tile/85 dark:hover:border-white/20',
    'tile-pinned': 'bg-white/55 border-island-accent/60 dark:bg-island-tile/80 dark:border-island-lilac/60',

    // Ô nhập (tìm kiếm...)
    field:
      'rounded-lg border border-purple-300/40 bg-white/50 outline-none transition-colors placeholder:text-stone-500 focus:border-island-accent dark:border-white/10 dark:bg-black/20 dark:placeholder:text-white/55 dark:focus:border-island-lilac',

    // Chip / pill lọc: nền mờ không viền, chỉ chip đang chọn mới đặc màu
    pill: 'inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm border transition-colors cursor-pointer whitespace-nowrap',
    'pill-idle':
      'border-transparent bg-island-accent/10 text-stone-700 hover:bg-island-accent/20 dark:bg-white/8 dark:text-white/80 dark:hover:bg-white/14',
    'pill-active': 'border-island-accent bg-island-accent text-white',
    // Riêng mục "Sách" giữ tông hồng để phân biệt với ghi chú
    'pill-book-idle':
      'border-transparent bg-pink-500/10 text-stone-700 hover:bg-pink-500/20 dark:bg-pink-300/10 dark:text-pink-100/90 dark:hover:bg-pink-300/20',
    'pill-book-active': 'border-pink-600 bg-pink-600 text-white',
  },
})