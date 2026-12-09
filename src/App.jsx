import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import {
  firebaseConfigured,
  logoutFirebase,
  resolveUserPortalAccess,
  signInWithGoogle,
  watchAuthState,
} from './firebase.js'
import { isAdminEmail, isEmployeeEmail, isEmployeeRecordActive } from './constants.js'
import { ErrorBoundary, Logo, Splash } from './components/SharedUI.jsx'

const AdminPortal = lazy(() => import('./portals/AdminPortal.jsx'))
const EmployeePortal = lazy(() => import('./portals/EmployeePortal.jsx'))
const EmployeeAccessGate = lazy(() => import('./portals/EmployeeAccessGate.jsx'))
const CustomerPortal = lazy(() => import('./portals/CustomerPortal.jsx'))

function safeRead(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

function Welcome({ onGoogleLogin, externalError = '' }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const continueWithGoogle = async () => {
    setError('')
    setLoading(true)
    try {
      await onGoogleLogin()
    } catch (e) {
      console.error('Google login / role routing error:', e?.code, e?.message, e)
      setError(
        e?.code === 'auth/popup-closed-by-user'
          ? 'Google sign-in was cancelled.'
          : e?.message || 'Unable to sign in with Google.'
      )
    } finally {
      setLoading(false)
    }
  }

  const visibleError = error || externalError

  return (
    <div className="welcome">
      <div className="welcome-art">
        <div className="orb orb1" />
        <div className="orb orb2" />
        <div className="basket">🛒</div>
        <div className="grocery g1">🥦</div>
        <div className="grocery g2">🥛</div>
        <div className="grocery g3">🍞</div>
      </div>
      <div className="welcome-card">
        <Logo />
        <p className="eyebrow">A Warm Welcome to You!</p>
        <h1>
          Welcome to
          <br />
          <span>RVN Supermarket</span>
        </h1>
        <p className="tagline">Your Everyday Needs, Just a Click Away!</p>
        <button className="google-button" disabled={loading} onClick={continueWithGoogle}>
          {loading ? (
            'CONNECTING...'
          ) : (
            <>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M21.35 12.18c0-.74-.07-1.45-.19-2.13H12v4.03h5.24a4.48 4.48 0 0 1-1.94 2.94v2.46h3.14c1.84-1.69 2.91-4.18 2.91-7.3z"
                />
                <path
                  fill="#34A853"
                  d="M12 21.75c2.62 0 4.82-.87 6.43-2.27l-3.14-2.46c-.87.59-1.98.94-3.29.94-2.54 0-4.69-1.71-5.46-4.01H3.3v2.54A9.75 9.75 0 0 0 12 21.75z"
                />
                <path
                  fill="#FBBC05"
                  d="M6.54 13.95A5.86 5.86 0 0 1 6.23 12c0-.68.11-1.34.31-1.95V7.51H3.3A9.75 9.75 0 0 0 2.25 12c0 1.57.38 3.06 1.05 4.49l3.24-2.54z"
                />
                <path
                  fill="#EA4335"
                  d="M12 6.04c1.43 0 2.71.49 3.72 1.46l2.78-2.78A9.36 9.36 0 0 0 12 2.25a9.75 9.75 0 0 0-8.7 5.26l3.24 2.54C7.31 7.75 9.46 6.04 12 6.04z"
                />
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>
        {(visibleError) && <div className="google-error">{visibleError}</div>}
      </div>
    </div>
  )
}

function App() {
  const [stage, setStage] = useState('splash')
  const [authUser, setAuthUser] = useState(null)
  const [accessState, setAccessState] = useState(null)
  const [profile, setProfile] = useState(() => {
    const saved = safeRead('rvn-profile', null)
    if (saved && (isAdminEmail(saved.email) || isEmployeeEmail(saved.email))) {
      return null
    }
    return saved
  })
  const [theme, setTheme] = useState(() => localStorage.getItem('rvn-theme') || 'light')
  const [language, setLanguage] = useState(() => localStorage.getItem('rvn-language') || 'en')
  const [sessionError, setSessionError] = useState('')
  const activeResolutionRef = useRef(new Map())

  useEffect(() => {
    if (profile && !isAdminEmail(profile.email) && !isEmployeeEmail(profile.email)) {
      localStorage.setItem('rvn-profile', JSON.stringify(profile))
    } else if (!profile) {
      localStorage.removeItem('rvn-profile')
    }
  }, [profile])

  useEffect(() => localStorage.setItem('rvn-theme', theme), [theme])
  useEffect(() => localStorage.setItem('rvn-language', language), [language])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const resolveAndRouteUser = useCallback(async (user) => {
    if (!user) return null
    if (activeResolutionRef.current.has(user.uid)) {
      return activeResolutionRef.current.get(user.uid)
    }

    const promise = (async () => {
      setSessionError('')
      const resolved = await resolveUserPortalAccess(user)
      setAuthUser(user)
      setAccessState(resolved)
      if (resolved.portal === 'customer' && resolved.profile) {
        setProfile(resolved.profile)
      }
      setStage(resolved.portal)
      return resolved
    })()

    activeResolutionRef.current.set(user.uid, promise)
    try {
      return await promise
    } finally {
      activeResolutionRef.current.delete(user.uid)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      setStage((current) => {
        if (current !== 'splash') return current
        return profile ? 'customer' : 'welcome'
      })
    }, 1000)
    return () => clearTimeout(timer)
  }, [profile])

  useEffect(() => {
    if (!firebaseConfigured) return
    const unsubscribe = watchAuthState(async (user) => {
      if (!user) {
        setAuthUser(null)
        setAccessState(null)
        return
      }
      try {
        await resolveAndRouteUser(user)
      } catch (e) {
        console.error('Unable to restore RVN session:', e?.code, e?.message, e)
        setSessionError(e?.message || 'Unable to verify account permissions.')
        setStage('welcome')
      }
    })
    return unsubscribe
  }, [resolveAndRouteUser])

  const handleGoogleLogin = async () => {
    setSessionError('')
    const user = await signInWithGoogle()
    try {
      await resolveAndRouteUser(user)
    } catch (err) {
      await logoutFirebase().catch(() => {})
      throw err
    }
  }

  const handleEmployeeApproved = useCallback((employeeRecord) => {
    setAccessState((prev) => ({
      ...(prev || {}),
      portal: 'employee',
      employee: employeeRecord,
    }))
    setStage('employee')
  }, [])

  const handleLogout = async () => {
    await logoutFirebase().catch(() => {})
    localStorage.removeItem('rvn-profile')
    setProfile(null)
    setAuthUser(null)
    setAccessState(null)
    setSessionError('')
    setStage('welcome')
  }

  if (stage === 'splash') return <Splash />
  if (stage === 'welcome') return <Welcome onGoogleLogin={handleGoogleLogin} externalError={sessionError} />

  if (
    stage === 'admin' &&
    authUser &&
    isAdminEmail(authUser.email) &&
    authUser.emailVerified !== false
  ) {
    return (
      <Suspense fallback={<Splash />}>
        <AdminPortal
          user={authUser}
          theme={theme}
          setTheme={setTheme}
          onLogout={handleLogout}
        />
      </Suspense>
    )
  }

  if (
    stage === 'employee' &&
    authUser &&
    isEmployeeEmail(authUser.email) &&
    isEmployeeRecordActive(accessState?.employee)
  ) {
    return (
      <Suspense fallback={<Splash />}>
        <EmployeePortal
          user={authUser}
          employee={accessState.employee}
          theme={theme}
          setTheme={setTheme}
          onAccessRestricted={(restrictedRecord) => {
            setAccessState((prev) => ({
              ...(prev || {}),
              portal: 'employee_gate',
              employee: restrictedRecord || prev?.employee || null,
              gateStatus: restrictedRecord?.status || 'Revoked',
            }))
            setStage('employee_gate')
          }}
          onLogout={handleLogout}
        />
      </Suspense>
    )
  }

  if (stage === 'employee_gate' && authUser && isEmployeeEmail(authUser.email)) {
    return (
      <Suspense fallback={<Splash />}>
        <EmployeeAccessGate
          user={authUser}
          initialGateStatus={accessState?.gateStatus}
          initialRequest={accessState?.request}
          initialEmployee={accessState?.employee}
          onApproved={handleEmployeeApproved}
          onLogout={handleLogout}
        />
      </Suspense>
    )
  }

  return (
    <Suspense fallback={<Splash />}>
      <CustomerPortal
        user={authUser}
        profile={profile}
        setProfile={setProfile}
        theme={theme}
        setTheme={setTheme}
        language={language}
        setLanguage={setLanguage}
        onLogout={handleLogout}
      />
    </Suspense>
  )
}

export { ErrorBoundary }
export default function Root() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  )
}
