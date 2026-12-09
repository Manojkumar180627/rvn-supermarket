# Firebase setup (RVN Supermarket Three-Portal System)

Project ID: `rvn-supermarket-35058`

## 1. Add Web App Config
1. Open Firebase Console for **`rvn-supermarket-35058`** → **Project settings → Your apps → Web app**.
2. Copy the `firebaseConfig` object into `src/firebase.js` (or into `.env` using `.env.example` keys).

## 2. Enable Authentication & Fix Localhost / 127.0.0.1 CORS
1. In Firebase Console → **Authentication → Sign-in method**, enable **Google**.
2. In **Authentication → Settings → Authorized domains**, ensure both `localhost` and `127.0.0.1` (plus your deployed domain) are added.
3. In Google Cloud Console → **APIs & Services → Credentials** for `rvn-supermarket-35058`, verify the Browser API key is not blocking `http://127.0.0.1:5173/*` or `http://localhost:5173/*` and that **Identity Toolkit API** is enabled.
4. Enable **Cloud Firestore** (and optionally **Cloud Storage** for product image uploads).

## 3. Deploy Security Rules & Cloud Functions
Install the Firebase CLI (`npm install -g firebase-tools`), sign in (`firebase login`), and deploy:

```bash
firebase deploy --only firestore:rules,storage
```

To enable server-side Firebase Custom Claims via the included `functions/` package (requires Blaze plan):

```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```

## 4. Role-Based Access Rules
- **Admin Portal**: Exclusively restricted to verified `mano0627mano@gmail.com` (enforced in `firestore.rules`, `storage.rules`, and `functions/index.js`).
- **Admin Custom Claims Bootstrap (Optional CLI)**: After `mano0627mano@gmail.com` exists in Firebase Auth, run `node functions/init-admin.js` with a Firebase service account (`GOOGLE_APPLICATION_CREDENTIALS`) to initialize Custom Claims and `adminAllowlist/primary` via Firebase Admin SDK (`syncRoleClaims` also sets these automatically on login).
- **Employee Portal**: Requires a verified Google account ending in `.rvn@gmail.com` AND Admin approval (`employees/{uid}` active/approved). Employees cannot self-approve or modify final (`Delivered` / `Cancelled`) orders.
- **Customer Portal**: All other verified Google accounts enter the existing Customer Portal and can read products, decrement stock atomically when placing orders, and read/cancel only their own orders.
