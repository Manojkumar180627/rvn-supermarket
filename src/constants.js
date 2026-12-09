export const ADMIN_EMAIL = 'mano0627mano@gmail.com'
export const EMPLOYEE_EMAIL_REGEX = /^[^@\s]+\.rvn@gmail\.com$/i

export function isAdminEmail(email = '') {
  return String(email || '').trim().toLowerCase() === ADMIN_EMAIL
}

export function isEmployeeEmail(email = '') {
  const normalized = String(email || '').trim().toLowerCase()
  return !isAdminEmail(normalized) && EMPLOYEE_EMAIL_REGEX.test(normalized)
}

export function isPendingRequestStatus(status = '') {
  const s = String(status || '').trim()
  return s === 'Pending' || s === 'Pending Approval'
}

export function isEmployeeRecordActive(emp) {
  if (!emp) return false
  return (
    emp.status === 'Active' ||
    emp.status === 'Approved' ||
    (emp.approvalStatus === 'Approved' && emp.accountStatus === 'Active')
  )
}

export const DEFAULT_LOW_STOCK_THRESHOLD = 10

const IMG = 'https://images.unsplash.com/'

export const BANNERS = [
  {
    title: 'Special Weekend Offers',
    sub: 'Save big on your weekend grocery basket',
    tag: 'WEEKEND SALE',
    color: '#08783a',
    image: IMG + 'photo-1543168256-418811576931?auto=format&fit=crop&w=1000&q=85',
  },
  {
    title: 'Fresh from the Farm',
    sub: 'Crisp vegetables & fruits delivered fresh',
    tag: 'UP TO 50% OFF',
    color: '#f5a623',
    image: IMG + 'photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=1000&q=85',
  },
  {
    title: 'Grocery Combo Days',
    sub: 'More essentials, more savings',
    tag: 'COMBO DEALS',
    color: '#e85d04',
    image: IMG + 'photo-1542838132-92c53300491e?auto=format&fit=crop&w=1000&q=85',
  },
]

export const CATEGORIES = [
  ['Fruits & Vegetables', '🥬'],
  ['Dairy Products', '🥛'],
  ['Snacks & Beverages', '🥤'],
  ['Rice & Grains', '🌾'],
  ['Personal Care', '🧴'],
  ['Household Essentials', '🧹'],
  ['Bakery Products', '🥐'],
  ['Frozen Foods', '🧊'],
]

export const PRODUCT_CATEGORY_OPTIONS = [
  'Fruits & Vegetables',
  'Dairy Products',
  'Snacks & Beverages',
  'Rice & Grains',
  'Personal Care',
  'Household Essentials',
  'Bakery Products',
  'Frozen Foods',
  'Daily Essentials',
]

