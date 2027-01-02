export type AccountTier = 'starter' | 'pro' | 'vip' | 'kho_trong' | 'kho_co_do';
export type AccountStatus = 'available' | 'reserved' | 'sold';
export type ServiceCategory = 'barn' | 'silo' | 'combo_kho' | 'land' | 'food' | 'coin';
export type AccountImageKey = 'starter' | 'pro' | 'vip';
export type SiteImageKey =
  | 'hero'
  | 'starter'
  | 'pro'
  | 'vip'
  | 'barnSilo'
  | 'land'
  | 'food'
  | 'coin'
  | 'pkgBarn'
  | 'pkgSilo'
  | 'pkgLand'
  | 'barnShopDemo'
  | 'siloShopDemo'
  | 'landShopDemo'
  | 'itemIceCream'
  | 'itemDiamondRing';
export type SeasonTheme = 'default' | 'winter' | 'spring' | 'summer' | 'autumn';
export type OrderType = 'account' | 'service' | 'mixed';
export type OrderStatus = 'pending' | 'processing' | 'completed' | 'cancelled';
export type EmptyBarnOrderStage = 'ordered' | 'account_ready' | 'delivered';
export type PaymentMethod = 'vietqr' | 'sepay' | 'momo' | 'contact' | 'wallet';
export type TopupStatus = 'pending' | 'approved' | 'rejected';
export type WalletTxType = 'deposit' | 'purchase' | 'refund' | 'adjust';
export type ChatSenderRole = 'customer' | 'admin';
export type ChatMessageType = 'text' | 'payment_bill' | 'delivery_choice' | 'stock_ready' | 'system';
export type ChatOrderKind = '' | 'kho_co_do' | 'kho_trong' | 'service';
export type DeliveryChoice = '' | 'token' | 'gmail';
export type GmailStatus =
  | 'Chưa có'
  | 'Giao Gmail'
  | 'Đổi Gmail'
  | 'Đăng nhập 15 ngày đổi Gmail';

export interface HayDayAccount {
  id: string;
  code: string;
  title: string;
  tier: AccountTier;
  level: number;
  barn: number;
  silo: number;
  coins: number;
  diamonds: number;
  landExpanded: number;
  townLevel: number;
  machinesUnlocked: number;
  price: number;
  status: AccountStatus;
  imageKey: AccountImageKey;
  imageUrl?: string;
  imageUrls?: string[];
  highlights: string;
  supercellStatus: string;
  gmailStatus?: GmailStatus;
  discountPercent?: number;
  discountAmount?: number;
  stockCount?: number;
  warehouseContents?: string;
  diamondsRandom?: boolean;
  landNote?: string;
  farmInfo?: string;
  hasWarranty?: boolean;
  hasLockWarranty60?: boolean;
  hasLockWarranty58?: boolean;
  depositAmount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  source?: 'firestore' | 'template';
}

export type MachineGroup = 'food' | 'jewelry' | 'smelter' | 'ingredients';

export interface MachineProductItem {
  id: string;
  name: string;
  imageUrl?: string;
}

export interface ProductionMachine {
  id: string;
  nameVi: string;
  nameEn: string;
  imageUrl: string;
  group: MachineGroup;
  unlockLevel?: number;
  products: MachineProductItem[];
  active: boolean;
}

export interface ServicePackage {
  id: string;
  code: string;
  category: ServiceCategory;
  title: string;
  description: string;
  unitLabel: string;
  price: number;
  etaText: string;
  materialsSummary: string;
  active: boolean;
  sortOrder: number;
  inStock?: boolean;
  discountPercent?: number;
  discountAmount?: number;
  imageUrl?: string;
  machineId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  source?: 'firestore' | 'template';
}

export interface CartItem {
  id: string;
  kind: 'account' | 'service';
  code: string;
  title: string;
  unitLabel: string;
  price: number;
  quantity: number;
  imageKey?: AccountImageKey;
  imageUrl?: string;
  accountTier?: AccountTier;
  serviceCategory?: ServiceCategory;
  durationDays?: number;
  startDateIso?: string;
  renewalFromOrderCode?: string;
  farmTag?: string;
}

