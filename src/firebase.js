import { initializeApp } from 'firebase/app'
import { getAnalytics, isSupported, logEvent } from 'firebase/analytics'
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  arrayUnion,
  onSnapshot,
  runTransaction,
  writeBatch,
  orderBy,
  limit,
} from 'firebase/firestore'
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage'
import { getFunctions, httpsCallable } from 'firebase/functions'
import {
  ADMIN_EMAIL,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_PRODUCTS,
  ORDER_STATUS,
  computeProductAvailability,
  isAdminEmail,
  isEmployeeEmail,
  isEmployeeRecordActive,
  normalizeOrderStatus,
} from './constants.js'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCrXe7kzBNZuASlEedQXv6AgIeOjwY6uXw',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'rvn-supermarket-35058.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'rvn-supermarket-35058',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'rvn-supermarket-35058.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '968129292396',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:968129292396:web:23ef3f9f9ea9b164639049',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-WMJEH8Y91X',
}

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
)
export const app = firebaseConfigured ? initializeApp(firebaseConfig) : null
export const auth = app ? getAuth(app) : null
export const db = app ? getFirestore(app) : null
export const storage = app ? getStorage(app) : null
export const functions = app ? getFunctions(app) : null
export let analytics = null
if (app) {
  isSupported()
    .then((supported) => {
      if (supported) analytics = getAnalytics(app)
    })
    .catch(() => { })
}

export function trackEvent(name, parameters = {}) {
  if (analytics) logEvent(analytics, name, parameters)
}

async function tryCallable(name, payload) {
  try {
    const fn = httpsCallable(functions, name)
    const res = await fn(payload)
    return { invoked: true, data: res.data }
  } catch (err) {
    const code = err?.code || ''
    if (
      code === 'functions/permission-denied' ||
      code === 'functions/unauthenticated' ||
      code === 'functions/failed-precondition' ||
      code === 'functions/invalid-argument'
    ) {
      throw err
    }
    return { invoked: false, error: err }
  }
}