export const DEFAULT_PRODUCTS = [
  {
    id: 1,
    productId: 'RVN-PROD-001',
    name: 'Fresh Red Tomatoes',
    category: 'Fruits & Vegetables',
    price: 45,
    oldPrice: 60,
    discount: 25,
    rating: 4.8,
    stock: 48,
    availability: 'Available',
    description: 'Vine-ripened farm-fresh red tomatoes sorted daily for crispness and flavor.',
    image: IMG + 'photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=500&q=80',
    best: true,
  },
  {
    id: 2,
    productId: 'RVN-PROD-002',
    name: 'Farm Fresh Milk',
    category: 'Dairy Products',
    price: 32,
    oldPrice: 40,
    discount: 20,
    rating: 4.7,
    stock: 40,
    availability: 'Available',
    description: 'Pure pasteurized farm fresh milk delivered chilled every morning.',
    image: IMG + 'photo-1550583724-b2692b85b150?auto=format&fit=crop&w=500&q=80',
    deal: true,
  },
  {
    id: 3,
    productId: 'RVN-PROD-003',
    name: 'Crunchy Potato Chips',
    category: 'Snacks & Beverages',
    price: 79,
    oldPrice: 99,
    discount: 20,
    rating: 4.5,
    stock: 35,
    availability: 'Available',
    description: 'Crispy kettle-style salted potato chips sealed for lasting crunch.',
    image: IMG + 'photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 4,
    productId: 'RVN-PROD-004',
    name: 'Premium Basmati Rice',
    category: 'Rice & Grains',
    price: 320,
    oldPrice: 399,
    discount: 20,
    rating: 4.9,
    stock: 32,
    availability: 'Available',
    description: 'Long-grain aged aromatic basmati rice ideal for biryani and everyday meals.',
    image: IMG + 'photo-1586201375761-83865001e31c?auto=format&fit=crop&w=500&q=80',
    best: true,
  },
  {
    id: 5,
    productId: 'RVN-PROD-005',
    name: 'Organic Avocado',
    category: 'Fruits & Vegetables',
    price: 89,
    oldPrice: 120,
    discount: 26,
    rating: 4.6,
    stock: 22,
    availability: 'Available',
    description: 'Creamy, nutrient-rich ripe organic avocados handpicked for freshness.',
    image: IMG + 'photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 6,
    productId: 'RVN-PROD-006',
    name: 'Fresh Strawberry Pack',
    category: 'Fruits & Vegetables',
    price: 149,
    oldPrice: 189,
    discount: 21,
    rating: 4.8,
    stock: 26,
    availability: 'Available',
    description: 'Sweet and juicy garden strawberries packed fresh in protective punnets.',
    image: IMG + 'photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=500&q=80',
    deal: true,
  },
  {
    id: 7,
    productId: 'RVN-PROD-007',
    name: 'Natural Greek Yogurt',
    category: 'Dairy Products',
    price: 65,
    oldPrice: 85,
    discount: 24,
    rating: 4.7,
    stock: 28,
    availability: 'Available',
    description: 'Thick, high-protein natural Greek yogurt with live active cultures.',
    image: IMG + 'photo-1571212515416-fca77e3c8f6a?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 8,
    productId: 'RVN-PROD-008',
    name: 'Freshly Baked Bread',
    category: 'Bakery Products',
    price: 55,
    oldPrice: 70,
    discount: 21,
    rating: 4.6,
    stock: 30,
    availability: 'Available',
    description: 'Soft golden loaf baked fresh each morning with wholesome ingredients.',
    image: IMG + 'photo-1509440159596-0249088772ff?auto=format&fit=crop&w=500&q=80',
    best: true,
  },
  {
    id: 9,
    productId: 'RVN-PROD-009',
    name: 'Cold Press Orange Juice',
    category: 'Snacks & Beverages',
    price: 115,
    oldPrice: 149,
    discount: 23,
    rating: 4.8,
    stock: 24,
    availability: 'Available',
    description: '100% pure cold-pressed Valencia orange juice with no added sugar.',
    image: IMG + 'photo-1600271886742-f049cd451bba?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 10,
    productId: 'RVN-PROD-010',
    name: 'Organic Honey',
    category: 'Daily Essentials',
    price: 240,
    oldPrice: 299,
    discount: 20,
    rating: 4.9,
    stock: 20,
    availability: 'Available',
    description: 'Raw unprocessed wildflower honey rich in natural antioxidants.',
    image: IMG + 'photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=500&q=80',
    deal: true,
  },
  {
    id: 11,
    productId: 'RVN-PROD-011',
    name: 'Fresh Green Apples',
    category: 'Fruits & Vegetables',
    price: 180,
    oldPrice: 220,
    discount: 18,
    rating: 4.7,
    stock: 34,
    availability: 'Available',
    description: 'Crisp, tangy Granny Smith green apples ideal for snacking and salads.',
    image: IMG + 'photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 12,
    productId: 'RVN-PROD-012',
    name: 'Frozen Mixed Vegetables',
    category: 'Frozen Foods',
    price: 125,
    oldPrice: 160,
    discount: 22,
    rating: 4.5,
    stock: 25,
    availability: 'Available',
    description: 'Flash-frozen carrots, peas, sweet corn, and beans locking in nutrition.',
    image: IMG + 'photo-1540420828642-fca2c5c18c8f?auto=format&fit=crop&w=500&q=80',
  },
]

export const ORDER_STATUS = {
  PLACED: 'Order Placed',
  PACKED: 'Packed',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

export const ORDER_TIMELINE_STEPS = [
  { key: 'Order Placed', label: 'Order Placed' },
  { key: 'Packed', label: 'Packed Successfully' },
  { key: 'Out for Delivery', label: 'Out for Delivery' },
  { key: 'Delivered', label: 'Delivered' },
]

export function normalizeOrderStatus(status = '') {
  const value = String(status).trim()
  if (!value || value === 'Confirmed' || value === 'Pending' || value === 'Placed') {
    return ORDER_STATUS.PLACED
  }
  if (value === 'Packed Successfully') return ORDER_STATUS.PACKED
  if (value === 'Order Delivered') return ORDER_STATUS.DELIVERED
  if (value === 'Order Cancelled') return ORDER_STATUS.CANCELLED
  return value
}

export function getCustomerStatusMessage(status = '') {
  const normalized = normalizeOrderStatus(status)
  switch (normalized) {
    case ORDER_STATUS.PACKED:
      return 'Your order has been packed successfully'
    case ORDER_STATUS.OUT_FOR_DELIVERY:
      return 'Your order is out for delivery'
    case ORDER_STATUS.DELIVERED:
      return 'Your order has been delivered successfully'
    case ORDER_STATUS.CANCELLED:
      return 'Your order has been cancelled'
    default:
      return 'Order placed and awaiting packing'
  }
}

export function getOrderTimelineIndex(status = '') {
  const normalized = normalizeOrderStatus(status)
  if (normalized === ORDER_STATUS.CANCELLED) return -1
  const idx = ORDER_TIMELINE_STEPS.findIndex((step) => step.key === normalized)
  return idx >= 0 ? idx : 0
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDateShort(value) {
  if (!value) return '—'
  const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function computeProductAvailability(stock, explicitAvailability) {
  const qty = Number(stock ?? 0)
  if (explicitAvailability === 'Unavailable') return 'Unavailable'
  if (qty <= 0) return 'Out of Stock'
  return 'Available'
}

export function isProductPurchasable(product) {
  if (!product) return false
  const qty = Number(product.stock ?? 0)
  return qty > 0 && product.availability !== 'Unavailable' && product.availability !== 'Out of Stock'
}
