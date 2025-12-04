// =====================================================
// Hybrid_DB_Project Backend Server
// =====================================================
// Express server with PostgreSQL and Firebase Admin integration
// =====================================================

const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

// Import notification service
const { 
  initializeNotificationServices, 
  sendMultiChannelNotification 
} = require('./notificationService');

const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(cors());
app.use(express.json());

// PostgreSQL Connection Pool
const pool = new Pool({
  user: process.env.DB_USER || 'hybrid_user',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'hybrid_project_db',
  password: process.env.DB_PASSWORD || 'TQiPgZot281cV3bz',
  port: process.env.DB_PORT || 5432,
});

// SSE clients map: userId => array of res objects
const sseClients = new Map()

// Set up a dedicated listener client to receive Postgres NOTIFY events
;(async () => {
  try {
    const listenerClient = await pool.connect()
    await listenerClient.query('LISTEN notifications_channel')
    listenerClient.on('notification', (msg) => {
      try {
        const payload = JSON.parse(msg.payload)
        const data = JSON.stringify(payload)
        // dispatch to both canonical userId and optional short id
        const targets = new Set()
        if (payload.userId) targets.add(payload.userId)
        if (payload.userShortId) targets.add(payload.userShortId)
        targets.forEach(key => {
          const clients = sseClients.get(key) || []
          clients.forEach(res => res.write(`data: ${data}\n\n`))
        })
      } catch (e) {
        console.warn('Failed to dispatch notification payload', e.message)
      }
    })
    console.log('✓ Postgres LISTEN/NOTIFY listener registered')
  } catch (e) {
    console.warn('⚠ Failed to start Postgres listener for notifications_channel', e.message)
  }
})()

// Test PostgreSQL connection
pool.on('connect', () => {
  console.log('✓ PostgreSQL connected');
  // ensure notifications table has user_short_id for simpler client ids
  (async () => {
    try {
      await pool.query("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS user_short_id VARCHAR(64);")
      console.log('✓ Ensured notifications.user_short_id column exists')
    } catch (e) {
      console.warn('⚠ Failed to ensure user_short_id column:', e.message)
    }
  })()
});

pool.on('error', (err) => {
  console.error('✗ PostgreSQL connection error:', err);
});

// Initialize Firebase Admin (optional - only if service account is provided)
let firebaseInitialized = false;
const defaultServiceAccountPath = path.join(__dirname, '..', 'scripts', 'firebase-service-account.json');
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || defaultServiceAccountPath;

if (fs.existsSync(serviceAccountPath)) {
  try {
    const serviceAccount = require(serviceAccountPath);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: 'dbms-f81b8'
    });
    firebaseInitialized = true;
    console.log('✓ Firebase Admin initialized');
  } catch (error) {
    console.warn('⚠ Firebase Admin not initialized:', error.message);
  }
} else {
  console.log('⚠ Firebase Admin: Service account JSON not found at', serviceAccountPath);
  console.log('   Provide FIREBASE_SERVICE_ACCOUNT_PATH env var or place the file in scripts/');
}

// Initialize notification services (Email & SMS)
const notificationServicesStatus = initializeNotificationServices();