export async function signInWithGoogle() {
  if (!auth) {
    throw new Error(
      'Firebase Web App config (apiKey / appId) for project rvn-supermarket-35058 is not set yet. Add your rvn-supermarket-35058 firebaseConfig values to .env or src/firebase.js.'
    )
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const result = await signInWithPopup(auth, provider)
  return result.user
}

export async function saveGoogleUser(user, forcedRole = null) {
  const ref = doc(db, 'users', user.uid)
  const existing = await getDoc(ref)
  const previous = existing.exists() ? existing.data() : {}
  const email = (user.email || '').trim()

  const profile = {
    uid: user.uid,
    fullName: user.displayName || previous.fullName || 'RVN Customer',
    name: user.displayName || previous.name || previous.fullName || 'RVN Customer',
    email,
    photoURL: user.photoURL || previous.photoURL || '',
    address: previous.address || '',
    phoneNumber: previous.phoneNumber || '',
    createdAt: previous.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }

  if (!isAdminEmail(email)) {
    let role = forcedRole || previous.role || 'customer'
    if (role !== 'employee' && role !== 'pending_employee') {
      role = 'customer'
    }
    profile.role = role
  } else if (previous.role) {
    profile.role = previous.role
  }

  await setDoc(ref, profile, { merge: true })
  trackEvent(existing.exists() ? 'login' : 'sign_up', { method: 'google' })
  return {
    uid: user.uid,
    ...profile,
    name: profile.fullName,
    phone: profile.phoneNumber || '',
    address: profile.address,
  }
}

export async function resolveUserPortalAccess(user) {
  if (!user) return null
  const email = (user.email || '').trim().toLowerCase()

  if (isAdminEmail(email) && user.emailVerified !== false) {
    const claimsResult = await tryCallable('syncRoleClaims', {}).catch(() => ({ invoked: false }))
    if (claimsResult?.invoked) {
      await user.getIdToken(true).catch(() => { })
    }
    const profile = await saveGoogleUser(user)
    return {
      portal: 'admin',
      role: 'admin',
      profile: {
        ...profile,
        email: user.email,
        photoURL: user.photoURL || profile.photoURL || '',
      },
    }
  }

  if (isEmployeeEmail(email)) {
    const empRef = doc(db, 'employees', user.uid)
    const reqRef = doc(db, 'employeeRequests', user.uid)
    let empSnap
    let reqSnap

    try {
      ;[empSnap, reqSnap] = await Promise.all([getDoc(empRef), getDoc(reqRef)])
    } catch (err) {
      console.error('Firebase employee status check failed:', err?.code, err?.message, err)
      if (err?.code === 'permission-denied') {
        const wrapped = new Error(
          `Missing or insufficient permissions (${err.code}). Deploy firestore.rules to Firebase project rvn-supermarket-35058 so .rvn@gmail.com accounts can read/create their access request.`
        )
        wrapped.code = err.code
        throw wrapped
      }
      throw err
    }

    const empData = empSnap.exists() ? { id: empSnap.id, ...empSnap.data() } : null
    const reqData = reqSnap.exists() ? { id: reqSnap.id, ...reqSnap.data() } : null

    if (empData) {
      if (isEmployeeRecordActive(empData)) {
        await saveGoogleUser(user, 'employee').catch((err) =>
          console.warn('Employee user profile sync warning:', err?.code, err?.message)
        )
        await updateDoc(empRef, { lastActiveAt: new Date().toISOString() }).catch((err) =>
          console.warn('Employee lastActiveAt update warning:', err?.code, err?.message)
        )
        tryCallable('syncRoleClaims', {}).catch(() => { })
        return {
          portal: 'employee',
          role: 'employee',
          employee: { ...empData, lastActiveAt: new Date().toISOString() },
          request: reqData,
        }
      }
      return {
        portal: 'employee_gate',
        role: 'employee_restricted',
        gateStatus: empData.accountStatus || empData.status || 'Suspended',
        employee: empData,
        request: reqData,
      }
    }

    if (reqData) {
      await saveGoogleUser(user, 'pending_employee').catch((err) =>
        console.warn('Pending employee profile sync warning:', err?.code, err?.message)
      )
      return {
        portal: 'employee_gate',
        role: 'employee_pending',
        gateStatus: reqData.status || reqData.approvalStatus || 'Pending',
        employee: null,
        request: reqData,
      }
    }

    const now = new Date().toISOString()
    let newRequest = {
      uid: user.uid,
      name: user.displayName || 'RVN Staff Member',
      email: user.email || '',
      photoURL: user.photoURL || '',
      status: 'Pending',
      approvalStatus: 'Pending',
      employeeId: null,
      requestedAt: now,
      reviewedAt: null,
      reviewedBy: null,
    }

    try {
      await setDoc(reqRef, newRequest)
    } catch (err) {
      if (err?.code === 'permission-denied') {
        const compatRequest = {
          ...newRequest,
          status: 'Pending Approval',
        }
        try {
          await setDoc(reqRef, compatRequest)
          newRequest = compatRequest
        } catch (retryErr) {
          console.error('Firebase employee access request write failed:', {
            code: retryErr?.code,
            message: retryErr?.message,
            uid: user.uid,
            email: user.email,
            emailVerified: user.emailVerified,
          })
          const wrapped = new Error(
            `Missing or insufficient permissions (${retryErr?.code || err.code}). Please publish the updated firestore.rules file in Firebase Console (Firestore Database → Rules) for project rvn-supermarket-35058.`
          )
          wrapped.code = retryErr?.code || err.code
          throw wrapped
        }
      } else {
        console.error('Firebase employee access request write failed:', err?.code, err?.message, err)
        throw err
      }
    }

    await saveGoogleUser(user, 'pending_employee').catch((err) =>
      console.warn('Pending employee user doc warning:', err?.code, err?.message)
    )
    await createNotification({
      type: 'employee_request',
      title: 'New Employee Access Request',
      message: `${newRequest.name} (${newRequest.email}) requested Employee Portal access.`,
      targetRole: 'admin',
      relatedId: user.uid,
    }).catch((err) => console.warn('Notification creation warning:', err?.code, err?.message))

    return {
      portal: 'employee_gate',
      role: 'employee_pending',
      gateStatus: 'Pending',
      employee: null,
      request: newRequest,
    }
  }

  const customerProfile = await saveGoogleUser(user, 'customer')
  return {
    portal: 'customer',
    role: 'customer',
    profile: customerProfile,
  }
}

export function watchAuthState(callback) {
  if (!auth) return () => { }
  return onAuthStateChanged(auth, callback)
}

export async function getCustomerProfile(user) {
  const snapshot = await getDoc(doc(db, 'users', user.uid))
  if (!snapshot.exists()) return null
  const data = snapshot.data()
  return {
    uid: user.uid,
    ...data,
    name: data.fullName || data.name,
    phone: data.phoneNumber || '',
    address: data.address || '',
  }
}

export async function updateCustomerProfile(uid, profile) {
  const fullName = profile.fullName?.trim() || profile.name?.trim()
  const address = (profile.address || '').trim()
  const phoneNumber = (profile.phoneNumber ?? profile.phone ?? '').trim()
  if (!fullName) throw new Error('Name is required.')
  await updateDoc(doc(db, 'users', uid), {
    fullName,
    name: fullName,
    address,
    phoneNumber,
    updatedAt: new Date().toISOString(),
  })
  trackEvent('profile_update')
  return { uid, fullName, address, phoneNumber, name: fullName, phone: phoneNumber }
}

function getProductDocId(item) {
  if (item?.docId) return String(item.docId)
  if (typeof item?.id === 'number') return `prod-${item.id}`
  if (typeof item?.id === 'string' && /^\d+$/.test(item.id)) return `prod-${item.id}`
  return String(item?.id || item?.productId || '')
}

function mapProductDoc(d) {
  const data = d.data()
  const numericMatch = /^prod-(\d+)$/.exec(d.id)
  const id = data.id ?? (numericMatch ? Number(numericMatch[1]) : d.id)
  const price = Number(data.price ?? 0)
  const oldPrice = Number(data.oldPrice ?? (price > 0 ? price : 0))
  const discount =
    data.discount !== undefined
      ? Number(data.discount)
      : oldPrice > price && oldPrice > 0
        ? Math.round((1 - price / oldPrice) * 100)
        : 0
  const stock = Number(data.stock ?? 0)
  return {
    ...data,
    docId: d.id,
    id,
    productId: data.productId || d.id,
    price,
    oldPrice,
    discount,
    stock,
    rating: Number(data.rating ?? 4.7),
    availability: computeProductAvailability(stock, data.availability),
  }
}

export function subscribeProducts(callback, onError) {
  return onSnapshot(
    collection(db, 'products'),
    (snapshot) => {
      if (snapshot.empty) {
        callback([])
        return
      }
      const list = snapshot.docs.map(mapProductDoc).sort((a, b) => {
        const aNum = typeof a.id === 'number' ? a.id : 999999
        const bNum = typeof b.id === 'number' ? b.id : 999999
        if (aNum !== bNum) return aNum - bNum
        return String(a.productId || a.docId).localeCompare(String(b.productId || b.docId))
      })
      callback(list)
    },
    (err) => {
      console.error('Products listener error:', err)
      if (onError) onError(err)
    }
  )
}

export async function seedDefaultProductsIfNeeded() {
  try {
    const existingSnap = await getDocs(collection(db, 'products'))
    if (!existingSnap.empty) return false
    const batch = writeBatch(db)
    const now = new Date().toISOString()
    for (const item of DEFAULT_PRODUCTS) {
      const ref = doc(db, 'products', `prod-${item.id}`)
      batch.set(ref, {
        ...item,
        docId: `prod-${item.id}`,
        createdAt: now,
        updatedAt: now,
      })
    }
    await batch.commit()
    return true
  } catch (err) {
    console.warn('Unable to seed default products:', err)
    return false
  }
}

export async function uploadProductImage(file) {
  if (!file) throw new Error('No file selected.')
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const fileRef = storageRef(storage, `products/${Date.now()}-${safeName}`)
  await uploadBytes(fileRef, file)
  return await getDownloadURL(fileRef)
}

export async function addProduct(productInput, actor) {
  const name = (productInput.name || '').trim()
  if (!name) throw new Error('Product name is required.')
  const price = Number(productInput.price)
  if (!Number.isFinite(price) || price <= 0) throw new Error('Valid selling price is required.')
  const discount = Math.max(0, Math.min(95, Number(productInput.discount || 0)))
  const oldPrice =
    productInput.oldPrice && Number(productInput.oldPrice) >= price
      ? Number(productInput.oldPrice)
      : discount > 0
        ? Math.round(price / (1 - discount / 100))
        : price
  const stock = Math.max(0, Math.floor(Number(productInput.stock ?? 0)))
  const now = new Date().toISOString()
  const newRef = doc(collection(db, 'products'))
  const existingSnap = await getDocs(collection(db, 'products'))
  let maxProdNum = 0
  existingSnap.docs.forEach((d) => {
    const m = /^RVN-PROD-(\d+)$/.exec(d.data()?.productId || '')
    if (m) maxProdNum = Math.max(maxProdNum, Number(m[1]))
  })
  const productCode = `RVN-PROD-${String(Math.max(existingSnap.size, maxProdNum) + 1).padStart(3, '0')}`

  const record = {
    docId: newRef.id,
    id: newRef.id,
    productId: productCode,
    name,
    category: productInput.category || 'Daily Essentials',
    price,
    oldPrice,
    discount,
    stock,
    availability: computeProductAvailability(stock, productInput.availability),
    description: (productInput.description || '').trim(),
    image:
      (productInput.image || '').trim() ||
      'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=500&q=80',
    rating: Number(productInput.rating || 4.7),
    createdAt: now,
    updatedAt: now,
    createdBy: actor?.employeeId || actor?.email || 'staff',
  }

  await setDoc(newRef, record)
  await recordActivityLog({
    actor,
    action: 'Product added',
    relatedId: record.productId,
    details: `Added ${record.name} (₹${record.price}, Stock: ${record.stock})`,
  })
  return record
}

export async function updateProduct(docId, updates, actor) {
  const ref = doc(db, 'products', String(docId))
  const snap = await getDoc(ref)
  if (!snap.exists()) throw new Error('Product not found.')
  const current = snap.data()

  const price = updates.price !== undefined ? Number(updates.price) : Number(current.price)
  if (!Number.isFinite(price) || price <= 0) throw new Error('Valid selling price is required.')

  const discount =
    updates.discount !== undefined
      ? Math.max(0, Math.min(95, Number(updates.discount)))
      : Number(current.discount || 0)

  const oldPrice =
    updates.oldPrice !== undefined && Number(updates.oldPrice) >= price
      ? Number(updates.oldPrice)
      : discount > 0
        ? Math.round(price / (1 - discount / 100))
        : price

  const stock =
    updates.stock !== undefined
      ? Math.max(0, Math.floor(Number(updates.stock)))
      : Math.max(0, Math.floor(Number(current.stock || 0)))

  const availability = computeProductAvailability(
    stock,
    updates.availability !== undefined ? updates.availability : current.availability
  )

  const now = new Date().toISOString()
  const nextData = {
    name: updates.name !== undefined ? updates.name.trim() : current.name,
    category: updates.category !== undefined ? updates.category : current.category,
    image: updates.image !== undefined ? updates.image.trim() : current.image,
    description:
      updates.description !== undefined ? updates.description.trim() : current.description || '',
    price,
    oldPrice,
    discount,
    stock,
    availability,
    updatedAt: now,
  }

  await updateDoc(ref, nextData)
  await recordActivityLog({
    actor,
    action: 'Product edited',
    relatedId: current.productId || docId,
    details: `Updated ${nextData.name} (₹${nextData.price}, ${availability}, Stock: ${stock})`,
  })
  return { ...current, ...nextData, docId }
}

export async function updateProductStockTransaction({ docId, mode, amount, note = '', actor }) {
  const numericAmount = Number(amount)
  if (!Number.isInteger(numericAmount) || numericAmount < 0) {
    throw new Error('Stock quantity must be a whole number (0 or higher).')
  }
  if ((mode === 'add' || mode === 'reduce') && numericAmount <= 0) {
    throw new Error('Adjustment quantity must be greater than 0.')
  }

  const productRef = doc(db, 'products', String(docId))
  const historyRef = doc(collection(db, 'stockHistory'))
  const logRef = doc(collection(db, 'activityLogs'))
  const now = new Date().toISOString()

  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(productRef)
    if (!snap.exists()) throw new Error('Product does not exist in Firestore.')
    const data = snap.data()
    const previousStock = Math.max(0, Math.floor(Number(data.stock ?? 0)))

    let updatedStock = previousStock
    if (mode === 'set') {
      updatedStock = numericAmount
    } else if (mode === 'add') {
      updatedStock = previousStock + numericAmount
    } else if (mode === 'reduce') {
      updatedStock = previousStock - numericAmount
    } else {
      throw new Error('Invalid stock update mode.')
    }

    if (updatedStock < 0) {
      throw new Error(
        `Cannot reduce stock below 0. Current stock is ${previousStock}, attempted reduction is ${numericAmount}.`
      )
    }

    const adjustment = updatedStock - previousStock
    const availability = computeProductAvailability(
      updatedStock,
      data.availability === 'Unavailable' && updatedStock === 0 ? 'Unavailable' : 'Available'
    )

    tx.update(productRef, {
      stock: updatedStock,
      availability,
      updatedAt: now,
    })

    const productCode = data.productId || docId
    const empId = actor?.employeeId || 'ADMIN'
    const empName = actor?.name || actor?.fullName || actor?.email || 'Staff'

    const historyEntry = {
      id: historyRef.id,
      productId: productCode,
      productDocId: docId,
      productName: data.name,
      employeeId: empId,
      employeeName: empName,
      employeeUid: actor?.uid || '',
      previousStock,
      updatedStock,
      adjustment,
      mode,
      note: note.trim(),
      createdAt: now,
    }
    tx.set(historyRef, historyEntry)

    const actionType = adjustment >= 0 ? 'Stock increased' : 'Stock decreased'
    tx.set(logRef, {
      id: logRef.id,
      uid: actor?.uid || '',
      employeeUid: actor?.uid || '',
      employeeId: empId,
      employeeName: empName,
      action: actionType,
      relatedId: productCode,
      details: `${data.name}: ${previousStock} → ${updatedStock} (${adjustment >= 0 ? `+${adjustment}` : adjustment})`,
      createdAt: now,
    })

    return {
      productName: data.name,
      productId: productCode,
      previousStock,
      updatedStock,
      adjustment,
      availability,
    }
  })

  if (result.updatedStock <= DEFAULT_LOW_STOCK_THRESHOLD) {
    await createNotification({
      type: 'low_stock',
      title: result.updatedStock === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
      message: `${result.productName} – ${result.updatedStock} remaining`,
      targetRole: 'all_employees',
      relatedId: result.productId,
    }).catch(() => { })
  }

  return result
}

