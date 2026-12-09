import React, { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, LogOut, ShieldAlert, XCircle } from 'lucide-react'
import { AvatarBadge, Logo, StatusBadge } from '../components/SharedUI.jsx'
import {
  formatDateTime,
  isEmployeeRecordActive,
  isPendingRequestStatus,
} from '../constants.js'
import {
  subscribeEmployeeRecord,
  subscribeEmployeeRequestRecord,
} from '../firebase.js'

export default function EmployeeAccessGate({
  user,
  initialGateStatus,
  initialRequest,
  initialEmployee,
  onApproved,
  onLogout,
}) {
  const [requestRecord, setRequestRecord] = useState(initialRequest)
  const [employeeRecord, setEmployeeRecord] = useState(initialEmployee)
  const [listenerError, setListenerError] = useState('')

  useEffect(() => {
    if (!user?.uid) return
    const handleErr = (err) => {
      console.error('Employee access listener error:', err?.code, err?.message, err)
      if (err?.code === 'permission-denied') {
        setListenerError(
          `Missing or insufficient permissions (${err.code}). Verify Firestore Security Rules are deployed.`
        )
      }
    }
    const unsubReq = subscribeEmployeeRequestRecord(
      user.uid,
      (req) => {
        if (req) setRequestRecord(req)
      },
      handleErr
    )
    const unsubEmp = subscribeEmployeeRecord(
      user.uid,
      (emp) => {
        setEmployeeRecord(emp)
      },
      handleErr
    )
    return () => {
      unsubReq()
      unsubEmp()
    }
  }, [user?.uid])

  const isApprovedActive = isEmployeeRecordActive(employeeRecord)

  useEffect(() => {
    if (!isApprovedActive || !employeeRecord) return
    const t = setTimeout(() => {
      onApproved(employeeRecord)
    }, 800)
    return () => clearTimeout(t)
  }, [isApprovedActive, employeeRecord, onApproved])

  const effectiveStatus = (() => {
    if (isApprovedActive) return 'Approved'
    const empSt = employeeRecord?.accountStatus || employeeRecord?.status
    if (empSt === 'Suspended') return 'Suspended'
    if (empSt === 'Revoked') return 'Revoked'
    const reqSt = requestRecord?.approvalStatus || requestRecord?.status
    if (reqSt === 'Rejected') return 'Rejected'
    return reqSt || initialGateStatus || 'Pending'
  })()

  const isPending = isPendingRequestStatus(effectiveStatus)
  const displayName =
    employeeRecord?.name || requestRecord?.name || user?.displayName || 'RVN Staff Member'
  const displayEmail = employeeRecord?.email || requestRecord?.email || user?.email || ''
  const displayPhoto = employeeRecord?.photoURL || requestRecord?.photoURL || user?.photoURL || ''
  const displayUid = employeeRecord?.uid || requestRecord?.uid || user?.uid || ''
  const requestDate = formatDateTime(requestRecord?.requestedAt || employeeRecord?.createdAt)

  return (
    <div className="rvn-gate-backdrop">
      <div className="rvn-gate-card">
        <div className="rvn-gate-header">
          <Logo />
          <div>
            <span className="eyebrow">EMPLOYEE PORTAL ACCESS</span>
            <h1>RVN Supermarket – Employee Access Request</h1>
          </div>
        </div>

        {listenerError && (
          <div className="rvn-gate-alert rejected">
            <AlertTriangle size={22} />
            <div>
              <strong>Firestore Permission Notice</strong>
              <p>{listenerError}</p>
            </div>
          </div>
        )}

        {effectiveStatus === 'Approved' && (
          <div className="rvn-gate-alert success">
            <CheckCircle2 size={22} />
            <div>
              <strong>Your Employee Portal access has been approved!</strong>
              <p>
                Employee ID: <b>{employeeRecord?.employeeId || requestRecord?.employeeId}</b>.
                Redirecting you to the Employee Portal...
              </p>
            </div>
          </div>
        )}

        {isPending && (
          <div className="rvn-gate-alert pending">
            <Clock size={22} />
            <div>
              <strong>Pending Admin Approval</strong>
              <p>
                "Your request to access the RVN Supermarket Employee Portal has been submitted
                successfully. Please wait for admin approval."
              </p>
            </div>
          </div>
        )}

        {effectiveStatus === 'Rejected' && (
          <div className="rvn-gate-alert rejected">
            <XCircle size={22} />
            <div>
              <strong>Your Employee Access Request Has Been Declined.</strong>
              <p>
                {requestRecord?.rejectionReason
                  ? `Reason: ${requestRecord.rejectionReason}`
                  : 'Your request to access the RVN Supermarket Employee Portal was declined by the Admin.'}
              </p>
            </div>
          </div>
        )}

        {(effectiveStatus === 'Suspended' || effectiveStatus === 'Revoked') && (
          <div className="rvn-gate-alert rejected">
            <ShieldAlert size={22} />
            <div>
              <strong>Employee Access {effectiveStatus}</strong>
              <p>
                Your Employee Portal access is currently <b>{effectiveStatus}</b> by the Admin.
                Protected employee operations are disabled.
              </p>
            </div>
          </div>
        )}

        <div className="rvn-gate-profile">
          <AvatarBadge src={displayPhoto} name={displayName} size={68} />
          <div className="rvn-gate-details">
            <div className="rvn-gate-row">
              <span>Employee Name</span>
              <b>{displayName}</b>
            </div>
            <div className="rvn-gate-row">
              <span>Email Address</span>
              <b>{displayEmail}</b>
            </div>
            <div className="rvn-gate-row">
              <span>Employee UID</span>
              <b className="rvn-mono">{displayUid}</b>
            </div>
            <div className="rvn-gate-row">
              <span>Request Date</span>
              <b>{requestDate}</b>
            </div>
            <div className="rvn-gate-row">
              <span>Access Status</span>
              <StatusBadge status={effectiveStatus} />
            </div>
            {(employeeRecord?.employeeId || requestRecord?.employeeId) && (
              <div className="rvn-gate-row">
                <span>Employee ID</span>
                <b className="rvn-mono">
                  {employeeRecord?.employeeId || requestRecord?.employeeId}
                </b>
              </div>
            )}
          </div>
        </div>

        <div className="rvn-gate-notice">
          <AlertTriangle size={16} />
          <span>
            For security, employee accounts ending in <code>.rvn@gmail.com</code> require explicit
            Admin verification before accessing inventory or customer orders.
          </span>
        </div>

        <div className="rvn-gate-actions">
          {effectiveStatus === 'Approved' && employeeRecord && (
            <button
              type="button"
              className="primary wide"
              onClick={() => onApproved(employeeRecord)}
            >
              ENTER EMPLOYEE PORTAL
            </button>
          )}
          <button type="button" className="secondary wide" onClick={onLogout}>
            <LogOut size={16} /> Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    </div>
  )
}
