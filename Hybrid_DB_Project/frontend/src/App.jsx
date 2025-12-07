import { useState, useEffect } from 'react'
import './App.css'
import Header from './components/Header'
import Dashboard from './components/Dashboard'
import Products from './components/Products'
import Inventory from './components/Inventory'
import HealthStatus from './components/HealthStatus'
import Notifications from './components/Notifications'
import Manufacturer from './components/Manufacturer'
import OrderDetails from './components/OrderDetails'
import NotificationSettings from './components/NotificationSettings'
import Login from './components/Login'
import Register from './components/Register'

function App() {
  console.log('🚀 App component loaded!')
  const [activeTab, setActiveTab] = useState('dashboard')
  const [healthStatus, setHealthStatus] = useState(null)
  const [role, setRole] = useState('customer')
  const [cart, setCart] = useState([])
  const [userShortId, setUserShortId] = useState('user1')
  const [productsRefreshSignal, setProductsRefreshSignal] = useState(0)
  const [user, setUser] = useState(null)
  const [authView, setAuthView] = useState('login') // 'login' or 'register'
  const [selectedOrderId, setSelectedOrderId] = useState(null)

  useEffect(() => {
    // Check if user is already logged in
    const storedUser = localStorage.getItem('user')
    if (storedUser) {
      try {
        const userData = JSON.parse(storedUser)
        setUser(userData)
        setRole(userData.role)
        setUserShortId(userData.user_id)
      } catch (e) {
        console.error('Error parsing stored user:', e)
        localStorage.removeItem('user')
      }
    }
  }, [])

  useEffect(() => {
    // Fetch health status on mount
    fetch('http://localhost:4000/health')
      .then(res => res.json())
      .then(data => setHealthStatus(data))
      .catch(err => {
        console.error('Health check failed:', err)
        setHealthStatus({ status: 'error', message: 'Backend not reachable' })
      })
  }, [])

  const handleLogin = (userData) => {
    console.log('Login successful, user data:', userData);
    setUser(userData);
    setRole(userData.role);
    setUserShortId(userData.user_id);
    setActiveTab('dashboard');
  }

  const handleRegister = (userData) => {
    console.log('Registration successful, user data:', userData);
    setUser(userData);
    setRole(userData.role);
    setUserShortId(userData.user_id);
    setActiveTab('dashboard');
  }

  const handleLogout = () => {
    localStorage.removeItem('user')
    setUser(null)
    setRole('customer')
    setUserShortId('user1')
    setCart([])
    setActiveTab('dashboard')
  }

  // If not logged in, show auth screens
  if (!user) {
    console.log('User not logged in, showing auth view:', authView);
    if (authView === 'login') {
      return (
        <Login 
          onSuccess={handleLogin}
          onSwitchToRegister={() => setAuthView('register')}
        />
      )
    } else {
      return (
        <Register 
          onSuccess={handleRegister}
          onSwitchToLogin={() => setAuthView('login')}
        />
      )
    }
  }

  console.log('User logged in, rendering main app. User:', user, 'Active tab:', activeTab);

  const addToCart = (product, qty = 1) => {
    setCart(prev => {
      const found = prev.find(p => p.product_id === product.product_id)
      if (found) {
        return prev.map(p => p.product_id === product.product_id ? { ...p, quantity: p.quantity + qty } : p)
      }
      return [...prev, { ...product, quantity: qty }]
    })
    setActiveTab('cart')
  }

  const removeFromCart = (product_id) => setCart(prev => prev.filter(p => p.product_id !== product_id))

  const updateQuantity = (product_id, qty) => setCart(prev => prev.map(p => p.product_id === product_id ? { ...p, quantity: qty } : p))

  const checkout = async (userId = null) => {
    if (cart.length === 0) return { success: false, error: 'Cart is empty' }
    try {
      const items = cart.map(p => ({ product_id: p.product_id, quantity: p.quantity, unit_price: p.unit_price || p.price }))
      const payload = { user_id: userId, user_short_id: userShortId, items }
      const res = await fetch('http://localhost:4000/api/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      })
      const data = await res.json()
      if (res.ok) {
        setCart([])
        setActiveTab('orders')
        return { success: true, data }
      }
      return { success: false, error: data.error }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  const handleProductCreated = () => {
    // trigger products refetch in Products component
    setProductsRefreshSignal(s => s + 1)
  }

  const openOrder = (orderId) => {
    if (!orderId) return
    setSelectedOrderId(orderId)
    setActiveTab('order')
  }

  return (
    <div className="App">
      <Header user={user} onLogout={handleLogout} />
      <div className="container">
        <nav className="tabs">
          <div className="left-tabs">
            <button 
              className={activeTab === 'dashboard' ? 'active' : ''}
              onClick={() => setActiveTab('dashboard')}
            >
              Dashboard
            </button>
            <button 
              className={activeTab === 'products' ? 'active' : ''}
              onClick={() => setActiveTab('products')}
            >
              Products
            </button>
            {role === 'manufacturer' && (
              <button 
                className={activeTab === 'inventory' ? 'active' : ''}
                onClick={() => setActiveTab('inventory')}
              >
                Inventory
              </button>
            )}
            <button 
              className={activeTab === 'health' ? 'active' : ''}
              onClick={() => setActiveTab('health')}
            >
              System Health
            </button>
            <button
              className={activeTab === 'notifications' ? 'active' : ''}
              onClick={() => setActiveTab('notifications')}
            >
              Notifications
            </button>
            <button
              className={activeTab === 'settings' ? 'active' : ''}
              onClick={() => setActiveTab('settings')}
            >
              Settings
            </button>
          </div>

          <div className="right-tabs">
            <div style={{padding: '8px 14px', background: 'rgba(255,255,255,0.2)', color: '#e6eefc', borderRadius: '10px', fontSize: '14px', fontWeight: '600'}}>
              {role.toUpperCase()}
            </div>
            {role === 'customer' && (
              <button className={activeTab === 'cart' ? 'active' : ''} onClick={() => setActiveTab('cart')}>Cart ({cart.length})</button>
            )}
          </div>
        </nav>

        <main className="content">
          {activeTab === 'dashboard' && <Dashboard />}
          {activeTab === 'products' && <Products addToCart={addToCart} role={role} refreshSignal={productsRefreshSignal} />}
          {activeTab === 'inventory' && <Inventory />}
          {activeTab === 'health' && <HealthStatus healthStatus={healthStatus} />}
          {activeTab === 'notifications' && <Notifications onOpenLink={openOrder} userId={user.user_id} username={user.username} />}
          {activeTab === 'settings' && <NotificationSettings userId={user.user_id} />}
          {role === 'manufacturer' && activeTab === 'products' && <Manufacturer onCreated={handleProductCreated} />}
          {activeTab === 'order' && <OrderDetails orderId={selectedOrderId} />}

          {activeTab === 'cart' && (
            <div className="cart-view">
              <h2>Cart</h2>
              {cart.length === 0 && <p>Your cart is empty.</p>}
              {cart.map(item => (
                <div key={item.product_id} className="cart-item">
                  <div className="cart-item-left">
                    <strong>{item.name}</strong>
                    <div>Price: ${parseFloat(item.unit_price || item.price).toFixed(2)}</div>
                  </div>
                  <div className="cart-item-right">
                    <input type="number" min="1" value={item.quantity} onChange={(e) => updateQuantity(item.product_id, parseInt(e.target.value || '1'))} />
                    <button onClick={() => removeFromCart(item.product_id)}>Remove</button>
                  </div>
                </div>
              ))}
              {cart.length > 0 && (
                <div className="cart-actions">
                  <button onClick={async () => {
                    const result = await checkout(user.user_id)
                    if (!result.success) alert('Checkout failed: ' + (result.error || 'unknown'))
                    else alert('Order placed successfully! Check your email for confirmation.')
                  }}>Checkout</button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

export default App

