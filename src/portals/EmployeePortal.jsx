import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  CheckCircle2,
  ClipboardList,
  Edit3,
  History,
  LayoutDashboard,
  LayoutGrid,
  List,
  LogOut,
  MapPin,
  Menu,
  Minus,
  Moon,
  Package,
  PackageCheck,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Sun,
  Truck,
  Upload,
  UserRound,
  X,
  XCircle,
} from 'lucide-react'
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  ORDER_STATUS,
  PRODUCT_CATEGORY_OPTIONS,
  formatDateTime,
  isEmployeeRecordActive,
  normalizeOrderStatus,
} from '../constants.js'
import {
  addProduct,
  clearAllNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  seedDefaultProductsIfNeeded,
  subscribeAllOrders,
  subscribeEmployeeRecord,
  subscribeNotificationsForRole,
  subscribeOrderStatusHistory,
  subscribeProducts,
  subscribeStockHistory,
  subscribeStoreSettings,
  updateOrderStatusTransaction,
  updateProduct,
  updateProductStockTransaction,
  uploadProductImage,
} from '../firebase.js'
import {
  AvatarBadge,
  ConfirmDialog,
  Logo,
  NotificationBell,
  OrderTrackingTimeline,
  StatusBadge,
} from '../components/SharedUI.jsx'

export default function EmployeePortal({
  user,
  employee,
  theme,
  setTheme,
  onAccessRestricted,
  onLogout,
}) {
  const [tab, setTab] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [liveEmployee, setLiveEmployee] = useState(employee)
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [stockHistory, setStockHistory] = useState([])
  const [settings, setSettings] = useState({ lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD })
  const [notifications, setNotifications] = useState([])
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [preselectedStockDocId, setPreselectedStockDocId] = useState('')
  const [toast, setToast] = useState('')
  const [logoutConfirm, setLogoutConfirm] = useState(false)

  const notify = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3200)
  }

  useEffect(() => {
    seedDefaultProductsIfNeeded().catch(() => {})
    const unsubs = [
      subscribeEmployeeRecord(user.uid, (record) => {
        if (!isEmployeeRecordActive(record)) {
          onAccessRestricted?.(record)
          return
        }
        setLiveEmployee(record)
      }),
      subscribeProducts(setProducts),
      subscribeAllOrders(setOrders),
      subscribeStockHistory(setStockHistory),
      subscribeStoreSettings(setSettings),
      subscribeNotificationsForRole('employee', user.uid, setNotifications),
    ]
    return () => unsubs.forEach((fn) => fn?.())
  }, [user.uid])

  const lowStockThreshold = Number(settings?.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)

  const employeeActor = useMemo(
    () => ({
      uid: user.uid,
      email: liveEmployee?.email || user.email,
      name: liveEmployee?.name || user.displayName || 'RVN Employee',
      employeeId: liveEmployee?.employeeId || 'RVN-EMP',
    }),
    [user, liveEmployee]
  )

  const metrics = useMemo(() => {
    const totalProducts = products.length
    const availableProducts = products.filter(
      (p) => Number(p.stock || 0) > 0 && p.availability !== 'Unavailable'
    ).length
    const lowStockProducts = products.filter(
      (p) => Number(p.stock || 0) > 0 && Number(p.stock || 0) <= lowStockThreshold
    ).length
    const outOfStockProducts = products.filter(
      (p) => Number(p.stock || 0) <= 0 || p.availability === 'Out of Stock'
    ).length

    const newOrders = orders.filter(
      (o) => normalizeOrderStatus(o.orderStatus) === ORDER_STATUS.PLACED
    ).length
    const packedOrders = orders.filter(
      (o) => normalizeOrderStatus(o.orderStatus) === ORDER_STATUS.PACKED
    ).length
    const outForDelivery = orders.filter(
      (o) => normalizeOrderStatus(o.orderStatus) === ORDER_STATUS.OUT_FOR_DELIVERY
    ).length
    const deliveredOrders = orders.filter(
      (o) => normalizeOrderStatus(o.orderStatus) === ORDER_STATUS.DELIVERED
    ).length
    const pendingOrders = newOrders + packedOrders + outForDelivery

    return {
      totalProducts,
      availableProducts,
      lowStockProducts,
      outOfStockProducts,
      newOrders,
      pendingOrders,
      packedOrders,
      outForDelivery,
      deliveredOrders,
    }
  }, [products, orders, lowStockThreshold])

  const navItems = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'products', label: 'Product Management', icon: ShoppingBag },
    {
      key: 'stock',
      label: 'Stock Management',
      icon: Package,
      badge: metrics.lowStockProducts + metrics.outOfStockProducts,
    },
    {
      key: 'orders',
      label: 'Order List',
      icon: ClipboardList,
      badge: metrics.newOrders,
    },
    {
      key: 'delivery',
      label: 'Delivery Management',
      icon: Truck,
      badge: metrics.packedOrders + metrics.outForDelivery,
    },
    { key: 'profile', label: 'My Profile', icon: UserRound },
  ]

  const switchTab = (key) => {
    setTab(key)
    setSelectedOrder(null)
    setSidebarOpen(false)
  }

  return (
    <div className="rvn-portal">
      <aside className={`rvn-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="rvn-sidebar-top">
          <div className="rvn-sidebar-brand">
            <Logo />
            <div>
              <b>RVN</b>
              <span>EMPLOYEE PORTAL</span>
            </div>
          </div>
          <button
            type="button"
            className="rvn-mobile-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="rvn-portal-user-card">
          <AvatarBadge
            src={liveEmployee?.photoURL || user.photoURL}
            name={liveEmployee?.name || user.displayName}
            size={44}
          />
          <div className="rvn-portal-user-meta">
            <strong>{liveEmployee?.name || user.displayName}</strong>
            <small>{liveEmployee?.email || user.email}</small>
            <span className="rvn-role-chip emp rvn-mono">{liveEmployee?.employeeId}</span>
          </div>
        </div>

        <nav className="rvn-sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.key}
                type="button"
                className={tab === item.key ? 'active' : ''}
                onClick={() => switchTab(item.key)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.badge > 0 && <em className="rvn-nav-badge">{item.badge}</em>}
              </button>
            )
          })}
        </nav>

        <div className="rvn-sidebar-footer">
          <button
            type="button"
            className="rvn-sidebar-logout"
            onClick={() => setLogoutConfirm(true)}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="rvn-sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      <div className="rvn-portal-main">
        <header className="rvn-portal-header">
          <div className="rvn-header-left">
            <button
              type="button"
              className="rvn-hamburger"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>
            <div>
              <span className="eyebrow">
                RVN STAFF WORKSPACE · {liveEmployee?.employeeId}
              </span>
              <h2>
                {selectedOrder
                  ? `Order Details #${String(selectedOrder.orderId).slice(-8)}`
                  : navItems.find((n) => n.key === tab)?.label || 'Employee Dashboard'}
              </h2>
            </div>
          </div>
          <div className="rvn-header-actions">
            <button
              type="button"
              className="rvn-icon-pill"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <NotificationBell
              notifications={notifications}
              onMarkRead={(id) => {
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                )
                markNotificationRead(id)
              }}
              onMarkAllRead={() => {
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                markAllNotificationsRead(notifications)
              }}
              onClearAll={() => {
                const current = notifications
                setNotifications([])
                clearAllNotifications(current, { uid: user.uid, isAdmin: false })
              }}
            />
          </div>
        </header>

        <main className="rvn-portal-content">
          {selectedOrder ? (
            <EmployeeOrderDetailsView
              order={
                orders.find((o) => o.orderId === selectedOrder.orderId) || selectedOrder
              }
              employeeActor={employeeActor}
              notify={notify}
              onBack={() => setSelectedOrder(null)}
            />
          ) : (
            <>
              {tab === 'dashboard' && (
                <EmployeeDashboardTab
                  employee={liveEmployee}
                  user={user}
                  metrics={metrics}
                  products={products}
                  orders={orders}
                  lowStockThreshold={lowStockThreshold}
                  onOpenStock={(docId) => {
                    setPreselectedStockDocId(docId)
                    setTab('stock')
                  }}
                  onOpenOrder={(o) => setSelectedOrder(o)}
                  onNavigate={switchTab}
                />
              )}

              {tab === 'products' && (
                <ProductManagementTab
                  products={products}
                  lowStockThreshold={lowStockThreshold}
                  employeeActor={employeeActor}
                  notify={notify}
                />
              )}

              {tab === 'stock' && (
                <StockManagementTab
                  products={products}
                  stockHistory={stockHistory}
                  lowStockThreshold={lowStockThreshold}
                  employeeActor={employeeActor}
                  preselectedDocId={preselectedStockDocId}
                  notify={notify}
                />
              )}

              {tab === 'orders' && (
                <OrderListTab
                  orders={orders}
                  onSelectOrder={(o) => setSelectedOrder(o)}
                />
              )}

              {tab === 'delivery' && (
                <DeliveryManagementTab
                  orders={orders}
                  employeeActor={employeeActor}
                  notify={notify}
                  onSelectOrder={(o) => setSelectedOrder(o)}
                />
              )}

              {tab === 'profile' && (
                <EmployeeProfileTab
                  employee={liveEmployee}
                  user={user}
                  theme={theme}
                  setTheme={setTheme}
                />
              )}
            </>
          )}
        </main>
      </div>

      {toast && (
        <div className="toast">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}

      {logoutConfirm && (
        <ConfirmDialog
          title="Logout of Employee Portal?"
          message="You can sign in again with your approved .rvn@gmail.com account."
          confirmLabel="LOGOUT"
          onCancel={() => setLogoutConfirm(false)}
          onConfirm={onLogout}
        />
      )}
    </div>
  )
}

