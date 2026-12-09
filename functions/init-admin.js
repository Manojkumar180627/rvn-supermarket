/**
 * Trusted backend bootstrap script to initialize Admin Custom Claims & allowlist
 * for mano0627mano@gmail.com using Firebase Admin SDK.
 *
 * Usage:
 *   set GOOGLE_APPLICATION_CREDENTIALS=path\to\serviceAccountKey.json
 *   node functions/init-admin.js
 */
const admin = require('firebase-admin')

const ADMIN_EMAIL = 'mano0627mano@gmail.com'

if (!admin.apps.length) {
  admin.initializeApp()
}

async function run() {
  const user = await admin.auth().getUserByEmail(ADMIN_EMAIL)
  const now = new Date().toISOString()

  await admin.auth().setCustomUserClaims(user.uid, {
    role: 'admin',
    admin: true,
  })

  const db = admin.firestore()
  await db.collection('users').doc(user.uid).set(
    {
      uid: user.uid,
      email: ADMIN_EMAIL,
      fullName: user.displayName || 'RVN Admin',
      name: user.displayName || 'RVN Admin',
      photoURL: user.photoURL || '',
      role: 'admin',
      updatedAt: now,
    },
    { merge: true }
  )

  await db.collection('adminAllowlist').doc('primary').set(
    {
      email: ADMIN_EMAIL,
      uid: user.uid,
      role: 'admin',
      initializedAt: now,
      updatedAt: now,
    },
    { merge: true }
  )

  console.log(`Initialized admin role and custom claims for ${ADMIN_EMAIL} (uid: ${user.uid}).`)
}

run().catch((err) => {
  console.error('Failed to initialize admin role:', err)
  process.exit(1)
})