export async function createOrder(order) {
  const orderRef = doc(collection(db, 'orders'))
  const now = new Date().toISOString()

  const record = await runTransaction(db, async (tx) => {
    const productRefs = order.products.map((item) => {
      const targetDocId = getProductDocId(item)
      return { item, ref: targetDocId ? doc(db, 'products', targetDocId) : null }
    })

    const userRef = order.userId ? doc(db, 'users', order.userId) : null
    const [snapshots, userSnap] = await Promise.all([
      Promise.all(
        productRefs.map(async ({ item, ref }) => ({
          item,
          ref,
          snap: ref ? await tx.get(ref) : null,
        }))
      ),
      userRef ? tx.get(userRef) : Promise.resolve(null),
    ])

    const firebaseUserData = userSnap && userSnap.exists() ? userSnap.data() : null
    const firebaseUserName = firebaseUserData?.fullName || firebaseUserData?.name || ''
    const resolvedCustomerName =
      (order.deliveryAddress?.name && order.deliveryAddress.name !== 'Customer'
        ? order.deliveryAddress.name
        : '') ||
      (order.customerName && order.customerName !== 'Customer' ? order.customerName : '') ||
      firebaseUserName ||
      'RVN Customer'

    for (const { item, ref, snap } of snapshots) {
      if (snap && snap.exists()) {
        const pData = snap.data()
        const available = Math.max(0, Math.floor(Number(pData.stock ?? 0)))
        if (pData.availability === 'Unavailable' || available <= 0) {
          throw new Error(`${pData.name || item.name} is currently out of stock.`)
        }
        if (item.qty > available) {
          throw new Error(
            `Only ${available} units of ${pData.name || item.name} are available in stock.`
          )
        }
        const nextStock = available - item.qty
        tx.update(ref, {
          stock: nextStock,
          availability: computeProductAvailability(nextStock, 'Available'),
          updatedAt: now,
        })
      }
    }

    const orderDoc = {
      orderId: orderRef.id,
      userId: order.userId,
      customerName: resolvedCustomerName,
      customerEmail: order.customerEmail || firebaseUserData?.email || '',
      customerPhone:
        order.customerPhone ||
        order.deliveryAddress?.phone ||
        firebaseUserData?.phoneNumber ||
        '',
      deliveryAddress: order.deliveryAddress || null,
      products: order.products,
      totalAmount: order.totalAmount,
      paymentStatus: order.paymentStatus || 'Paid',
      paymentMethod: order.paymentMethod || 'Online',
      orderStatus: ORDER_STATUS.PLACED,
      assignedEmployeeId: null,
      assignedEmployeeName: null,
      createdAt: now,
      updatedAt: now,
    }
    tx.set(orderRef, orderDoc)

    const statusRef = doc(collection(db, 'orderStatusHistory'))
    tx.set(statusRef, {
      id: statusRef.id,
      orderId: orderRef.id,
      orderUserId: order.userId,
      status: ORDER_STATUS.PLACED,
      updatedBy: order.userId,
      updatedByName: orderDoc.customerName,
      updatedByRole: 'customer',
      updatedAt: now,
    })

    return orderDoc
  })

  await createNotification({
    type: 'new_order',
    title: 'New Customer Order',
    message: `Order #${record.orderId.slice(-7)} (₹${record.totalAmount}) placed by ${record.customerName}`,
    targetRole: 'all_employees',
    relatedId: record.orderId,
  }).catch(() => { })

  trackEvent('purchase', { value: order.totalAmount, currency: 'INR' })
  return record
}