function EmployeeDashboardTab({
  employee,
  user,
  metrics,
  products,
  orders,
  lowStockThreshold,
  onOpenStock,
  onOpenOrder,
  onNavigate,
}) {
  const lowAndOutProducts = products.filter(
    (p) => Number(p.stock || 0) <= lowStockThreshold
  )

  const cards = [
    { label: 'Total Products', value: metrics.totalProducts, tone: 'green', icon: ShoppingBag },
    { label: 'Available Products', value: metrics.availableProducts, tone: 'green', icon: Box },
    {
      label: 'Low Stock Products',
      value: metrics.lowStockProducts,
      tone: 'orange',
      icon: AlertTriangle,
    },
    { label: 'Out of Stock Products', value: metrics.outOfStockProducts, tone: 'red', icon: XCircle },
    { label: 'New Orders', value: metrics.newOrders, tone: 'orange', icon: ClipboardList },
    { label: 'Pending Orders', value: metrics.pendingOrders, tone: 'orange', icon: Package },
    { label: 'Packed Orders', value: metrics.packedOrders, tone: 'green', icon: PackageCheck },
    { label: 'Out for Delivery', value: metrics.outForDelivery, tone: 'orange', icon: Truck },
    { label: 'Delivered Orders', value: metrics.deliveredOrders, tone: 'green', icon: CheckCircle2 },
  ]

  return (
    <div className="rvn-stack">
      <div className="rvn-emp-hero">
        <div className="rvn-emp-hero-profile">
          <AvatarBadge
            src={employee?.photoURL || user.photoURL}
            name={employee?.name || user.displayName}
            size={64}
          />
          <div>
            <span className="eyebrow">ACTIVE STAFF PROFILE</span>
            <h3>{employee?.name || user.displayName}</h3>
            <p>
              <span className="rvn-mono">{employee?.employeeId}</span> ·{' '}
              {employee?.email || user.email}
            </p>
          </div>
        </div>
        <div className="rvn-emp-hero-actions">
          <button type="button" className="primary" onClick={() => onNavigate('stock')}>
            UPDATE STOCK
          </button>
          <button type="button" className="secondary" onClick={() => onNavigate('orders')}>
            VIEW ORDERS
          </button>
        </div>
      </div>

      <div className="rvn-stat-grid">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <div key={c.label} className={`rvn-stat-card tone-${c.tone}`}>
              <div className="rvn-stat-icon">
                <Icon size={20} />
              </div>
              <div>
                <span>{c.label}</span>
                <strong>{c.value}</strong>
              </div>
            </div>
          )
        })}
      </div>

      <div className="rvn-two-col">
        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Low Stock Warnings</h3>
              <small>Products with {lowStockThreshold} or fewer items remaining</small>
            </div>
            <button type="button" className="rvn-link-btn" onClick={() => onNavigate('stock')}>
              Stock Management
            </button>
          </div>
          {!lowAndOutProducts.length ? (
            <p className="rvn-empty-hint">No low-stock products right now.</p>
          ) : (
            <div className="rvn-mini-list">
              {lowAndOutProducts.slice(0, 6).map((p) => (
                <div key={p.docId} className="rvn-mini-row">
                  <img src={p.image} alt={p.name} className="rvn-thumb" />
                  <div className="rvn-mini-info">
                    <strong>{p.name}</strong>
                    <small>
                      {p.stock <= 0
                        ? `${p.name} – 0 remaining (Out of Stock)`
                        : `${p.name} – ${p.stock} remaining`}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="rvn-btn-sm approve"
                    onClick={() => onOpenStock(p.docId)}
                  >
                    Restock
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Latest Customer Orders</h3>
              <small>Real-time orders from RVN Customer Portal</small>
            </div>
            <button type="button" className="rvn-link-btn" onClick={() => onNavigate('orders')}>
              All Orders
            </button>
          </div>
          {!orders.length ? (
            <p className="rvn-empty-hint">No customer orders placed yet.</p>
          ) : (
            <div className="rvn-mini-list">
              {orders.slice(0, 5).map((o) => (
                <div
                  key={o.orderId}
                  className="rvn-mini-row clickable"
                  onClick={() => onOpenOrder(o)}
                >
                  <div className="rvn-mini-info">
                    <strong>
                      #{String(o.orderId).slice(-7)} ·{' '}
                      {o.customerName || o.deliveryAddress?.name || 'Customer'}
                    </strong>
                    <small>
                      {(o.products || []).length} products · ₹{o.totalAmount}
                    </small>
                  </div>
                  <StatusBadge status={normalizeOrderStatus(o.orderStatus)} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function ProductManagementTab({ products, lowStockThreshold, employeeActor, notify }) {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [viewMode, setViewMode] = useState('table')
  const [modalProduct, setModalProduct] = useState(null) // null = closed, {} = new, {...} = edit

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false
      if (!q) return true
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.productId || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q)
      )
    })
  }, [products, search, categoryFilter])

  return (
    <div className="rvn-stack">
      <div className="rvn-toolbar">
        <div className="rvn-search-input">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name or Product ID..."
          />
        </div>
        <select
          className="rvn-select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="All">All Categories</option>
          {PRODUCT_CATEGORY_OPTIONS.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <div className="rvn-view-switch">
          <button
            type="button"
            className={viewMode === 'table' ? 'active' : ''}
            onClick={() => setViewMode('table')}
            title="Table view"
          >
            <List size={16} />
          </button>
          <button
            type="button"
            className={viewMode === 'cards' ? 'active' : ''}
            onClick={() => setViewMode('cards')}
            title="Card view"
          >
            <LayoutGrid size={16} />
          </button>
        </div>
        <button
          type="button"
          className="primary rvn-add-btn"
          onClick={() =>
            setModalProduct({
              isNew: true,
              name: '',
              image: '',
              category: 'Fruits & Vegetables',
              price: '',
              discount: '15',
              stock: '25',
              availability: 'Available',
              description: '',
            })
          }
        >
          <Plus size={17} /> ADD NEW PRODUCT
        </button>
      </div>

      {viewMode === 'table' ? (
        <div className="rvn-panel">
          <div className="rvn-table-wrap">
            <table className="rvn-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Product ID</th>
                  <th>Category</th>
                  <th>Selling Price</th>
                  <th>Discount</th>
                  <th>Available Stock</th>
                  <th>Availability</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.docId}>
                    <td>
                      <div className="rvn-table-product">
                        <img src={p.image} alt={p.name} />
                        <strong>{p.name}</strong>
                      </div>
                    </td>
                    <td className="rvn-mono">{p.productId}</td>
                    <td>{p.category}</td>
                    <td>
                      <b>₹{p.price}</b> <del className="rvn-muted">₹{p.oldPrice}</del>
                    </td>
                    <td>{p.discount}%</td>
                    <td>
                      <b>{p.stock}</b>
                    </td>
                    <td>
                      <StatusBadge
                        status={
                          p.stock <= 0
                            ? 'Out of Stock'
                            : p.stock <= lowStockThreshold
                            ? 'Low Stock'
                            : p.availability
                        }
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="rvn-btn-outline"
                        onClick={() => setModalProduct({ ...p, isNew: false })}
                      >
                        <Edit3 size={14} /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length && <p className="rvn-empty-hint">No products found.</p>}
          </div>
        </div>
      ) : (
        <div className="rvn-product-mgmt-grid">
          {filtered.map((p) => (
            <article key={p.docId} className="rvn-mgmt-card">
              <div className="rvn-mgmt-media">
                <img src={p.image} alt={p.name} />
                <span className="discount">-{p.discount}%</span>
              </div>
              <div className="rvn-mgmt-body">
                <span className="rvn-mono rvn-muted" style={{ fontSize: 11 }}>
                  {p.productId} · {p.category}
                </span>
                <h3>{p.name}</h3>
                <div className="rvn-mgmt-row">
                  <span>
                    <b>₹{p.price}</b> <del className="rvn-muted">₹{p.oldPrice}</del>
                  </span>
                  <span>Stock: <b>{p.stock}</b></span>
                </div>
                <div className="rvn-mgmt-row">
                  <StatusBadge
                    status={p.stock <= 0 ? 'Out of Stock' : p.availability}
                  />
                  <button
                    type="button"
                    className="rvn-btn-outline"
                    onClick={() => setModalProduct({ ...p, isNew: false })}
                  >
                    <Edit3 size={14} /> Edit
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalProduct && (
        <ProductFormModal
          initial={modalProduct}
          employeeActor={employeeActor}
          onClose={() => setModalProduct(null)}
          onSaved={(msg) => {
            notify(msg)
            setModalProduct(null)
          }}
        />
      )}
    </div>
  )
}

function ProductFormModal({ initial, employeeActor, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: initial.name || '',
    image: initial.image || '',
    category: initial.category || 'Fruits & Vegetables',
    price: String(initial.price ?? ''),
    discount: String(initial.discount ?? 0),
    stock: String(initial.stock ?? 0),
    availability: initial.availability === 'Unavailable' ? 'Unavailable' : 'Available',
    description: initial.description || '',
  })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const url = await uploadProductImage(file)
      setForm((prev) => ({ ...prev, image: url }))
    } catch (err) {
      setError(
        'Firebase Storage upload unavailable or blocked; paste a direct image URL above instead.'
      )
    } finally {
      setUploading(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    const priceNum = Number(form.price)
    const discountNum = Math.max(0, Math.min(95, Number(form.discount || 0)))
    const stockNum = Math.floor(Number(form.stock))

    if (!form.name.trim()) {
      setError('Product name is required.')
      return
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setError('Enter a valid selling price greater than 0.')
      return
    }
    if (!Number.isFinite(stockNum) || stockNum < 0) {
      setError('Stock quantity cannot be negative.')
      return
    }

    setSaving(true)
    try {
      if (initial.isNew) {
        const created = await addProduct(
          {
            ...form,
            price: priceNum,
            discount: discountNum,
            stock: stockNum,
          },
          employeeActor
        )
        onSaved(`Added "${created.name}" (${created.productId}) to catalog`)
      } else {
        await updateProduct(
          initial.docId,
          {
            ...form,
            price: priceNum,
            discount: discountNum,
            stock: stockNum,
          },
          employeeActor
        )
        onSaved(`Updated "${form.name}" on Customer & Employee Portals`)
      }
    } catch (err) {
      setError(err?.message || 'Unable to save product.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="rvn-detail-modal">
        <button type="button" className="modal-close" onClick={onClose}>
          <X />
        </button>
        <span className="eyebrow">
          {initial.isNew ? 'ADD NEW PRODUCT' : `EDIT PRODUCT · ${initial.productId}`}
        </span>
        <h2>{initial.isNew ? 'Create Store Product' : initial.name}</h2>

        <form onSubmit={submit} className="rvn-form-grid">
          <label className="full">
            Product Name
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Lays Chips"
            />
          </label>

          <label>
            Product Category
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {PRODUCT_CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label>
            Product Availability
            <select
              value={form.availability}
              onChange={(e) => setForm({ ...form, availability: e.target.value })}
            >
              <option value="Available">Available</option>
              <option value="Unavailable">Unavailable (Hidden from purchase)</option>
            </select>
          </label>

          <label>
            Selling Price (₹)
            <input
              type="number"
              min="1"
              step="1"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              placeholder="79"
            />
          </label>

          <label>
            Discount (%)
            <input
              type="number"
              min="0"
              max="95"
              value={form.discount}
              onChange={(e) => setForm({ ...form, discount: e.target.value })}
              placeholder="20"
            />
          </label>

          <label>
            {initial.isNew ? 'Initial Stock Quantity' : 'Available Stock'}
            <input
              type="number"
              min="0"
              step="1"
              value={form.stock}
              onChange={(e) => setForm({ ...form, stock: e.target.value })}
            />
          </label>

          <label>
            Upload Image (Firebase Storage)
            <div className="rvn-upload-box">
              <Upload size={15} />
              <span>{uploading ? 'Uploading...' : 'Choose image file'}</span>
              <input type="file" accept="image/*" onChange={handleFileUpload} />
            </div>
          </label>

          <label className="full">
            Product Image URL
            <input
              value={form.image}
              onChange={(e) => setForm({ ...form, image: e.target.value })}
              placeholder="https://images.unsplash.com/..."
            />
          </label>

          {form.image && (
            <div className="rvn-img-preview full">
              <img src={form.image} alt="Preview" />
            </div>
          )}

          <label className="full">
            Product Description
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe freshness, pack weight, and quality..."
            />
          </label>

          {error && <div className="auth-error full">{error}</div>}

          <div className="rvn-modal-footer full">
            <button type="button" className="secondary" onClick={onClose}>
              CANCEL
            </button>
            <button type="submit" className="primary" disabled={saving || uploading}>
              {saving ? 'SAVING...' : initial.isNew ? 'ADD PRODUCT' : 'SAVE PRODUCT'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function StockManagementTab({
  products,
  stockHistory,
  lowStockThreshold,
  employeeActor,
  preselectedDocId,
  notify,
}) {
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [stockFilter, setStockFilter] = useState('All')
  const [selectedDocId, setSelectedDocId] = useState(preselectedDocId || '')
  const [mode, setMode] = useState('set') // 'set' | 'add' | 'reduce'
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  useEffect(() => {
    if (preselectedDocId) setSelectedDocId(preselectedDocId)
  }, [preselectedDocId])

  useEffect(() => {
    if (!selectedDocId && products.length) {
      setSelectedDocId(products[0].docId)
    }
  }, [products, selectedDocId])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false
      const s = Number(p.stock || 0)
      if (stockFilter === 'Low Stock' && (s <= 0 || s > lowStockThreshold)) return false
      if (stockFilter === 'Out of Stock' && s > 0) return false
      if (!q) return true
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.productId || '').toLowerCase().includes(q)
      )
    })
  }, [products, search, categoryFilter, stockFilter, lowStockThreshold])

  const selectedProduct =
    products.find((p) => p.docId === selectedDocId) || filtered[0] || null

  const previewStock = useMemo(() => {
    if (!selectedProduct) return null
    const curr = Number(selectedProduct.stock || 0)
    const val = Number(amount)
    if (amount === '' || !Number.isInteger(val) || val < 0) return null
    if (mode === 'set') return val
    if (mode === 'add') return curr + val
    if (mode === 'reduce') return curr - val
    return null
  }, [selectedProduct, amount, mode])

  const submitStockUpdate = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')
    if (!selectedProduct) return
    const val = Number(amount)
    if (amount === '' || !Number.isInteger(val) || val < 0) {
      setError('Enter a valid whole number (0 or higher).')
      return
    }
    if ((mode === 'add' || mode === 'reduce') && val <= 0) {
      setError('Adjustment amount must be greater than 0.')
      return
    }
    if (previewStock !== null && previewStock < 0) {
      setError('Updated stock cannot be negative.')
      return
    }

    setUpdating(true)
    try {
      const res = await updateProductStockTransaction({
        docId: selectedProduct.docId,
        mode,
        amount: val,
        note,
        actor: employeeActor,
      })
      const msg = `Stock updated! ${res.productName}: ${res.previousStock} → ${res.updatedStock} units`
      setSuccessMsg(msg)
      notify(msg)
      setAmount('')
      setNote('')
    } catch (err) {
      setError(err?.message || 'Unable to update stock.')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="rvn-stack">
      <div className="rvn-toolbar">
        <div className="rvn-search-input">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name (e.g., Lays Chips, Tomatoes) or Product ID..."
          />
        </div>
        <select
          className="rvn-select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="All">All Categories</option>
          {PRODUCT_CATEGORY_OPTIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <div className="rvn-filter-pills">
          {['All', 'Low Stock', 'Out of Stock'].map((f) => (
            <button
              key={f}
              type="button"
              className={stockFilter === f ? 'active' : ''}
              onClick={() => setStockFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="rvn-stock-layout">
        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Select Product Inventory</h3>
              <small>{filtered.length} matching products</small>
            </div>
          </div>
          <div className="rvn-stock-list">
            {filtered.map((p) => {
              const isSelected = selectedProduct?.docId === p.docId
              return (
                <button
                  key={p.docId}
                  type="button"
                  className={`rvn-stock-item ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedDocId(p.docId)
                    setError('')
                  }}
                >
                  <img src={p.image} alt={p.name} />
                  <div className="rvn-stock-item-info">
                    <strong>{p.name}</strong>
                    <small>
                      <span className="rvn-mono">{p.productId}</span> · {p.category}
                    </small>
                  </div>
                  <div className="rvn-stock-qty">
                    <b>{p.stock}</b>
                    <StatusBadge
                      status={
                        p.stock <= 0
                          ? 'Out of Stock'
                          : p.stock <= lowStockThreshold
                          ? 'Low Stock'
                          : 'Available'
                      }
                    />
                  </div>
                </button>
              )
            })}
            {!filtered.length && <p className="rvn-empty-hint">No products match your filter.</p>}
          </div>
        </section>

        <section className="rvn-panel rvn-stock-editor">
          {!selectedProduct ? (
            <p className="rvn-empty-hint">Select a product on the left to update stock.</p>
          ) : (
            <>
              <div className="rvn-stock-selected-head">
                <img src={selectedProduct.image} alt={selectedProduct.name} />
                <div>
                  <span className="eyebrow">{selectedProduct.productId}</span>
                  <h3>{selectedProduct.name}</h3>
                  <p>{selectedProduct.category}</p>
                </div>
                <div className="rvn-current-stock-box">
                  <span>Current Stock</span>
                  <strong>{selectedProduct.stock}</strong>
                </div>
              </div>

              <div className="rvn-mode-tabs">
                <button
                  type="button"
                  className={mode === 'set' ? 'active' : ''}
                  onClick={() => {
                    setMode('set')
                    setError('')
                  }}
                >
                  Option 1 · Set Available Stock
                </button>
                <button
                  type="button"
                  className={mode === 'add' ? 'active' : ''}
                  onClick={() => {
                    setMode('add')
                    setError('')
                  }}
                >
                  <Plus size={14} /> Add Stock
                </button>
                <button
                  type="button"
                  className={mode === 'reduce' ? 'active' : ''}
                  onClick={() => {
                    setMode('reduce')
                    setError('')
                  }}
                >
                  <Minus size={14} /> Reduce Stock
                </button>
              </div>

              <form onSubmit={submitStockUpdate} className="rvn-form-stack">
                <label>
                  {mode === 'set'
                    ? 'New Total Available Stock'
                    : mode === 'add'
                    ? 'Additional Stock to Add (+)'
                    : 'Stock Quantity to Reduce (-)'}
                  <input
                    type="number"
                    min={mode === 'set' ? '0' : '1'}
                    step="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={
                      mode === 'set' ? 'e.g., 100' : mode === 'add' ? 'e.g., 85' : 'e.g., 5'
                    }
                  />
                </label>

                <label>
                  Shipment / Audit Note (Optional)
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g., Morning supplier restock"
                  />
                </label>

                {previewStock !== null && (
                  <div
                    className={`rvn-stock-preview ${previewStock < 0 ? 'invalid' : ''}`}
                  >
                    <span>Stock Transition Preview:</span>
                    <b>
                      {selectedProduct.stock} → {previewStock}{' '}
                      ({previewStock - selectedProduct.stock >= 0
                        ? `+${previewStock - selectedProduct.stock}`
                        : previewStock - selectedProduct.stock})
                    </b>
                  </div>
                )}

                {error && <div className="auth-error">{error}</div>}
                {successMsg && <div className="auth-success">{successMsg}</div>}

                <button
                  type="submit"
                  className="primary wide"
                  disabled={updating || (previewStock !== null && previewStock < 0)}
                >
                  {updating ? 'UPDATING TRANSACTIONALLY...' : 'UPDATE STOCK'}
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      <section className="rvn-panel">
        <div className="rvn-panel-head">
          <div>
            <h3>
              <History size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Stock Update History
            </h3>
            <small>Transaction-verified inventory audit trail</small>
          </div>
        </div>
        <div className="rvn-table-wrap">
          <table className="rvn-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Employee</th>
                <th>Employee ID</th>
                <th>Previous</th>
                <th>Adjustment</th>
                <th>Updated</th>
                <th>Note</th>
                <th>Date &amp; Time</th>
              </tr>
            </thead>
            <tbody>
              {stockHistory.map((h) => (
                <tr key={h.id}>
                  <td>
                    <strong>{h.productName}</strong>{' '}
                    <small className="rvn-mono rvn-muted">({h.productId})</small>
                  </td>
                  <td>{h.employeeName}</td>
                  <td className="rvn-mono">{h.employeeId}</td>
                  <td>{h.previousStock}</td>
                  <td>
                    <span className={h.adjustment >= 0 ? 'rvn-delta-up' : 'rvn-delta-down'}>
                      {h.adjustment >= 0 ? `+${h.adjustment}` : h.adjustment}
                    </span>
                  </td>
                  <td>
                    <b>{h.updatedStock}</b>
                  </td>
                  <td>{h.note || '—'}</td>
                  <td>{formatDateTime(h.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!stockHistory.length && (
            <p className="rvn-empty-hint">No stock updates logged yet.</p>
          )}
        </div>
      </section>
    </div>
  )
}

function OrderListTab({ orders, onSelectOrder }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All Orders')

  const filterOptions = [
    'All Orders',
    'New Orders',
    'Pending Orders',
    'Packed Orders',
    'Out for Delivery',
    'Delivered Orders',
    'Cancelled Orders',
  ]

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      const s = normalizeOrderStatus(o.orderStatus)
      if (filter === 'New Orders' && s !== ORDER_STATUS.PLACED) return false
      if (
        filter === 'Pending Orders' &&
        (s === ORDER_STATUS.DELIVERED || s === ORDER_STATUS.CANCELLED)
      ) {
        return false
      }
      if (filter === 'Packed Orders' && s !== ORDER_STATUS.PACKED) return false
      if (filter === 'Out for Delivery' && s !== ORDER_STATUS.OUT_FOR_DELIVERY) return false
      if (filter === 'Delivered Orders' && s !== ORDER_STATUS.DELIVERED) return false
      if (filter === 'Cancelled Orders' && s !== ORDER_STATUS.CANCELLED) return false

      if (!q) return true
      return (
        String(o.orderId || '').toLowerCase().includes(q) ||
        String(o.customerName || o.deliveryAddress?.name || '').toLowerCase().includes(q) ||
        String(o.customerEmail || '').toLowerCase().includes(q) ||
        String(o.customerPhone || o.deliveryAddress?.phone || '').toLowerCase().includes(q)
      )
    })
  }, [orders, search, filter])

  return (
    <div className="rvn-stack">
      <div className="rvn-toolbar">
        <div className="rvn-search-input">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order ID, customer name, email, or phone number..."
          />
        </div>
        <div className="rvn-filter-pills">
          {filterOptions.map((opt) => (
            <button
              key={opt}
              type="button"
              className={filter === opt ? 'active' : ''}
              onClick={() => setFilter(opt)}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {!filtered.length ? (
        <div className="rvn-panel rvn-empty-box">
          <ClipboardList size={42} />
          <h3>No Orders in "{filter}"</h3>
          <p>Orders placed through the Customer Portal appear here in real time.</p>
        </div>
      ) : (
        <div className="rvn-order-cards">
          {filtered.map((o) => {
            const status = normalizeOrderStatus(o.orderStatus)
            const custName = o.customerName || o.deliveryAddress?.name || 'RVN Customer'
            const custPhone = o.customerPhone || o.deliveryAddress?.phone || 'Not provided'
            const address = o.deliveryAddress?.address || 'Not provided'

            return (
              <article
                key={o.orderId}
                className="rvn-emp-order-card clickable"
                onClick={() => onSelectOrder(o)}
              >
                <div className="rvn-emp-order-head">
                  <div>
                    <span className="rvn-mono rvn-order-id">#{o.orderId}</span>
                    <small>{formatDateTime(o.createdAt)}</small>
                  </div>
                  <StatusBadge status={status} />
                </div>

                <div className="rvn-emp-order-cust">
                  <div>
                    <small>Customer Name</small>
                    <strong>{custName}</strong>
                    <small>{o.customerEmail || 'No email'}</small>
                    <small>
                      <Phone size={12} /> {custPhone}
                    </small>
                  </div>
                  <div className="rvn-emp-order-addr">
                    <MapPin size={14} />
                    <span>{address}</span>
                  </div>
                </div>

                <div className="rvn-emp-order-items">
                  {(o.products || []).map((item, idx) => (
                    <div key={item.id || idx} className="rvn-order-chip">
                      <img src={item.image} alt={item.name} />
                      <span>
                        <b>{item.name}</b>
                        <small>
                          Qty: {item.qty} × ₹{item.price}
                        </small>
                      </span>
                    </div>
                  ))}
                </div>

                <div className="rvn-emp-order-foot">
                  <strong>Total: ₹{o.totalAmount}</strong>
                  <span className="rvn-link-btn">Open Order Details →</span>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

function EmployeeOrderDetailsView({ order, employeeActor, notify, onBack }) {
  const [statusHistory, setStatusHistory] = useState([])
  const [busy, setBusy] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)

  useEffect(() => {
    if (!order?.orderId) return
    return subscribeOrderStatusHistory(order.orderId, setStatusHistory)
  }, [order?.orderId])

  const currentStatus = normalizeOrderStatus(order.orderStatus)
  const isFinal =
    currentStatus === ORDER_STATUS.DELIVERED || currentStatus === ORDER_STATUS.CANCELLED

  const transitionTo = async (nextStatus) => {
    setBusy(true)
    try {
      await updateOrderStatusTransaction({
        orderId: order.orderId,
        nextStatus,
        actor: employeeActor,
        allowAdminOverride: false,
      })
      notify(`Order #${String(order.orderId).slice(-7)} marked as ${nextStatus}`)
      setConfirmCancel(false)
    } catch (err) {
      notify(err?.message || 'Unable to update order status.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rvn-stack">
      <button type="button" className="rvn-back-btn" onClick={onBack}>
        <ArrowLeft size={16} /> Back to Orders
      </button>

      <section className="rvn-panel">
        <div className="rvn-panel-head">
          <div>
            <span className="eyebrow">ORDER SUMMARY</span>
            <h3>Order ID: #{order.orderId}</h3>
            <small>Order Date: {formatDateTime(order.createdAt)}</small>
          </div>
          <StatusBadge status={currentStatus} />
        </div>

        <OrderTrackingTimeline status={currentStatus} showCustomerMessage={false} />

        <div className="rvn-order-action-bar">
          {currentStatus === ORDER_STATUS.PLACED && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => transitionTo(ORDER_STATUS.PACKED)}
            >
              <PackageCheck size={17} /> MARK AS PACKED
            </button>
          )}
          {currentStatus === ORDER_STATUS.PACKED && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => transitionTo(ORDER_STATUS.OUT_FOR_DELIVERY)}
            >
              <Truck size={17} /> OUT FOR DELIVERY
            </button>
          )}
          {currentStatus === ORDER_STATUS.OUT_FOR_DELIVERY && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => transitionTo(ORDER_STATUS.DELIVERED)}
            >
              <CheckCircle2 size={17} /> MARK AS DELIVERED
            </button>
          )}
          {!isFinal && (
            <button
              type="button"
              className="rvn-btn-danger"
              disabled={busy}
              onClick={() => setConfirmCancel(true)}
            >
              <XCircle size={17} /> CANCEL ORDER
            </button>
          )}
          {isFinal && (
            <div className="rvn-locked-note">
              <AlertTriangle size={16} />
              <span>
                This order is <b>{currentStatus}</b> and cannot be reverted or modified without an
                authorized Admin action.
              </span>
            </div>
          )}
        </div>
      </section>

      <div className="rvn-two-col">
        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Customer Information</h3>
              <small>Verify delivery address before dispatch</small>
            </div>
          </div>
          <div className="rvn-kv-grid">
            <div>
              <span>Customer Name</span>
              <b>{order.customerName || order.deliveryAddress?.name || 'Customer'}</b>
            </div>
            <div>
              <span>Customer Email</span>
              <b>{order.customerEmail || 'Not provided'}</b>
            </div>
            <div>
              <span>Phone Number</span>
              <b>{order.customerPhone || order.deliveryAddress?.phone || 'Not provided'}</b>
            </div>
            <div>
              <span>Payment Status</span>
              <b>
                {order.paymentStatus || 'Paid'} ({order.paymentMethod || 'Online'})
              </b>
            </div>
          </div>
          <div className="rvn-delivery-highlight">
            <MapPin size={20} />
            <div>
              <span>Complete Delivery Address</span>
              <strong>{order.deliveryAddress?.address || 'No delivery address provided'}</strong>
            </div>
          </div>
        </section>

        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Order Financials &amp; History</h3>
              <small>Total Amount: ₹{order.totalAmount}</small>
            </div>
          </div>
          <div className="rvn-kv-grid">
            <div>
              <span>Total Order Amount</span>
              <b style={{ fontSize: 18 }}>₹{order.totalAmount}</b>
            </div>
            <div>
              <span>Assigned Employee</span>
              <b>
                {order.assignedEmployeeName
                  ? `${order.assignedEmployeeName} (${order.assignedEmployeeId})`
                  : 'Will assign on update'}
              </b>
            </div>
          </div>
          <div className="rvn-modal-section">
            <h4>Status Updates</h4>
            <div className="rvn-mini-list">
              {statusHistory.map((h) => (
                <div key={h.id} className="rvn-mini-row">
                  <div className="rvn-mini-info">
                    <strong>{h.status}</strong>
                    <small>{h.updatedByName || h.updatedBy}</small>
                  </div>
                  <small>{formatDateTime(h.updatedAt)}</small>
                </div>
              ))}
              {!statusHistory.length && (
                <p className="rvn-empty-hint">Order placed at {formatDateTime(order.createdAt)}</p>
              )}
            </div>
          </div>
        </section>
      </div>

      <section className="rvn-panel">
        <div className="rvn-panel-head">
          <div>
            <h3>Ordered Products</h3>
            <small>{(order.products || []).length} line items</small>
          </div>
        </div>
        <div className="rvn-table-wrap">
          <table className="rvn-table">
            <thead>
              <tr>
                <th>Product Image &amp; Name</th>
                <th>Quantity</th>
                <th>Individual Price</th>
                <th>Total Product Price</th>
              </tr>
            </thead>
            <tbody>
              {(order.products || []).map((item, idx) => (
                <tr key={item.id || idx}>
                  <td>
                    <div className="rvn-table-product">
                      <img src={item.image} alt={item.name} />
                      <strong>{item.name}</strong>
                    </div>
                  </td>
                  <td>
                    <b>{item.qty}</b>
                  </td>
                  <td>₹{item.price}</td>
                  <td>
                    <b>₹{item.price * item.qty}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {confirmCancel && (
        <ConfirmDialog
          title="Cancel This Order?"
          message={`Are you sure you want to cancel Order #${String(order.orderId).slice(-7)}? Customers will see "Your order has been cancelled".`}
          confirmLabel="YES, CANCEL ORDER"
          onCancel={() => setConfirmCancel(false)}
          onConfirm={() => transitionTo(ORDER_STATUS.CANCELLED)}
          busy={busy}
        />
      )}
    </div>
  )
}

function DeliveryManagementTab({ orders, employeeActor, notify, onSelectOrder }) {
  const [busyOrderId, setBusyOrderId] = useState('')
  const [cancelTarget, setCancelTarget] = useState(null)

  const lanes = [
    {
      title: 'To Pack (Order Placed)',
      status: ORDER_STATUS.PLACED,
      nextStatus: ORDER_STATUS.PACKED,
      actionLabel: 'MARK AS PACKED',
    },
    {
      title: 'Ready for Dispatch (Packed)',
      status: ORDER_STATUS.PACKED,
      nextStatus: ORDER_STATUS.OUT_FOR_DELIVERY,
      actionLabel: 'OUT FOR DELIVERY',
    },
    {
      title: 'Out for Delivery',
      status: ORDER_STATUS.OUT_FOR_DELIVERY,
      nextStatus: ORDER_STATUS.DELIVERED,
      actionLabel: 'MARK AS DELIVERED',
    },
  ]

  const runTransition = async (orderId, nextStatus) => {
    setBusyOrderId(orderId)
    try {
      await updateOrderStatusTransaction({
        orderId,
        nextStatus,
        actor: employeeActor,
        allowAdminOverride: false,
      })
      notify(`Order #${String(orderId).slice(-7)} updated to ${nextStatus}`)
      setCancelTarget(null)
    } catch (err) {
      notify(err?.message || 'Unable to update delivery status.')
    } finally {
      setBusyOrderId('')
    }
  }

  return (
    <div className="rvn-stack">
      <div className="rvn-delivery-lanes">
        {lanes.map((lane) => {
          const laneOrders = orders.filter(
            (o) => normalizeOrderStatus(o.orderStatus) === lane.status
          )
          return (
            <section key={lane.status} className="rvn-panel rvn-lane">
              <div className="rvn-panel-head">
                <div>
                  <h3>{lane.title}</h3>
                  <small>{laneOrders.length} orders</small>
                </div>
              </div>
              <div className="rvn-lane-list">
                {!laneOrders.length && <p className="rvn-empty-hint">No orders in this stage.</p>}
                {laneOrders.map((o) => (
                  <article key={o.orderId} className="rvn-lane-card">
                    <div className="rvn-lane-top">
                      <span className="rvn-mono">#{String(o.orderId).slice(-7)}</span>
                      <b>₹{o.totalAmount}</b>
                    </div>
                    <strong>{o.customerName || o.deliveryAddress?.name || 'Customer'}</strong>
                    <small className="rvn-lane-addr">
                      <MapPin size={13} /> {o.deliveryAddress?.address || 'No address'}
                    </small>
                    <small className="rvn-muted">
                      {(o.products || []).map((p) => `${p.name} (×${p.qty})`).join(', ')}
                    </small>
                    <div className="rvn-lane-actions">
                      <button
                        type="button"
                        className="rvn-btn-success"
                        disabled={busyOrderId === o.orderId}
                        onClick={() => runTransition(o.orderId, lane.nextStatus)}
                      >
                        {busyOrderId === o.orderId ? 'UPDATING...' : lane.actionLabel}
                      </button>
                      <button
                        type="button"
                        className="rvn-btn-outline"
                        onClick={() => onSelectOrder(o)}
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        className="rvn-btn-danger"
                        disabled={busyOrderId === o.orderId}
                        onClick={() => setCancelTarget(o)}
                      >
                        Cancel
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )
        })}
      </div>

      {cancelTarget && (
        <ConfirmDialog
          title="Cancel Delivery Order?"
          message={`Confirm cancellation for Order #${String(cancelTarget.orderId).slice(-7)}.`}
          confirmLabel="YES, CANCEL ORDER"
          onCancel={() => setCancelTarget(null)}
          onConfirm={() => runTransition(cancelTarget.orderId, ORDER_STATUS.CANCELLED)}
          busy={busyOrderId === cancelTarget.orderId}
        />
      )}
    </div>
  )
}

function EmployeeProfileTab({ employee, user, theme, setTheme }) {
  return (
    <div className="rvn-two-col">
      <section className="rvn-panel">
        <div className="rvn-modal-profile-head">
          <AvatarBadge
            src={employee?.photoURL || user.photoURL}
            name={employee?.name || user.displayName}
            size={76}
          />
          <div>
            <span className="eyebrow">APPROVED EMPLOYEE</span>
            <h2>{employee?.name || user.displayName}</h2>
            <p>{employee?.email || user.email}</p>
            <StatusBadge status={employee?.status || 'Active'} />
          </div>
        </div>
        <div className="rvn-kv-grid">
          <div>
            <span>Employee ID</span>
            <b className="rvn-mono">{employee?.employeeId}</b>
          </div>
          <div>
            <span>Access Status</span>
            <b>{employee?.status || 'Active'}</b>
          </div>
          <div>
            <span>Approved Date</span>
            <b>{formatDateTime(employee?.approvedAt)}</b>
          </div>
          <div>
            <span>Last Active</span>
            <b>{formatDateTime(employee?.lastActiveAt)}</b>
          </div>
        </div>
      </section>

      <section className="rvn-panel">
        <div className="rvn-panel-head">
          <div>
            <h3>Workspace Appearance</h3>
            <small>Switch between Light and Dark portal themes</small>
          </div>
        </div>
        <div className="choice theme-choice">
          <button
            type="button"
            className={theme === 'light' ? 'active' : ''}
            onClick={() => setTheme('light')}
          >
            <Sun size={16} /> Light
          </button>
          <button
            type="button"
            className={theme === 'dark' ? 'active' : ''}
            onClick={() => setTheme('dark')}
          >
            <Moon size={16} /> Dark
          </button>
        </div>
      </section>
    </div>
  )
}
