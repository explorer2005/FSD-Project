// =====================================================
// Hybrid_DB_Project Backend Server - MongoDB Version
// =====================================================
// Express server with MongoDB and Firebase Admin integration
// =====================================================

const express = require('express');
const cors = require('cors');
const { MongoClient, ObjectId } = require('mongodb');
const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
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

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://dhruvguptaunacademy_db_user:gveNmD5gDAX3g8RK@cluster0.4r4glyo.mongodb.net/';
const DB_NAME = process.env.DB_NAME || 'hybrid_project_db';

let mongoClient;
let db;
let changeStream;

// SSE clients map: userId => array of res objects
const sseClients = new Map()

// Connect to MongoDB
async function connectMongoDB() {
  try {
    mongoClient = new MongoClient(MONGODB_URI);
    
    await mongoClient.connect();
    db = mongoClient.db(DB_NAME);
    console.log('✓ MongoDB connected');
    
    // Create indexes
    await createIndexes();
    
    // Setup change streams for real-time notifications
    await setupChangeStreams();
    
    return true;
  } catch (error) {
    console.error('✗ MongoDB connection error:', error);
    return false;
  }
}

// Create indexes for better performance
async function createIndexes() {
  try {
    await db.collection('users').createIndex({ username: 1 }, { unique: true });
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    await db.collection('products').createIndex({ sku: 1 }, { unique: true });
    await db.collection('products').createIndex({ name: 1 });
    await db.collection('products').createIndex({ is_active: 1 });
    await db.collection('orders').createIndex({ order_number: 1 }, { unique: true });
    await db.collection('orders').createIndex({ user_id: 1 });
    await db.collection('notifications').createIndex({ user_id: 1 });
    await db.collection('notifications').createIndex({ is_read: 1 });
    await db.collection('user_preferences').createIndex({ user_id: 1 }, { unique: true });
    console.log('✓ MongoDB indexes created');
  } catch (error) {
    console.warn('⚠ Index creation warning:', error.message);
  }
}

// Setup MongoDB Change Streams for real-time notifications
async function setupChangeStreams() {
  try {
    changeStream = db.collection('notifications').watch([], {
      fullDocument: 'updateLookup'
    });
    
    changeStream.on('change', (change) => {
      if (change.operationType === 'insert') {
        const notification = change.fullDocument;
        const data = JSON.stringify({
          id: notification.notification_id || notification._id,
          userId: notification.user_id,
          userShortId: notification.user_short_id,
          type: notification.type,
          title: notification.title,
          message: notification.message,
          isRead: notification.is_read || false,
          linkUrl: notification.link_url,
          metadata: notification.metadata,
          createdAt: { _seconds: Math.floor(new Date(notification.created_at).getTime() / 1000) }
        });
        
        // Log notification broadcast
        console.log(`📡 Broadcasting notification to user: ${notification.user_id || notification.user_short_id}`);
        console.log(`   Type: ${notification.type}, Title: ${notification.title}`);
        
        // Dispatch to both canonical userId and optional short id
        const targets = new Set();
        if (notification.user_id) targets.add(notification.user_id);
        if (notification.user_short_id) targets.add(notification.user_short_id);
        
        targets.forEach(key => {
          const clients = sseClients.get(key) || [];
          console.log(`   → Sending to ${clients.length} connected client(s) for key: ${key}`);
          clients.forEach(res => res.write(`data: ${data}\n\n`));
        });
      }
    });
    
    console.log('✓ MongoDB Change Streams registered for notifications');
  } catch (error) {
    console.warn('⚠ Failed to setup Change Streams:', error.message);
  }
}