export async function getCustomerOrders(uid) {
  const q = query(collection(db, 'orders'), where('userId', '==', uid))
  const snapshot = await getDocs(q)
  return snapshot.docs
    .map((d) => d.data())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

export function subscribeCustomerOrders(uid, callback, onError) {
  const q = query(collection(db, 'orders'), where('userId', '==', uid))
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data())
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      callback(list)
    },
    (err) => {
      console.error('Customer orders listener error:', err)
      if (onError) onError(err)
    }
  )
}

export async function cancelCustomerOrder(orderId, actor = null) {
  const now = new Date().toISOString()
  const orderRef = doc(db, 'orders', orderId)
  const snap = await getDoc(orderRef)
  if (!snap.exists()) throw new Error('Order not found.')
  const current = snap.data()
  const normalized = normalizeOrderStatus(current.orderStatus)
  if (normalized === ORDER_STATUS.DELIVERED || normalized === ORDER_STATUS.CANCELLED) {
    throw new Error(`Order is already ${normalized}.`)
  }
  await updateDoc(orderRef, { orderStatus: ORDER_STATUS.CANCELLED, updatedAt: now })
  await addDoc(collection(db, 'orderStatusHistory'), {
    orderId,
    orderUserId: current.userId,
    status: ORDER_STATUS.CANCELLED,
    updatedBy: actor?.uid || current.userId,
    updatedByName: actor?.name || current.customerName || 'Customer',
    updatedByRole: 'customer',
    updatedAt: now,
  }).catch(() => { })
  trackEvent('cancel_order', { orderId })
}

