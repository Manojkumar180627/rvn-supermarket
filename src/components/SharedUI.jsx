import React, { useEffect, useRef, useState } from 'react'
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  LogOut,
  PackageCheck,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react'
import {
  ORDER_STATUS,
  ORDER_TIMELINE_STEPS,
  formatDateTime,
  getCustomerStatusMessage,
  getOrderTimelineIndex,
  normalizeOrderStatus,
} from '../constants.js'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error) {
    console.error('RVN render error:', error)
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="empty-cart">
          <h1>RVN Supermarket</h1>
          <p>The page could not be loaded.</p>
          <button className="primary" onClick={() => window.location.reload()}>
            RELOAD WEBSITE
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export function Logo() {
  return (
    <div className="logo">
      <div className="logo-cart">🛒</div>
      <span className="leaf">🍃</span>
    </div>
  )
}

export function Splash() {
  return (
    <div className="splash">
      <Logo />
      <h1>
        RVN <span>SUPERMARKET</span>
      </h1>
      <div className="loader">
        <i />
      </div>
    </div>
  )
}

export function AvatarBadge({ src, name = 'RVN', size = 44 }) {
  const [imgFailed, setImgFailed] = useState(false)
  const initials =
    String(name || 'R')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('') || 'R'

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={name}
        className="rvn-avatar-img"
        style={{ width: size, height: size }}
        onError={() => setImgFailed(true)}
        referrerPolicy="no-referrer"
      />
    )
  }
  return (
    <div
      className="rvn-avatar-fallback"
      style={{ width: size, height: size, fontSize: Math.max(13, Math.round(size * 0.38)) }}
    >
      {initials}
    </div>
  )
}

export function StatusBadge({ status }) {
  const normalized = String(status || '').trim()
  const key = normalized.toLowerCase().replace(/\s+/g, '-')
  return <span className={`rvn-badge rvn-badge-${key}`}>{normalized}</span>
}

export function OrderTrackingTimeline({ status, showCustomerMessage = true }) {
  const normalized = normalizeOrderStatus(status)
  const activeIdx = getOrderTimelineIndex(normalized)
  const customerMsg = getCustomerStatusMessage(normalized)

  if (normalized === ORDER_STATUS.CANCELLED) {
    return (
      <div className="rvn-timeline-cancelled">
        <XCircle size={18} />
        <div>
          <strong>Order Cancelled</strong>
          {showCustomerMessage && <span>{customerMsg}</span>}
        </div>
      </div>
    )
  }

  return (
    <div className="rvn-timeline-wrap">
      {showCustomerMessage && (
        <div className="rvn-timeline-banner">
          {normalized === ORDER_STATUS.DELIVERED ? (
            <CheckCircle2 size={16} />
          ) : normalized === ORDER_STATUS.OUT_FOR_DELIVERY ? (
            <Truck size={16} />
          ) : normalized === ORDER_STATUS.PACKED ? (
            <PackageCheck size={16} />
          ) : (
            <Clock size={16} />
          )}
          <span>{customerMsg}</span>
        </div>
      )}
      <div className="rvn-timeline">
        {ORDER_TIMELINE_STEPS.map((step, index) => {
          const completed = index <= activeIdx
          const current = index === activeIdx
          return (
            <div
              key={step.key}
              className={`rvn-timeline-step ${completed ? 'done' : ''} ${current ? 'current' : ''}`}
            >
              <div className="rvn-step-dot">
                {completed ? <CheckCircle2 size={14} /> : <span>{index + 1}</span>}
              </div>
              <span className="rvn-step-label">{step.label}</span>
              {index < ORDER_TIMELINE_STEPS.length - 1 && (
                <div className={`rvn-step-line ${index < activeIdx ? 'done' : ''}`} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'CONFIRM',
  cancelLabel = 'CANCEL',
  danger = true,
  icon = <LogOut size={30} />,
  onCancel,
  onConfirm,
  busy = false,
}) {
  return (
    <div className="modal-backdrop">
      <div className="confirm-modal">
        {icon}
        <h2>{title}</h2>
        <p>{message}</p>
        <div>
          <button className="secondary" type="button" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            className={danger ? 'danger-button' : 'primary'}
            type="button"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'PLEASE WAIT...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function NotificationBell({
  notifications = [],
  onMarkRead,
  onMarkAllRead,
  onClearAll,
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const unread = notifications.filter((n) => !n.read).length

  useEffect(() => {
    if (!open) return
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  return (
    <div className="rvn-notif-wrap" ref={wrapRef}>
      <button
        type="button"
        className="rvn-icon-pill"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
      >
        <Bell size={19} />
        {unread > 0 && <span className="rvn-notif-dot">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="rvn-notif-dropdown">
          <div className="rvn-notif-head">
            <div className="rvn-notif-head-left">
              <strong>Notifications</strong>
              <span>{unread} unread</span>
            </div>
            {notifications.length > 0 && (
              <div className="rvn-notif-actions">
                <button
                  type="button"
                  className={`rvn-notif-action-btn ${unread === 0 ? 'done' : ''}`}
                  onClick={() => onMarkAllRead?.()}
                  title="Mark all as read"
                  aria-label="Mark all as read"
                >
                  <CheckCheck size={16} />
                </button>
                <button
                  type="button"
                  className="rvn-notif-action-btn danger"
                  onClick={() => onClearAll?.()}
                  title="Delete all notifications"
                  aria-label="Delete all notifications"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
          </div>
          <div className="rvn-notif-list">
            {!notifications.length && <p className="rvn-notif-empty">No notifications yet.</p>}
            {notifications.slice(0, 12).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`rvn-notif-item ${item.read ? 'read' : 'unread'}`}
                onClick={() => onMarkRead?.(item.id)}
              >
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.message}</p>
                  <small>{formatDateTime(item.createdAt)}</small>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