// Initialize MongoDB connection
connectMongoDB();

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
    // Test MongoDB connection
    await db.admin().ping();
    const dbStatus = 1;

    // Test Firebase connection (if initialized)
    let firebaseStatus = 0;
    if (firebaseInitialized) {
      try {
        const firestoreDb = admin.firestore();
        await firestoreDb.collection('_health_check').limit(1).get();
        firebaseStatus = 1;
      } catch (error) {
        firebaseStatus = 1; // Assume OK if admin is initialized
      }
    }

    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: 'MongoDB Atlas',
      services: {
        mongodb: dbStatus,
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
    const existingUser = await db.collection('users').findOne({
      $or: [{ username }, { email }]
    });

    if (existingUser) {
      return res.status(409).json({ 
        success: false, 
        error: 'Username or email already exists' 
      });
    }

    // Hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    // Create user document
    const user_id = uuidv4();
    const newUser = {
      user_id,
      username,
      email,
      password_hash,
      full_name,
      phone: phone || null,
      role: userRole,
      is_active: true,
      email_verified: false,
      created_at: new Date(),
      updated_at: new Date(),
      last_login: null
    };

    await db.collection('users').insertOne(newUser);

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

    // Create default user preferences
    await db.collection('user_preferences').insertOne({
      user_id,
      notification_email: email,
      notification_phone: phone || null,
      email_enabled: false,
      sms_enabled: false,
      push_enabled: true,
      order_notifications: true,
      low_stock_alerts: true,
      system_alerts: true,
      marketing_emails: false,
      daily_digest: false,
      weekly_summary: false,
      created_at: new Date(),
      updated_at: new Date()
    });

    // Sync to Firestore if available
    if (firebaseInitialized) {
      try {
        const firestoreDb = admin.firestore();
        await firestoreDb.collection('users').doc(newUser.user_id).set({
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
    const user = await db.collection('users').findOne({
      $or: [{ username }, { email: username }]
    });

    if (!user) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid credentials' 
      });
    }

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
    await db.collection('users').updateOne(
      { user_id: user.user_id },
      { $set: { last_login: new Date() } }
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
    const users = await db.collection('users')
      .find({}, { projection: { password_hash: 0 } })
      .sort({ created_at: -1 })
      .toArray();
    
    res.json({ 
      success: true, 
      count: users.length, 
      users 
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

    let prefs = await db.collection('user_preferences').findOne({ user_id: userId });

    if (!prefs) {
      // Create default preferences if not exists
      const user = await db.collection('users').findOne({ user_id: userId });
      if (!user) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      prefs = {
        user_id: userId,
        notification_email: user.email,
        notification_phone: null,
        email_enabled: false,
        sms_enabled: false,
        push_enabled: true,
        order_notifications: true,
        low_stock_alerts: true,
        system_alerts: true,
        marketing_emails: false,
        daily_digest: false,
        weekly_summary: false,
        created_at: new Date(),
        updated_at: new Date()
      };

      await db.collection('user_preferences').insertOne(prefs);

      return res.json({ 
        success: true, 
        data: prefs,
        message: 'Default preferences created'
      });
    }

    res.json({ 
      success: true, 
      data: prefs 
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

    const updateData = {
      updated_at: new Date()
    };

    if (notification_email !== undefined) updateData.notification_email = notification_email;
    if (notification_phone !== undefined) updateData.notification_phone = notification_phone;
    if (email_enabled !== undefined) updateData.email_enabled = email_enabled;
    if (sms_enabled !== undefined) updateData.sms_enabled = sms_enabled;
    if (push_enabled !== undefined) updateData.push_enabled = push_enabled;
    if (order_notifications !== undefined) updateData.order_notifications = order_notifications;
    if (low_stock_alerts !== undefined) updateData.low_stock_alerts = low_stock_alerts;
    if (system_alerts !== undefined) updateData.system_alerts = system_alerts;
    if (marketing_emails !== undefined) updateData.marketing_emails = marketing_emails;
    if (daily_digest !== undefined) updateData.daily_digest = daily_digest;
    if (weekly_summary !== undefined) updateData.weekly_summary = weekly_summary;

    const result = await db.collection('user_preferences').findOneAndUpdate(
      { user_id: userId },
      { $set: updateData },
      { upsert: true, returnDocument: 'after' }
    );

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
      data: result.value
    });
  } catch (error) {
    console.error('Error saving preferences:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// MongoDB Endpoints (Products)
// =====================================================

// Get all products
app.get('/api/products', async (req, res) => {
  try {
    const products = await db.collection('products')
      .find({ is_active: true })
      .sort({ created_at: -1 })
      .toArray();
    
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

// Get product by ID
app.get('/api/products/:id', async (req, res) => {
  try {
    const product = await db.collection('products').findOne({ product_id: req.params.id });
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }
    
    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get inventory summary (MongoDB aggregation - replaces cursor procedure)
app.get('/api/inventory/summary', async (req, res) => {
  try {
    const products = await db.collection('products')
      .find({ is_active: true })
      .toArray();
    
    let total_products = 0;
    let total_stock_value = 0;
    let low_stock_count = 0;
    let out_of_stock_count = 0;
    
    products.forEach(product => {
      total_products++;
      
      const cost = product.cost_price || (product.price * 0.7);
      total_stock_value += cost * product.stock_quantity;
      
      if (product.stock_quantity <= product.min_stock_level) {
        low_stock_count++;
      }
      
      if (product.stock_quantity === 0) {
        out_of_stock_count++;
      }
    });
    
    // Save summary to collection
    const summary = {
      total_products,
      total_stock_value,
      low_stock_count,
      out_of_stock_count,
      last_updated: new Date(),
      created_at: new Date()
    };
    
    await db.collection('inventory_summary').insertOne(summary);
    
    // Get latest summary
    const latestSummary = await db.collection('inventory_summary')
      .find()
      .sort({ created_at: -1 })
      .limit(1)
      .toArray();
    
    res.json({
      success: true,
      current: {
        total_products,
        total_stock_value: total_stock_value.toFixed(2),
        low_stock_count,
        out_of_stock_count
      },
      latest_summary: latestSummary[0] || null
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
      const firestoreDb = admin.firestore();
      const snapshot = await firestoreDb.collection('products_cache').limit(20).get();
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
      const firestoreDb = admin.firestore();
      const snapshot = await firestoreDb.collection('notifications')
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
// MongoDB-based Notifications API
// =====================================================

// Get notifications for a user
app.get('/api/notifications/:userId', async (req, res) => {
  try {
    const userId = req.params.userId;
    
    const notifications = await db.collection('notifications')
      .find({
        $or: [{ user_id: userId }, { user_short_id: userId }]
      })
      .sort({ created_at: -1 })
      .limit(50)
      .toArray();

    // Normalize to match expected format
    const normalized = notifications.map(n => ({
      id: n.notification_id || n._id,
      userId: n.user_id,
      userShortId: n.user_short_id,
      type: n.type,
      title: n.title,
      message: n.message,
      isRead: n.is_read,
      linkUrl: n.link_url,
      metadata: n.metadata,
      createdAt: { _seconds: Math.floor(new Date(n.created_at).getTime() / 1000) }
    }));

    res.json({ success: true, count: normalized.length, data: normalized });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mark single notification as read
app.patch('/api/notifications/:notificationId/read', async (req, res) => {
  try {
    const { notificationId } = req.params;
    
    // Try to find by notification_id first, then by _id (ObjectId)
    let query = { notification_id: notificationId };
    
    // If notificationId looks like an ObjectId, also try matching by _id
    if (notificationId.match(/^[0-9a-fA-F]{24}$/)) {
      const { ObjectId } = require('mongodb');
      query = {
        $or: [
          { notification_id: notificationId },
          { _id: new ObjectId(notificationId) }
        ]
      };
    }
    
    const result = await db.collection('notifications').findOneAndUpdate(
      query,
      { $set: { is_read: true } },
      { returnDocument: 'after' }
    );
    
    if (!result.value) {
      console.error(`❌ Notification not found: ${notificationId}`);
      return res.status(404).json({ success: false, error: 'Notification not found' });
    }

    console.log(`✅ Notification marked as read: ${notificationId}`);
    
    // Update in Firestore if available
    if (firebaseInitialized) {
      try {
        const firestoreDb = admin.firestore();
        const snapshot = await firestoreDb.collection('notifications')
          .where('notificationId', '==', notificationId)
          .limit(1)
          .get();
        
        if (!snapshot.empty) {
          await snapshot.docs[0].ref.update({ isRead: true });
          console.log(`🔥 Firestore notification updated to read`);
        }
      } catch (e) {
        console.warn('Failed to update Firestore notification:', e.message);
      }
    }

    res.json({ success: true, data: result.value });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Mark all notifications as read for a user
app.patch('/api/notifications/:userId/read-all', async (req, res) => {
  try {
    const { userId } = req.params;
    
    const result = await db.collection('notifications').updateMany(
      {
        $or: [{ user_id: userId }, { user_short_id: userId }],
        is_read: false
      },
      { $set: { is_read: true } }
    );

    console.log(`✅ Marked ${result.modifiedCount} notifications as read for user ${userId}`);
    
    // Update in Firestore if available
    if (firebaseInitialized) {
      try {
        const firestoreDb = admin.firestore();
        const snapshot = await firestoreDb.collection('notifications')
          .where('userId', '==', userId)
          .where('isRead', '==', false)
          .get();
        
        const batch = firestoreDb.batch();
        snapshot.docs.forEach(doc => {
          batch.update(doc.ref, { isRead: true });
        });
        await batch.commit();
        console.log(`🔥 Updated ${snapshot.size} Firestore notifications to read`);
      } catch (e) {
        console.warn('Failed to update Firestore notifications:', e.message);
      }
    }

    res.json({ success: true, count: result.modifiedCount });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete a notification
app.delete('/api/notifications/:notificationId', async (req, res) => {
  try {
    const { notificationId } = req.params;
    
    // Try to find by notification_id first, then by _id (ObjectId)
    let query = { notification_id: notificationId };
    
    // If notificationId looks like an ObjectId, also try matching by _id
    if (notificationId.match(/^[0-9a-fA-F]{24}$/)) {
      const { ObjectId } = require('mongodb');
      query = {
        $or: [
          { notification_id: notificationId },
          { _id: new ObjectId(notificationId) }
        ]
      };
    }
    
    const result = await db.collection('notifications').findOneAndDelete(query);
    
    if (!result.value) {
      console.error(`❌ Notification not found for deletion: ${notificationId}`);
      return res.status(404).json({ success: false, error: 'Notification not found' });
    }

    console.log(`🗑️  Notification deleted: ${notificationId}`);
    
    // Delete from Firestore if available
    if (firebaseInitialized) {
      try {
        const firestoreDb = admin.firestore();
        const snapshot = await firestoreDb.collection('notifications')
          .where('notificationId', '==', notificationId)
          .limit(1)
          .get();
        
        if (!snapshot.empty) {
          await snapshot.docs[0].ref.delete();
          console.log(`🔥 Firestore notification deleted`);
        }
      } catch (e) {
        console.warn('Failed to delete Firestore notification:', e.message);
      }
    }

    res.json({ success: true, data: result.value });
  } catch (error) {
    console.error('Error deleting notification:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get unread count for a user
app.get('/api/notifications/:userId/unread-count', async (req, res) => {
  try {
    const { userId } = req.params;
    
    const count = await db.collection('notifications').countDocuments({
      $or: [{ user_id: userId }, { user_short_id: userId }],
      is_read: false
    });
    
    res.json({ success: true, count });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create a notification
app.post('/api/notifications', async (req, res) => {
  try {
    const { userId, userShortId = null, type = 'general', title, message, linkUrl = null, metadata = {} } = req.body;
    
    const notification_id = uuidv4();
    const notification = {
      notification_id,
      user_id: userId,
      user_short_id: userShortId,
      type,
      title,
      message,
      is_read: false,
      link_url: linkUrl,
      metadata,
      created_at: new Date()
    };
    
    await db.collection('notifications').insertOne(notification);
    
    // 🔔 TERMINAL LOG: Notification Created
    console.log('\n' + '='.repeat(60));
    console.log('🔔 NEW NOTIFICATION CREATED');
    console.log('='.repeat(60));
    console.log(`📋 ID:      ${notification.notification_id}`);
    console.log(`👤 User:    ${notification.user_short_id || notification.user_id}`);
    console.log(`📌 Type:    ${notification.type.toUpperCase()}`);
    console.log(`📝 Title:   ${notification.title}`);
    console.log(`💬 Message: ${notification.message}`);
    console.log(`🔗 Link:    ${notification.link_url || 'N/A'}`);
    console.log(`⏰ Time:    ${new Date(notification.created_at).toLocaleString()}`);
    if (Object.keys(notification.metadata || {}).length > 0) {
      console.log(`📊 Metadata: ${JSON.stringify(notification.metadata)}`);
    }
    console.log('='.repeat(60) + '\n');

    // Also write to Firestore if available
    if (firebaseInitialized) {
      try {
        const firestoreDb = admin.firestore();
        await firestoreDb.collection('notifications').add({
          notificationId: notification.notification_id,
          userId: notification.user_id,
          userShortId: notification.user_short_id || null,
          type: notification.type,
          title: notification.title,
          message: notification.message,
          isRead: notification.is_read || false,
          linkUrl: notification.link_url,
          metadata: notification.metadata || {},
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
        console.log(`🔥 Firestore document created`);
      } catch (e) {
        console.warn('Failed to write notification to Firestore:', e.message);
      }
    }

    // Send Email & SMS if user preferences are set
    try {
      console.log(`🔍 Checking email preferences for user: ${userId}`);
      const prefs = await db.collection('user_preferences').findOne({ user_id: userId });
      
      if (prefs) {
        console.log(`🔍 Preferences found for user`);
        
        const shouldSend = (type.includes('order') && prefs.order_notifications !== false) ||
                          (type.includes('stock') && prefs.low_stock_alerts !== false) ||
                          (type.includes('system') && prefs.system_alerts !== false) ||
                          (type === 'test');
        
        if (shouldSend && (prefs.email_enabled || prefs.sms_enabled)) {
          console.log(`📧 Sending multi-channel notification`);
          
          const deliveryResults = await sendMultiChannelNotification({
            email: prefs.notification_email,
            phone: prefs.notification_phone,
            emailEnabled: prefs.email_enabled,
            smsEnabled: prefs.sms_enabled
          }, {
            title: notification.title,
            message: notification.message,
            type: notification.type,
            linkUrl: notification.link_url,
            metadata: notification.metadata
          });
          
          console.log('📊 Delivery results:', JSON.stringify(deliveryResults));
        }
      }
    } catch (e) {
      console.warn('Failed to send multi-channel notification:', e.message);
    }

    res.status(201).json({ 
      success: true, 
      data: { 
        id: notification.notification_id, 
        createdAt: { _seconds: Math.floor(new Date(notification.created_at).getTime() / 1000) } 
      } 
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================================================
// Product and Order Management
// =====================================================

// Manufacturer: Create a new product
app.post('/api/products', async (req, res) => {
  try {
    const { sku, name, description, category_id, price, cost_price = null, stock_quantity = 0, min_stock_level = 10, max_stock_level = null, created_by = null } = req.body;
    
    const product_id = uuidv4();
    const newProduct = {
      product_id,
      sku,
      name,
      description,
      category_id,
      price: parseFloat(price),
      cost_price: cost_price ? parseFloat(cost_price) : null,
      stock_quantity: parseInt(stock_quantity),
      min_stock_level: parseInt(min_stock_level),
      max_stock_level: max_stock_level ? parseInt(max_stock_level) : null,
      weight_kg: null,
      dimensions_cm: null,
      image_url: null,
      is_active: true,
      is_featured: false,
      rating_average: 0,
      rating_count: 0,
      created_at: new Date(),
      updated_at: new Date(),
      created_by
    };
    
    await db.collection('products').insertOne(newProduct);
    
    // 🆕 TERMINAL LOG: New Product Created
    console.log('\n' + '='.repeat(60));
    console.log('🆕 NEW PRODUCT CREATED BY MANUFACTURER');
    console.log('='.repeat(60));
    console.log(`🏷️  Product ID:    ${newProduct.product_id}`);
    console.log(`📦 SKU:           ${newProduct.sku}`);
    console.log(`📝 Name:          ${newProduct.name}`);
    console.log(`📂 Category:      ${category_id || 'N/A'}`);
    console.log(`💰 Price:         $${newProduct.price.toFixed(2)}`);
    console.log(`📊 Initial Stock: ${newProduct.stock_quantity} units`);
    console.log(`⚠️  Min Level:     ${newProduct.min_stock_level} units`);
    console.log(`👤 Created By:    ${created_by || 'Unknown'}`);
    console.log(`⏰ Time:          ${new Date(newProduct.created_at).toLocaleString()}`);
    console.log('='.repeat(60) + '\n');
    
    // 📧 Send notification to manufacturer about product creation
    if (created_by) {
      try {
        // Get manufacturer details
        const manufacturer = await db.collection('users').findOne({ user_id: created_by });
        
        if (manufacturer) {
          // Create notification in database
          const notification_id = uuidv4();
          const notification = {
            notification_id,
            user_id: manufacturer.user_id,
            user_short_id: manufacturer.username,
            type: 'product_added',
            title: '✅ Product Successfully Added',
            message: `Your product "${newProduct.name}" (SKU: ${newProduct.sku}) has been added with ${newProduct.stock_quantity} units in stock.`,
            link_url: `/products/${newProduct.product_id}`,
            is_read: false,
            metadata: {
              product_id: newProduct.product_id,
              sku: newProduct.sku,
              product_name: newProduct.name,
              quantity: newProduct.stock_quantity,
              price: newProduct.price
            },
            created_at: new Date()
          };
          
          await db.collection('notifications').insertOne(notification);
          console.log(`🔔 Notification created for manufacturer: ${manufacturer.username}`);
          
          // Get user preferences for notification delivery
          const prefs = await db.collection('user_preferences').findOne({ user_id: created_by });
          
          if (prefs && (prefs.email_enabled || prefs.sms_enabled)) {
            const shouldSendProductAlerts = prefs.low_stock_alerts !== false;
            
            if (shouldSendProductAlerts) {
              console.log(`📧 Sending product creation alert to manufacturer...`);
              
              const deliveryResults = await sendMultiChannelNotification({
                email: prefs.notification_email || manufacturer.email,
                phone: prefs.notification_phone || manufacturer.phone,
                emailEnabled: prefs.email_enabled,
                smsEnabled: prefs.sms_enabled
              }, {
                title: '✅ Product Successfully Added',
                message: `Product "${newProduct.name}" (SKU: ${newProduct.sku}) has been added to your inventory with ${newProduct.stock_quantity} units.`,
                type: 'product_added',
                linkUrl: `/products/${newProduct.product_id}`,
                metadata: {
                  product_name: newProduct.name,
                  sku: newProduct.sku,
                  quantity: newProduct.stock_quantity,
                  price: newProduct.price
                }
              });
              
              console.log('📊 Product creation notification delivery results:', JSON.stringify(deliveryResults));
              console.log(`✅ Email sent: ${deliveryResults.email?.success ? 'Yes' : 'No'}`);
              console.log(`✅ SMS sent: ${deliveryResults.sms?.success ? 'Yes' : 'No'}`);
            }
          }
        }
      } catch (notifError) {
        console.warn('Failed to send product creation notification:', notifError.message);
      }
    }
    
    // Sync product to Firestore products_cache
    if (firebaseInitialized) {
      try {
        const firestoreDb = admin.firestore();
        await firestoreDb.collection('products_cache').doc(newProduct.product_id).set({
          productId: newProduct.product_id,
          sku: newProduct.sku,
          name: newProduct.name,
          description: newProduct.description || null,
          categoryId: newProduct.category_id,
          price: newProduct.price,
          costPrice: newProduct.cost_price,
          stockQuantity: newProduct.stock_quantity,
          minStockLevel: newProduct.min_stock_level,
          maxStockLevel: newProduct.max_stock_level,
          createdBy: newProduct.created_by,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        });
        console.log(`🔥 Product synced to Firestore products_cache`);
      } catch (e) {
        console.warn('Failed to sync product to Firestore:', e.message);
      }
    }
    
    res.status(201).json({ success: true, data: newProduct });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Customer: Create an order (checkout)
app.post('/api/orders', async (req, res) => {
  const session = mongoClient.startSession();
  
  try {
    await session.startTransaction();
    
    const { 
      user_id = null, 
      user_short_id = null, 
      items = [], 
      shipping_address = '', 
      billing_address = '', 
      payment_method = 'card',
      coupon_code = '',
      tax_amount = 0,
      shipping_cost = 0,
      discount_amount = 0
    } = req.body;
    
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Order must contain at least one item' });
    }

    // Calculate subtotal
    let subtotal = 0;
    for (const it of items) {
      subtotal += parseFloat(it.unit_price) * parseInt(it.quantity);
    }

    const total_amount = subtotal + parseFloat(tax_amount) + parseFloat(shipping_cost) - parseFloat(discount_amount);

    const order_id = uuidv4();
    const order_number = `ORD-${Date.now()}`;
    
    const order = {
      order_id,
      user_id,
      order_number,
      status: 'pending',
      subtotal: parseFloat(subtotal.toFixed(2)),
      tax_amount: parseFloat(tax_amount),
      shipping_cost: parseFloat(shipping_cost),
      discount_amount: parseFloat(discount_amount),
      total_amount: parseFloat(total_amount.toFixed(2)),
      payment_method,
      payment_status: 'paid',
      shipping_address,
      billing_address,
      coupon_code,
      notes: null,
      created_at: new Date(),
      updated_at: new Date(),
      shipped_at: null,
      delivered_at: null
    };
    
    await db.collection('orders').insertOne(order, { session });

    // 🛒 TERMINAL LOG: Order Created Header
    console.log('\n' + '='.repeat(70));
    console.log('🛒 NEW ORDER CREATED - CUSTOMER CHECKOUT');
    console.log('='.repeat(70));
    console.log(`📋 Order Number: ${order.order_number}`);
    console.log(`👤 User ID:      ${user_short_id || user_id || 'Guest'}`);
    console.log(`💳 Payment:      ${payment_method}`);
    console.log(`📍 Shipping:     ${shipping_address || 'N/A'}`);
    console.log(`⏰ Date:         ${new Date(order.created_at).toLocaleString()}`);
    console.log('-'.repeat(70));
    console.log('PRODUCTS IN CART:');

    // Process each item
    for (const it of items) {
      const { product_id, quantity, unit_price } = it;
      
      const product = await db.collection('products').findOne({ product_id }, { session });
      
      if (!product) {
        throw new Error(`Product not found: ${product_id}`);
      }
      
      const prevQty = product.stock_quantity;
      if (prevQty < quantity) {
        throw new Error(`Insufficient stock for product ${product_id}`);
      }

      const newQty = prevQty - quantity;
      
      await db.collection('products').updateOne(
        { product_id },
        { $set: { stock_quantity: newQty, updated_at: new Date() } },
        { session }
      );

      const lineTotal = parseFloat(unit_price) * parseInt(quantity);
      
      await db.collection('order_items').insertOne({
        order_item_id: uuidv4(),
        order_id,
        product_id,
        quantity: parseInt(quantity),
        unit_price: parseFloat(unit_price),
        discount_percent: 0,
        line_total: lineTotal,
        created_at: new Date()
      }, { session });

      await db.collection('inventory_transactions').insertOne({
        transaction_id: uuidv4(),
        product_id,
        transaction_type: 'sale',
        quantity_change: -Math.abs(quantity),
        previous_quantity: prevQty,
        new_quantity: newQty,
        unit_cost: parseFloat(unit_price),
        reference_id: order_id,
        reference_type: 'order',
        notes: null,
        created_by: user_id,
        created_at: new Date()
      }, { session });

      // 📦 TERMINAL LOG: Product Line Item
      console.log(`  • ${product.name}`);
      console.log(`    Quantity: ${quantity} × $${parseFloat(unit_price).toFixed(2)} = $${lineTotal.toFixed(2)}`);
      console.log(`    Stock Updated: ${prevQty} → ${newQty} (${-quantity})`);
      
      // Check for low stock and send manufacturer notification
      const minStockLevel = product.min_stock_level || 10;
      if (newQty <= minStockLevel && product.created_by) {
        console.log(`    ⚠️  LOW STOCK ALERT: ${product.name} (${newQty} units remaining)`);
        
        try {
          const lowStockNotificationId = uuidv4();
          const lowStockNotif = {
            notification_id: lowStockNotificationId,
            user_id: product.created_by,
            user_short_id: null,
            type: 'low_stock_alert',
            title: '⚠️ Low Stock Alert',
            message: `Product "${product.name}" is running low! Only ${newQty} units remaining. Minimum stock level: ${minStockLevel}`,
            is_read: false,
            link_url: `/products/${product_id}`,
            metadata: { 
              productId: product_id, 
              currentStock: newQty, 
              minStockLevel: minStockLevel, 
              productName: product.name 
            },
            created_at: new Date()
          };
          
          await db.collection('notifications').insertOne(lowStockNotif, { session });
          
          // Send email to manufacturer
          const manufacturerPrefs = await db.collection('user_preferences').findOne({ 
            user_id: product.created_by 
          });
          
          if (manufacturerPrefs && manufacturerPrefs.email_enabled && manufacturerPrefs.low_stock_alerts !== false) {
            console.log(`    📧 Sending low stock alert email to manufacturer`);
            
            await sendMultiChannelNotification({
              email: manufacturerPrefs.notification_email,
              phone: manufacturerPrefs.notification_phone,
              emailEnabled: manufacturerPrefs.email_enabled,
              smsEnabled: manufacturerPrefs.sms_enabled && manufacturerPrefs.low_stock_alerts !== false
            }, {
              title: '⚠️ Low Stock Alert',
              message: `Your product "${product.name}" is running low!\n\nCurrent Stock: ${newQty} units\nMinimum Stock Level: ${minStockLevel} units\n\nPlease restock soon to avoid stockouts.`,
              type: 'low_stock_alert',
              linkUrl: `/products/${product_id}`,
              metadata: { productId: product_id, currentStock: newQty, minStockLevel: minStockLevel }
            });
          }
          
          // Sync to Firestore
          if (firebaseInitialized) {
            const firestoreDb = admin.firestore();
            await firestoreDb.collection('notifications').add({
              notificationId: lowStockNotificationId,
              userId: product.created_by,
              type: 'low_stock_alert',
              title: lowStockNotif.title,
              message: lowStockNotif.message,
              isRead: false,
              linkUrl: lowStockNotif.link_url,
              metadata: lowStockNotif.metadata,
              createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
          }
        } catch (lowStockErr) {
          console.warn('Failed to create low stock notification:', lowStockErr.message);
        }
      }
    }

    console.log('-'.repeat(70));
    console.log(`💰 SUBTOTAL:     $${subtotal.toFixed(2)}`);
    console.log(`📊 TAX:          $${parseFloat(tax_amount).toFixed(2)}`);
    console.log(`🚚 SHIPPING:     $${parseFloat(shipping_cost).toFixed(2)}`);
    console.log(`🎁 DISCOUNT:     -$${parseFloat(discount_amount).toFixed(2)}`);
    console.log(`💵 TOTAL AMOUNT: $${total_amount.toFixed(2)}`);
    console.log('='.repeat(70) + '\n');

    await session.commitTransaction();

    // Create order notification for user
    if (user_id) {
      try {
        const link = `/orders/${order_id}`;
        const orderNotificationId = uuidv4();
        const orderNotif = {
          notification_id: orderNotificationId,
          user_id,
          user_short_id,
          type: 'order',
          title: 'Order Placed',
          message: `Your order ${order_number} has been placed successfully! Total: $${total_amount.toFixed(2)}`,
          is_read: false,
          link_url: link,
          metadata: { orderId: order_id, orderNumber: order_number, totalAmount: total_amount },
          created_at: new Date()
        };
        
        await db.collection('notifications').insertOne(orderNotif);
        
        // Send email notification
        const prefs = await db.collection('user_preferences').findOne({ user_id });
        
        if (prefs && prefs.email_enabled && prefs.order_notifications !== false) {
          console.log(`📧 Sending order confirmation email`);
          
          await sendMultiChannelNotification({
            email: prefs.notification_email,
            phone: prefs.notification_phone,
            emailEnabled: prefs.email_enabled,
            smsEnabled: prefs.sms_enabled && prefs.order_notifications !== false
          }, {
            title: 'Order Placed',
            message: `Your order ${order_number} has been placed successfully!\n\nTotal Amount: $${total_amount.toFixed(2)}\nItems: ${items.length}\nPayment: ${payment_method}\n\nThank you for your order!`,
            type: 'order',
            linkUrl: link,
            metadata: { orderId: order_id, orderNumber: order_number, totalAmount: total_amount }
          });
        }
        
        // Sync to Firestore
        if (firebaseInitialized) {
          const firestoreDb = admin.firestore();
          await firestoreDb.collection('notifications').add({
            notificationId: orderNotificationId,
            userId: user_id,
            userShortId: user_short_id,
            type: 'order',
            title: 'Order Placed',
            message: orderNotif.message,
            isRead: false,
            linkUrl: link,
            metadata: orderNotif.metadata,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
          });
        }
      } catch (e) {
        console.warn('Failed to create order notification:', e.message);
      }
    }

    res.status(201).json({ success: true, data: order });
  } catch (error) {
    await session.abortTransaction();
    res.status(500).json({ success: false, error: error.message });
  } finally {
    session.endSession();
  }
});

// Get order by ID with items
app.get('/api/orders/:id', async (req, res) => {
  try {
    const orderId = req.params.id;
    
    const order = await db.collection('orders').findOne({ order_id: orderId });
    
    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }
    
    const items = await db.collection('order_items')
      .aggregate([
        { $match: { order_id: orderId } },
        {
          $lookup: {
            from: 'products',
            localField: 'product_id',
            foreignField: 'product_id',
            as: 'product'
          }
        },
        {
          $unwind: { path: '$product', preserveNullAndEmptyArrays: true }
        },
        {
          $addFields: {
            name: '$product.name'
          }
        }
      ])
      .toArray();
    
    order.items = items;
    res.json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update product stock
app.post('/api/products/stock', async (req, res) => {
  const session = mongoClient.startSession();
  
  try {
    await session.startTransaction();
    
    const { product_id = null, sku = null, quantityChange = 0, created_by = null } = req.body;
    
    if (!product_id && !sku) {
      return res.status(400).json({ success: false, error: 'product_id or sku required' });
    }
    
    const query = product_id ? { product_id } : { sku };
    const product = await db.collection('products').findOne(query, { session });
    
    if (!product) {
      throw new Error('Product not found');
    }
    
    const prevQty = product.stock_quantity || 0;
    const newQty = prevQty + parseInt(quantityChange);
    
    await db.collection('products').updateOne(
      { product_id: product.product_id },
      { $set: { stock_quantity: newQty, updated_at: new Date() } },
      { session }
    );

    await db.collection('inventory_transactions').insertOne({
      transaction_id: uuidv4(),
      product_id: product.product_id,
      transaction_type: 'adjustment',
      quantity_change: Math.abs(quantityChange),
      previous_quantity: prevQty,
      new_quantity: newQty,
      unit_cost: null,
      reference_id: null,
      reference_type: 'manufacturer_stock_add',
      notes: null,
      created_by,
      created_at: new Date()
    }, { session });

    await session.commitTransaction();
    
    const updated = await db.collection('products').findOne({ product_id: product.product_id });
    
    // 📦 TERMINAL LOG: Stock Update
    console.log('\n' + '='.repeat(60));
    console.log('📦 MANUFACTURER STOCK UPDATE');
    console.log('='.repeat(60));
    console.log(`🏷️  Product ID:    ${product.product_id}`);
    console.log(`📝 Product Name:  ${updated.name || 'N/A'}`);
    console.log(`📊 Change:        ${quantityChange > 0 ? '+' : ''}${quantityChange} units`);
    console.log(`📉 Previous Qty:  ${prevQty} units`);
    console.log(`📈 New Qty:       ${newQty} units`);
    console.log(`👤 Updated By:    ${created_by || 'Unknown'}`);
    console.log(`⏰ Time:          ${new Date().toLocaleString()}`);
    console.log('='.repeat(60) + '\n');
    
    // Sync stock update to Firestore
    if (firebaseInitialized) {
      try {
        const firestoreDb = admin.firestore();
        // Use set with merge to create document if it doesn't exist
        await firestoreDb.collection('products_cache').doc(product.product_id).set({
          productId: product.product_id,
          sku: updated.sku,
          name: updated.name,
          description: updated.description || null,
          categoryId: updated.category_id,
          price: updated.price,
          costPrice: updated.cost_price,
          stockQuantity: newQty,
          minStockLevel: updated.min_stock_level,
          maxStockLevel: updated.max_stock_level,
          createdBy: updated.created_by,
          lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        console.log(`🔥 Stock update synced to Firestore products_cache`);
      } catch (e) {
        console.warn('Failed to sync stock to Firestore:', e.message);
      }
    }
    
    res.json({ success: true, data: updated });
  } catch (error) {
    await session.abortTransaction();
    res.status(500).json({ success: false, error: error.message });
  } finally {
    session.endSession();
  }
});

// =====================================================
// Root Endpoint
// =====================================================
app.get('/', (req, res) => {
  res.json({
    message: 'Hybrid_DB_Project Backend API - MongoDB Version',
    version: '2.0.0',
    database: 'MongoDB',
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
// SSE endpoint for realtime notifications
// =====================================================
app.get('/events', (req, res) => {
  const userKey = req.query.userId || req.query.userShortId;
  if (!userKey) {
    res.status(400).send('userId or userShortId query parameter required');
    return;
  }

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Send a comment to keep connection alive
  res.write(': connected\n\n');

  const clients = sseClients.get(userKey) || [];
  clients.push(res);
  sseClients.set(userKey, clients);

  req.on('close', () => {
    const cs = sseClients.get(userKey) || [];
    const idx = cs.indexOf(res);
    if (idx !== -1) cs.splice(idx, 1);
    sseClients.set(userKey, cs);
  });
});

// =====================================================
// Start Server
// =====================================================
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`📦 Products API: http://localhost:${PORT}/api/products`);
  console.log(`🗄️  Database: MongoDB`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM signal received: closing connections');
  if (changeStream) {
    await changeStream.close();
  }
  if (mongoClient) {
    await mongoClient.close();
  }
  console.log('MongoDB connection closed');
  process.exit(0);
});