export async function updateOrderStatusTransaction({
  orderId,
  nextStatus,
  actor,
  allowAdminOverride = false,
}) {
  const orderRef = doc(db, 'orders', orderId)
  const statusHistoryRef = doc(collection(db, 'orderStatusHistory'))
  const logRef = doc(collection(db, 'activityLogs'))
  const now = new Date().toISOString()

  const updated = await runTransaction(db, async (tx) => {
    const snap = await tx.get(orderRef)
    if (!snap.exists()) throw new Error('Order not found.')
    const data = snap.data()
    const currentStatus = normalizeOrderStatus(data.orderStatus)

    const isFinal =
      currentStatus === ORDER_STATUS.DELIVERED || currentStatus === ORDER_STATUS.CANCELLED
    if (isFinal && !(allowAdminOverride && isAdminEmail(actor?.email))) {
      throw new Error(
        `Order is already ${currentStatus}. Only an authorized admin can modify a ${currentStatus.toLowerCase()} order.`
      )
    }

    const empId = actor?.employeeId || (isAdminEmail(actor?.email) ? 'ADMIN' : 'STAFF')
    const empName = actor?.name || actor?.fullName || actor?.email || 'Staff'

    tx.update(orderRef, {
      orderStatus: nextStatus,
      assignedEmployeeId: data.assignedEmployeeId || empId,
      assignedEmployeeName: data.assignedEmployeeName || empName,
      updatedAt: now,
    })

    tx.set(statusHistoryRef, {
      id: statusHistoryRef.id,
      orderId,
      orderUserId: data.userId,
      status: nextStatus,
      updatedBy: empId,
      updatedByName: empName,
      updatedByRole: isAdminEmail(actor?.email) ? 'admin' : 'employee',
      updatedAt: now,
    })

    const actionMap = {
      [ORDER_STATUS.PACKED]: 'Order packed',
      [ORDER_STATUS.OUT_FOR_DELIVERY]: 'Order marked out for delivery',
      [ORDER_STATUS.DELIVERED]: 'Order delivered',
      [ORDER_STATUS.CANCELLED]: 'Order cancelled',
      [ORDER_STATUS.PLACED]: 'Order status reset to placed',
    }

    tx.set(logRef, {
      id: logRef.id,
      uid: actor?.uid || '',
      employeeUid: actor?.uid || '',
      employeeId: empId,
      employeeName: empName,
      action: actionMap[nextStatus] || `Order updated to ${nextStatus}`,
      relatedId: orderId,
      details: `Order #${orderId.slice(-7)}: ${currentStatus} → ${nextStatus}`,
      createdAt: now,
    })

    return { ...data, orderStatus: nextStatus, assignedEmployeeId: empId, assignedEmployeeName: empName }
  })

  await createNotification({
    type: 'order_status',
    title: `Order ${nextStatus}`,
    message: `Order #${orderId.slice(-7)} status updated to ${nextStatus}`,
    targetUid: updated.userId,
    targetRole: 'customer',
    relatedId: orderId,
  }).catch(() => { })

  return updated
}

