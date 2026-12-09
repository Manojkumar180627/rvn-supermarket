const { onCall, HttpsError } = require('firebase-functions/v2/https')
const admin = require('firebase-admin')

admin.initializeApp()
const db = admin.firestore()

const ADMIN_EMAIL = 'mano0627mano@gmail.com'
const EMPLOYEE_EMAIL_REGEX = /^[^@\s]+\.rvn@gmail\.com$/i

function assertAdmin(auth) {
  if (!auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.')
  }
  const email = String(auth.token?.email || '').trim().toLowerCase()
  const verified = Boolean(auth.token?.email_verified)
  if (!verified || email !== ADMIN_EMAIL) {
    throw new HttpsError('permission-denied', 'Only the authorized RVN Admin can perform this action.')
  }
}

exports.syncRoleClaims = onCall(async (request) => {
  const auth = request.auth
  if (!auth) throw new HttpsError('unauthenticated', 'Authentication required.')

  const email = String(auth.token?.email || '').trim().toLowerCase()
  const verified = Boolean(auth.token?.email_verified)

  if (verified && email === ADMIN_EMAIL) {
    const now = new Date().toISOString()
    await admin.auth().setCustomUserClaims(auth.uid, { role: 'admin', admin: true })
    await db.collection('users').doc(auth.uid).set(
      {
        uid: auth.uid,
        email: ADMIN_EMAIL,
        role: 'admin',
        updatedAt: now,
      },
      { merge: true }
    )
    await db.collection('adminAllowlist').doc('primary').set(
      {
        email: ADMIN_EMAIL,
        uid: auth.uid,
        role: 'admin',
        updatedAt: now,
      },
      { merge: true }
    )
    return { role: 'admin' }
  }

  if (verified && email !== ADMIN_EMAIL && EMPLOYEE_EMAIL_REGEX.test(email)) {
    const empSnap = await db.collection('employees').doc(auth.uid).get()
    if (empSnap.exists) {
      const emp = empSnap.data()
      if (
        emp.status === 'Active' ||
        emp.status === 'Approved' ||
        (emp.approvalStatus === 'Approved' && emp.accountStatus === 'Active')
      ) {
        await admin.auth().setCustomUserClaims(auth.uid, {
          role: 'employee',
          employeeId: emp.employeeId,
        })
        return { role: 'employee', employeeId: emp.employeeId }
      }
    }
  }

  await admin.auth().setCustomUserClaims(auth.uid, { role: 'customer' })
  return { role: 'customer' }
})

exports.approveEmployeeRequest = onCall(async (request) => {
  assertAdmin(request.auth)
  const uid = String(request.data?.uid || '').trim()
  if (!uid) throw new HttpsError('invalid-argument', 'Employee UID is required.')

  const reqRef = db.collection('employeeRequests').doc(uid)
  const empRef = db.collection('employees').doc(uid)
  const counterRef = db.collection('counters').doc('employees')
  const userRef = db.collection('users').doc(uid)
  const now = new Date().toISOString()

  const reqSnap = await reqRef.get()
  if (!reqSnap.exists) {
    throw new HttpsError('not-found', 'Employee request not found.')
  }
  const reqData = reqSnap.data()
  const empEmail = String(reqData.email || '').trim().toLowerCase()
  if (!EMPLOYEE_EMAIL_REGEX.test(empEmail) || empEmail === ADMIN_EMAIL) {
    throw new HttpsError('failed-precondition', 'Only .rvn@gmail.com accounts can be approved as employees.')
  }

  const existingEmployees = await db.collection('employees').get()
  let maxNum = 0
  existingEmployees.forEach((docSnap) => {
    const m = /^RVN-EMP-(\d+)$/.exec(docSnap.data()?.employeeId || '')
    if (m) maxNum = Math.max(maxNum, Number(m[1]))
  })

  const result = await db.runTransaction(async (tx) => {
    const counterSnap = await tx.get(counterRef)
    const empSnap = await tx.get(empRef)
    const userSnap = await tx.get(userRef)
    let employeeId =
      (empSnap.exists ? empSnap.data()?.employeeId : null) ||
      reqData.employeeId ||
      null

    if (!employeeId) {
      const seq = counterSnap.exists ? Number(counterSnap.data().lastNumber || 0) : 0
      const nextNum = Math.max(seq, maxNum) + 1
      employeeId = `RVN-EMP-${String(nextNum).padStart(3, '0')}`
      tx.set(counterRef, { lastNumber: nextNum, updatedAt: now }, { merge: true })
    }

    tx.set(
      reqRef,
      {
        status: 'Approved',
        approvalStatus: 'Approved',
        employeeId,
        approvedAt: now,
        reviewedAt: now,
        reviewedBy: ADMIN_EMAIL,
        reviewedByUid: request.auth.uid,
      },
      { merge: true }
    )

    tx.set(
      empRef,
      {
        uid,
        employeeId,
        name: reqData.name || 'RVN Staff Member',
        email: reqData.email,
        photoURL: reqData.photoURL || '',
        role: 'employee',
        status: 'Active',
        accountStatus: 'Active',
        approvalStatus: 'Approved',
        approvedAt: now,
        approvedBy: ADMIN_EMAIL,
        createdAt:
          (empSnap.exists ? empSnap.data()?.createdAt : null) || reqData.requestedAt || now,
        lastActiveAt: empSnap.exists ? empSnap.data()?.lastActiveAt || null : null,
        reviewedBy: ADMIN_EMAIL,
      },
      { merge: true }
    )

    tx.set(
      userRef,
      {
        uid,
        fullName: reqData.name || (userSnap.exists ? userSnap.data()?.fullName : '') || 'RVN Staff Member',
        name: reqData.name || (userSnap.exists ? userSnap.data()?.name : '') || 'RVN Staff Member',
        email: reqData.email,
        photoURL: reqData.photoURL || (userSnap.exists ? userSnap.data()?.photoURL : '') || '',
        address: userSnap.exists ? userSnap.data()?.address || '' : '',
        role: 'employee',
        employeeId,
        accountStatus: 'Active',
        approvalStatus: 'Approved',
        updatedAt: now,
      },
      { merge: true }
    )

    const logRef = db.collection('activityLogs').doc()
    tx.set(logRef, {
      id: logRef.id,
      uid: request.auth.uid,
      employeeId: 'ADMIN',
      employeeName: 'RVN Admin',
      action: 'Employee approved',
      relatedId: employeeId,
      details: `Approved ${reqData.name} (${reqData.email}) as ${employeeId}`,
      createdAt: now,
    })

    return { employeeId, status: 'Active' }
  })

  await admin.auth().setCustomUserClaims(uid, {
    role: 'employee',
    employeeId: result.employeeId,
  })

  await db.collection('notifications').add({
    type: 'employee_approved',
    title: 'Employee Access Approved',
    message: `Welcome! Your Employee ID is ${result.employeeId}. You can now enter the Employee Portal.`,
    targetUid: uid,
    targetRole: 'employee_personal',
    relatedId: result.employeeId,
    read: false,
    createdAt: now,
  })

  return result
})

