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

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [healthStatus, setHealthStatus] = useState(null)
  const [role, setRole] = useState('customer')
  const [cart, setCart] = useState([])
  const [userShortId, setUserShortId] = useState('user1')
  const [productsRefreshSignal, setProductsRefreshSignal] = useState(0)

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

  const [selectedOrderId, setSelectedOrderId] = useState(null)
  const openOrder = (orderId) => {
    if (!orderId) return
    setSelectedOrderId(orderId)
    setActiveTab('order')
  }

  return (
    <div className="App">
      <Header />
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
            <button 
              className={activeTab === 'inventory' ? 'active' : ''}
              onClick={() => setActiveTab('inventory')}
            >
              Inventory
            </button>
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
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="customer">Customer</option>
              <option value="manufacturer">Manufacturer</option>
            </select>
            <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
              <input style={{padding: '6px 8px', borderRadius: 6, border: '1px solid rgba(0,0,0,0.1)'}} value={userShortId} onChange={(e) => setUserShortId(e.target.value)} title="Short user id used for notifications" />
              <button className={activeTab === 'cart' ? 'active' : ''} onClick={() => setActiveTab('cart')}>Cart ({cart.length})</button>
            </div>
          </div>
        </nav>

        <main className="content">
          {activeTab === 'dashboard' && <Dashboard />}
          {activeTab === 'products' && <Products addToCart={addToCart} role={role} refreshSignal={productsRefreshSignal} />}
          {activeTab === 'inventory' && <Inventory />}
          {activeTab === 'health' && <HealthStatus healthStatus={healthStatus} />}
          {activeTab === 'notifications' && <Notifications onOpenLink={openOrder} />}
          {activeTab === 'settings' && <NotificationSettings userId={userShortId} />}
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
                    const result = await checkout(null)
                    if (!result.success) alert('Checkout failed: ' + (result.error || 'unknown'))
                    else alert('Order placed successfully')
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

