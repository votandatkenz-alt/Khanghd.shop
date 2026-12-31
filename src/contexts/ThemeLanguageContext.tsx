import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeMode = 'light' | 'dark';
export type AppLanguage = 'vi' | 'en';

interface ThemeLanguageContextValue {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  t: (vi: string, en: string) => string;
}

const THEME_STORAGE_KEY = 'ntm_theme_mode';
const LANG_STORAGE_KEY = 'ntm_lang';

const ThemeLanguageContext = createContext<ThemeLanguageContextValue | null>(null);

// Exact-match dictionary (trimmed key -> English string)
const EXACT_VI_TO_EN: Record<string, string> = {
  // Header & Nav
  'Trang chủ': 'Home',
  'Acc Kho': 'Storage Accounts',
  'Kho Trống': 'Empty Storage',
  'Kho Có Đồ': 'Stocked Farms',
  'Nâng Kho - Mở đất': 'Upgrades & Land',
  'Nâng kho - Mở đất': 'Upgrades & Land',
  'Food - Nguyên Liệu': 'Food & Materials',
  'Food & Nguyên Liệu': 'Food & Materials',
  'Coin (Xu)': 'Coins',
  'Coin (Xu) · OFF': 'Coins · OFF',
  'Tất cả': 'All',
  'Đơn hàng': 'Orders',
  'Đơn hàng của tôi': 'My Orders',
  'Giỏ hàng': 'Cart',
  'Đăng nhập': 'Sign in',
  'Tài khoản': 'Account',
  'Quản trị': 'Admin',
  'Tra cứu đơn': 'Track Order',
  'Tra cứu đơn hàng': 'Track Order',
  'Xem đơn đã mua': 'View My Orders',
  'Chọn nhanh danh mục': 'Quick category switcher',
  'Chọn loại Acc Kho:': 'Choose account type:',
  'Tính số lượng': 'Calculator',

  // Hero & Shop status
  'Đang hoạt động': 'Open now',
  'Đang mở (ON)': 'Open (ON)',
  'Tạm nghỉ (OFF)': 'Closed (OFF)',
  'Shop đang mở': 'Shop is open',
  'Shop đang tạm nghỉ (OFF)': 'Shop is currently closed (OFF)',
  'Hiện tại tạm ngừng nhận đơn mới. Bạn vẫn có thể xem lại hoặc tra cứu các đơn đã mua trước đó.':
    'New orders are paused. You can still view and track your previous orders.',
  'Đang giảm giá nổi bật': 'Hot Deals & Discounts',
  'Xem & Gia hạn ngay': 'View & Renew Now',
  'Khám phá Acc Kho': 'Browse Accounts',
  'Xem hướng dẫn': 'View Guide',
  'Hướng dẫn mua gói': 'How to Buy Guide',
  'Hướng dẫn mua gói Nâng kho - Mở đất': 'Upgrade & Land Package Guide',
  'Hướng dẫn Nâng kho - Mở đất': 'Upgrade & Land Guide',

  // Account cards & detail modal
  'Ảnh minh họa': 'Illustration',
  'Ảnh minh hoạ': 'Illustration',
  'Xem chi tiết': 'View Details',
  'Thêm giỏ hàng': 'Add to Cart',
  'Thêm giỏ': 'Add to Cart',
  'Thêm vào giỏ': 'Add to Cart',
  'Thêm vào giỏ hàng': 'Add to Cart',
  'Mua ngay': 'Buy Now',
  'Đã bán': 'Sold out',
  'Hết hàng': 'Out of stock',
  'Còn hàng': 'In stock',
  'Sẵn sàng': 'Available',
  'Liên hệ': 'Contact',
  'Order 2–3 ngày': '2–3 day order',
  'Order 2-3 ngày': '2–3 day order',
  'Nhận Order': 'Pre-order',
  'Trắng thông tin, đổi mail chính chủ': 'Clean account, changeable email',
  'Đất chưa mở': 'Land not expanded',
  'Cọc trước': 'Deposit',
  'Cấp độ': 'Level',
  'Kho Barn': 'Barn Storage',
  'Kho Silo': 'Silo Storage',
  'Vàng': 'Coins',
  'Kim cương': 'Diamonds',
  'Ngẫu nhiên': 'Random',
  'Đất đã mở': 'Land Expanded',
  'Thị trấn': 'Town',
  'Máy đã mở': 'Machines',
  'Vật phẩm trong kho': 'Warehouse Contents',
  'Thông tin farm': 'Farm Info',
  'Bảo hành': 'Warranty',
  'Chính sách bảo hành': 'Warranty Policy',
  'Tất cả acc kho': 'All Storage Accounts',
  'Kho Trống (Order 2–3 ngày)': 'Empty Storage (2–3 day order)',
  'Kho Có Đồ (Giao ngay)': 'Stocked Farms (Instant delivery)',
  'Không tìm thấy acc nào phù hợp.': 'No matching accounts found.',
  'Đóng': 'Close',
  'Đóng cửa sổ': 'Close window',

  // Upgrade & Land service section
  'Treo cố định 1acc - mỗi ngày qua mua - Shop treo thủ công, không sử dụng bot/auto nếu có sai xót liên hệ qua zalo/ facebok để được hỗ trợ.':
    'Fixed 1 shop account — visit daily to buy — Listed manually by our shop (no bots/auto). If any issue occurs, contact Zalo/Facebook for support.',
  'Treo cố định 1acc - mỗi ngày qua mua - Shop treo thủ công, không sử dụng bot/auto nếu có sai sót liên hệ qua zalo/ facebook để được hỗ trợ.':
    'Fixed 1 shop account — visit daily to buy — Listed manually by our shop (no bots/auto). If any issue occurs, contact Zalo/Facebook for support.',
  'Nâng Barn': 'Upgrade Barn',
  'Nâng Silo': 'Upgrade Silo',
  'Mở đất': 'Expand Land',
  'Gói nâng Barn': 'Barn Upgrade',
  'Gói nâng Silo': 'Silo Upgrade',
  'Gói mở đất': 'Land Expansion',
  'Gói Mở đất (Land)': 'Land Expansion Pack',
  'Chọn thời hạn': 'Select duration',
  'Chọn thời hạn:': 'Duration:',
  '1 ngày': '1 day',
  '15 ngày': '15 days',
  '30 ngày': '30 days',
  'Hiệu lực:': 'Validity:',
  'Quy định:': 'Rules:',
  'Lưu ý:': 'Note:',
  'Vui lòng mua từ 7:00 giờ sáng đến 22:00 giờ tối cùng, đồ được làm mới sau 23:00 giờ tối cùng ngày.':
    'Please purchase between 7:00 AM and 10:00 PM on the same day. Items refresh after 11:00 PM the same night.',
  'Vui lòng mua từ 7:00 giờ sáng đến 22:00 giờ tối cùng ngày, đồ được làm mới sau 23:00 giờ tối cùng ngày.':
    'Please purchase between 7:00 AM and 10:00 PM on the same day. Items refresh after 11:00 PM the same night.',
  'Vui lòng mua từ 7:00 giờ sáng đến 22:00 giờ tối, đồ được làm mới sau 23:00 giờ tối cùng ngày.':
    'Please purchase between 7:00 AM and 10:00 PM. Items refresh after 11:00 PM the same night.',
  'mua 9 trước rồi mua 80 món sau.': 'buy 9 items first, then buy 80 items.',
  'Mua 9 trước rồi mua 80 món sau.': 'Buy 9 items first, then buy 80 items.',
  'Lưu ý: mua 9 trước rồi mua 80 món sau.': 'Note: buy 9 items first, then buy 80 items.',
  'Lưu ý: Mua 9 trước rồi mua 80 món sau.': 'Note: Buy 9 items first, then buy 80 items.',
  'Gia hạn gói cũ': 'Renew Package',
  'Gia hạn': 'Renew',
  'Đang có trong giỏ': 'In cart',
  'Chỉ chọn 1 gói': '1 package max',
  'Mỗi đơn chỉ được chọn 1 gói (Barn, Silo hoặc Land) vì game giới hạn 89 món/ngày.':
    'Only 1 package (Barn, Silo, or Land) per order due to the 89-item/day game limit.',
  'Mỗi đơn chỉ được chọn 1 gói (Barn, Silo hoặc Land)':
    'Only 1 package (Barn, Silo, or Land) per order',

  // Upgrade Guide Modal
  'Vui lòng đọc kỹ 4 bước trước khi đặt gói': 'Please read these 4 steps carefully before ordering',
  'Bước 1:': 'Step 1:',
  'Bước 2:': 'Step 2:',
  'Bước 3:': 'Step 3:',
  'Bước 4:': 'Step 4:',
  'Bước 1: Chọn gói bạn muốn mua.': 'Step 1: Choose the package you want to buy.',
  'Bước 2: Điền mã # trang trại.': 'Step 2: Enter your farm #tag.',
  'Bước 3: Kiểm tra trạng thái đơn hàng bằng mã #tag trang trại bạn dùng để mua':
    'Step 3: Check your order status using the farm #tag you ordered with.',
  'Shop sẽ thông báo thông tin Level + tên acc treo đồ':
    'The shop will post the Level + account name selling your items.',
  'Bước 4: chấp nhận kết bạn và qua mua.': 'Step 4: Accept the friend request and come buy.',
  'Game sẽ reset giới hạn lượt mua 89 món vào lúc 7:00 sáng mỗi ngày':
    'The game resets the 89-item daily purchase limit at 7:00 AM every day.',
  'Barn, silo, land chỉ được chọn 1 gói vì game giới hạn lượt mua 89 món/ ngày':
    'Only 1 package among Barn, Silo, or Land can be selected because the game limits purchases to 89 items/day.',
  'Barn, silo, land chỉ được chọn 1 gói vì game giới hạn lượt mua 89 món/ngày':
    'Only 1 package among Barn, Silo, or Land can be selected because the game limits purchases to 89 items/day.',
  'Tôi đã hiểu & đóng': 'Got it & Close',
  'Đã đọc & hiểu': 'I Understand',
  'Không hiển thị lại': 'Do not show again',

  // Food, Materials, Coin
  'Food': 'Food',
  'Nguyên liệu': 'Materials',
  'Nguyên Liệu': 'Materials',
  'Vật phẩm': 'Items',
  'Dịch vụ Coin (Xu)': 'Coin Service',
  'Tạm ngừng nhận đơn Coin (Xu)': 'Coin orders temporarily paused',
  'Bật mục Xu (ON)': 'Turn Coins ON',
  'Tắt mục Xu (OFF)': 'Turn Coins OFF',
  'Số lượng': 'Quantity',
  'Giá': 'Price',
  'Đơn giá': 'Unit price',
  'Thành tiền': 'Subtotal',
  'Tổng cộng': 'Total',
  'Tạm tính': 'Subtotal',
  'Đang tải dữ liệu...': 'Loading...',
  'Đang tải...': 'Loading...',

  // Cart Drawer
  'Giỏ hàng của bạn': 'Your Cart',
  'Giỏ hàng trống': 'Your cart is empty',
  'Chưa có sản phẩm nào trong giỏ hàng.': 'No items in your cart yet.',
  'Xoá giỏ hàng': 'Clear cart',
  'Xóa giỏ hàng': 'Clear cart',
  'Xoá': 'Remove',
  'Xóa': 'Remove',
  'Xoá tất cả': 'Clear all',
  'Mã #tag trang trại': 'Farm #tag',
  'Mã #tag trang trại (bắt buộc)': 'Farm #tag (required)',
  'Tên khách hàng': 'Your Name',
  'Số điện thoại Zalo': 'Zalo Phone Number',
  'Ghi chú thêm': 'Additional Note',
  'Ghi chú (tuỳ chọn)': 'Note (optional)',
  'Tạo đơn & Lưu mã': 'Create Order & Save Code',
  'Tạo đơn Nâng Kho - Mở đất': 'Create Upgrade/Land Order',
  'Gửi đơn qua Zalo': 'Send Order via Zalo',
  'Gửi đơn qua Facebook': 'Send Order via Facebook',
  'Nhắn Zalo': 'Chat on Zalo',
  'Nhắn Facebook': 'Chat on Facebook',
  'Sao chép nội dung đơn': 'Copy Order Summary',
  'Đã sao chép': 'Copied',
  'Đã tạo đơn thành công!': 'Order created successfully!',
  'Đang xử lý...': 'Processing...',
  'Lưu ý: Chỉ tạo mã đơn trên web cho gói Nâng Kho - Mở đất. Các sản phẩm khác sẽ gửi trực tiếp qua Zalo/Facebook.':
    'Note: Web order codes are only created for Upgrade/Land packages. Other items are sent directly via Zalo/Facebook.',
  'Đơn hàng chỉ gồm sản phẩm không cần mã đơn web. Bấm Zalo hoặc Facebook bên dưới để gửi cho shop chốt nhanh.':
    'This cart does not need a web order code. Tap Zalo or Facebook below to send directly to the shop.',
  'Mã #tag phải bắt đầu bằng dấu # và có độ dài từ 7 đến 10 ký tự (chữ và số).':
    'Farm #tag must start with # and be 7 to 10 characters long (letters and numbers).',
  'Mã #tag phải bắt đầu bằng dấu #': 'Farm #tag must start with #',
  'Mã #tag phải có từ 7 đến 10 ký tự (gồm cả dấu #)': 'Farm #tag must be 7–10 characters (including #)',
  'Tiếp tục mua sắm': 'Continue shopping',
  'Mở tra cứu đơn': 'Open Order Lookup',
  'Hoàn tất': 'Done',

  // Orders & Lookup Modal
  'Tra cứu bằng mã đơn hoặc mã #tag': 'Look up by order code or farm #tag',
  'Tra cứu': 'Look up',
  'Tìm kiếm': 'Search',
  'Đang tìm...': 'Searching...',
  'Không tìm thấy đơn hàng nào.': 'No orders found.',
  'Chưa có đơn hàng nào.': 'No orders yet.',
  'Trạng thái đơn': 'Order Status',
  'Trạng thái:': 'Status:',
  'Chờ xử lý': 'Pending',
  'Đang xử lý': 'Processing',
  'Hoàn thành': 'Completed',
  'Đã huỷ': 'Cancelled',
  'Đã xác nhận thanh toán': 'Payment confirmed',
  'Chờ xác nhận thanh toán': 'Awaiting payment confirmation',
  'Đã gửi kết bạn': 'Friend request sent',
  'Chưa gửi kết bạn': 'Friend request not sent yet',
  'Đã treo đồ': 'Items listed',
  'Chưa treo đồ': 'Not listed yet',
  'Báo chưa thấy kết bạn': 'Report missing friend request',
  'Báo chưa thấy đồ': 'Report missing items',
  'Level acc treo đồ': 'Seller Acc Level',
  'Tên acc treo đồ': 'Seller Acc Name',
  'Thông tin acc treo đồ': 'Seller Acc Info',
  'Ngày bắt đầu': 'Start date',
  'Ngày kết thúc': 'End date',
  'Thời hạn': 'Duration',
  'Sắp hết hạn': 'Expiring soon',
  'Đã hết hạn': 'Expired',
  'Đang còn hạn': 'Active',
  'Lịch trình gói': 'Package Schedule',
  'Ghi chú từ shop': 'Shop Note',
  'Tất cả đơn': 'All Orders',
  'Sắp hết hạn / Gia hạn': 'Expiring / Renew',
  'Làm mới': 'Refresh',
  'Lịch sử đơn hàng': 'Order History',

  // Floating Contact & Misc
  'Liên hệ hỗ trợ': 'Contact Support',
  'Zalo': 'Zalo',
  'Facebook': 'Facebook',
  'Hỗ trợ nhanh': 'Quick Support',
  'Giờ hoạt động': 'Working hours',
  'Giờ làm việc': 'Working hours',
  'Bắt đầu': 'Start',
  'Kết thúc': 'End',
  'Huỷ': 'Cancel',
  'Hủy': 'Cancel',
  'Lưu': 'Save',
  'Xác nhận': 'Confirm',
  'Cập nhật': 'Update',
  'Chỉnh sửa': 'Edit',
  'Đăng xuất': 'Sign out',
  'Email': 'Email',
  'Mật khẩu': 'Password',
  'Chưa có tài khoản?': "Don't have an account?",
  'Đã có tài khoản?': 'Already have an account?',
  'Đăng ký': 'Sign up',
  'Quên mật khẩu?': 'Forgot password?',
  'Cài đặt': 'Settings',
  'Giao diện sáng': 'Light mode',
  'Giao diện tối': 'Dark mode',
  'Thông báo': 'Notice',
  'Hiểu rồi': 'Got it',
  'Đóng thông báo': 'Close notice',
  'Đóng thông báo đơn': 'Close order alert',
  'Ẩn nhắc hết gói': 'Dismiss expiry reminder',
  'Quay lại': 'Back',
  'Xem thêm': 'See more',
  'Thu gọn': 'Show less',
};

