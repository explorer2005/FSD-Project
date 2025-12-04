import { useState, useEffect } from 'react'
import axios from 'axios'
import './OrderDetails.css'

function OrderDetails({ orderId }) {
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!orderId) return
    setLoading(true); setError(null)
    axios.get(`http://localhost:4000/api/orders/${orderId}`)
      .then(res => setOrder(res.data.data))
      .catch(err => setError(err.response?.data?.error || err.message))
      .finally(() => setLoading(false))
  }, [orderId])

  if (!orderId) return <div>Please select an order to view details.</div>
  if (loading) return <div>Loading order...</div>
  if (error) return <div className="error">{error}</div>
  if (!order) return null

  return (
    <div className="order-details">
      <h2>Order {order.order_number}</h2>
      <div><strong>Status:</strong> {order.status}</div>
      <div><strong>Total:</strong> ${parseFloat(order.total_amount).toFixed(2)}</div>
      <div><strong>Placed At:</strong> {new Date(order.created_at).toLocaleString()}</div>
      <h3>Items</h3>
      {order.items && order.items.map(i => (
        <div key={i.order_item_id} className="order-item">
          <div><strong>{i.name}</strong></div>
          <div>Qty: {i.quantity} × ${parseFloat(i.unit_price).toFixed(2)}</div>
          <div>Line total: ${parseFloat(i.line_total).toFixed(2)}</div>
        </div>
      ))}
    </div>
  )
}

export default OrderDetails
