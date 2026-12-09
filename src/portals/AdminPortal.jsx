import React, { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Eye,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sun,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import {
  ADMIN_EMAIL,
  DEFAULT_LOW_STOCK_THRESHOLD,
  ORDER_STATUS,
  formatDateShort,
  formatDateTime,
  isAdminEmail,
  isEmployeeEmail,
  isEmployeeRecordActive,
  isPendingRequestStatus,
  normalizeOrderStatus,
} from '../constants.js'
import {
  approveEmployeeRequestTransaction,
  clearAllNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  rejectEmployeeRequestTransaction,
  seedDefaultProductsIfNeeded,
  subscribeActivityLogs,
  subscribeAllOrders,
  subscribeEmployeeRequests,
  subscribeEmployees,
  subscribeNotificationsForRole,
  subscribeOrderStatusHistory,
  subscribeProducts,
  subscribeStoreSettings,
  subscribeUsers,
  updateEmployeeAccessStatus,
  updateOrderStatusTransaction,
  updateStoreSettings,
} from '../firebase.js'
import {
  AvatarBadge,
  ConfirmDialog,
  Logo,
  NotificationBell,
  OrderTrackingTimeline,
  StatusBadge,
} from '../components/SharedUI.jsx'

export default function AdminPortal({ user, theme, setTheme, onLogout }) {
  const [tab, setTab] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [employees, setEmployees] = useState([])
  const [requests, setRequests] = useState([])
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [users, setUsers] = useState([])
  const [logs, setLogs] = useState([])
  const [settings, setSettings] = useState({ lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD })
  const [notifications, setNotifications] = useState([])
  const [toast, setToast] = useState('')
  const [busyId, setBusyId] = useState('')
  const [logoutConfirm, setLogoutConfirm] = useState(false)
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [permissionError, setPermissionError] = useState('')

  const notify = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  useEffect(() => {
    seedDefaultProductsIfNeeded().catch(() => {})
    const onFirestoreError = (err) => {
      console.error('Admin Firestore listener error:', err?.code, err?.message, err)
      if (err?.code === 'permission-denied') {
        setPermissionError(
          `Missing or insufficient permissions (${err.code}). Please deploy firestore.rules to Firebase project rvn-supermarket-35058.`
        )
      }
    }
    const unsubs = [
      subscribeEmployees(setEmployees, onFirestoreError),
      subscribeEmployeeRequests(setRequests, onFirestoreError),
      subscribeProducts(setProducts, onFirestoreError),
      subscribeAllOrders(setOrders, onFirestoreError),
      subscribeUsers(setUsers, onFirestoreError),
      subscribeActivityLogs(setLogs, onFirestoreError),
      subscribeStoreSettings(setSettings),
      subscribeNotificationsForRole('admin', user.uid, setNotifications),
    ]
    return () => unsubs.forEach((fn) => fn?.())
  }, [user.uid])

  const lowStockThreshold = Number(settings?.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)

  const stats = useMemo(() => {
    const totalEmployees = employees.length
    const activeEmployees = employees.filter((e) => isEmployeeRecordActive(e)).length
    const pendingRequests = requests.filter((r) =>
      isPendingRequestStatus(r.approvalStatus || r.status)
    ).length
    const rejectedRequests = requests.filter(
      (r) => (r.approvalStatus || r.status) === 'Rejected'
    ).length
    const totalProducts = products.length
    const totalStock = products.reduce((sum, p) => sum + Number(p.stock || 0), 0)
    const totalCustomers = users.filter(
      (u) =>
        (!u.role || u.role === 'customer') &&
        !isAdminEmail(u.email) &&
        !isEmployeeEmail(u.email)
    ).length
    const totalOrders = orders.length
    const deliveredOrders = orders.filter(
      (o) => normalizeOrderStatus(o.orderStatus) === ORDER_STATUS.DELIVERED
    ).length
    const cancelledOrders = orders.filter(
      (o) => normalizeOrderStatus(o.orderStatus) === ORDER_STATUS.CANCELLED
    ).length
    const pendingOrders = orders.filter((o) => {
      const s = normalizeOrderStatus(o.orderStatus)
      return s !== ORDER_STATUS.DELIVERED && s !== ORDER_STATUS.CANCELLED
    }).length

    return {
      totalEmployees,
      activeEmployees,
      pendingRequests,
      rejectedRequests,
      totalProducts,
      totalStock,
      totalCustomers,
      totalOrders,
      pendingOrders,
      deliveredOrders,
      cancelledOrders,
    }
  }, [employees, requests, products, users, orders])

  const adminActor = useMemo(
    () => ({
      uid: user.uid,
      email: user.email,
      name: user.displayName || 'RVN Admin',
      employeeId: 'ADMIN',
    }),
    [user]
  )

  const handleApprove = async (req) => {
    setBusyId(req.uid)
    try {
      const res = await approveEmployeeRequestTransaction(req, adminActor)
      notify(`Approved ${req.name} (${res.employeeId})`)
    } catch (err) {
      console.error('Admin approve error:', err?.code, err?.message, err)
      notify(err?.message || 'Unable to approve employee request.')
    } finally {
      setBusyId('')
    }
  }

  const handleRejectConfirm = async () => {
    if (!rejectTarget) return
    setBusyId(rejectTarget.uid)
    try {
      await rejectEmployeeRequestTransaction(rejectTarget, adminActor, rejectReason)
      notify(`Rejected access request for ${rejectTarget.name}`)
      setRejectTarget(null)
      setRejectReason('')
    } catch (err) {
      console.error('Admin reject error:', err?.code, err?.message, err)
      notify(err?.message || 'Unable to reject request.')
    } finally {
      setBusyId('')
    }
  }

  const handleEmployeeStatusChange = async (emp, nextStatus) => {
    setBusyId(emp.uid)
    try {
      await updateEmployeeAccessStatus(emp, nextStatus, adminActor)
      notify(`${emp.name} status updated to ${nextStatus}`)
      if (selectedEmployee?.uid === emp.uid) {
        setSelectedEmployee((prev) =>
          prev
            ? {
                ...prev,
                status: nextStatus,
                accountStatus: nextStatus,
                approvalStatus: nextStatus === 'Active' ? 'Approved' : nextStatus,
              }
            : null
        )
      }
    } catch (err) {
      console.error('Admin status update error:', err?.code, err?.message, err)
      notify(err?.message || 'Unable to update employee status.')
    } finally {
      setBusyId('')
    }
  }

  const navItems = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'employees', label: 'Employee Management', icon: Users },
    {
      key: 'requests',
      label: 'Access Requests',
      icon: UserPlus,
      badge: stats.pendingRequests,
    },
    { key: 'products', label: 'Products Overview', icon: ShoppingBag },
    { key: 'orders', label: 'Order Overview', icon: ClipboardList },
    { key: 'logs', label: 'Activity Logs', icon: Activity },
    { key: 'settings', label: 'Settings', icon: Settings },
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
              <span>ADMIN PORTAL</span>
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
          <AvatarBadge src={user.photoURL} name={user.displayName || 'RVN Admin'} size={44} />
          <div className="rvn-portal-user-meta">
            <strong>{user.displayName || 'RVN Admin'}</strong>
            <small>{user.email}</small>
            <span className="rvn-role-chip admin">Authorized Admin</span>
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
              <span className="eyebrow">RVN SUPERMARKET CONTROL CENTER</span>
              <h2>{navItems.find((n) => n.key === tab)?.label || 'Admin Dashboard'}</h2>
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
                clearAllNotifications(current, { uid: user.uid, isAdmin: true })
              }}
            />
          </div>
        </header>

        <main className="rvn-portal-content">
          {permissionError && (
            <div className="rvn-gate-alert rejected" style={{ marginBottom: 18 }}>
              <AlertTriangle size={20} />
              <div>
                <strong>Firebase Permissions Error</strong>
                <p>{permissionError}</p>
              </div>
            </div>
          )}
          {tab === 'dashboard' && (
            <AdminDashboardTab
              stats={stats}
              requests={requests}
              products={products}
              orders={orders}
              users={users}
              logs={logs}
              lowStockThreshold={lowStockThreshold}
              busyId={busyId}
              onApprove={handleApprove}
              onReject={(r) => setRejectTarget(r)}
              onNavigate={switchTab}
              onSelectOrder={(o) => {
                setTab('orders')
                setSelectedOrder(o)
              }}
            />
          )}

          {tab === 'employees' && (
            <EmployeeManagementTab
              employees={employees}
              requests={requests}
              logs={logs}
              orders={orders}
              busyId={busyId}
              selectedEmployee={selectedEmployee}
              setSelectedEmployee={setSelectedEmployee}
              onStatusChange={handleEmployeeStatusChange}
              onApprove={handleApprove}
              onReject={(r) => setRejectTarget(r)}
            />
          )}

          {tab === 'requests' && (
            <AccessRequestsTab
              requests={requests}
              busyId={busyId}
              onApprove={handleApprove}
              onReject={(r) => setRejectTarget(r)}
            />
          )}

          {tab === 'products' && (
            <AdminProductsTab products={products} lowStockThreshold={lowStockThreshold} />
          )}

          {tab === 'orders' && (
            <AdminOrdersTab
              orders={orders}
              users={users}
              selectedOrder={selectedOrder}
              setSelectedOrder={setSelectedOrder}
              adminActor={adminActor}
              notify={notify}
            />
          )}

          {tab === 'logs' && <ActivityLogsTab logs={logs} />}

          {tab === 'settings' && (
            <AdminSettingsTab
              user={user}
              settings={settings}
              theme={theme}
              setTheme={setTheme}
              notify={notify}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="toast">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}

      {rejectTarget && (
        <div className="modal-backdrop">
          <div className="confirm-modal">
            <XCircle size={32} color="#c34d4d" />
            <h2>Reject Access Request?</h2>
            <p>
              Reject Employee Portal access for <b>{rejectTarget.name}</b> ({rejectTarget.email}).
            </p>
            <textarea
              className="rvn-modal-textarea"
              placeholder="Optional rejection reason..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setRejectTarget(null)
                  setRejectReason('')
                }}
              >
                CANCEL
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={busyId === rejectTarget.uid}
                onClick={handleRejectConfirm}
              >
                {busyId === rejectTarget.uid ? 'REJECTING...' : 'CONFIRM REJECT'}
              </button>
            </div>
          </div>
        </div>
      )}

      {logoutConfirm && (
        <ConfirmDialog
          title="Logout of RVN Admin Portal?"
          message="You can sign in again anytime using your authorized admin account."
          confirmLabel="LOGOUT"
          onCancel={() => setLogoutConfirm(false)}
          onConfirm={onLogout}
        />
      )}
    </div>
  )
}