// Ordered phrase replacements for longer / composite strings
const PHRASE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/Treo cố định 1acc\s*-\s*mỗi ngày qua mua\s*-\s*Shop treo thủ công,\s*không sử dụng bot\/auto nếu có sai xót liên hệ qua zalo\/\s*facebok để được hỗ trợ\.?/gi,
    'Fixed 1 shop account — visit daily to buy — Listed manually by our shop (no bots/auto). If any issue occurs, contact Zalo/Facebook for support.'],
  [/Treo cố định 1acc\s*-\s*mỗi ngày qua mua\s*-\s*Shop treo thủ công,\s*không sử dụng bot\/auto nếu có sai sót liên hệ qua zalo\/\s*facebook để được hỗ trợ\.?/gi,
    'Fixed 1 shop account — visit daily to buy — Listed manually by our shop (no bots/auto). If any issue occurs, contact Zalo/Facebook for support.'],
  [/Vui lòng mua từ 7:00 giờ sáng đến 22:00 giờ tối cùng(?:\s*ngày)?,\s*đồ được làm mới sau 23:00 giờ tối cùng ngày\.?/gi,
    'Please purchase between 7:00 AM and 10:00 PM on the same day. Items refresh after 11:00 PM the same night.'],
  [/Vui lòng mua trước 22:00 giờ tối(?: cùng ngày)?,?\s*đồ được làm mới sau 23:00 giờ tối cùng ngày\.?/gi,
    'Please purchase before 10:00 PM; items refresh after 11:00 PM the same night.'],
  [/Mỗi đơn chỉ được chọn 1 gói Barn,\s*Silo hoặc Land vì game giới hạn 89 món\/ngày\.\s*Vui lòng xoá gói cũ trong giỏ nếu muốn đổi\.?/gi,
    'Only 1 Barn, Silo, or Land package is allowed per order (89 items/day game limit). Remove the current package in your cart to switch.'],
  [/Mỗi đơn chỉ được chọn 1 gói.*89 món\/ngày\.?/gi,
    'Only 1 package (Barn, Silo, or Land) per order due to the 89-item/day game limit.'],
  [/Game sẽ reset giới hạn lượt mua 89 món vào lúc 7:00 sáng mỗi ngày\.?/gi,
    'The game resets the 89-item daily purchase limit at 7:00 AM every day.'],
  [/Barn,\s*silo,\s*land chỉ được chọn 1 gói vì game giới\s*hạn lượt mua 89 món\/\s*ngày\.?/gi,
    'Only 1 package (Barn, Silo, or Land) can be selected because the game limits purchases to 89 items/day.'],
  [/Shop sẽ thông báo thông tin Level \+ tên acc treo đồ/gi,
    'The shop will post the Level + account name selling your items'],
  [/Vui lòng đọc kỹ 4 bước trước khi đặt gói/gi, 'Please read these 4 steps carefully before ordering'],
  [/Bước 1:\s*Chọn gói bạn muốn mua\./gi, 'Step 1: Choose the package you want to buy.'],
  [/Bước 2:\s*Điền mã # trang trại\./gi, 'Step 2: Enter your farm #tag.'],
  [/Bước 3:\s*Kiểm tra trạng thái đơn hàng bằng mã #tag trang trại bạn dùng để mua/gi,
    'Step 3: Check your order status using the farm #tag you ordered with'],
  [/Bước 4:\s*chấp nhận kết bạn và qua mua\./gi, 'Step 4: Accept the friend request and come buy.'],
  [/mua 9 trước rồi mua 80 món sau\.?/gi, 'buy 9 items first, then buy 80 items.'],
  [/Lưu ý:\s*/gi, 'Note: '],
  [/Quy định:\s*/gi, 'Rules: '],
  [/Hiệu lực:\s*/gi, 'Validity: '],
  [/\(Lịch:\s*/gi, '(Dates: '],
  [/Chọn thời hạn:\s*/gi, 'Duration: '],
  [/Ảnh minh họa/gi, 'Illustration'],
  [/Ảnh minh hoạ/gi, 'Illustration'],
  [/(\d+)\s*ngày/gi, '$1 days'],
  [/1 days\b/g, '1 day'],
  [/Đang trong thời hạn\s*\(còn\s*(\d+)\s*days\)/gi, 'Active ($1 days left)'],
  [/còn từ (\d+) ngày trở xuống/gi, '$1 days or less remaining'],
  [/Nhắc gia hạn:\s*Bạn có (\d+) gói Nâng kho - Mở đất sắp hết hạn/gi,
    'Renewal reminder: You have $1 Upgrade/Land package(s) expiring soon'],
  [/Gia hạn sớm để shop không bị gián đoạn gửi kết bạn\.?/gi,
    'Renew early so friend requests continue without interruption.'],
  [/Sắp hết gói \((\d+) đơn còn ≤ 2 days\)/gi, 'Expiring soon ($1 order(s) ≤ 2 days left)'],
  [/Bấm để xem lịch & gia hạn kịp thời\.?/gi, 'Tap to view schedule & renew on time.'],
  [/Cập nhật đơn #([A-Z0-9-]+)/gi, 'Order #$1 updated'],
  [/Bấm để xem/gi, 'Tap to view'],
  [/Đã thêm (.+) vào giỏ hàng/gi, 'Added $1 to cart'],
  [/Đã lưu đơn #([A-Z0-9-]+)/gi, 'Saved order #$1'],
  [/Đã chuẩn bị gia hạn đơn #([A-Z0-9-]+)/gi, 'Prepared renewal for order #$1'],
  [/Đã gửi kết bạn/gi, 'Friend request sent'],
  [/Shop gửi kết bạn mới/gi, 'Shop sent a new friend request'],
  [/Shop đã gửi kết bạn/gi, 'Shop has sent a friend request'],
  [/Shop đã treo đồ xong!/gi, 'Shop has listed your items!'],
  [/Đã treo đồ ngày\s*/gi, 'Items listed on '],
  [/Admin đã xác nhận thanh toán!/gi, 'Admin confirmed payment!'],
  [/Đã giao acc!/gi, 'Account delivered!'],
  [/Trạng thái:\s*/gi, 'Status: '],
  [/Mã đơn:\s*/gi, 'Order code: '],
  [/Chọn gói/gi, 'Choose package'],
  [/Gói này hiện đang hết hàng/gi, 'This package is currently out of stock'],
  [/Shop đang tạm nghỉ \(OFF\) — tạm ngừng mua hàng\. Bạn vẫn xem được các đơn đã mua\.?/gi,
    'Shop is closed (OFF) — ordering is paused. You can still view past orders.'],
  [/Shop đang tạm nghỉ \(OFF\) — tạm ngừng gia hạn và nhận đơn mới\.?/gi,
    'Shop is closed (OFF) — renewals and new orders are paused.'],
  [/Không tìm thấy mã đơn/gi, 'Order code not found'],
  [/Kho trống/gi, 'Empty Storage'],
  [/Kho có đồ/gi, 'Stocked Farm'],
  [/Nâng kho\s*[-–]\s*Mở đất/gi, 'Upgrades & Land'],
  [/Nâng Barn/gi, 'Barn Upgrade'],
  [/Nâng Silo/gi, 'Silo Upgrade'],
  [/Mở đất/gi, 'Land Expansion'],
  [/Đất chưa mở/gi, 'Land not expanded'],
  [/Trắng thông tin,\s*đổi mail chính chủ/gi, 'Clean account, changeable email'],
  [/Đủ 100% vật phẩm/gi, '100% full items'],
  [/Bảo hành khóa acc\s*(\d+)\s*ngày/gi, '$1-day lock warranty'],
  [/Bảo hành\s*(\d+)\s*ngày/gi, '$1-day warranty'],
  [/Không bảo hành/gi, 'No warranty'],
  [/Hỗ trợ 24\/7/gi, '24/7 Support'],
  [/Giao ngay/gi, 'Instant delivery'],
  [/Yêu cầu LV/gi, 'Requires LV'],
  [/Dọn kho lấy một lần/gi, 'Clear barn for single pickup'],
  [/món \/ ngày/gi, 'items / day'],
  [/món\/ngày/gi, 'items/day'],
  [/lần/gi, 'time(s)'],
  [/Thêm giỏ hàng/gi, 'Add to Cart'],
  [/Thêm giỏ/gi, 'Add to Cart'],
  [/Mua ngay/gi, 'Buy Now'],
  [/Xem chi tiết/gi, 'View Details'],
  [/Giỏ hàng/gi, 'Cart'],
  [/Đơn hàng/gi, 'Orders'],
  [/Tra cứu/gi, 'Track'],
  [/Khách hàng/gi, 'Customer'],
  [/Đăng nhập/gi, 'Sign in'],
  [/Đăng xuất/gi, 'Sign out'],
  [/Đăng ký/gi, 'Sign up'],
  [/Quản trị/gi, 'Admin'],
  [/Chờ xử lý/gi, 'Pending'],
  [/Đang xử lý/gi, 'Processing'],
  [/Hoàn thành/gi, 'Completed'],
  [/Đã huỷ|Đã hủy/gi, 'Cancelled'],
  [/Nhập mã #tag trang trại.*/gi, 'Enter your farm #tag (starts with #, 7–10 chars)'],
  [/Nhập mã đơn hoặc #tag.*/gi, 'Enter order code or farm #tag...'],
  [/Ví dụ:\s*/gi, 'Example: '],
  [/Bắt buộc/gi, 'Required'],
  [/Tuỳ chọn|Tùy chọn/gi, 'Optional'],
  [/Đang hoạt động/gi, 'Active'],
  [/Tạm nghỉ/gi, 'Closed'],
  [/Lưu cài đặt shop/gi, 'Save Shop Settings'],
  [/Cài đặt/gi, 'Settings'],
  [/Thông báo/gi, 'Notice'],
  [/Số điện thoại/gi, 'Phone number'],
  [/Tên của bạn/gi, 'Your name'],
  [/Ghi chú/gi, 'Note'],
  [/Sao chép/gi, 'Copy'],
  [/Xóa|Xoá/gi, 'Remove'],
  [/Đóng/gi, 'Close'],
  [/Tất cả/gi, 'All'],
  [/Tìm kiếm/gi, 'Search'],
  [/Làm mới/gi, 'Refresh'],
  [/Hướng dẫn/gi, 'Guide'],
  [/Chính sách/gi, 'Policy'],
  [/Liên hệ/gi, 'Contact'],
  [/Sản phẩm/gi, 'Product'],
  [/Chi tiết/gi, 'Details'],
  [/Tạm tính/gi, 'Subtotal'],
  [/Tổng cộng/gi, 'Total'],
  [/Tiếp tục/gi, 'Continue'],
  [/Hoàn tất/gi, 'Done'],
  [/Xác nhận/gi, 'Confirm'],
  [/Huỷ|Hủy/gi, 'Cancel'],
  [/Đồng ý/gi, 'Agree'],
  [/Hiểu rồi/gi, 'Got it'],
  [/Đang tải/gi, 'Loading'],
  [/Lỗi/gi, 'Error'],
  [/Thành công/gi, 'Success'],
  [/Mới nhất/gi, 'Newest'],
  [/Còn lại/gi, 'Remaining'],
  [/Đã bán/gi, 'Sold'],
  [/Hết hàng/gi, 'Out of stock'],
  [/Còn hàng/gi, 'In stock'],
  [/Còn (\d+) slot/gi, '$1 slot(s) left'],
  [/(\d+) phút/gi, '$1 min'],
  [/(\d+) giờ/gi, '$1 hr'],
  [/Tháng (\d+)/gi, 'Month $1'],
  [/Hôm nay/gi, 'Today'],
  [/Mỗi ngày/gi, 'Daily'],
];

const VIETNAMESE_CHAR_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;

function translateViToEn(input: string): string {
  if (!input || !VIETNAMESE_CHAR_RE.test(input)) return input;
  const trimmed = input.trim();
  if (!trimmed) return input;
  const exact = EXACT_VI_TO_EN[trimmed];
  if (exact) {
    const leading = input.match(/^\s*/)?.[0] ?? '';
    const trailing = input.match(/\s*$/)?.[0] ?? '';
    return `${leading}${exact}${trailing}`;
  }
  let out = input;
  for (const [pattern, replacement] of PHRASE_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'INPUT']);

export function ThemeLanguageProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'en' ? 'en' : 'vi';
    } catch {
      return 'vi';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  // Full-app lossless VI <-> EN DOM translator so switching to EN translates 100% of visible UI text
  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;

    const textOriginals = new WeakMap<Node, string>();
    const attrOriginals = new WeakMap<Element, Record<string, string>>();
    const translatedTextNodes = new Set<Node>();
    const translatedElements = new Set<Element>();

    const shouldSkipElement = (el: Element | null): boolean => {
      if (!el) return true;
      if (SKIP_TAGS.has(el.tagName)) return true;
      if (el.closest('[data-no-translate="true"]')) return true;
      return false;
    };

    const translateTextNode = (node: Text) => {
      if (shouldSkipElement(node.parentElement)) return;
      const current = node.nodeValue ?? '';
      if (!current.trim()) return;
      if (!VIETNAMESE_CHAR_RE.test(current)) return;
      if (!textOriginals.has(node)) {
        textOriginals.set(node, current);
      }
      const source = textOriginals.get(node) ?? current;
      const next = translateViToEn(source);
      if (next !== current) {
        node.nodeValue = next;
        translatedTextNodes.add(node);
      }
    };

    const translateElementAttrs = (el: Element) => {
      if (el.closest('[data-no-translate="true"]')) return;
      let stored = attrOriginals.get(el);
      for (const attr of TRANSLATABLE_ATTRS) {
        const val = el.getAttribute(attr);
        if (!val || !VIETNAMESE_CHAR_RE.test(val)) continue;
        if (!stored) {
          stored = {};
          attrOriginals.set(el, stored);
        }
        if (!(attr in stored)) stored[attr] = val;
        const next = translateViToEn(stored[attr]);
        if (next !== val) {
          el.setAttribute(attr, next);
          translatedElements.add(el);
        }
      }
    };

    const walk = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) {
        translateTextNode(root as Text);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      const el = root as Element;
      translateElementAttrs(el);
      if (shouldSkipElement(el)) return;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let current: Node | null = walker.nextNode();
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) {
          translateTextNode(current as Text);
        } else if (current.nodeType === Node.ELEMENT_NODE) {
          translateElementAttrs(current as Element);
        }
        current = walker.nextNode();
      }
    };

    if (lang !== 'en') {
      return;
    }

    // Store original title/content nodes for clean restoration on cleanup
    const apply = () => walk(document.body);
    apply();

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
          const textNode = m.target as Text;
          const val = textNode.nodeValue ?? '';
          if (VIETNAMESE_CHAR_RE.test(val)) {
            textOriginals.set(textNode, val);
            translateTextNode(textNode);
          }
        } else if (m.type === 'childList') {
          m.addedNodes.forEach((node) => walk(node));
        } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
          translateElementAttrs(m.target as Element);
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS],
    });

    return () => {
      observer.disconnect();
      translatedTextNodes.forEach((node) => {
        const orig = textOriginals.get(node);
        if (orig !== undefined && node.isConnected) {
          node.nodeValue = orig;
        }
      });
      translatedElements.forEach((el) => {
        const stored = attrOriginals.get(el);
        if (!stored || !el.isConnected) return;
        for (const [attr, orig] of Object.entries(stored)) {
          el.setAttribute(attr, orig);
        }
      });
    };
  }, [lang]);

  const setThemeMode = (mode: ThemeMode) => setThemeModeState(mode);
  const toggleThemeMode = () => setThemeModeState((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const setLang = (next: AppLanguage) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'vi' ? 'en' : 'vi'));

  const t = (vi: string, en: string) => (lang === 'en' ? en : vi);

  return (
    <ThemeLanguageContext.Provider
      value={{
        themeMode,
        setThemeMode,
        toggleThemeMode,
        lang,
        setLang,
        toggleLang,
        t,
      }}
    >
      {children}
    </ThemeLanguageContext.Provider>
  );
}

export function useThemeLanguage(): ThemeLanguageContextValue {
  const ctx = useContext(ThemeLanguageContext);
  if (!ctx) throw new Error('useThemeLanguage must be used inside ThemeLanguageProvider');
  return ctx;
}