export async function approveEmployeeRequestTransaction(requestRecord, adminActor) {
  const callableRes = await tryCallable('approveEmployeeRequest', {
    uid: requestRecord.uid,
  })
  if (callableRes.invoked && callableRes.data?.employeeId) {
    return callableRes.data
  }

  const now = new Date().toISOString()
  const counterRef = doc(db, 'counters', 'employees')
  const reqRef = doc(db, 'employeeRequests', requestRecord.uid)
  const empRef = doc(db, 'employees', requestRecord.uid)
  const userRef = doc(db, 'users', requestRecord.uid)
  const logRef = doc(collection(db, 'activityLogs'))

  const existingEmployees = await getDocs(collection(db, 'employees'))
  let maxNumber = 0
  existingEmployees.docs.forEach((d) => {
    const code = d.data()?.employeeId || ''
    const m = /^RVN-EMP-(\d+)$/.exec(code)
    if (m) maxNumber = Math.max(maxNumber, Number(m[1]))
  })

  const result = await runTransaction(db, async (tx) => {
    const [counterSnap, empSnap, reqSnap, userSnap] = await Promise.all([
      tx.get(counterRef),
      tx.get(empRef),
      tx.get(reqRef),
      tx.get(userRef),
    ])

    let employeeId =
      (empSnap.exists() ? empSnap.data()?.employeeId : null) ||
      (reqSnap.exists() ? reqSnap.data()?.employeeId : null) ||
      requestRecord.employeeId ||
      null

    if (!employeeId) {
      const currentSeq = counterSnap.exists() ? Number(counterSnap.data().lastNumber || 0) : 0
      const nextNum = Math.max(currentSeq, maxNumber) + 1
      employeeId = `RVN-EMP-${String(nextNum).padStart(3, '0')}`
      tx.set(counterRef, { lastNumber: nextNum, updatedAt: now }, { merge: true })
    }

    tx.set(
      reqRef,
      {
        uid: requestRecord.uid,
        name: requestRecord.name,
        email: requestRecord.email,
        photoURL: requestRecord.photoURL || '',
        status: 'Approved',
        approvalStatus: 'Approved',
        employeeId,
        approvedAt: now,
        reviewedAt: now,
        reviewedBy: adminActor?.email || ADMIN_EMAIL,
        reviewedByUid: adminActor?.uid || '',
      },
      { merge: true }
    )

    tx.set(
      empRef,
      {
        uid: requestRecord.uid,
        employeeId,
        name: requestRecord.name,
        email: requestRecord.email,
        photoURL: requestRecord.photoURL || '',
        role: 'employee',
        status: 'Active',
        accountStatus: 'Active',
        approvalStatus: 'Approved',
        approvedAt: now,
        approvedBy: adminActor?.email || ADMIN_EMAIL,
        createdAt:
          (empSnap.exists() ? empSnap.data()?.createdAt : null) ||
          requestRecord.requestedAt ||
          now,
        lastActiveAt: empSnap.exists() ? empSnap.data()?.lastActiveAt || null : null,
        reviewedBy: adminActor?.email || ADMIN_EMAIL,
      },
      { merge: true }
    )

    tx.set(
      userRef,
      {
        uid: requestRecord.uid,
        fullName:
          requestRecord.name ||
          (userSnap.exists() ? userSnap.data()?.fullName : '') ||
          'RVN Staff Member',
        name:
          requestRecord.name ||
          (userSnap.exists() ? userSnap.data()?.name : '') ||
          'RVN Staff Member',
        email: requestRecord.email,
        photoURL:
          requestRecord.photoURL ||
          (userSnap.exists() ? userSnap.data()?.photoURL : '') ||
          '',
        address: userSnap.exists() ? userSnap.data()?.address || '' : '',
        role: 'employee',
        employeeId,
        accountStatus: 'Active',
        approvalStatus: 'Approved',
        updatedAt: now,
      },
      { merge: true }
    )

    tx.set(logRef, {
      id: logRef.id,
      uid: adminActor?.uid || '',
      employeeUid: adminActor?.uid || '',
      employeeId: 'ADMIN',
      employeeName: adminActor?.name || 'Admin',
      action: 'Employee approved',
      relatedId: employeeId,
      details: `Approved ${requestRecord.name} (${requestRecord.email}) as ${employeeId}`,
      createdAt: now,
    })

    return { employeeId, status: 'Active' }
  })

  await createNotification({
    type: 'employee_approved',
    title: 'Employee Access Approved',
    message: `Welcome! Your Employee ID is ${result.employeeId}. You can now enter the Employee Portal.`,
    targetUid: requestRecord.uid,
    targetRole: 'employee_personal',
    relatedId: result.employeeId,
  }).catch(() => { })

  return result
}

export async function rejectEmployeeRequestTransaction(requestRecord, adminActor, reason = '') {
  const callableRes = await tryCallable('rejectEmployeeRequest', {
    uid: requestRecord.uid,
    reason,
  })
  if (callableRes.invoked) return callableRes.data

  const now = new Date().toISOString()
  const batch = writeBatch(db)
  const reqRef = doc(db, 'employeeRequests', requestRecord.uid)
  const empRef = doc(db, 'employees', requestRecord.uid)
  const userRef = doc(db, 'users', requestRecord.uid)
  const logRef = doc(collection(db, 'activityLogs'))

  batch.set(
    reqRef,
    {
      status: 'Rejected',
      approvalStatus: 'Rejected',
      reviewedAt: now,
      reviewedBy: adminActor?.email || ADMIN_EMAIL,
      rejectionReason: reason.trim(),
    },
    { merge: true }
  )

  const existingEmp = await getDoc(empRef)
  if (existingEmp.exists()) {
    batch.update(empRef, {
      status: 'Revoked',
      accountStatus: 'Revoked',
      approvalStatus: 'Rejected',
      updatedAt: now,
    })
  }

  batch.set(
    userRef,
    {
      uid: requestRecord.uid,
      role: 'rejected_employee',
      updatedAt: now,
    },
    { merge: true }
  )

  batch.set(logRef, {
    id: logRef.id,
    uid: adminActor?.uid || '',
    employeeUid: adminActor?.uid || '',
    employeeId: 'ADMIN',
    employeeName: adminActor?.name || 'Admin',
    action: 'Employee rejected',
    relatedId: requestRecord.email,
    details: `Rejected access request for ${requestRecord.name} (${requestRecord.email})`,
    createdAt: now,
  })

  await batch.commit()

  await createNotification({
    type: 'employee_rejected',
    title: 'Employee Access Rejected',
    message: reason.trim() || 'Your Employee Portal access request was not approved by the Admin.',
    targetUid: requestRecord.uid,
    targetRole: 'employee_personal',
    relatedId: requestRecord.uid,
  }).catch(() => { })
}