export interface OrderRecord {
  id: string;
  orderCode: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  contactPhone: string;
  orderType: OrderType;
  farmTag: string;
  itemsSummary: string;
  itemCount: number;
  totalPrice: number;
  paymentMethod: PaymentMethod;
  note: string;
  adminNote: string;
  status: OrderStatus;
  friendRequestSent?: boolean;
  friendRequestLevel?: string;
  friendRequestUpdated?: boolean;
  friendMissingReported?: boolean;
  friendMissingNote?: string;
  itemMissingReported?: boolean;
  itemMissingNote?: string;
  listingPhotoUrl?: string;
  itemsListed?: boolean;
  listingDateText?: string;
  paymentConfirmedByAdmin?: boolean;
  isEmptyBarnOrder?: boolean;
  depositAmount?: number;
  remainingAmount?: number;
  zaloPhone?: string;
  emptyBarnStage?: EmptyBarnOrderStage;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface OrderLookupRecord {
  orderCode: string;
  userId: string;
  status: OrderStatus;
  itemsSummary: string;
  farmTag: string;
  startDateText: string;
  endDateText: string;
  totalDays: number;
  paymentMethod: PaymentMethod;
  totalPrice: number;
  friendRequestSent: boolean;
  friendRequestLevel: string;
  friendRequestUpdated?: boolean;
  friendMissingReported: boolean;
  friendMissingNote: string;
  itemMissingReported?: boolean;
  itemMissingNote?: string;
  listingPhotoUrl?: string;
  itemsListed?: boolean;
  listingDateText?: string;
  paymentConfirmedByAdmin?: boolean;
  isEmptyBarnOrder?: boolean;
  depositAmount?: number;
  remainingAmount?: number;
  emptyBarnStage?: EmptyBarnOrderStage;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface ActiveFarmTagRecord {
  tagKey: string;
  farmTag?: string;
  packageTitle: string;
  orderCode: string;
  endDateText?: string;
  userId: string;
  active: boolean;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface WalletProfile {
  uid: string;
  email: string;
  displayName: string;
  displayNameLocked?: boolean;
  balance: number;
  totalDeposited: number;
  totalSpent: number;
  lastOrderId: string;
  lastTopupId: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface TopupRequest {
  id: string;
  topupCode: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  amount: number;
  transferContent: string;
  status: TopupStatus;
  adminNote: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: WalletTxType;
  amount: number;
  balanceAfter: number;
  refCode: string;
  note: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export type AnnouncementColor = 'sunset' | 'amber' | 'emerald' | 'ocean';

export type SiteImageMap = Partial<Record<SiteImageKey, string>>;

export interface ShopSettings {
  brand: string;
  zalo: string;
  hours: string;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  isOpen: boolean;
  announcementText?: string;
  announcementEnabled?: boolean;
  announcementColor?: AnnouncementColor;
  coinEnabled?: boolean;
  walletPaymentEnabled?: boolean;
  minTopupAmount?: number;
  seasonTheme?: SeasonTheme;
  showIllustrationLabel?: boolean;
}

export interface DecorServiceConfig {
  enabled: boolean;
  imageUrl: string;
  caption: string;
  price: number;
  timeText: string;
  requirementText: string;
}

export interface ChatThread {
  id: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  lastMessage: string;
  lastSender: ChatSenderRole;
  unreadForAdmin: number;
  unreadForCustomer: number;
  activeOrderCode: string;
  orderKind: ChatOrderKind;
  paymentConfirmed: boolean;
  billSubmitted: boolean;
  deliveryChoice: DeliveryChoice;
  deliveryValue: string;
  stockReadyNotified: boolean;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderRole: ChatSenderRole;
  type: ChatMessageType;
  text: string;
  imageUrl?: string;
  metaCode?: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}