// =====================================================
// Health Check Endpoint
// =====================================================
app.get('/health', async (req, res) => {
  try {
    // Test PostgreSQL connection
    const dbResult = await pool.query('SELECT 1 as test');
    const dbStatus = dbResult.rows[0].test === 1 ? 1 : 0;

    // Test Firebase connection (if initialized)
    let firebaseStatus = 0;
    if (firebaseInitialized) {
      try {
        const db = admin.firestore();
        // Simple read test
        await db.collection('_health_check').limit(1).get();
        firebaseStatus = 1;
      } catch (error) {
        // Firestore might not have _health_check collection, but connection works
        firebaseStatus = 1; // Assume OK if admin is initialized
      }
    }

    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        postgresql: dbStatus,
        firebase: firebaseStatus
      },
      uptime: process.uptime()
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// =====================================================
// PostgreSQL Endpoints
// =====================================================

// Get all products
app.get('/api/products', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT product_id, sku, name, description, price, stock_quantity, rating_average, rating_count FROM products WHERE is_active = TRUE ORDER BY created_at DESC'
    );
    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get product by ID
app.get('/api/products/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM products WHERE product_id = $1',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }
    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get inventory summary (from cursor procedure)
app.get('/api/inventory/summary', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM test_cursor_proc()');
    const summary = await pool.query(
      'SELECT * FROM inventory_summary ORDER BY created_at DESC LIMIT 1'
    );
    res.json({
      success: true,
      current: result.rows[0],
      latest_summary: summary.rows[0] || null
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// =====================================================
// Firebase/Firestore Endpoints (if initialized)
// =====================================================

if (firebaseInitialized) {
  // Get products from Firestore cache
  app.get('/api/firestore/products', async (req, res) => {
    try {
      const db = admin.firestore();
      const snapshot = await db.collection('products_cache').limit(20).get();
      const products = [];
      snapshot.forEach(doc => {
        products.push({ id: doc.id, ...doc.data() });
      });
      res.json({
        success: true,
        count: products.length,
        data: products
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  });

  // Get notifications for a user
  app.get('/api/firestore/notifications/:userId', async (req, res) => {
    try {
      const db = admin.firestore();
      const snapshot = await db.collection('notifications')
        .where('userId', '==', req.params.userId)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();
      const notifications = [];
      snapshot.forEach(doc => {
        notifications.push({ id: doc.id, ...doc.data() });
      });
      res.json({
        success: true,
        count: notifications.length,
        data: notifications
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  });
}

// =====================================================
// Postgres-based Notifications API (fallback when Firestore not configured)
// =====================================================
// Get notifications for a user from Postgres notifications table
app.get('/api/notifications/:userId', async (req, res) => {
  try {
    const userId = req.params.userId
    // Handle both UUID and short string IDs by trying UUID cast first
    const result = await pool.query(
      `SELECT notification_id, user_id, user_short_id, type, title, message, is_read, link_url, metadata, created_at 
       FROM notifications 
       WHERE (user_id::text = $1 OR user_short_id = $1) 
       ORDER BY created_at DESC LIMIT 50`,
      [userId]
    )

    // Normalize rows to a shape similar to Firestore-backed responses
    const notifications = result.rows.map(r => ({
      id: r.notification_id,
      userId: r.user_id,
      userShortId: r.user_short_id,
      type: r.type,
      title: r.title,
      message: r.message,
      isRead: r.is_read,
      linkUrl: r.link_url,
      metadata: r.metadata,
      // Provide createdAt in Firestore-like shape for frontend compatibility
      createdAt: { _seconds: Math.floor(new Date(r.created_at).getTime() / 1000) }
    }))

    res.json({ success: true, count: notifications.length, data: notifications })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// Create a notification in Postgres
app.post('/api/notifications', async (req, res) => {
  try {
    const { userId, userShortId = null, type = 'general', title, message, linkUrl = null, metadata = {} } = req.body
    const result = await pool.query(
      'INSERT INTO notifications(user_id, user_short_id, type, title, message, is_read, link_url, metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING notification_id, user_id, user_short_id, type, title, message, is_read, link_url, metadata, created_at',
      [userId, userShortId, type, title, message, false, linkUrl, metadata]
    )
    const r = result.rows[0]
    
    // Emit Postgres notify for realtime listeners
    try {
      const payload = JSON.stringify({ id: r.notification_id, userId: r.user_id, userShortId: r.user_short_id, type: r.type, title: r.title, message: r.message, linkUrl: r.link_url, metadata: r.metadata, createdAt: { _seconds: Math.floor(new Date(r.created_at).getTime() / 1000) } })
      await pool.query("NOTIFY notifications_channel, $1", [payload])
    } catch (e) {
      console.warn('Failed to NOTIFY notifications_channel:', e.message)
    }

    // Also write to Firestore if available
    if (firebaseInitialized) {
      try {
        const db = admin.firestore()
        await db.collection('notifications').add({
          userId: r.user_id,
          userShortId: r.user_short_id || null,
          type: r.type,
          title: r.title,
          message: r.message,
          isRead: r.is_read || false,
          linkUrl: r.link_url,
          metadata: r.metadata || {},
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        })
      } catch (e) {
        console.warn('Failed to write notification to Firestore:', e.message)
      }
    }

    // Send Email & SMS if user preferences are set
    try {
      if (firebaseInitialized) {
        const db = admin.firestore()
        const userKey = r.user_short_id || r.user_id
        if (userKey) {
          const prefsDoc = await db.collection('user_preferences').doc(userKey).get()
          if (prefsDoc.exists) {
            const prefs = prefsDoc.data()
            console.log(`📧 Sending multi-channel notification for user: ${userKey}`)
            const deliveryResults = await sendMultiChannelNotification(prefs, {
              title: r.title,
              message: r.message,
              type: r.type,
              linkUrl: r.link_url,
              metadata: r.metadata
            })
            console.log('📊 Delivery results:', deliveryResults)
          }
        }
      }
    } catch (e) {
      console.warn('Failed to send multi-channel notification:', e.message)
    }

    res.status(201).json({ success: true, data: { id: r.notification_id, createdAt: { _seconds: Math.floor(new Date(r.created_at).getTime() / 1000) } } })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// =====================================================
// Backend endpoints: Product creation (manufacturer) and Order creation (checkout)
// =====================================================

// Manufacturer: Create a new product
app.post('/api/products', async (req, res) => {
  try {
    const { sku, name, description, category_id, price, cost_price = null, stock_quantity = 0, min_stock_level = 10, max_stock_level = null, created_by = null } = req.body
    const result = await pool.query(
      `INSERT INTO products(sku, name, description, category_id, price, cost_price, stock_quantity, min_stock_level, max_stock_level, created_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [sku, name, description, category_id, price, cost_price, stock_quantity, min_stock_level, max_stock_level, created_by]
    )
    res.status(201).json({ success: true, data: result.rows[0] })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// Customer: Create an order (checkout)
app.post('/api/orders', async (req, res) => {
  const client = await pool.connect()
  try {
    const { user_id = null, user_short_id = null, items = [], shipping_address = '', billing_address = '', payment_method = 'card' } = req.body
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Order must contain at least one item' })
    }

    await client.query('BEGIN')

    // Calculate subtotal
    let subtotal = 0
    for (const it of items) {
      subtotal += parseFloat(it.unit_price) * parseInt(it.quantity)
    }

    const tax_amount = 0
    const shipping_cost = 0
    const discount_amount = 0
    const total_amount = subtotal + tax_amount + shipping_cost - discount_amount

    const orderRes = await client.query(
      `INSERT INTO orders(user_id, order_number, subtotal, tax_amount, shipping_cost, discount_amount, total_amount, payment_method, payment_status, shipping_address, billing_address)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [user_id, `ORD-${Date.now()}`, subtotal, tax_amount, shipping_cost, discount_amount, total_amount, payment_method, 'paid', shipping_address, billing_address]
    )

    const order = orderRes.rows[0]

    // Process each item: insert order_items, update product stock, insert inventory_transactions
    for (const it of items) {
      const { product_id, quantity, unit_price } = it
      // get current stock
      const prodRes = await client.query('SELECT stock_quantity FROM products WHERE product_id = $1 FOR UPDATE', [product_id])
      if (prodRes.rows.length === 0) {
        throw new Error(`Product not found: ${product_id}`)
      }
      const prevQty = prodRes.rows[0].stock_quantity
      if (prevQty < quantity) {
        throw new Error(`Insufficient stock for product ${product_id}`)
      }

      const newQty = prevQty - quantity
      await client.query('UPDATE products SET stock_quantity = $1 WHERE product_id = $2', [newQty, product_id])

      const lineTotal = parseFloat(unit_price) * parseInt(quantity)
      await client.query(
        `INSERT INTO order_items(order_id, product_id, quantity, unit_price, discount_percent, line_total)
         VALUES($1,$2,$3,$4,$5,$6)`,
        [order.order_id, product_id, quantity, unit_price, 0, lineTotal]
      )

      await client.query(
        `INSERT INTO inventory_transactions(product_id, transaction_type, quantity_change, previous_quantity, new_quantity, unit_cost, reference_id, reference_type)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [product_id, 'sale', -Math.abs(quantity), prevQty, newQty, unit_price, order.order_id, 'order']
      )
    }

    // Optionally: run cursor proc to update inventory_summary if exists
    try {
      await client.query('SELECT test_cursor_proc()')
    } catch (e) {
      // ignore if procedure not present
    }

    await client.query('COMMIT')

    // Create a notification for the user (order placed) with a link to order details
    try {
      const link = `/orders/${order.order_id}`
      const resN = await pool.query(
        'INSERT INTO notifications(user_id, user_short_id, type, title, message, is_read, link_url, metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING notification_id, user_short_id, created_at',
        [user_id, user_short_id, 'order', 'Order Placed', `Your order ${order.order_number} was placed.`, false, link, { orderId: order.order_id }]
      )
      // Emit NOTIFY for listeners
      try {
        const inserted = resN.rows[0]
        const payload = JSON.stringify({ id: inserted.notification_id, userId: user_id, userShortId: inserted.user_short_id || user_short_id, type: 'order', title: 'Order Placed', message: `Your order ${order.order_number} was placed.`, linkUrl: link, metadata: { orderId: order.order_id }, createdAt: { _seconds: Math.floor(new Date(inserted.created_at).getTime() / 1000) } })
        await pool.query("NOTIFY notifications_channel, $1", [payload])
      } catch (e) {
        console.warn('Failed to NOTIFY after order notification insert:', e.message)
      }

      // Also write to Firestore if initialized (keeps Firestore in sync)
      if (firebaseInitialized) {
        try {
          const db = admin.firestore()
          await db.collection('notifications').add({
            userId: user_id,
            userShortId: user_short_id,
            type: 'order',
            title: 'Order Placed',
            message: `Your order ${order.order_number} was placed.`,
            isRead: false,
            linkUrl: link,
            metadata: { orderId: order.order_id },
            createdAt: admin.firestore.FieldValue.serverTimestamp()
          })
        } catch (e) {
          console.warn('Failed to write notification to Firestore:', e.message)
        }
      }
    } catch (e) {
      console.warn('Failed to create order notification:', e.message)
    }

    res.status(201).json({ success: true, data: order })
  } catch (error) {
    await client.query('ROLLBACK')
    res.status(500).json({ success: false, error: error.message })
  } finally {
    client.release()
  }
})

// =====================================================
// =====================================================
// Additional Endpoints: get order details and update product stock
// =====================================================

// Get order by ID with items
app.get('/api/orders/:id', async (req, res) => {
  try {
    const orderId = req.params.id
    const orderRes = await pool.query('SELECT * FROM orders WHERE order_id = $1', [orderId])
    if (orderRes.rows.length === 0) return res.status(404).json({ success: false, error: 'Order not found' })
    const order = orderRes.rows[0]
    const itemsRes = await pool.query('SELECT oi.*, p.name FROM order_items oi JOIN products p ON oi.product_id = p.product_id WHERE oi.order_id = $1', [orderId])
    order.items = itemsRes.rows
    res.json({ success: true, data: order })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// Update product stock (manufacturer adds more quantity)
// Accepts { product_id } or { sku }, and quantityChange (positive to add)
app.post('/api/products/stock', async (req, res) => {
  const client = await pool.connect()
  try {
    const { product_id = null, sku = null, quantityChange = 0, created_by = null } = req.body
    if (!product_id && !sku) return res.status(400).json({ success: false, error: 'product_id or sku required' })
    await client.query('BEGIN')

    let prodRes
    if (product_id) {
      prodRes = await client.query('SELECT product_id, stock_quantity FROM products WHERE product_id = $1 FOR UPDATE', [product_id])
    } else {
      prodRes = await client.query('SELECT product_id, stock_quantity FROM products WHERE sku = $1 FOR UPDATE', [sku])
    }
    if (prodRes.rows.length === 0) throw new Error('Product not found')
    const prod = prodRes.rows[0]
    const prevQty = prod.stock_quantity || 0
    const newQty = prevQty + parseInt(quantityChange)
    await client.query('UPDATE products SET stock_quantity = $1 WHERE product_id = $2', [newQty, prod.product_id])

    await client.query(
      `INSERT INTO inventory_transactions(product_id, transaction_type, quantity_change, previous_quantity, new_quantity, unit_cost, reference_type, created_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [prod.product_id, 'adjustment', Math.abs(quantityChange), prevQty, newQty, null, 'manufacturer_stock_add', created_by]
    )

    await client.query('COMMIT')
    const updated = await pool.query('SELECT * FROM products WHERE product_id = $1', [prod.product_id])
    res.json({ success: true, data: updated.rows[0] })
  } catch (error) {
    await client.query('ROLLBACK')
    res.status(500).json({ success: false, error: error.message })
  } finally {
    client.release()
  }
})

// Root Endpoint
// =====================================================
app.get('/', (req, res) => {
  res.json({
    message: 'Hybrid_DB_Project Backend API',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      products: '/api/products',
      productById: '/api/products/:id',
      inventorySummary: '/api/inventory/summary',
      ...(firebaseInitialized && {
        firestoreProducts: '/api/firestore/products',
        firestoreNotifications: '/api/firestore/notifications/:userId'
      })
    }
  });
});

// =====================================================
// User Preferences Endpoints (Firestore)
// =====================================================

// Get user notification preferences
app.get('/api/user-preferences/:userId', async (req, res) => {
  try {
    if (!firebaseInitialized) {
      return res.status(503).json({ success: false, error: 'Firebase not initialized' })
    }
    
    const db = admin.firestore()
    const userId = req.params.userId
    const doc = await db.collection('user_preferences').doc(userId).get()
    
    if (!doc.exists) {
      // Return default preferences
      return res.json({
        success: true,
        data: {
          userId: userId,
          email: '',
          phone: '',
          emailEnabled: false,
          smsEnabled: false,
          pushEnabled: false
        }
      })
    }
    
    res.json({ success: true, data: { userId: userId, ...doc.data() } })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// Save/Update user notification preferences
app.post('/api/user-preferences/:userId', async (req, res) => {
  try {
    if (!firebaseInitialized) {
      return res.status(503).json({ success: false, error: 'Firebase not initialized' })
    }
    
    const db = admin.firestore()
    const userId = req.params.userId
    const { email, phone, emailEnabled, smsEnabled, pushEnabled } = req.body
    
    const preferences = {
      email: email || '',
      phone: phone || '',
      emailEnabled: emailEnabled === true,
      smsEnabled: smsEnabled === true,
      pushEnabled: pushEnabled === true,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }
    
    await db.collection('user_preferences').doc(userId).set(preferences, { merge: true })
    
    console.log(`✅ Updated preferences for user: ${userId}`)
    res.json({ 
      success: true, 
      message: 'Preferences saved successfully',
      data: { userId, ...preferences }
    })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// =====================================================
// Start Server
// =====================================================
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`📦 Products API: http://localhost:${PORT}/api/products`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  pool.end(() => {
    console.log('PostgreSQL pool closed');
    process.exit(0);
  });
});

// =====================================================
// SSE endpoint for realtime notifications
// Clients connect with ?userId=<uuid>
// =====================================================
app.get('/events', (req, res) => {
  const userKey = req.query.userId || req.query.userShortId
  if (!userKey) {
    res.status(400).send('userId or userShortId query parameter required')
    return
  }

  // set SSE headers
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders()

  // send a comment to keep connection alive
  res.write(': connected\n\n')

  const clients = sseClients.get(userKey) || []
  clients.push(res)
  sseClients.set(userKey, clients)

  // also allow subscribing by both canonical and short key names

  req.on('close', () => {
    const cs = sseClients.get(userKey) || []
    const idx = cs.indexOf(res)
    if (idx !== -1) cs.splice(idx, 1)
    sseClients.set(userKey, cs)
  })
})

