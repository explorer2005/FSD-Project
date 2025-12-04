import { useState } from 'react'
import axios from 'axios'
import './Manufacturer.css'

function Manufacturer({ onCreated }) {
  const [form, setForm] = useState({ sku: '', name: '', description: '', price: 0, stock_quantity: 0, min_stock_level: 10 })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm(prev => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)
    try {
      const payload = {
        sku: form.sku,
        name: form.name,
        description: form.description,
        price: parseFloat(form.price),
        stock_quantity: parseInt(form.stock_quantity),
        min_stock_level: parseInt(form.min_stock_level)
      }
      const res = await axios.post('http://localhost:4000/api/products', payload)
      setSuccess('Product created successfully')
      setForm({ sku: '', name: '', description: '', price: 0, stock_quantity: 0, min_stock_level: 10 })
      if (onCreated) onCreated()
    } catch (err) {
      setError(err.response?.data?.error || err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="manufacturer">
      <h2>Manufacturer - Add Product</h2>
      <form className="manufacturer-form" onSubmit={handleSubmit}>
        <label>SKU</label>
        <input name="sku" value={form.sku} onChange={handleChange} required />
        <label>Name</label>
        <input name="name" value={form.name} onChange={handleChange} required />
        <label>Description</label>
        <textarea name="description" value={form.description} onChange={handleChange} />
        <label>Price</label>
        <input name="price" type="number" step="0.01" value={form.price} onChange={handleChange} required />
        <label>Stock Quantity</label>
        <input name="stock_quantity" type="number" value={form.stock_quantity} onChange={handleChange} required />
        <label>Min Stock Level</label>
        <input name="min_stock_level" type="number" value={form.min_stock_level} onChange={handleChange} required />
        <div className="form-actions">
          <button type="submit" disabled={loading}>{loading ? 'Creating...' : 'Create Product'}</button>
        </div>
        {error && <div className="error">{error}</div>}
        {success && <div className="success">{success}</div>}
      </form>
      <hr />
      <h3>Update Existing Product Stock</h3>
      <form className="manufacturer-form" onSubmit={async (e) => {
        e.preventDefault()
        setLoading(true); setError(null); setSuccess(null)
        try {
          const payload = { sku: form.sku || null, product_id: null, quantityChange: parseInt(form.stock_quantity || 0) }
          const res = await axios.post('http://localhost:4000/api/products/stock', payload)
          setSuccess('Stock updated successfully')
          if (onCreated) onCreated()
        } catch (err) {
          setError(err.response?.data?.error || err.message)
        } finally { setLoading(false) }
      }}>
        <label>Existing SKU</label>
        <input name="sku" value={form.sku} onChange={handleChange} placeholder="Enter existing SKU" />
        <label>Quantity To Add</label>
        <input name="stock_quantity" type="number" value={form.stock_quantity} onChange={handleChange} />
        <div className="form-actions">
          <button type="submit" disabled={loading}>{loading ? 'Updating...' : 'Add Stock'}</button>
        </div>
      </form>
    </div>
  )
}

export default Manufacturer
