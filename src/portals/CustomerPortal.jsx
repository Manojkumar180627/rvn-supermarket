import React, { useEffect, useMemo, useState } from 'react'
import {
  Search,
  MapPin,
  UserRound,
  PackageCheck,
  ShoppingCart,
  Settings,
  Home,
  ShoppingBag,
  Heart,
  ChevronRight,
  Minus,
  Plus,
  Trash2,
  Star,
  Truck,
  ShieldCheck,
  RotateCcw,
  Bell,
  Moon,
  Sun,
  Globe2,
  HelpCircle,
  LogOut,
  X,
  CheckCircle2,
} from 'lucide-react'
import {
  BANNERS,
  CATEGORIES,
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_PRODUCTS,
  ORDER_STATUS,
  formatDateShort,
  isProductPurchasable,
  normalizeOrderStatus,
} from '../constants.js'
import {
  cancelCustomerOrder,
  createOrder,
  firebaseConfigured,
  getCustomerOrders,
  getCustomerProfile,
  subscribeCustomerOrders,
  subscribeProducts,
  subscribeStoreSettings,
  trackEvent,
  updateCustomerProfile,
} from '../firebase.js'
import { Logo, OrderTrackingTimeline } from '../components/SharedUI.jsx'

function safeRead(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

export default function CustomerPortal({
  user,
  profile,
  setProfile,
  theme,
  setTheme,
  language,
  setLanguage,
  onLogout,
}) {
  const [cart, setCart] = useState(() => safeRead('rvn-cart', []))
  const [orders, setOrders] = useState(() => safeRead('rvn-orders', []))
  const [products, setProducts] = useState(DEFAULT_PRODUCTS)
  const [lowStockThreshold, setLowStockThreshold] = useState(DEFAULT_LOW_STOCK_THRESHOLD)
  const [view, setView] = useState('home')
  const [banner, setBanner] = useState(0)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [sort, setSort] = useState('popular')
  const [toast, setToast] = useState('')
  const [showCheckout, setShowCheckout] = useState(false)
  const [logoutConfirm, setLogoutConfirm] = useState(false)
  const [checkoutBusy, setCheckoutBusy] = useState(false)

  useEffect(() => localStorage.setItem('rvn-cart', JSON.stringify(cart)), [cart])
  useEffect(() => localStorage.setItem('rvn-orders', JSON.stringify(orders)), [orders])
  useEffect(() => {
    const t = setInterval(() => setBanner((b) => (b + 1) % BANNERS.length), 4000)
    return () => clearInterval(t)
  }, [])

  const notify = (m) => {
    setToast(m)
    setTimeout(() => setToast(''), 2500)
  }

  useEffect(() => {
    if (!firebaseConfigured) return
    const unsubProducts = subscribeProducts((remoteProducts) => {
      if (remoteProducts && remoteProducts.length > 0) {
        setProducts(remoteProducts)
      }
    })
    const unsubSettings = subscribeStoreSettings((s) => {
      if (s?.lowStockThreshold) setLowStockThreshold(Number(s.lowStockThreshold))
    })
    return () => {
      unsubProducts?.()
      unsubSettings?.()
    }
  }, [])

  useEffect(() => {
    const uid = user?.uid || profile?.uid
    if (!firebaseConfigured || !uid) return
    getCustomerProfile(user || { uid })
      .then((account) => {
        if (account) {
          setProfile({
            ...account,
            name: account.fullName || account.name,
            phone: account.phoneNumber || account.phone,
          })
        }
      })
      .catch(() => {})

    const unsubOrders = subscribeCustomerOrders(
      uid,
      (remoteOrders) => {
        setOrders(
          remoteOrders.map((o) => ({
            id: o.orderId,
            customerName:
              o.customerName ||
              o.deliveryAddress?.name ||
              profile?.fullName ||
              profile?.name ||
              user?.displayName ||
              'Customer',
            items: o.products || [],
            date: o.createdAt ? formatDateShort(o.createdAt) : '',
            total: o.totalAmount,
            status: o.orderStatus,
            payment: o.paymentStatus || 'Paid',
            deliveryAddress: o.deliveryAddress,
          }))
        )
      },
      () => {
        getCustomerOrders(uid)
          .then((remoteOrders) => {
            setOrders(
              remoteOrders.map((o) => ({
                id: o.orderId,
                customerName:
                  o.customerName ||
                  o.deliveryAddress?.name ||
                  profile?.fullName ||
                  profile?.name ||
                  user?.displayName ||
                  'Customer',
                items: o.products || [],
                date: o.createdAt ? formatDateShort(o.createdAt) : '',
                total: o.totalAmount,
                status: o.orderStatus,
                payment: o.paymentStatus || 'Paid',
                deliveryAddress: o.deliveryAddress,
              }))
            )
          })
          .catch(() => {})
      }
    )
    return () => unsubOrders?.()
  }, [user?.uid, profile?.uid])

  // Keep cart items synced with live product prices & stock limits
  useEffect(() => {
    setCart((prevCart) =>
      prevCart.map((item) => {
        const live = products.find(
          (p) => p.docId === item.docId || String(p.id) === String(item.id)
        )
        if (!live) return item
        const maxStock = Math.max(0, Number(live.stock ?? item.stock ?? 0))
        return {
          ...item,
          docId: live.docId || item.docId,
          price: live.price,
          oldPrice: live.oldPrice,
          stock: maxStock,
          availability: live.availability,
          image: live.image,
          name: live.name,
          qty: maxStock > 0 ? Math.min(item.qty, maxStock) : item.qty,
        }
      })
    )
  }, [products])

  const t = (en, ta) => (language === 'ta' ? ta : en)
  const nav = (v) => {
    setView(v)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const getProductStock = (p) => {
    const live = products.find((x) => x.docId === p.docId || String(x.id) === String(p.id))
    return Number((live ?? p)?.stock ?? 0)
  }

  const addToCart = (p) => {
    if (!isProductPurchasable(p)) {
      notify(t('This product is currently out of stock', 'இந்தப் பொருள் தற்போது கையிருப்பில் இல்லை'))
      return false
    }
    const available = getProductStock(p)
    const existing = cart.find((i) => i.id === p.id)
    if (existing && existing.qty >= available) {
      notify(t(`Only ${available} available in stock`, `கையிருப்பில் ${available} மட்டுமே உள்ளது`))
      return false
    }
    setCart((c) => {
      const f = c.find((i) => i.id === p.id)
      return f
        ? c.map((i) => (i.id === p.id ? { ...i, qty: Math.min(available, i.qty + 1), stock: available } : i))
        : [...c, { ...p, qty: 1, stock: available }]
    })
    notify(t('Added to cart', 'வண்டியில் சேர்க்கப்பட்டது'))
    return true
  }

  const buyNow = (p) => {
    const ok = addToCart(p)
    if (ok) setView('cart')
  }

  const changeQty = (id, d) => {
    setCart((c) =>
      c.map((i) => {
        if (i.id !== id) return i
        const available = getProductStock(i)
        const nextQty = i.qty + d
        if (d > 0 && available > 0 && nextQty > available) {
          notify(t(`Only ${available} available in stock`, `கையிருப்பில் ${available} மட்டுமே உள்ளது`))
          return i
        }
        return { ...i, qty: Math.max(1, nextQty) }
      })
    )
  }

  const removeItem = (id) => setCart((c) => c.filter((i) => i.id !== id))
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0)
  const savings = cart.reduce((s, i) => s + Math.max(0, i.oldPrice - i.price) * i.qty, 0)

  const checkout = async (selectedAddress, paymentMethod = 'UPI') => {
    if (!cart.length || checkoutBusy) return
    for (const item of cart) {
      const live = products.find((p) => p.docId === item.docId || String(p.id) === String(item.id))
      if (live) {
        if (!isProductPurchasable(live)) {
          notify(`${live.name} is out of stock. Please remove it from cart.`)
          return
        }
        if (item.qty > Number(live.stock || 0)) {
          notify(`Only ${live.stock} units of ${live.name} available in stock.`)
          return
        }
      }
    }

    setCheckoutBusy(true)
    const uid = user?.uid || profile?.uid
    const fallbackId = 'RVN' + Date.now().toString().slice(-7)
    let createdOrderId = fallbackId

    try {
      if (uid) {
        const record = await createOrder({
          userId: uid,
          customerName: selectedAddress?.name || profile?.name || user?.displayName || 'Customer',
          customerEmail: user?.email || profile?.email || '',
          customerPhone: selectedAddress?.phone || profile?.phone || '',
          products: cart.map((i) => ({
            id: i.id,
            docId: i.docId || (typeof i.id === 'number' ? `prod-${i.id}` : String(i.id)),
            name: i.name,
            category: i.category,
            price: i.price,
            qty: i.qty,
            image: i.image,
          })),
          totalAmount: subtotal,
          paymentStatus: paymentMethod === 'Cash on Delivery' ? 'Pending (COD)' : 'Paid',
          paymentMethod,
          deliveryAddress: selectedAddress,
        })
        createdOrderId = record.orderId
      } else {
        const order = {
          id: createdOrderId,
          customerName:
            selectedAddress?.name ||
            profile?.fullName ||
            profile?.name ||
            user?.displayName ||
            'Customer',
          items: [...cart],
          date: formatDateShort(new Date()),
          total: subtotal,
          status: ORDER_STATUS.PLACED,
          payment: 'Paid',
          deliveryAddress: selectedAddress,
        }
        setOrders((o) => [order, ...o])
      }

      setCart([])
      setShowCheckout(false)
      setView('orders')
      trackEvent('begin_checkout', { value: subtotal, currency: 'INR' })
      notify(
        `Order placed successfully! Being delivered to ${
          selectedAddress?.name || profile?.name || 'your address'
        }.`
      )
    } catch (e) {
      notify(e?.message || 'Unable to place order. Please review stock availability.')
    } finally {
      setCheckoutBusy(false)
    }
  }

  const filtered = useMemo(() => {
    const q = typeof search === 'string' ? search.toLowerCase() : ''
    let p = products.filter(
      (i) =>
        i.availability !== 'Unavailable' &&
        (category === 'All' || i.category === category) &&
        i.name.toLowerCase().includes(q)
    )
    if (sort === 'low') p = [...p].sort((a, b) => a.price - b.price)
    if (sort === 'high') p = [...p].sort((a, b) => b.price - a.price)
    if (sort === 'rating') p = [...p].sort((a, b) => b.rating - a.rating)
    return p
  }, [products, search, category, sort])

  const submitSearch = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      setCategory('All')
      setView('home')
      setTimeout(
        () =>
          document.getElementById('rvn-products')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          }),
        50
      )
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => nav('home')}>
          <Logo />
          <div>
            <b>RVN</b>
            <span>SUPERMARKET</span>
          </div>
        </button>
        <div className="searchbox">
          <Search size={19} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={submitSearch}
            placeholder={t('Search for products', 'பொருட்களைத் தேடுங்கள்')}
          />
        </div>
        <button className="nav-pill address" onClick={() => nav('account')}>
          <MapPin size={18} />
          <span>
            <small>{t('Deliver to', 'விநியோகம்')}</small>
            <b>{profile?.address?.split(',')[0] || 'Set address'}</b>
          </span>
        </button>
        <button className="nav-pill" onClick={() => nav('account')}>
          <UserRound size={19} />
          <span>
            <small>{t('Hello', 'வணக்கம்')}</small>
            <b>{profile?.name?.split(' ')[0] || 'Account'}</b>
          </span>
        </button>
        <button className="nav-pill desktop-only" onClick={() => nav('orders')}>
          <PackageCheck size={19} />
          <b>{t('Orders', 'ஆர்டர்கள்')}</b>
        </button>
        <button className="cart-button" onClick={() => nav('cart')}>
          <ShoppingCart size={21} />
          <span className="cart-count">{cart.reduce((n, i) => n + i.qty, 0)}</span>
        </button>
        <button className="icon-button" onClick={() => nav('settings')}>
          <Settings size={20} />
        </button>
      </header>

      <main>
        {view === 'home' && (
          <HomeView
            banner={banner}
            setBanner={setBanner}
            category={category}
            setCategory={setCategory}
            filtered={filtered}
            sort={sort}
            setSort={setSort}
            addToCart={addToCart}
            buyNow={buyNow}
            lowStockThreshold={lowStockThreshold}
            t={t}
            nav={nav}
          />
        )}
        {view === 'cart' && (
          <CartView
            cart={cart}
            changeQty={changeQty}
            removeItem={removeItem}
            subtotal={subtotal}
            savings={savings}
            onCheckout={() => setShowCheckout(true)}
            t={t}
            nav={nav}
          />
        )}
        {view === 'orders' && (
          <OrdersView orders={orders} notify={notify} setOrders={setOrders} profile={profile} t={t} />
        )}
        {view === 'account' && (
          <AccountView profile={profile} setProfile={setProfile} notify={notify} t={t} />
        )}
        {view === 'settings' && (
          <SettingsView
            profile={profile}
            setProfile={setProfile}
            theme={theme}
            setTheme={setTheme}
            language={language}
            setLanguage={setLanguage}
            notify={notify}
            t={t}
            onLogout={() => setLogoutConfirm(true)}
          />
        )}
      </main>

      <nav className="mobile-nav">
        <button onClick={() => nav('home')} className={view === 'home' ? 'active' : ''}>
          <Home />
          <span>{t('Home', 'முகப்பு')}</span>
        </button>
        <button onClick={() => nav('orders')} className={view === 'orders' ? 'active' : ''}>
          <PackageCheck />
          <span>{t('Orders', 'ஆர்டர்கள்')}</span>
        </button>
        <button onClick={() => nav('cart')} className={view === 'cart' ? 'active' : ''}>
          <ShoppingCart />
          <span>{t('Cart', 'வண்டி')}</span>
        </button>
        <button onClick={() => nav('account')} className={view === 'account' ? 'active' : ''}>
          <UserRound />
          <span>{t('Account', 'கணக்கு')}</span>
        </button>
        <button onClick={() => nav('settings')} className={view === 'settings' ? 'active' : ''}>
          <Settings />
          <span>{t('Settings', 'அமைப்புகள்')}</span>
        </button>
      </nav>

      {toast && (
        <div className="toast">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}
      {showCheckout && (
        <Checkout
          cart={cart}
          total={subtotal}
          onClose={() => setShowCheckout(false)}
          onPay={checkout}
          profile={profile}
          busy={checkoutBusy}
          t={t}
        />
      )}
      {logoutConfirm && (
        <Confirm
          onCancel={() => setLogoutConfirm(false)}
          onConfirm={() => {
            setLogoutConfirm(false)
            onLogout()
          }}
        />
      )}
    </div>
  )
}