function AdminDashboardTab({
  stats,
  requests,
  products,
  orders,
  users = [],
  logs,
  lowStockThreshold,
  busyId,
  onApprove,
  onReject,
  onNavigate,
  onSelectOrder,
}) {
  const usersByUid = useMemo(() => {
    const map = {}
    users.forEach((u) => {
      if (u.uid || u.id) map[u.uid || u.id] = u
    })
    return map
  }, [users])
  const getCustomerName = (o) => {
    const fbUser = usersByUid[o.userId]
    return (
      o.customerName ||
      o.deliveryAddress?.name ||
      fbUser?.fullName ||
      fbUser?.name ||
      'Customer'
    )
  }
  const pendingReqs = requests.filter((r) =>
    isPendingRequestStatus(r.approvalStatus || r.status)
  )
  const lowStockProducts = products.filter((p) => Number(p.stock || 0) <= lowStockThreshold)

  const metricCards = [
    { label: 'Total Employees', value: stats.totalEmployees, tone: 'green', icon: Users },
    { label: 'Active Employees', value: stats.activeEmployees, tone: 'green', icon: UserCheck },
    {
      label: 'Pending Employee Requests',
      value: stats.pendingRequests,
      tone: 'orange',
      icon: UserPlus,
    },
    {
      label: 'Rejected Employee Requests',
      value: stats.rejectedRequests,
      tone: 'red',
      icon: XCircle,
    },
    { label: 'Total Products', value: stats.totalProducts, tone: 'green', icon: ShoppingBag },
    { label: 'Total Stock', value: stats.totalStock, tone: 'orange', icon: Package },
    { label: 'Total Customers', value: stats.totalCustomers, tone: 'green', icon: Users },
    { label: 'Total Orders', value: stats.totalOrders, tone: 'green', icon: ClipboardList },
    { label: 'Pending Orders', value: stats.pendingOrders, tone: 'orange', icon: AlertTriangle },
    { label: 'Delivered Orders', value: stats.deliveredOrders, tone: 'green', icon: CheckCircle2 },
    { label: 'Cancelled Orders', value: stats.cancelledOrders, tone: 'red', icon: XCircle },
  ]

  return (
    <div className="rvn-stack">
      <div className="rvn-stat-grid">
        {metricCards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className={`rvn-stat-card tone-${card.tone}`}>
              <div className="rvn-stat-icon">
                <Icon size={20} />
              </div>
              <div>
                <span>{card.label}</span>
                <strong>{card.value}</strong>
              </div>
            </div>
          )
        })}
      </div>

      <div className="rvn-two-col">
        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Pending Employee Requests</h3>
              <small>{pendingReqs.length} awaiting admin decision</small>
            </div>
            <button type="button" className="rvn-link-btn" onClick={() => onNavigate('requests')}>
              View All
            </button>
          </div>
          {!pendingReqs.length ? (
            <p className="rvn-empty-hint">No pending employee access requests.</p>
          ) : (
            <div className="rvn-mini-list">
              {pendingReqs.slice(0, 4).map((req) => (
                <div key={req.uid} className="rvn-mini-row">
                  <AvatarBadge src={req.photoURL} name={req.name} size={40} />
                  <div className="rvn-mini-info">
                    <strong>{req.name}</strong>
                    <small>{req.email}</small>
                  </div>
                  <div className="rvn-mini-actions">
                    <button
                      type="button"
                      className="rvn-btn-sm approve"
                      disabled={busyId === req.uid}
                      onClick={() => onApprove(req)}
                    >
                      APPROVE
                    </button>
                    <button
                      type="button"
                      className="rvn-btn-sm reject"
                      disabled={busyId === req.uid}
                      onClick={() => onReject(req)}
                    >
                      REJECT
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Low Stock &amp; Inventory Alerts</h3>
              <small>Threshold: {lowStockThreshold} units or fewer</small>
            </div>
            <button type="button" className="rvn-link-btn" onClick={() => onNavigate('products')}>
              Products Overview
            </button>
          </div>
          {!lowStockProducts.length ? (
            <p className="rvn-empty-hint">All products have healthy inventory levels.</p>
          ) : (
            <div className="rvn-mini-list">
              {lowStockProducts.slice(0, 5).map((p) => (
                <div key={p.docId} className="rvn-mini-row">
                  <img src={p.image} alt={p.name} className="rvn-thumb" />
                  <div className="rvn-mini-info">
                    <strong>{p.name}</strong>
                    <small>{p.category}</small>
                  </div>
                  <StatusBadge status={p.stock <= 0 ? 'Out of Stock' : `${p.stock} left`} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="rvn-two-col">
        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Recent Orders</h3>
              <small>Live customer checkout stream</small>
            </div>
            <button type="button" className="rvn-link-btn" onClick={() => onNavigate('orders')}>
              Monitor Orders
            </button>
          </div>
          {!orders.length ? (
            <p className="rvn-empty-hint">No customer orders recorded yet.</p>
          ) : (
            <div className="rvn-table-wrap">
              <table className="rvn-table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Customer Name</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 5).map((o) => (
                    <tr key={o.orderId} className="clickable" onClick={() => onSelectOrder(o)}>
                      <td className="rvn-mono">#{String(o.orderId).slice(-7)}</td>
                      <td>{getCustomerName(o)}</td>
                      <td>
                        <b>₹{o.totalAmount}</b>
                      </td>
                      <td>
                        <StatusBadge status={normalizeOrderStatus(o.orderStatus)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <h3>Recent Employee Activity</h3>
              <small>Audited actions across store &amp; orders</small>
            </div>
            <button type="button" className="rvn-link-btn" onClick={() => onNavigate('logs')}>
              Full Logs
            </button>
          </div>
          {!logs.length ? (
            <p className="rvn-empty-hint">No activity recorded yet.</p>
          ) : (
            <div className="rvn-mini-list">
              {logs.slice(0, 5).map((log) => (
                <div key={log.id} className="rvn-mini-row">
                  <div className="rvn-mini-info">
                    <strong>
                      {log.action} · <span className="rvn-mono">{log.employeeId}</span>
                    </strong>
                    <small>{log.details || `${log.employeeName} (${log.relatedId})`}</small>
                  </div>
                  <small className="rvn-muted">{formatDateTime(log.createdAt)}</small>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function EmployeeManagementTab({
  employees,
  requests = [],
  logs,
  orders,
  busyId,
  selectedEmployee,
  setSelectedEmployee,
  onStatusChange,
  onApprove,
  onReject,
}) {
  const [subTab, setSubTab] = useState('employees')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const pendingCount = requests.filter((r) =>
    isPendingRequestStatus(r.approvalStatus || r.status)
  ).length

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter((emp) => {
      const st = emp.accountStatus || emp.status || 'Active'
      if (statusFilter !== 'All' && st !== statusFilter) return false
      if (!q) return true
      return (
        String(emp.name || '').toLowerCase().includes(q) ||
        String(emp.employeeId || '').toLowerCase().includes(q) ||
        String(emp.email || '').toLowerCase().includes(q)
      )
    })
  }, [employees, search, statusFilter])

  return (
    <div className="rvn-stack">
      <div className="rvn-subtabs">
        <button
          type="button"
          className={subTab === 'employees' ? 'active' : ''}
          onClick={() => setSubTab('employees')}
        >
          Approved Employees ({employees.length})
        </button>
        <button
          type="button"
          className={subTab === 'requests' ? 'active' : ''}
          onClick={() => setSubTab('requests')}
        >
          Employee Access Requests
          {pendingCount > 0 && <span className="rvn-nav-badge">{pendingCount}</span>}
        </button>
      </div>

      {subTab === 'requests' ? (
        <AccessRequestsTab
          requests={requests}
          busyId={busyId}
          onApprove={onApprove}
          onReject={onReject}
        />
      ) : (
        <>
          <div className="rvn-toolbar">
        <div className="rvn-search-input">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employees by name, ID (RVN-EMP-001), or email..."
          />
        </div>
        <div className="rvn-filter-pills">
          {['All', 'Active', 'Suspended', 'Revoked'].map((st) => (
            <button
              key={st}
              type="button"
              className={statusFilter === st ? 'active' : ''}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {!filtered.length ? (
        <div className="rvn-panel rvn-empty-box">
          <Users size={42} />
          <h3>No Employees Found</h3>
          <p>Approved `.rvn@gmail.com` staff profiles will appear here.</p>
        </div>
      ) : (
        <div className="rvn-employee-grid">
          {filtered.map((emp) => {
            const isActive = isEmployeeRecordActive(emp)
            return (
              <article key={emp.uid} className="rvn-emp-card">
                <div className="rvn-emp-card-top">
                  <AvatarBadge src={emp.photoURL} name={emp.name} size={60} />
                  <div>
                    <span className="rvn-mono rvn-emp-id">{emp.employeeId}</span>
                    <h3>{emp.name}</h3>
                    <small>{emp.email}</small>
                  </div>
                  <StatusBadge status={emp.status || 'Active'} />
                </div>

                <div className="rvn-emp-meta">
                  <div>
                    <span>Account Created</span>
                    <b>{formatDateShort(emp.createdAt || emp.approvedAt)}</b>
                  </div>
                  <div>
                    <span>Last Active</span>
                    <b>{emp.lastActiveAt ? formatDateTime(emp.lastActiveAt) : 'Not yet active'}</b>
                  </div>
                </div>

                <div className="rvn-emp-actions">
                  <button
                    type="button"
                    className="rvn-btn-outline"
                    onClick={() => setSelectedEmployee(emp)}
                  >
                    <Eye size={15} /> View Details
                  </button>
                  {isActive ? (
                    <>
                      <button
                        type="button"
                        className="rvn-btn-warn"
                        disabled={busyId === emp.uid}
                        onClick={() => onStatusChange(emp, 'Suspended')}
                      >
                        Suspend
                      </button>
                      <button
                        type="button"
                        className="rvn-btn-danger"
                        disabled={busyId === emp.uid}
                        onClick={() => onStatusChange(emp, 'Revoked')}
                      >
                        Revoke
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="rvn-btn-success"
                        disabled={busyId === emp.uid}
                        onClick={() => onStatusChange(emp, 'Active')}
                      >
                        Reactivate
                      </button>
                      {emp.status !== 'Revoked' && (
                        <button
                          type="button"
                          className="rvn-btn-danger"
                          disabled={busyId === emp.uid}
                          onClick={() => onStatusChange(emp, 'Revoked')}
                        >
                          Revoke
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {selectedEmployee && (
        <div className="modal-backdrop">
          <div className="rvn-detail-modal">
            <button
              type="button"
              className="modal-close"
              onClick={() => setSelectedEmployee(null)}
            >
              <X />
            </button>
            <div className="rvn-modal-profile-head">
              <AvatarBadge
                src={selectedEmployee.photoURL}
                name={selectedEmployee.name}
                size={72}
              />
              <div>
                <span className="eyebrow">EMPLOYEE PROFILE DETAILS</span>
                <h2>{selectedEmployee.name}</h2>
                <p>
                  <span className="rvn-mono">{selectedEmployee.employeeId}</span> ·{' '}
                  {selectedEmployee.email}
                </p>
                <StatusBadge status={selectedEmployee.status} />
              </div>
            </div>

            <div className="rvn-kv-grid">
              <div>
                <span>Employee ID</span>
                <b className="rvn-mono">{selectedEmployee.employeeId}</b>
              </div>
              <div>
                <span>Access Status</span>
                <b>{selectedEmployee.status}</b>
              </div>
              <div>
                <span>Account Creation Date</span>
                <b>{formatDateTime(selectedEmployee.createdAt || selectedEmployee.approvedAt)}</b>
              </div>
              <div>
                <span>Approved Date</span>
                <b>{formatDateTime(selectedEmployee.approvedAt)}</b>
              </div>
              <div>
                <span>Last Active Date</span>
                <b>
                  {selectedEmployee.lastActiveAt
                    ? formatDateTime(selectedEmployee.lastActiveAt)
                    : 'Not yet active'}
                </b>
              </div>
              <div>
                <span>Orders Handled</span>
                <b>
                  {
                    orders.filter(
                      (o) => o.assignedEmployeeId === selectedEmployee.employeeId
                    ).length
                  }
                </b>
              </div>
            </div>

            <div className="rvn-modal-section">
              <h4>Recent Actions by {selectedEmployee.name}</h4>
              <div className="rvn-mini-list">
                {logs
                  .filter(
                    (l) =>
                      l.uid === selectedEmployee.uid ||
                      l.employeeId === selectedEmployee.employeeId
                  )
                  .slice(0, 6)
                  .map((l) => (
                    <div key={l.id} className="rvn-mini-row">
                      <div className="rvn-mini-info">
                        <strong>{l.action}</strong>
                        <small>{l.details}</small>
                      </div>
                      <small>{formatDateTime(l.createdAt)}</small>
                    </div>
                  ))}
                {logs.filter(
                  (l) =>
                    l.uid === selectedEmployee.uid ||
                    l.employeeId === selectedEmployee.employeeId
                ).length === 0 && <p className="rvn-empty-hint">No logged actions yet.</p>}
              </div>
            </div>

            <div className="rvn-modal-footer">
              {isEmployeeRecordActive(selectedEmployee) ? (
                <>
                  <button
                    type="button"
                    className="rvn-btn-warn"
                    disabled={busyId === selectedEmployee.uid}
                    onClick={() => onStatusChange(selectedEmployee, 'Suspended')}
                  >
                    Suspend Employee
                  </button>
                  <button
                    type="button"
                    className="rvn-btn-danger"
                    disabled={busyId === selectedEmployee.uid}
                    onClick={() => onStatusChange(selectedEmployee, 'Revoked')}
                  >
                    Revoke Portal Access
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="primary"
                  disabled={busyId === selectedEmployee.uid}
                  onClick={() => onStatusChange(selectedEmployee, 'Active')}
                >
                  Approve / Reactivate Access
                </button>
              )}
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}

function AccessRequestsTab({ requests, busyId, onApprove, onReject }) {
  const [filter, setFilter] = useState('Pending')
  const matchesFilter = (req, f) => {
    const st = req.approvalStatus || req.status || 'Pending'
    if (f === 'All') return true
    if (f === 'Pending') return isPendingRequestStatus(st)
    return st === f
  }
  const filtered = requests.filter((r) => matchesFilter(r, filter))

  return (
    <div className="rvn-stack">
      <div className="rvn-section-banner">
        <div>
          <span className="eyebrow">NEW EMPLOYEE ACCESS REQUESTS</span>
          <h3>Review Staff Portal Applications</h3>
          <p>
            Approve authorized <code>.rvn@gmail.com</code> employees to generate a unique Employee
            ID (e.g., <code>RVN-EMP-001</code>) and grant access.
          </p>
        </div>
        <div className="rvn-filter-pills">
          {['Pending', 'Approved', 'Rejected', 'All'].map((st) => (
            <button
              key={st}
              type="button"
              className={filter === st ? 'active' : ''}
              onClick={() => setFilter(st)}
            >
              {st} ({requests.filter((r) => matchesFilter(r, st)).length})
            </button>
          ))}
        </div>
      </div>

      {!filtered.length ? (
        <div className="rvn-panel rvn-empty-box">
          <UserPlus size={42} />
          <h3>No Requests in "{filter}"</h3>
          <p>New `.rvn@gmail.com` sign-ins will automatically appear here for your approval.</p>
        </div>
      ) : (
        <div className="rvn-request-grid">
          {filtered.map((req) => {
            const reqStatus = req.approvalStatus || req.status || 'Pending'
            return (
              <article key={req.uid} className="rvn-request-card">
                <div className="rvn-emp-card-top">
                  <AvatarBadge src={req.photoURL} name={req.name} size={56} />
                  <div>
                    <h3>{req.name}</h3>
                    <small>{req.email}</small>
                  </div>
                  <StatusBadge status={reqStatus} />
                </div>

                <div className="rvn-emp-meta">
                  <div>
                    <span>Employee UID</span>
                    <b className="rvn-mono" style={{ fontSize: 11 }}>{req.uid}</b>
                  </div>
                  <div>
                    <span>Employee ID</span>
                    <b className="rvn-mono">
                      {req.employeeId || 'Generated on approval'}
                    </b>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span>Request Date</span>
                    <b>{formatDateTime(req.requestedAt)}</b>
                  </div>
                </div>

                <div className="rvn-request-actions">
                  <button
                    type="button"
                    className="rvn-btn-success"
                    disabled={busyId === req.uid || reqStatus === 'Approved'}
                    onClick={() => onApprove(req)}
                  >
                    <CheckCircle2 size={16} />
                    {busyId === req.uid ? 'APPROVING...' : 'APPROVE'}
                  </button>
                  <button
                    type="button"
                    className="rvn-btn-danger"
                    disabled={busyId === req.uid || reqStatus === 'Rejected'}
                    onClick={() => onReject(req)}
                  >
                    <XCircle size={16} />
                    REJECT
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

function AdminProductsTab({ products, lowStockThreshold }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      const stock = Number(p.stock || 0)
      if (filter === 'Low Stock' && (stock <= 0 || stock > lowStockThreshold)) return false
      if (filter === 'Out of Stock' && stock > 0) return false
      if (!q) return true
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.productId || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q)
      )
    })
  }, [products, search, filter, lowStockThreshold])

  return (
    <div className="rvn-stack">
      <div className="rvn-toolbar">
        <div className="rvn-search-input">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, product ID, or category..."
          />
        </div>
        <div className="rvn-filter-pills">
          {['All', 'Low Stock', 'Out of Stock'].map((f) => (
            <button
              key={f}
              type="button"
              className={filter === f ? 'active' : ''}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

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
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <p className="rvn-empty-hint">No matching products found.</p>}
        </div>
      </div>
    </div>
  )
}

function AdminOrdersTab({ orders, users = [], selectedOrder, setSelectedOrder, adminActor, notify }) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [statusHistory, setStatusHistory] = useState([])
  const [updating, setUpdating] = useState(false)

  const usersByUid = useMemo(() => {
    const map = {}
    users.forEach((u) => {
      if (u.uid || u.id) map[u.uid || u.id] = u
    })
    return map
  }, [users])

  const getCustomerName = (o) => {
    const fbUser = usersByUid[o?.userId]
    return (
      o?.customerName ||
      o?.deliveryAddress?.name ||
      fbUser?.fullName ||
      fbUser?.name ||
      'Customer'
    )
  }

  useEffect(() => {
    if (!selectedOrder?.orderId) {
      setStatusHistory([])
      return
    }
    return subscribeOrderStatusHistory(selectedOrder.orderId, setStatusHistory)
  }, [selectedOrder?.orderId])

  useEffect(() => {
    if (!selectedOrder) return
    const latest = orders.find((o) => o.orderId === selectedOrder.orderId)
    if (latest) setSelectedOrder(latest)
  }, [orders])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      const normalized = normalizeOrderStatus(o.orderStatus)
      if (statusFilter !== 'All' && normalized !== statusFilter) return false
      if (!q) return true
      return (
        String(o.orderId || '').toLowerCase().includes(q) ||
        getCustomerName(o).toLowerCase().includes(q) ||
        String(o.customerEmail || '').toLowerCase().includes(q) ||
        String(o.assignedEmployeeId || '').toLowerCase().includes(q)
      )
    })
  }, [orders, search, statusFilter])

  const handleAdminStatusChange = async (nextStatus) => {
    if (!selectedOrder) return
    setUpdating(true)
    try {
      await updateOrderStatusTransaction({
        orderId: selectedOrder.orderId,
        nextStatus,
        actor: adminActor,
        allowAdminOverride: true,
      })
      notify(`Order updated to ${nextStatus}`)
    } catch (err) {
      notify(err?.message || 'Unable to update order.')
    } finally {
      setUpdating(false)
    }
  }

  if (selectedOrder) {
    const currentStatus = normalizeOrderStatus(selectedOrder.orderStatus)
    return (
      <div className="rvn-stack">
        <button
          type="button"
          className="rvn-back-btn"
          onClick={() => setSelectedOrder(null)}
        >
          <ArrowLeft size={16} /> Back to Order Overview
        </button>

        <div className="rvn-panel">
          <div className="rvn-panel-head">
            <div>
              <span className="eyebrow">ADMIN ORDER MONITORING</span>
              <h3>Order #{selectedOrder.orderId}</h3>
              <small>Placed on {formatDateTime(selectedOrder.createdAt)}</small>
            </div>
            <StatusBadge status={currentStatus} />
          </div>

          <OrderTrackingTimeline status={currentStatus} showCustomerMessage={false} />

          <div className="rvn-two-col" style={{ marginTop: 20 }}>
            <div className="rvn-info-box">
              <h4>Customer &amp; Delivery Address</h4>
              <p>
                <b>Customer Name:</b>{' '}
                {getCustomerName(selectedOrder)}
              </p>
              <p>
                <b>Email:</b> {selectedOrder.customerEmail || 'Not provided'}
              </p>
              <p>
                <b>Phone:</b>{' '}
                {selectedOrder.customerPhone || selectedOrder.deliveryAddress?.phone || 'Not provided'}
              </p>
              <p>
                <b>Delivery Address:</b>{' '}
                {selectedOrder.deliveryAddress?.address || 'Not provided'}
              </p>
            </div>

            <div className="rvn-info-box">
              <h4>Order &amp; Employee Handling Summary</h4>
              <p>
                <b>Total Amount:</b> ₹{selectedOrder.totalAmount}
              </p>
              <p>
                <b>Payment Status:</b> {selectedOrder.paymentStatus || 'Paid'} (
                {selectedOrder.paymentMethod || 'Online'})
              </p>
              <p>
                <b>Handled By:</b>{' '}
                {selectedOrder.assignedEmployeeName
                  ? `${selectedOrder.assignedEmployeeName} (${selectedOrder.assignedEmployeeId})`
                  : 'Unassigned yet'}
              </p>
              <div className="rvn-admin-override">
                <label>Admin Authorized Status Action</label>
                <div className="rvn-override-btns">
                  {[
                    ORDER_STATUS.PLACED,
                    ORDER_STATUS.PACKED,
                    ORDER_STATUS.OUT_FOR_DELIVERY,
                    ORDER_STATUS.DELIVERED,
                    ORDER_STATUS.CANCELLED,
                  ].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={updating || currentStatus === st}
                      className={currentStatus === st ? 'active' : ''}
                      onClick={() => handleAdminStatusChange(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="rvn-table-wrap" style={{ marginTop: 18 }}>
            <table className="rvn-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Quantity</th>
                  <th>Unit Price</th>
                  <th>Line Total</th>
                </tr>
              </thead>
              <tbody>
                {(selectedOrder.products || []).map((item, idx) => (
                  <tr key={item.id || idx}>
                    <td>
                      <div className="rvn-table-product">
                        <img src={item.image} alt={item.name} />
                        <strong>{item.name}</strong>
                      </div>
                    </td>
                    <td>{item.qty}</td>
                    <td>₹{item.price}</td>
                    <td>
                      <b>₹{item.price * item.qty}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rvn-modal-section">
            <h4>Order Status History</h4>
            {!statusHistory.length ? (
              <p className="rvn-empty-hint">No status transition entries logged yet.</p>
            ) : (
              <div className="rvn-mini-list">
                {statusHistory.map((h) => (
                  <div key={h.id} className="rvn-mini-row">
                    <div className="rvn-mini-info">
                      <strong>{h.status}</strong>
                      <small>
                        Updated by {h.updatedByName || h.updatedBy} ({h.updatedByRole || 'staff'})
                      </small>
                    </div>
                    <small>{formatDateTime(h.updatedAt)}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="rvn-stack">
      <div className="rvn-toolbar">
        <div className="rvn-search-input">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order ID, customer name, email, or employee ID..."
          />
        </div>
        <div className="rvn-filter-pills">
          {[
            'All',
            ORDER_STATUS.PLACED,
            ORDER_STATUS.PACKED,
            ORDER_STATUS.OUT_FOR_DELIVERY,
            ORDER_STATUS.DELIVERED,
            ORDER_STATUS.CANCELLED,
          ].map((st) => (
            <button
              key={st}
              type="button"
              className={statusFilter === st ? 'active' : ''}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="rvn-panel">
        <div className="rvn-table-wrap">
          <table className="rvn-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer Name</th>
                <th>Items</th>
                <th>Total</th>
                <th>Handled By</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.orderId} className="clickable" onClick={() => setSelectedOrder(o)}>
                  <td className="rvn-mono">#{String(o.orderId).slice(-8)}</td>
                  <td>
                    <div>
                      <strong>{getCustomerName(o)}</strong>
                      <div className="rvn-muted" style={{ fontSize: 11 }}>
                        {o.customerEmail || o.deliveryAddress?.phone || ''}
                      </div>
                    </div>
                  </td>
                  <td>{(o.products || []).reduce((n, i) => n + Number(i.qty || 0), 0)} items</td>
                  <td>
                    <b>₹{o.totalAmount}</b>
                  </td>
                  <td>
                    {o.assignedEmployeeId ? (
                      <span className="rvn-mono">{o.assignedEmployeeId}</span>
                    ) : (
                      <span className="rvn-muted">Unassigned</span>
                    )}
                  </td>
                  <td>{formatDateTime(o.createdAt)}</td>
                  <td>
                    <StatusBadge status={normalizeOrderStatus(o.orderStatus)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <p className="rvn-empty-hint">No orders match the current filter.</p>}
        </div>
      </div>
    </div>
  )
}

function ActivityLogsTab({ logs }) {
  const [search, setSearch] = useState('')
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return logs
    return logs.filter(
      (l) =>
        String(l.employeeName || '').toLowerCase().includes(q) ||
        String(l.employeeId || '').toLowerCase().includes(q) ||
        String(l.action || '').toLowerCase().includes(q) ||
        String(l.relatedId || '').toLowerCase().includes(q) ||
        String(l.details || '').toLowerCase().includes(q)
    )
  }, [logs, search])

  return (
    <div className="rvn-stack">
      <div className="rvn-toolbar">
        <div className="rvn-search-input">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter activity logs by employee, action, product ID, or order ID..."
          />
        </div>
      </div>

      <div className="rvn-panel">
        <div className="rvn-table-wrap">
          <table className="rvn-table">
            <thead>
              <tr>
                <th>Employee Name</th>
                <th>Employee ID</th>
                <th>Action</th>
                <th>Related ID</th>
                <th>Details</th>
                <th>Date &amp; Time</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id}>
                  <td>
                    <strong>{l.employeeName}</strong>
                  </td>
                  <td className="rvn-mono">{l.employeeId}</td>
                  <td>
                    <StatusBadge status={l.action} />
                  </td>
                  <td className="rvn-mono">{l.relatedId || '—'}</td>
                  <td>{l.details || '—'}</td>
                  <td>{formatDateTime(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <p className="rvn-empty-hint">No activity logs recorded yet.</p>}
        </div>
      </div>
    </div>
  )
}

function AdminSettingsTab({ user, settings, theme, setTheme, notify }) {
  const [threshold, setThreshold] = useState(
    String(settings?.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)
  )
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setThreshold(String(settings?.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD))
  }, [settings?.lowStockThreshold])

  const saveSettings = async (e) => {
    e.preventDefault()
    const num = Math.max(1, Math.min(100, Math.floor(Number(threshold) || 10)))
    setSaving(true)
    try {
      await updateStoreSettings({ lowStockThreshold: num })
      notify(`Store settings saved (Low stock alert threshold: ${num})`)
    } catch (err) {
      notify(err?.message || 'Unable to save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rvn-two-col">
      <section className="rvn-panel">
        <div className="rvn-panel-head">
          <div>
            <h3>Security &amp; Admin Allowlist</h3>
            <small>Server-verified access control configuration</small>
          </div>
          <ShieldCheck size={22} color="#08783a" />
        </div>
        <div className="rvn-kv-grid">
          <div>
            <span>Authorized Admin Email</span>
            <b className="rvn-mono">{ADMIN_EMAIL}</b>
          </div>
          <div>
            <span>Signed In Account</span>
            <b>{user.email}</b>
          </div>
          <div>
            <span>Employee Domain Rule</span>
            <b>*.rvn@gmail.com (Approval Required)</b>
          </div>
          <div>
            <span>Verification Layer</span>
            <b>Firestore Security Rules + Custom Claims</b>
          </div>
        </div>
      </section>

      <section className="rvn-panel">
        <div className="rvn-panel-head">
          <div>
            <h3>Store &amp; Appearance Settings</h3>
            <small>Configure low stock threshold &amp; portal theme</small>
          </div>
        </div>
        <form onSubmit={saveSettings} className="rvn-form-stack">
          <label>
            Low Stock Alert Threshold (Units)
            <input
              type="number"
              min="1"
              max="100"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </label>
          <div className="rvn-theme-row">
            <span>Portal Appearance</span>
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
          </div>
          <button type="submit" className="primary" disabled={saving}>
            {saving ? 'SAVING...' : 'SAVE SETTINGS'}
          </button>
        </form>
      </section>
    </div>
  )
}
