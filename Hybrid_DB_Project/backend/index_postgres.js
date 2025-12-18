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
const bcrypt = require('bcrypt');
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
// Authentication Endpoints
// =====================================================

// Register new user (Customer or Manufacturer)
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password, full_name, phone, role } = req.body;

    // Validation
    if (!username || !email || !password || !full_name) {
      return res.status(400).json({ 
        success: false, 
        error: 'Username, email, password, and full name are required' 
      });
    }

    // Validate role
    const validRoles = ['customer', 'manufacturer', 'admin', 'manager', 'staff'];
    const userRole = role || 'customer';
    if (!validRoles.includes(userRole)) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid role. Must be customer, manufacturer, admin, manager, or staff' 
      });
    }

    // Check if user already exists
    const existingUser = await pool.query(
      'SELECT user_id FROM users WHERE username = $1 OR email = $2',
      [username, email]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({ 
        success: false, 
        error: 'Username or email already exists' 
      });
    }

    // Hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    // Insert new user
    const result = await pool.query(
      `INSERT INTO users (username, email, password_hash, full_name, phone, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING user_id, username, email, full_name, phone, role, is_active, created_at`,
      [username, email, password_hash, full_name, phone || null, userRole]
    );

    const newUser = result.rows[0];

    // 👤 TERMINAL LOG: User Registration
    console.log('\n' + '='.repeat(60));
    console.log('👤 NEW USER REGISTERED');
    console.log('='.repeat(60));
    console.log(`📋 User ID:   ${newUser.user_id}`);
    console.log(`👔 Role:      ${newUser.role.toUpperCase()}`);
    console.log(`📧 Email:     ${newUser.email}`);
    console.log(`🏷️  Username:  ${newUser.username}`);
    console.log(`📝 Full Name: ${newUser.full_name}`);
    console.log(`📞 Phone:     ${newUser.phone || 'N/A'}`);
    console.log(`⏰ Registered: ${new Date(newUser.created_at).toLocaleString()}`);
    console.log('='.repeat(60) + '\n');

    // Sync to Firestore if available
    if (firebaseInitialized) {
      try {
        const db = admin.firestore();
        await db.collection('users').doc(newUser.user_id).set({
          userId: newUser.user_id,
          username: newUser.username,
          email: newUser.email,
          fullName: newUser.full_name,
          phone: newUser.phone || null,
          role: newUser.role,
          isActive: newUser.is_active,
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
        console.log(`🔥 User synced to Firestore`);
      } catch (e) {
        console.warn('Failed to sync user to Firestore:', e.message);
      }
    }

    res.status(201).json({
      success: true,
      message: `${userRole.charAt(0).toUpperCase() + userRole.slice(1)} registered successfully`,
      user: {
        user_id: newUser.user_id,
        username: newUser.username,
        email: newUser.email,
        full_name: newUser.full_name,
        role: newUser.role,
        phone: newUser.phone
      }
    });
  } catch (error) {
    console.error('Registration error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Login endpoint
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ 
        success: false, 
        error: 'Username and password are required' 
      });
    }

    // Find user
    const result = await pool.query(
      'SELECT user_id, username, email, password_hash, full_name, phone, role, is_active FROM users WHERE username = $1 OR email = $1',
      [username]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid credentials' 
      });
    }

    const user = result.rows[0];

    // Check if user is active
    if (!user.is_active) {
      return res.status(403).json({ 
        success: false, 
        error: 'Account is deactivated' 
      });
    }

    // Verify password
    const passwordMatch = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatch) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid credentials' 
      });
    }

    // Update last login
    await pool.query(
      'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE user_id = $1',
      [user.user_id]
    );

    // 🔐 TERMINAL LOG: User Login
    console.log('\n' + '='.repeat(60));
    console.log('🔐 USER LOGIN');
    console.log('='.repeat(60));
    console.log(`👤 User:     ${user.username}`);
    console.log(`👔 Role:     ${user.role.toUpperCase()}`);
    console.log(`📧 Email:    ${user.email}`);
    console.log(`⏰ Time:     ${new Date().toLocaleString()}`);
    console.log('='.repeat(60) + '\n');

    res.json({
      success: true,
      message: 'Login successful',
      user: {
        user_id: user.user_id,
        username: user.username,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        phone: user.phone
      }
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get all users (for admin/debug)
app.get('/api/users', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT user_id, username, email, full_name, phone, role, is_active, created_at, last_login FROM users ORDER BY created_at DESC'
    );
    res.json({ 
      success: true, 
      count: result.rows.length, 
      users: result.rows 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// User Notification Preferences Endpoints
// =====================================================

// Get user notification preferences
app.get('/api/user-preferences/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await pool.query(
      'SELECT * FROM user_preferences WHERE user_id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      // Create default preferences if not exists
      const userResult = await pool.query('SELECT email FROM users WHERE user_id = $1', [userId]);
      if (userResult.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      const defaultPrefs = await pool.query(
        `INSERT INTO user_preferences (user_id, notification_email, email_enabled, push_enabled)
         VALUES ($1, $2, false, true)
         RETURNING *`,
        [userId, userResult.rows[0].email]
      );

      return res.json({ 
        success: true, 
        data: defaultPrefs.rows[0],
        message: 'Default preferences created'
      });
    }

    res.json({ 
      success: true, 
      data: result.rows[0] 
    });
  } catch (error) {
    console.error('Error fetching preferences:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update user notification preferences
app.post('/api/user-preferences/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { 
      notification_email, 
      notification_phone, 
      email_enabled, 
      sms_enabled,
      push_enabled,
      order_notifications,
      low_stock_alerts,
      system_alerts,
      marketing_emails,
      daily_digest,
      weekly_summary
    } = req.body;

    // Check if preferences exist
    const existing = await pool.query(
      'SELECT preference_id FROM user_preferences WHERE user_id = $1',
      [userId]
    );

    let result;
    if (existing.rows.length === 0) {
      // Create new preferences
      result = await pool.query(
        `INSERT INTO user_preferences (
          user_id, notification_email, notification_phone, 
          email_enabled, sms_enabled, push_enabled,
          order_notifications, low_stock_alerts, system_alerts, 
          marketing_emails, daily_digest, weekly_summary
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *`,
        [userId, notification_email, notification_phone, email_enabled, sms_enabled, push_enabled,
         order_notifications, low_stock_alerts, system_alerts, marketing_emails, daily_digest, weekly_summary]
      );
    } else {
      // Update existing preferences
      result = await pool.query(
        `UPDATE user_preferences 
         SET notification_email = COALESCE($2, notification_email),
             notification_phone = COALESCE($3, notification_phone),
             email_enabled = COALESCE($4, email_enabled),
             sms_enabled = COALESCE($5, sms_enabled),
             push_enabled = COALESCE($6, push_enabled),
             order_notifications = COALESCE($7, order_notifications),
             low_stock_alerts = COALESCE($8, low_stock_alerts),
             system_alerts = COALESCE($9, system_alerts),
             marketing_emails = COALESCE($10, marketing_emails),
             daily_digest = COALESCE($11, daily_digest),
             weekly_summary = COALESCE($12, weekly_summary),
             updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $1
         RETURNING *`,
        [userId, notification_email, notification_phone, email_enabled, sms_enabled, push_enabled,
         order_notifications, low_stock_alerts, system_alerts, marketing_emails, daily_digest, weekly_summary]
      );
    }

    console.log('\n' + '='.repeat(60));
    console.log('⚙️  USER PREFERENCES UPDATED');
    console.log('='.repeat(60));
    console.log(`👤 User ID:       ${userId}`);
    console.log(`📧 Email:         ${notification_email || 'Not set'}`);
    console.log(`📧 Email Enabled: ${email_enabled ? '✅ YES' : '❌ NO'}`);
    console.log(`📱 SMS Enabled:   ${sms_enabled ? '✅ YES' : '❌ NO'}`);
    console.log(`🔔 Push Enabled:  ${push_enabled ? '✅ YES' : '❌ NO'}`);
    console.log('='.repeat(60) + '\n');

    res.json({ 
      success: true, 
      message: 'Preferences saved successfully',
      data: result.rows[0] 
    });
  } catch (error) {
    console.error('Error saving preferences:', error.message);
    res.status(500).json({ success: false, error: error.message });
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

// Mark single notification as read
app.patch('/api/notifications/:notificationId/read', async (req, res) => {
  try {
    const { notificationId } = req.params
    const result = await pool.query(
      'UPDATE notifications SET is_read = true WHERE notification_id = $1 RETURNING *',
      [notificationId]
    )
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Notification not found' })
    }

    const notification = result.rows[0]
    
    console.log(`✅ Notification marked as read: ${notificationId}`)
    
    // Update in Firestore if available
    if (firebaseInitialized) {
      try {
        const db = admin.firestore()
        const snapshot = await db.collection('notifications')
          .where('notificationId', '==', notificationId)
          .limit(1)
          .get()
        
        if (!snapshot.empty) {
          await snapshot.docs[0].ref.update({ isRead: true })
          console.log(`🔥 Firestore notification updated to read`)
        }
      } catch (e) {
        console.warn('Failed to update Firestore notification:', e.message)
      }
    }

    res.json({ success: true, data: notification })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// Mark all notifications as read for a user
app.patch('/api/notifications/:userId/read-all', async (req, res) => {
  try {
    const { userId } = req.params
    const result = await pool.query(
      'UPDATE notifications SET is_read = true WHERE (user_id::text = $1 OR user_short_id = $1) AND is_read = false RETURNING notification_id',
      [userId]
    )

    console.log(`✅ Marked ${result.rowCount} notifications as read for user ${userId}`)
    
    // Update in Firestore if available
    if (firebaseInitialized) {
      try {
        const db = admin.firestore()
        const snapshot = await db.collection('notifications')
          .where('userId', '==', userId)
          .where('isRead', '==', false)
          .get()
        
        const batch = db.batch()
        snapshot.docs.forEach(doc => {
          batch.update(doc.ref, { isRead: true })
        })
        await batch.commit()
        console.log(`🔥 Updated ${snapshot.size} Firestore notifications to read`)
      } catch (e) {
        console.warn('Failed to update Firestore notifications:', e.message)
      }
    }

    res.json({ success: true, count: result.rowCount })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// Delete a notification
app.delete('/api/notifications/:notificationId', async (req, res) => {
  try {
    const { notificationId } = req.params
    const result = await pool.query(
      'DELETE FROM notifications WHERE notification_id = $1 RETURNING *',
      [notificationId]
    )
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Notification not found' })
    }

    console.log(`🗑️  Notification deleted: ${notificationId}`)
    
    // Delete from Firestore if available
    if (firebaseInitialized) {
      try {
        const db = admin.firestore()
        const snapshot = await db.collection('notifications')
          .where('notificationId', '==', notificationId)
          .limit(1)
          .get()
        
        if (!snapshot.empty) {
          await snapshot.docs[0].ref.delete()
          console.log(`🔥 Firestore notification deleted`)
        }
      } catch (e) {
        console.warn('Failed to delete Firestore notification:', e.message)
      }
    }

    res.json({ success: true, data: result.rows[0] })
  } catch (error) {
    res.status(500).json({ success: false, error: error.message })
  }
})

// Get unread count for a user
app.get('/api/notifications/:userId/unread-count', async (req, res) => {
  try {
    const { userId } = req.params
    const result = await pool.query(
      'SELECT COUNT(*) as unread_count FROM notifications WHERE (user_id::text = $1 OR user_short_id = $1) AND is_read = false',
      [userId]
    )
    
    res.json({ success: true, count: parseInt(result.rows[0].unread_count) })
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
    
    // 🔔 TERMINAL LOG: Notification Created
    console.log('\n' + '='.repeat(60))
    console.log('🔔 NEW NOTIFICATION CREATED')
    console.log('='.repeat(60))
    console.log(`📋 ID:      ${r.notification_id}`)
    console.log(`👤 User:    ${r.user_short_id || r.user_id}`)
    console.log(`📌 Type:    ${r.type.toUpperCase()}`)
    console.log(`📝 Title:   ${r.title}`)
    console.log(`💬 Message: ${r.message}`)
    console.log(`🔗 Link:    ${r.link_url || 'N/A'}`)
    console.log(`⏰ Time:    ${new Date(r.created_at).toLocaleString()}`)
    if (Object.keys(r.metadata || {}).length > 0) {
      console.log(`📊 Metadata: ${JSON.stringify(r.metadata)}`)
    }
    console.log('='.repeat(60) + '\n')
    
    // Emit Postgres notify for realtime listeners
    try {
      const payload = JSON.stringify({ id: r.notification_id, userId: r.user_id, userShortId: r.user_short_id, type: r.type, title: r.title, message: r.message, linkUrl: r.link_url, metadata: r.metadata, createdAt: { _seconds: Math.floor(new Date(r.created_at).getTime() / 1000) } })
      // NOTIFY doesn't support $1 parameters, must use string interpolation
      const escapedPayload = payload.replace(/'/g, "''")
      await pool.query(`NOTIFY notifications_channel, '${escapedPayload}'`)
    } catch (e) {
      console.warn('Failed to NOTIFY notifications_channel:', e.message)
    }

    // Also write to Firestore if available
    if (firebaseInitialized) {
      try {
        const db = admin.firestore()
        const firestoreDoc = await db.collection('notifications').add({
          notificationId: r.notification_id, // PostgreSQL reference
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
        console.log(`🔥 Firestore document created: ${firestoreDoc.id}`)
      } catch (e) {
        console.warn('Failed to write notification to Firestore:', e.message)
      }
    }

    // Send Email & SMS if user preferences are set
    try {
      console.log(`🔍 Checking email preferences for user: ${r.user_id}`);
      const prefsResult = await pool.query(
        'SELECT * FROM user_preferences WHERE user_id = $1',
        [r.user_id]
      );
      
      console.log(`🔍 Found ${prefsResult.rows.length} preference records`);
      
      if (prefsResult.rows.length > 0) {
        const prefs = prefsResult.rows[0];
        console.log(`🔍 Preferences:`, {
          email: prefs.notification_email,
          emailEnabled: prefs.email_enabled,
          smsEnabled: prefs.sms_enabled,
          orderNotifs: prefs.order_notifications,
          stockAlerts: prefs.low_stock_alerts,
          systemAlerts: prefs.system_alerts
        });
        
        // Check if user wants this type of notification
        const shouldSend = (r.type.includes('order') && prefs.order_notifications !== false) ||
                          (r.type.includes('stock') && prefs.low_stock_alerts !== false) ||
                          (r.type.includes('system') && prefs.system_alerts !== false) ||
                          (r.type === 'test');
        
        console.log(`🔍 Should send: ${shouldSend}, Type: ${r.type}`);
        console.log(`🔍 Email enabled: ${prefs.email_enabled}, SMS enabled: ${prefs.sms_enabled}`);
        
        if (shouldSend && (prefs.email_enabled || prefs.sms_enabled)) {
          console.log(`📧 Sending multi-channel notification for user: ${r.user_id}`);
          
          const deliveryResults = await sendMultiChannelNotification({
            email: prefs.notification_email,
            phone: prefs.notification_phone,
            emailEnabled: prefs.email_enabled,
            smsEnabled: prefs.sms_enabled
          }, {
            title: r.title,
            message: r.message,
            type: r.type,
            linkUrl: r.link_url,
            metadata: r.metadata
          });
          
          console.log('📊 Delivery results:', JSON.stringify(deliveryResults));
        } else {
          console.log('⚠️  Not sending: shouldSend =', shouldSend, ', email_enabled =', prefs.email_enabled, ', sms_enabled =', prefs.sms_enabled);
        }
      } else {
        console.log('⚠️  No preferences found for user');
      }
    } catch (e) {
      console.warn('Failed to send multi-channel notification:', e.message);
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
    
    const newProduct = result.rows[0];
    
    // 🆕 TERMINAL LOG: New Product Created
    console.log('\n' + '='.repeat(60));
    console.log('🆕 NEW PRODUCT CREATED BY MANUFACTURER');
    console.log('='.repeat(60));
    console.log(`🏷️  Product ID:    ${newProduct.product_id}`);
    console.log(`📦 SKU:           ${newProduct.sku}`);
    console.log(`📝 Name:          ${newProduct.name}`);
    console.log(`📂 Category:      ${category_id || 'N/A'}`);
    console.log(`💰 Price:         $${parseFloat(newProduct.price).toFixed(2)}`);
    console.log(`📊 Initial Stock: ${newProduct.stock_quantity} units`);
    console.log(`⚠️  Min Level:     ${newProduct.min_stock_level} units`);
    console.log(`👤 Created By:    ${created_by || 'Unknown'}`);
    console.log(`⏰ Time:          ${new Date(newProduct.created_at).toLocaleString()}`);
    console.log('='.repeat(60) + '\n');
    
    // Sync product to Firestore products_cache
    if (firebaseInitialized) {
      try {
        const db = admin.firestore();
        await db.collection('products_cache').doc(newProduct.product_id).set({
          productId: newProduct.product_id,
          sku: newProduct.sku,
          name: newProduct.name,
          description: newProduct.description || null,
          categoryId: newProduct.category_id,
          price: parseFloat(newProduct.price),
          costPrice: newProduct.cost_price ? parseFloat(newProduct.cost_price) : null,
          stockQuantity: newProduct.stock_quantity || 0,
          minStockLevel: newProduct.min_stock_level || 10,
          maxStockLevel: newProduct.max_stock_level || null,
          createdBy: newProduct.created_by,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        });
        console.log(`🔥 Product synced to Firestore products_cache`);
      } catch (e) {
        console.warn('Failed to sync product to Firestore:', e.message);
      }
    }
    
    res.status(201).json({ success: true, data: newProduct })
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

    // 🛒 TERMINAL LOG: Order Created Header
    console.log('\n' + '='.repeat(70))
    console.log('🛒 NEW ORDER CREATED - CUSTOMER CHECKOUT')
    console.log('='.repeat(70))
    console.log(`📋 Order Number: ${order.order_number}`)
    console.log(`👤 User ID:      ${user_short_id || user_id || 'Guest'}`)
    console.log(`💳 Payment:      ${payment_method}`)
    console.log(`📍 Shipping:     ${shipping_address || 'N/A'}`)
    console.log(`⏰ Date:         ${new Date(order.order_date || order.created_at).toLocaleString()}`)
    console.log('-'.repeat(70))
    console.log('PRODUCTS IN CART:')

    // Process each item: insert order_items, update product stock, insert inventory_transactions
    for (const it of items) {
      const { product_id, quantity, unit_price } = it
      // get current stock
      const prodRes = await client.query('SELECT product_id, name, stock_quantity FROM products WHERE product_id = $1 FOR UPDATE', [product_id])
      if (prodRes.rows.length === 0) {
        throw new Error(`Product not found: ${product_id}`)
      }
      const prod = prodRes.rows[0]
      const prevQty = prod.stock_quantity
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

      // 📦 TERMINAL LOG: Product Line Item
      console.log(`  • ${prod.name}`)
      console.log(`    Quantity: ${quantity} × $${parseFloat(unit_price).toFixed(2)} = $${lineTotal.toFixed(2)}`)
      console.log(`    Stock Updated: ${prevQty} → ${newQty} (${-quantity})`)
    }

    console.log('-'.repeat(70))
    console.log(`💰 SUBTOTAL:     $${subtotal.toFixed(2)}`)
    console.log(`📊 TAX:          $${tax_amount.toFixed(2)}`)
    console.log(`🚚 SHIPPING:     $${shipping_cost.toFixed(2)}`)
    console.log(`🎁 DISCOUNT:     -$${discount_amount.toFixed(2)}`)
    console.log(`💵 TOTAL AMOUNT: $${total_amount.toFixed(2)}`)
    console.log('='.repeat(70) + '\n')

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
        'INSERT INTO notifications(user_id, user_short_id, type, title, message, is_read, link_url, metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
        [user_id, user_short_id, 'order', 'Order Placed', `Your order ${order.order_number} has been placed successfully! Total: $${total_amount.toFixed(2)}`, false, link, { orderId: order.order_id, orderNumber: order.order_number, totalAmount: total_amount }]
      )
      
      const notif = resN.rows[0]
      
      // Send email notification if user has email enabled
      try {
        console.log(`🔍 Checking order email for user_id: ${user_id}`);
        const prefsResult = await pool.query(
          'SELECT * FROM user_preferences WHERE user_id = $1',
          [user_id]
        );
        
        console.log(`🔍 Found ${prefsResult.rows.length} preferences for order notification`);
        
        if (prefsResult.rows.length > 0) {
          const prefs = prefsResult.rows[0];
          console.log(`🔍 Email enabled: ${prefs.email_enabled}, Order notifs: ${prefs.order_notifications}, Email: ${prefs.notification_email}`);
          
          if (prefs.email_enabled && prefs.order_notifications !== false) {
            console.log(`📧 Sending order confirmation email to: ${prefs.notification_email}`);
            
            const deliveryResults = await sendMultiChannelNotification({
              email: prefs.notification_email,
              phone: prefs.notification_phone,
              emailEnabled: prefs.email_enabled,
              smsEnabled: prefs.sms_enabled && prefs.order_notifications !== false
            }, {
              title: 'Order Placed',
              message: `Your order ${order.order_number} has been placed successfully!\n\nTotal Amount: $${total_amount.toFixed(2)}\nItems: ${items.length}\n\nThank you for your order!`,
              type: 'order',
              linkUrl: link,
              metadata: { orderId: order.order_id, orderNumber: order.order_number, totalAmount: total_amount }
            });
            
            console.log('📊 Order email delivery:', JSON.stringify(deliveryResults));
          } else {
            console.log(`⚠️ Not sending order email: email_enabled=${prefs.email_enabled}, order_notifications=${prefs.order_notifications}`);
          }
        } else {
          console.log(`⚠️ No user preferences found for user_id: ${user_id}`);
        }
      } catch (emailErr) {
        console.error('❌ Failed to send order email:', emailErr.message);
      }
      
      // Emit NOTIFY for listeners
      try {
        const payload = JSON.stringify({ id: notif.notification_id, userId: user_id, userShortId: notif.user_short_id || user_short_id, type: 'order', title: 'Order Placed', message: notif.message, linkUrl: link, metadata: notif.metadata, createdAt: { _seconds: Math.floor(new Date(notif.created_at).getTime() / 1000) } })
        // NOTIFY doesn't support $1 parameters, must use string interpolation
        const escapedPayload = payload.replace(/'/g, "''")
        await pool.query(`NOTIFY notifications_channel, '${escapedPayload}'`)
      } catch (e) {
        console.warn('Failed to NOTIFY after order notification insert:', e.message)
      }

      // Also write to Firestore if initialized (keeps Firestore in sync)
      if (firebaseInitialized) {
        try {
          const db = admin.firestore()
          await db.collection('notifications').add({
            notificationId: notif.notification_id, // PostgreSQL reference
            userId: user_id,
            userShortId: user_short_id,
            type: 'order',
            title: 'Order Placed',
            message: notif.message,
            isRead: false,
            linkUrl: link,
            metadata: notif.metadata,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
          })
          console.log(`🔥 Order notification synced to Firestore`)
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
    
    // 📦 TERMINAL LOG: Stock Update
    console.log('\n' + '='.repeat(60));
    console.log('📦 MANUFACTURER STOCK UPDATE');
    console.log('='.repeat(60));
    console.log(`🏷️  Product ID:    ${prod.product_id}`);
    console.log(`📝 Product Name:  ${updated.rows[0].name || 'N/A'}`);
    console.log(`📊 Change:        ${quantityChange > 0 ? '+' : ''}${quantityChange} units`);
    console.log(`📉 Previous Qty:  ${prevQty} units`);
    console.log(`📈 New Qty:       ${newQty} units`);
    console.log(`👤 Updated By:    ${created_by || 'Unknown'}`);
    console.log(`⏰ Time:          ${new Date().toLocaleString()}`);
    console.log('='.repeat(60) + '\n');
    
    // Sync stock update to Firestore products_cache
    if (firebaseInitialized) {
      try {
        const db = admin.firestore();
        await db.collection('products_cache').doc(prod.product_id).update({
          stockQuantity: newQty,
          lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        });
        console.log(`🔥 Stock update synced to Firestore products_cache`);
      } catch (e) {
        // If document doesn't exist, create it
        try {
          await db.collection('products_cache').doc(prod.product_id).set({
            productId: prod.product_id,
            name: updated.rows[0].name,
            sku: updated.rows[0].sku,
            price: parseFloat(updated.rows[0].price),
            stockQuantity: newQty,
            lastUpdated: admin.firestore.FieldValue.serverTimestamp()
          });
          console.log(`🔥 Product created in Firestore products_cache`);
        } catch (e2) {
          console.warn('Failed to sync stock to Firestore:', e2.message);
        }
      }
    }
    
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