export async function updateEmployeeAccessStatus(employeeRecord, nextStatus, adminActor) {
  const callableRes = await tryCallable('updateEmployeeAccess', {
    uid: employeeRecord.uid,
    status: nextStatus,
  })
  if (callableRes.invoked) return callableRes.data

  const now = new Date().toISOString()
  const batch = writeBatch(db)
  const empRef = doc(db, 'employees', employeeRecord.uid)
  const reqRef = doc(db, 'employeeRequests', employeeRecord.uid)
  const userRef = doc(db, 'users', employeeRecord.uid)
  const logRef = doc(collection(db, 'activityLogs'))

  batch.update(empRef, {
    status: nextStatus,
    accountStatus: nextStatus,
    approvalStatus: nextStatus === 'Active' ? 'Approved' : nextStatus,
    updatedAt: now,
    reviewedBy: adminActor?.email || ADMIN_EMAIL,
  })

  const reqSnap = await getDoc(reqRef)
  if (reqSnap.exists()) {
    batch.update(reqRef, {
      status: nextStatus === 'Active' ? 'Approved' : nextStatus,
      approvalStatus: nextStatus === 'Active' ? 'Approved' : nextStatus,
      reviewedAt: now,
    })
  }

  batch.set(
    userRef,
    {
      uid: employeeRecord.uid,
      role: nextStatus === 'Active' ? 'employee' : 'restricted_employee',
      updatedAt: now,
    },
    { merge: true }
  )

  batch.set(logRef, {
    id: logRef.id,
    uid: adminActor?.uid || '',
    employeeUid: adminActor?.uid || '',
    employeeId: 'ADMIN',
    employeeName: adminActor?.name || 'Admin',
    action: `Employee ${nextStatus.toLowerCase()}`,
    relatedId: employeeRecord.employeeId || employeeRecord.uid,
    details: `${employeeRecord.name} (${employeeRecord.employeeId}) status set to ${nextStatus}`,
    createdAt: now,
  })

  await batch.commit()
}

export async function recordActivityLog({ actor, action, relatedId = '', details = '' }) {
  const now = new Date().toISOString()
  await addDoc(collection(db, 'activityLogs'), {
    uid: actor?.uid || '',
    employeeUid: actor?.uid || '',
    employeeId: actor?.employeeId || (isAdminEmail(actor?.email) ? 'ADMIN' : 'STAFF'),
    employeeName: actor?.name || actor?.fullName || actor?.email || 'Staff',
    action,
    relatedId,
    details,
    createdAt: now,
  })
}

export async function createNotification({
  type,
  title,
  message,
  targetRole = 'admin',
  targetUid = null,
  relatedId = '',
}) {
  await addDoc(collection(db, 'notifications'), {
    type,
    title,
    message,
    targetRole,
    targetUid,
    relatedId,
    read: false,
    createdAt: new Date().toISOString(),
  })
}

export async function markNotificationRead(notifId) {
  await updateDoc(doc(db, 'notifications', notifId), { read: true }).catch(() => {})
}

function getDismissedNotifKey(uid) {
  return `rvn-dismissed-notifs-${uid || 'guest'}`
}

function readDismissedNotifIds(uid) {
  try {
    const raw = localStorage.getItem(getDismissedNotifKey(uid))
    const arr = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? arr : [])
  } catch {
    return new Set()
  }
}

function storeDismissedNotifIds(uid, ids = []) {
  try {
    const current = readDismissedNotifIds(uid)
    ids.forEach((id) => current.add(id))
    const trimmed = Array.from(current).slice(-200)
    localStorage.setItem(getDismissedNotifKey(uid), JSON.stringify(trimmed))
  } catch {
    // ignore storage quota errors
  }
}

export async function markAllNotificationsRead(notifications = []) {
  if (!db || !notifications.length) return
  const unreadItems = notifications.filter((n) => !n.read && n.id)
  if (!unreadItems.length) return
  const batch = writeBatch(db)
  unreadItems.forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), { read: true })
  })
  await batch.commit().catch((err) => {
    console.warn('Mark all notifications read warning:', err?.code, err?.message)
  })
}

export async function clearAllNotifications(notifications = [], { uid = '', isAdmin = false } = {}) {
  if (!notifications.length) return
  const ids = notifications.map((n) => n.id).filter(Boolean)
  if (uid && !isAdmin) {
    storeDismissedNotifIds(uid, ids)
  }
  if (!db) return

  if (isAdmin) {
    const batch = writeBatch(db)
    ids.forEach((id) => {
      batch.delete(doc(db, 'notifications', id))
    })
    await batch.commit().catch((err) => {
      console.warn('Delete all notifications warning:', err?.code, err?.message)
    })
    return
  }

  await Promise.all(
    notifications.map(async (n) => {
      if (!n?.id) return
      const ref = doc(db, 'notifications', n.id)
      const isPersonal = n.targetUid === uid || n.recipientUid === uid
      if (isPersonal) {
        try {
          await deleteDoc(ref)
          return
        } catch {
          // fallback if older Firestore rules don't permit employee delete yet
        }
      }
      if (uid) {
        try {
          await updateDoc(ref, { dismissedBy: arrayUnion(uid), read: true })
          return
        } catch {
          // fallback if older rules restrict affectedKeys to ['read']
        }
      }
      await updateDoc(ref, { read: true }).catch(() => {})
    })
  )
}