exports.rejectEmployeeRequest = onCall(async (request) => {
  assertAdmin(request.auth)
  const uid = String(request.data?.uid || '').trim()
  const reason = String(request.data?.reason || '').trim()
  if (!uid) throw new HttpsError('invalid-argument', 'Employee UID is required.')

  const now = new Date().toISOString()
  const reqRef = db.collection('employeeRequests').doc(uid)
  const reqSnap = await reqRef.get()
  if (!reqSnap.exists) throw new HttpsError('not-found', 'Employee request not found.')
  const reqData = reqSnap.data()

  const batch = db.batch()
  batch.set(
    reqRef,
    {
      status: 'Rejected',
      approvalStatus: 'Rejected',
      reviewedAt: now,
      reviewedBy: ADMIN_EMAIL,
      rejectionReason: reason,
    },
    { merge: true }
  )

  const empRef = db.collection('employees').doc(uid)
  const empSnap = await empRef.get()
  if (empSnap.exists) {
    batch.update(empRef, {
      status: 'Revoked',
      accountStatus: 'Revoked',
      approvalStatus: 'Rejected',
      updatedAt: now,
    })
  }

  batch.set(
    db.collection('users').doc(uid),
    { uid, role: 'rejected_employee', updatedAt: now },
    { merge: true }
  )

  const logRef = db.collection('activityLogs').doc()
  batch.set(logRef, {
    id: logRef.id,
    uid: request.auth.uid,
    employeeId: 'ADMIN',
    employeeName: 'RVN Admin',
    action: 'Employee rejected',
    relatedId: reqData.email || uid,
    details: `Rejected ${reqData.name} (${reqData.email})`,
    createdAt: now,
  })

  await batch.commit()
  await admin.auth().setCustomUserClaims(uid, { role: 'customer' })

  await db.collection('notifications').add({
    type: 'employee_rejected',
    title: 'Employee Access Rejected',
    message: reason || 'Your Employee Portal access request was not approved by the Admin.',
    targetUid: uid,
    targetRole: 'employee_personal',
    relatedId: uid,
    read: false,
    createdAt: now,
  })

  return { status: 'Rejected' }
})

exports.updateEmployeeAccess = onCall(async (request) => {
  assertAdmin(request.auth)
  const uid = String(request.data?.uid || '').trim()
  const status = String(request.data?.status || '').trim()
  if (!uid || !['Active', 'Suspended', 'Revoked'].includes(status)) {
    throw new HttpsError('invalid-argument', 'Valid UID and status (Active, Suspended, Revoked) required.')
  }

  const now = new Date().toISOString()
  const empRef = db.collection('employees').doc(uid)
  const empSnap = await empRef.get()
  if (!empSnap.exists) throw new HttpsError('not-found', 'Employee record not found.')
  const empData = empSnap.data()

  const batch = db.batch()
  batch.update(empRef, {
    status,
    accountStatus: status,
    approvalStatus: status === 'Active' ? 'Approved' : status,
    updatedAt: now,
    reviewedBy: ADMIN_EMAIL,
  })

  const reqRef = db.collection('employeeRequests').doc(uid)
  const reqSnap = await reqRef.get()
  if (reqSnap.exists) {
    batch.update(reqRef, {
      status: status === 'Active' ? 'Approved' : status,
      approvalStatus: status === 'Active' ? 'Approved' : status,
      reviewedAt: now,
    })
  }

  batch.set(
    db.collection('users').doc(uid),
    { uid, role: status === 'Active' ? 'employee' : 'restricted_employee', updatedAt: now },
    { merge: true }
  )

  const logRef = db.collection('activityLogs').doc()
  batch.set(logRef, {
    id: logRef.id,
    uid: request.auth.uid,
    employeeId: 'ADMIN',
    employeeName: 'RVN Admin',
    action: `Employee ${status.toLowerCase()}`,
    relatedId: empData.employeeId || uid,
    details: `${empData.name} (${empData.employeeId}) status set to ${status}`,
    createdAt: now,
  })

  await batch.commit()

  if (status === 'Active') {
    await admin.auth().setCustomUserClaims(uid, {
      role: 'employee',
      employeeId: empData.employeeId,
    })
  } else {
    await admin.auth().setCustomUserClaims(uid, { role: 'customer', suspended: true })
  }

  return { status }
})