function HomeView({
  banner,
  setBanner,
  category,
  setCategory,
  filtered,
  sort,
  setSort,
  addToCart,
  buyNow,
  lowStockThreshold,
  t,
  nav,
}) {
  const drag = React.useRef({ startX: 0, active: false, pointerId: null })
  const [dragOffset, setDragOffset] = useState(0)
  const startDrag = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (e.target.closest?.('button,a')) return
    drag.current = { startX: e.clientX, active: true, pointerId: e.pointerId }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const moveDrag = (e) => {
    if (!drag.current.active || drag.current.pointerId !== e.pointerId) return
    const offset = e.clientX - drag.current.startX
    setDragOffset(Math.max(-28, Math.min(28, offset * 0.45)))
  }
  const endDrag = (e) => {
    if (!drag.current.active || drag.current.pointerId !== e.pointerId) return
    const distance = e.clientX - drag.current.startX
    drag.current.active = false
    setDragOffset(0)
    if (Math.abs(distance) >= 45) {
      if (distance < 0) setBanner((b) => (b + 1) % BANNERS.length)
      else setBanner((b) => (b - 1 + BANNERS.length) % BANNERS.length)
    }
  }
  return (
    <>
      <section className="hero">
        <div
          className="promo"
          key={banner}
          style={{
            background: BANNERS[banner].color,
            transform: dragOffset ? `translateX(${dragOffset}px)` : undefined,
            transition: dragOffset ? 'none' : undefined,
          }}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDragStart={(e) => e.preventDefault()}
        >
          <div className="promo-copy">
            <span>{BANNERS[banner].tag}</span>
            <h1>{BANNERS[banner].title}</h1>
            <p>{BANNERS[banner].sub}</p>
            <button onClick={() => nav('home')}>
              SHOP NOW <ChevronRight size={17} />
            </button>
          </div>
          <img src={BANNERS[banner].image} alt="Grocery offer" />
          <div className="promo-dots">
            {BANNERS.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Show promotional banner ${i + 1}`}
                className={i === banner ? 'active' : ''}
                onClick={() => setBanner(i)}
              />
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="section-title">
          <div>
            <p>EXPLORE COLLECTION</p>
            <h2>{t('Shop by Category', 'வகை வாரியாக வாங்குங்கள்')}</h2>
          </div>
        </div>
        <div className="category-row">
          {CATEGORIES.map(([name, icon]) => (
            <button
              key={name}
              className={category === name ? 'active' : ''}
              onClick={() => setCategory(category === name ? 'All' : name)}
            >
              <span>{icon}</span>
              <b>{name}</b>
            </button>
          ))}
        </div>
      </section>
      <section className="section" id="rvn-products">
        <div className="section-title">
          <div>
            <p>{category === 'All' ? 'HAND-PICKED FOR YOU' : 'FILTERED PRODUCTS'}</p>
            <h2>{category === 'All' ? t('Fresh Deals & Best Sellers', 'சிறந்த சலுகைகள்') : category}</h2>
          </div>
          <div className="sort">
            <label>{t('Sort by', 'வரிசைப்படுத்து')}</label>
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="popular">Popular</option>
              <option value="low">Price: Low to High</option>
              <option value="high">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>
        <div className="product-grid">
          {filtered.map((p) => (
            <ProductCard
              key={p.docId || p.id}
              p={p}
              addToCart={addToCart}
              buyNow={buyNow}
              lowStockThreshold={lowStockThreshold}
            />
          ))}
        </div>
        {!filtered.length && (
          <div className="empty">
            <ShoppingBag size={46} />
            <h3>No products found</h3>
            <p>Try a different search or category.</p>
          </div>
        )}
      </section>
      <section className="benefits">
        <div>
          <Truck />
          <span>
            <b>Free Delivery</b>
            <small>On orders above ₹499</small>
          </span>
        </div>
        <div>
          <ShieldCheck />
          <span>
            <b>Secure Payment</b>
            <small>100% protected checkout</small>
          </span>
        </div>
        <div>
          <RotateCcw />
          <span>
            <b>Easy Returns</b>
            <small>Quick and hassle-free</small>
          </span>
        </div>
      </section>
    </>
  )
}

function ProductCard({ p, addToCart, buyNow, lowStockThreshold }) {
  const discount =
    p.discount !== undefined
      ? Number(p.discount)
      : p.oldPrice > p.price
      ? Math.round((1 - p.price / p.oldPrice) * 100)
      : 0
  const stock = Number(p.stock ?? 0)
  const available = isProductPurchasable(p)

  return (
    <article className={`product ${!available ? 'out-of-stock' : ''}`}>
      <div className="product-media">
        {discount > 0 && <span className="discount">-{discount}%</span>}
        {!available && <span className="rvn-oos-tag">OUT OF STOCK</span>}
        <button className="heart" aria-label="Favorite">
          <Heart size={18} />
        </button>
        <img src={p.image} alt={p.name} />
      </div>
      <div className="product-info">
        <span className="category-label">{p.category}</span>
        <h3>{p.name}</h3>
        <div className="rating">
          <Star size={14} fill="currentColor" />
          <b>{p.rating}</b>
          <small>(120+)</small>
          <span
            className={`rvn-stock-pill ${
              !available ? 'oos' : stock <= lowStockThreshold ? 'low' : 'ok'
            }`}
          >
            {!available ? 'Out of stock' : stock <= lowStockThreshold ? `${stock} left` : `${stock} in stock`}
          </span>
        </div>
        <div className="price">
          <b>₹{p.price}</b>
          {p.oldPrice > p.price && <del>₹{p.oldPrice}</del>}
        </div>
        <div className="product-actions">
          <button className="add" disabled={!available} onClick={() => addToCart(p)}>
            <ShoppingCart size={17} />
            {window.innerWidth < 700 ? '' : available ? 'Add' : 'Out'}
          </button>
          <button className="buy" disabled={!available} onClick={() => buyNow(p)}>
            {available ? 'Buy Now' : 'Unavailable'}
          </button>
        </div>
      </div>
    </article>
  )
}

function CartView({ cart, changeQty, removeItem, subtotal, savings, onCheckout, t, nav }) {
  if (!cart.length)
    return (
      <div className="page empty-cart">
        <ShoppingCart size={58} />
        <h1>{t('Your cart is empty', 'உங்கள் வண்டி காலியாக உள்ளது')}</h1>
        <p>{t('Add fresh groceries and everyday essentials.', 'புதிய மளிகைப் பொருட்களைச் சேர்க்கவும்.')}</p>
        <button className="primary" onClick={() => nav('home')}>
          Continue Shopping
        </button>
      </div>
    )
  return (
    <div className="page cart-page">
      <div className="page-heading">
        <p>YOUR BASKET</p>
        <h1>
          {t('Shopping Cart', 'கடைவண்டி')} <span>({cart.reduce((n, i) => n + i.qty, 0)} items)</span>
        </h1>
      </div>
      <div className="cart-layout">
        <section className="cart-items">
          {cart.map((i) => (
            <article className="cart-item" key={i.id}>
              <img src={i.image} alt={i.name} />
              <div className="cart-item-info">
                <span>{i.category}</span>
                <h3>{i.name}</h3>
                <p>
                  ₹{i.price} <del>₹{i.oldPrice}</del>
                </p>
              </div>
              <div className="qty">
                <button onClick={() => changeQty(i.id, -1)}>
                  <Minus size={16} />
                </button>
                <b>{i.qty}</b>
                <button onClick={() => changeQty(i.id, 1)}>
                  <Plus size={16} />
                </button>
              </div>
              <b className="item-total">₹{i.price * i.qty}</b>
              <button className="remove" onClick={() => removeItem(i.id)}>
                <Trash2 size={18} />
              </button>
            </article>
          ))}
        </section>
        <aside className="summary">
          <h2>Price Details</h2>
          <div>
            <span>Subtotal</span>
            <b>₹{subtotal + savings}</b>
          </div>
          <div>
            <span>Discount</span>
            <b className="green">-₹{savings}</b>
          </div>
          <div>
            <span>Delivery</span>
            <b className="green">FREE</b>
          </div>
          <hr />
          <div className="total">
            <span>Total Amount</span>
            <b>₹{subtotal}</b>
          </div>
          <button className="primary wide" onClick={onCheckout}>
            PROCEED TO CHECKOUT
          </button>
          <p>
            <ShieldCheck size={15} /> Safe and secure payments
          </p>
        </aside>
      </div>
    </div>
  )
}

function OrdersView({ orders, notify, setOrders, profile, t }) {
  if (!orders.length)
    return (
      <div className="page empty-cart">
        <PackageCheck size={58} />
        <h1>{t('No orders yet', 'ஆர்டர்கள் இல்லை')}</h1>
        <p>Your order history will appear here.</p>
      </div>
    )
  const cancel = async (id) => {
    try {
      await cancelCustomerOrder(id, profile)
      setOrders((o) =>
        o.map((x) => (x.id === id ? { ...x, status: ORDER_STATUS.CANCELLED } : x))
      )
      notify('Your order has been cancelled')
    } catch (err) {
      notify(err?.message || 'Unable to cancel order.')
    }
  }
  return (
    <div className="page">
      <div className="page-heading">
        <p>PURCHASE HISTORY</p>
        <h1>{t('My Orders', 'என் ஆர்டர்கள்')}</h1>
      </div>
      <div className="order-list">
        {orders.map((o) => {
          const normalized = normalizeOrderStatus(o.status)
          const isCancelled = normalized === ORDER_STATUS.CANCELLED
          const isDelivered = normalized === ORDER_STATUS.DELIVERED
          const customerName =
            o.customerName ||
            o.deliveryAddress?.name ||
            profile?.fullName ||
            profile?.name ||
            'Customer'

          return (
            <article className="order-card" key={o.id}>
              <header>
                <div>
                  <small>ORDER ID</small>
                  <b>#{String(o.id).slice(-10)}</b>
                </div>
                <div>
                  <small>CUSTOMER NAME</small>
                  <b>{customerName}</b>
                </div>
                <div>
                  <small>ORDER DATE</small>
                  <b>{o.date}</b>
                </div>
                <div>
                  <small>PAYMENT</small>
                  <b className="green">
                    <CheckCircle2 size={14} /> {o.payment}
                  </b>
                </div>
                <div>
                  <small>TOTAL</small>
                  <b>₹{o.total}</b>
                </div>
              </header>
              <div className="order-products">
                {(o.items || []).map((i, idx) => (
                  <div key={i.id || idx}>
                    <img src={i.image} alt={i.name} />
                    <span>
                      <b>{i.name}</b>
                      <small>Qty: {i.qty}</small>
                    </span>
                  </div>
                ))}
              </div>
              <div className="rvn-customer-timeline-box">
                <OrderTrackingTimeline status={normalized} showCustomerMessage={true} />
              </div>
              <footer>
                <span className={isCancelled ? 'cancelled' : 'status'}>
                  {isCancelled ? 'Cancelled' : `● ${normalized}`}
                </span>
                <div>
                  {!isCancelled && !isDelivered && (
                    <>
                      <button
                        onClick={() =>
                          notify(`Live status: ${normalized}`)
                        }
                      >
                        Track Order
                      </button>
                      <button className="danger" onClick={() => cancel(o.id)}>
                        Cancel Order
                      </button>
                    </>
                  )}
                </div>
              </footer>
            </article>
          )
        })}
      </div>
    </div>
  )
}

function AccountView({ profile, setProfile, notify, t }) {
  const [edit, setEdit] = useState(false)
  const [draft, setDraft] = useState(profile || { name: '', phone: '', address: '' })
  useEffect(() => setDraft(profile || { name: '', phone: '', address: '' }), [profile])
  const save = async () => {
    try {
      if (profile?.uid) {
        await updateCustomerProfile(profile.uid, {
          fullName: draft.name,
          phoneNumber: draft.phone,
          address: draft.address,
        })
      }
      const updated = {
        ...profile,
        name: draft.name,
        fullName: draft.name,
        phone: draft.phone,
        phoneNumber: draft.phone,
        address: draft.address,
      }
      setProfile(updated)
      setEdit(false)
      notify(t('Profile updated', 'சுயவிவரம் புதுப்பிக்கப்பட்டது'))
    } catch (e) {
      notify(e?.message || 'Unable to update profile.')
    }
  }
  return (
    <div className="page settings-page">
      <div className="page-heading">
        <p>PERSONAL INFORMATION</p>
        <h1>{t('My Account', 'என் கணக்கு')}</h1>
      </div>
      <div className="profile-card">
        <div className="avatar">
          {profile?.name?.charAt(0) || profile?.fullName?.charAt(0) || 'R'}
          <span />
        </div>
        <div className="profile-fields">
          <label>
            Customer Name
            <input
              disabled={!edit}
              value={draft.name || ''}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            Phone Number
            <input
              disabled={!edit}
              value={draft.phone || ''}
              onChange={(e) =>
                setDraft({ ...draft, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
              }
            />
          </label>
          <label>
            Delivery Address
            <textarea
              disabled={!edit}
              value={draft.address || ''}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
            />
          </label>
        </div>
        <div className="profile-actions">
          {!edit ? (
            <button className="primary" onClick={() => setEdit(true)}>
              EDIT PROFILE
            </button>
          ) : (
            <>
              <button className="primary" onClick={save}>
                SAVE CHANGES
              </button>
              <button
                className="secondary"
                onClick={() => {
                  setDraft(profile)
                  setEdit(false)
                }}
              >
                CANCEL
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function SettingsView({
  theme,
  setTheme,
  language,
  setLanguage,
  notify,
  t,
  onLogout,
}) {
  const [notifications, setNotifications] = useState(() =>
    safeRead('rvn-notifications', { orders: true, offers: true })
  )
  const toggle = (key) => {
    const next = { ...notifications, [key]: !notifications[key] }
    setNotifications(next)
    localStorage.setItem('rvn-notifications', JSON.stringify(next))
    notify(t('Preference updated', 'விருப்பம் புதுப்பிக்கப்பட்டது'))
  }
  return (
    <div className="page settings-page">
      <div className="page-heading">
        <p>PREFERENCES</p>
        <h1>{t('Settings', 'அமைப்புகள்')}</h1>
      </div>
      <div className="settings-grid">
        <section>
          <h2>
            <UserRound /> {t('My Profile', 'என் சுயவிவரம்')}
          </h2>
          <button
            onClick={() =>
              notify(t('Use My Account to edit details', 'விவரங்களைத் திருத்த My Account-ஐ பயன்படுத்தவும்'))
            }
          >
            <span>View &amp; Edit Profile</span>
            <ChevronRight />
          </button>
        </section>
        <section>
          <h2>
            <Globe2 /> {t('Language', 'மொழி')}
          </h2>
          <div className="choice">
            <button className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>
              English
            </button>
            <button className={language === 'ta' ? 'active' : ''} onClick={() => setLanguage('ta')}>
              தமிழ்
            </button>
          </div>
        </section>
        <section>
          <h2>
            <Bell /> {t('Notifications', 'அறிவிப்புகள்')}
          </h2>
          <Toggle label="Order updates" checked={notifications.orders} onChange={() => toggle('orders')} />
          <Toggle label="Special offers" checked={notifications.offers} onChange={() => toggle('offers')} />
        </section>
        <section>
          <h2>
            {theme === 'dark' ? <Moon /> : <Sun />} {t('App Preferences', 'பயன்பாட்டு விருப்பங்கள்')}
          </h2>
          <div className="choice theme-choice">
            <button className={theme === 'light' ? 'active' : ''} onClick={() => setTheme('light')}>
              <Sun /> Light
            </button>
            <button className={theme === 'dark' ? 'active' : ''} onClick={() => setTheme('dark')}>
              <Moon /> Dark
            </button>
          </div>
        </section>
        <section className="support">
          <h2>
            <HelpCircle /> {t('Help & Support', 'உதவி & ஆதரவு')}
          </h2>
          {[
            'Contact Us',
            'Customer Support',
            'Frequently Asked Questions',
            'Privacy Policy',
            'Terms and Conditions',
          ].map((x) => (
            <button key={x} onClick={() => notify(`${x} is available 24/7`)}>
              <span>{x}</span>
              <ChevronRight />
            </button>
          ))}
        </section>
      </div>
      <button className="logout" onClick={onLogout}>
        <LogOut /> {t('Logout', 'வெளியேறு')}
      </button>
    </div>
  )
}

function Toggle({ label, checked, onChange }) {
  return (
    <div className="toggle">
      <span>{label}</span>
      <button className={checked ? 'on' : ''} onClick={onChange}>
        <i />
      </button>
    </div>
  )
}

function Checkout({ cart, total, onClose, onPay, profile, busy, t }) {
  const [method, setMethod] = useState('UPI')
  const [view, setView] = useState('payment')
  const [extraAddresses, setExtraAddresses] = useState(() => safeRead('rvn-delivery-addresses', []))
  const existingAddress = {
    name: profile?.fullName || profile?.name || 'Customer',
    phone: profile?.phoneNumber || profile?.phone || '',
    address: profile?.address || '',
  }
  const [selected, setSelected] = useState(existingAddress)
  const [form, setForm] = useState({ name: '', phone: '', address: '' })
  const [formError, setFormError] = useState('')
  const [orderNotice, setOrderNotice] = useState(false)

  const submitAddress = (e) => {
    e.preventDefault()
    if (!form.name.trim()) {
      setFormError('Name is required.')
      return
    }
    if (!/^[6-9]\d{9}$/.test(form.phone)) {
      setFormError('Enter a valid 10-digit phone number.')
      return
    }
    if (form.address.trim().length < 8) {
      setFormError('Please enter a complete address.')
      return
    }
    const address = { name: form.name.trim(), phone: form.phone, address: form.address.trim() }
    const updated = [address, ...extraAddresses]
    setExtraAddresses(updated)
    localStorage.setItem('rvn-delivery-addresses', JSON.stringify(updated))
    setSelected(address)
    setForm({ name: '', phone: '', address: '' })
    setFormError('')
    setView('payment')
  }

  const placeOrder = () => {
    setOrderNotice(true)
    setTimeout(() => onPay(selected, method), 650)
  }

  if (view === 'form')
    return (
      <div className="modal-backdrop">
        <div className="checkout-modal address-form-modal">
          <button className="modal-close" onClick={() => setView('payment')}>
            <X />
          </button>
          <p className="eyebrow">NEW DELIVERY ADDRESS</p>
          <h1>Address Details</h1>
          <form onSubmit={submitAddress} className="address-form">
            <label>
              Name
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full name"
              />
            </label>
            <label>
              Phone Number
              <div className="phone">
                <span>+91</span>
                <input
                  inputMode="numeric"
                  maxLength="10"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })}
                  placeholder="98765 43210"
                />
              </div>
            </label>
            <label>
              Address
              <textarea
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="House, street, area, city and PIN code"
              />
            </label>
            {formError && <div className="address-error">{formError}</div>}
            <button className="primary wide" type="submit">
              SUBMIT
            </button>
          </form>
        </div>
      </div>
    )

  const addresses = [existingAddress, ...extraAddresses]
  return (
    <div className="modal-backdrop">
      <div className="checkout-modal">
        <button className="modal-close" onClick={onClose}>
          <X />
        </button>
        <p className="eyebrow">SECURE CHECKOUT</p>
        <h1>Payment Details</h1>
        <h3>Delivery Address</h3>
        <div className="address-options">
          {addresses.map((address, index) => (
            <button
              type="button"
              key={`${address.name}-${index}`}
              className={`address-choice ${
                selected?.address === address.address && selected?.phone === address.phone
                  ? 'active'
                  : ''
              }`}
              onClick={() => setSelected(address)}
            >
              <span className="address-radio" />
              <MapPin />
              <span>
                <small>{index === 0 ? 'Existing address' : `Delivering to ${address.name}`}</small>
                <b>
                  {address.name} · {address.phone}
                </b>
                <em>{address.address}</em>
              </span>
            </button>
          ))}
        </div>
        {addresses.length === 1 && (
          <div className="delivery-address">
            <MapPin />
            <span>
              <small>Delivering to {existingAddress.name}</small>
              <b>{existingAddress.address}</b>
            </span>
          </div>
        )}
        <button type="button" className="create-address-button" onClick={() => setView('form')}>
          + Create new address
        </button>
        <h3>Payment Method</h3>
        <div className="payment-methods">
          {['UPI', 'Card', 'Cash on Delivery'].map((m) => (
            <button key={m} className={method === m ? 'active' : ''} onClick={() => setMethod(m)}>
              {m}
            </button>
          ))}
        </div>
        {method === 'UPI' && (
          <div className="upi">
            <span>UPI ID</span>
            <input placeholder="name@bank" />
          </div>
        )}
        <div className="checkout-total">
          <span>Total payable</span>
          <b>₹{total}</b>
        </div>
        <button className="primary wide" disabled={busy} onClick={placeOrder}>
          {busy ? 'PROCESSING ORDER...' : 'PAY & PLACE ORDER'}
        </button>
        {orderNotice && (
          <div className="order-confirm-notice">
            <CheckCircle2 size={17} />
            <span>Order placed successfully! Being delivered to {selected.name}.</span>
          </div>
        )}
      </div>
    </div>
  )
}

function Confirm({ onCancel, onConfirm }) {
  return (
    <div className="modal-backdrop">
      <div className="confirm-modal">
        <LogOut />
        <h2>Logout of RVN?</h2>
        <p>You can log in again using your details.</p>
        <div>
          <button className="secondary" onClick={onCancel}>
            CANCEL
          </button>
          <button className="danger-button" onClick={onConfirm}>
            LOGOUT
          </button>
        </div>
      </div>
    </div>
  )
}