export function subscribeAllOrders(callback, onError) {
  return onSnapshot(
    collection(db, 'orders'),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      callback(list)
    },
    (err) => {
      console.error('All orders listener error:', err)
      if (onError) onError(err)
    }
  )
}

export function subscribeEmployees(callback, onError) {
  return onSnapshot(
    collection(db, 'employees'),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(a.employeeId || '').localeCompare(String(b.employeeId || '')))
      callback(list)
    },
    (err) => {
      console.error('Employees listener error:', err?.code, err?.message, err)
      if (onError) onError(err)
    }
  )
}

export function subscribeEmployeeRequests(callback, onError) {
  return onSnapshot(
    collection(db, 'employeeRequests'),
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.requestedAt || '').localeCompare(String(a.requestedAt || '')))
      callback(list)
    },
    (err) => {
      console.error('Employee requests listener error:', err?.code, err?.message, err)
      if (onError) onError(err)
    }
  )
}

export function subscribeEmployeeRecord(uid, callback, onError) {
  return onSnapshot(
    doc(db, 'employees', uid),
    (snapshot) => {
      callback(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null)
    },
    (err) => {
      console.error('Employee record listener error:', err?.code, err?.message, err)
      if (onError) onError(err)
    }
  )
}

export function subscribeEmployeeRequestRecord(uid, callback, onError) {
  return onSnapshot(
    doc(db, 'employeeRequests', uid),
    (snapshot) => {
      callback(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null)
    },
    (err) => {
      console.error('Employee request listener error:', err?.code, err?.message, err)
      if (onError) onError(err)
    }
  )
}

export function subscribeUsers(callback, onError) {
  return onSnapshot(
    collection(db, 'users'),
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      callback(list)
    },
    (err) => {
      console.error('Users listener error:', err)
      if (onError) onError(err)
    }
  )
}

export function subscribeStockHistory(callback, onError) {
  const q = query(collection(db, 'stockHistory'), orderBy('createdAt', 'desc'), limit(200))
  return onSnapshot(
    q,
    (snapshot) => {
      callback(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })))
    },
    (err) => {
      console.error('Stock history listener error:', err)
      if (onError) onError(err)
    }
  )
}

export function subscribeActivityLogs(callback, onError) {
  const q = query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(250))
  return onSnapshot(
    q,
    (snapshot) => {
      callback(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })))
    },
    (err) => {
      console.error('Activity logs listener error:', err)
      if (onError) onError(err)
    }
  )
}

export function subscribeOrderStatusHistory(orderId, callback, onError) {
  const q = query(collection(db, 'orderStatusHistory'), where('orderId', '==', orderId))
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt)))
      callback(list)
    },
    (err) => {
      console.error('Order status history listener error:', err)
      if (onError) onError(err)
    }
  )
}

export function subscribeStoreSettings(callback) {
  return onSnapshot(
    doc(db, 'settings', 'store'),
    (snapshot) => {
      callback(
        snapshot.exists()
          ? snapshot.data()
          : { lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD, storeName: 'RVN Supermarket' }
      )
    },
    () => {
      callback({ lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD, storeName: 'RVN Supermarket' })
    }
  )
}

export async function updateStoreSettings(settings) {
  await setDoc(
    doc(db, 'settings', 'store'),
    { ...settings, updatedAt: new Date().toISOString() },
    { merge: true }
  )
}

export function subscribeNotificationsForRole(role, uid, callback) {
  const filterVisible = (items) => {
    const dismissed = role === 'admin' ? new Set() : readDismissedNotifIds(uid)
    return items.filter((item) => {
      if (dismissed.has(item.id)) return false
      if (uid && Array.isArray(item.dismissedBy) && item.dismissedBy.includes(uid)) return false
      return true
    })
  }

  if (role === 'admin') {
    const q = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(50))
    return onSnapshot(
      q,
      (snapshot) => {
        callback(filterVisible(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))))
      },
      () => callback([])
    )
  }

  if (role === 'employee') {
    let broadcastItems = []
    let personalItems = []
    const emit = () => {
      const merged = new Map()
      ;[...broadcastItems, ...personalItems].forEach((item) => merged.set(item.id, item))
      const sorted = filterVisible(Array.from(merged.values())).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      )
      callback(sorted.slice(0, 40))
    }
    const unsub1 = onSnapshot(
      query(collection(db, 'notifications'), where('targetRole', '==', 'all_employees'), limit(30)),
      (snap) => {
        broadcastItems = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        emit()
      },
      () => { }
    )
    const unsub2 = onSnapshot(
      query(collection(db, 'notifications'), where('targetUid', '==', uid), limit(20)),
      (snap) => {
        personalItems = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        emit()
      },
      () => { }
    )
    return () => {
      unsub1()
      unsub2()
    }
  }

  const q = query(collection(db, 'notifications'), where('targetUid', '==', uid), limit(30))
  return onSnapshot(
    q,
    (snapshot) => {
      const items = filterVisible(
        snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      ).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      callback(items)
    },
    () => callback([])
  )
}

export async function logoutFirebase() {
  if (!auth) return
  await signOut(auth)
}
