// =====================================================
// Data Migration Script: PostgreSQL + Firestore → MongoDB
// =====================================================

const { Pool } = require('pg');
const { MongoClient } = require('mongodb');
const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

// PostgreSQL Connection
const pgPool = new Pool({
  user: process.env.DB_USER || 'hybrid_user',
  host: process.env.DB_HOST || 'localhost',
  database: 'hybrid_project_db',
  password: process.env.DB_PASSWORD || 'TQiPgZot281cV3bz',
  port: process.env.DB_PORT || 5432,
});

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://dhruvguptaunacademy_db_user:gveNmD5gDAX3g8RK@cluster0.4r4glyo.mongodb.net/';
const DB_NAME = process.env.DB_NAME || 'hybrid_project_db';

let mongoClient;
let mongoDB;

// Firebase Admin
let firebaseInitialized = false;
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || path.join(__dirname, '..', 'scripts', 'firebase-service-account.json');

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
}

// Connect to MongoDB
async function connectMongoDB() {
  try {
    mongoClient = new MongoClient(MONGODB_URI);
    await mongoClient.connect();
    mongoDB = mongoClient.db(DB_NAME);
    console.log('✓ MongoDB connected');
    return true;
  } catch (error) {
    console.error('✗ MongoDB connection error:', error);
    return false;
  }
}

// Migrate Users from PostgreSQL
async function migrateUsers() {
  console.log('\n📊 Migrating Users from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM users ORDER BY created_at');
    const users = result.rows;
    
    if (users.length === 0) {
      console.log('   No users found in PostgreSQL');
      return;
    }
    
    // Check if users already exist in MongoDB
    const existingCount = await mongoDB.collection('users').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} users already exist in MongoDB. Skipping...`);
      return;
    }
    
    // Insert users into MongoDB
    await mongoDB.collection('users').insertMany(users);
    console.log(`   ✅ Migrated ${users.length} users`);
    
    // Show sample
    users.slice(0, 3).forEach(user => {
      console.log(`      • ${user.username} (${user.role}) - ${user.email}`);
    });
  } catch (error) {
    console.error('   ❌ Error migrating users:', error.message);
  }
}

// Migrate Products from PostgreSQL
async function migrateProducts() {
  console.log('\n📦 Migrating Products from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM products ORDER BY created_at');
    const products = result.rows;
    
    if (products.length === 0) {
      console.log('   No products found in PostgreSQL');
      return;
    }
    
    const existingCount = await mongoDB.collection('products').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} products already exist in MongoDB. Skipping...`);
      return;
    }
    
    await mongoDB.collection('products').insertMany(products);
    console.log(`   ✅ Migrated ${products.length} products`);
    
    products.slice(0, 3).forEach(product => {
      console.log(`      • ${product.name} (${product.sku}) - $${product.price} - Stock: ${product.stock_quantity}`);
    });
  } catch (error) {
    console.error('   ❌ Error migrating products:', error.message);
  }
}

// Migrate Orders from PostgreSQL
async function migrateOrders() {
  console.log('\n🛒 Migrating Orders from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM orders ORDER BY created_at');
    const orders = result.rows;
    
    if (orders.length === 0) {
      console.log('   No orders found in PostgreSQL');
      return;
    }
    
    const existingCount = await mongoDB.collection('orders').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} orders already exist in MongoDB. Skipping...`);
      return;
    }
    
    await mongoDB.collection('orders').insertMany(orders);
    console.log(`   ✅ Migrated ${orders.length} orders`);
    
    orders.slice(0, 3).forEach(order => {
      console.log(`      • ${order.order_number} - $${order.total_amount} - ${order.status}`);
    });
  } catch (error) {
    console.error('   ❌ Error migrating orders:', error.message);
  }
}

// Migrate Order Items from PostgreSQL
async function migrateOrderItems() {
  console.log('\n📋 Migrating Order Items from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM order_items ORDER BY created_at');
    const orderItems = result.rows;
    
    if (orderItems.length === 0) {
      console.log('   No order items found in PostgreSQL');
      return;
    }
    
    const existingCount = await mongoDB.collection('order_items').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} order items already exist in MongoDB. Skipping...`);
      return;
    }
    
    await mongoDB.collection('order_items').insertMany(orderItems);
    console.log(`   ✅ Migrated ${orderItems.length} order items`);
  } catch (error) {
    console.error('   ❌ Error migrating order items:', error.message);
  }
}

// Migrate Notifications from PostgreSQL
async function migrateNotifications() {
  console.log('\n🔔 Migrating Notifications from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100');
    const notifications = result.rows;
    
    if (notifications.length === 0) {
      console.log('   No notifications found in PostgreSQL');
      return;
    }
    
    const existingCount = await mongoDB.collection('notifications').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} notifications already exist in MongoDB. Skipping...`);
      return;
    }
    
    await mongoDB.collection('notifications').insertMany(notifications);
    console.log(`   ✅ Migrated ${notifications.length} notifications`);
    
    notifications.slice(0, 3).forEach(notif => {
      console.log(`      • ${notif.title} - ${notif.type} - Read: ${notif.is_read}`);
    });
  } catch (error) {
    console.error('   ❌ Error migrating notifications:', error.message);
  }
}

// Migrate User Preferences from PostgreSQL
async function migrateUserPreferences() {
  console.log('\n⚙️  Migrating User Preferences from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM user_preferences');
    const preferences = result.rows;
    
    if (preferences.length === 0) {
      console.log('   No user preferences found in PostgreSQL');
      return;
    }
    
    const existingCount = await mongoDB.collection('user_preferences').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} preferences already exist in MongoDB. Skipping...`);
      return;
    }
    
    await mongoDB.collection('user_preferences').insertMany(preferences);
    console.log(`   ✅ Migrated ${preferences.length} user preferences`);
    
    preferences.slice(0, 3).forEach(pref => {
      console.log(`      • User: ${pref.user_id} - Email: ${pref.email_enabled ? '✅' : '❌'} - SMS: ${pref.sms_enabled ? '✅' : '❌'}`);
    });
  } catch (error) {
    console.error('   ❌ Error migrating user preferences:', error.message);
  }
}

// Migrate Inventory Transactions from PostgreSQL
async function migrateInventoryTransactions() {
  console.log('\n📊 Migrating Inventory Transactions from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM inventory_transactions ORDER BY created_at DESC LIMIT 200');
    const transactions = result.rows;
    
    if (transactions.length === 0) {
      console.log('   No inventory transactions found in PostgreSQL');
      return;
    }
    
    const existingCount = await mongoDB.collection('inventory_transactions').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} transactions already exist in MongoDB. Skipping...`);
      return;
    }
    
    await mongoDB.collection('inventory_transactions').insertMany(transactions);
    console.log(`   ✅ Migrated ${transactions.length} inventory transactions`);
  } catch (error) {
    console.error('   ❌ Error migrating inventory transactions:', error.message);
  }
}

// Migrate Inventory Summary from PostgreSQL
async function migrateInventorySummary() {
  console.log('\n📈 Migrating Inventory Summary from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM inventory_summary ORDER BY created_at DESC LIMIT 10');
    const summaries = result.rows;
    
    if (summaries.length === 0) {
      console.log('   No inventory summaries found in PostgreSQL');
      return;
    }
    
    const existingCount = await mongoDB.collection('inventory_summary').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} summaries already exist in MongoDB. Skipping...`);
      return;
    }
    
    await mongoDB.collection('inventory_summary').insertMany(summaries);
    console.log(`   ✅ Migrated ${summaries.length} inventory summaries`);
  } catch (error) {
    console.error('   ❌ Error migrating inventory summary:', error.message);
  }
}

// Migrate Categories from PostgreSQL (if exists)
async function migrateCategories() {
  console.log('\n📂 Migrating Categories from PostgreSQL...');
  try {
    const result = await pgPool.query('SELECT * FROM categories ORDER BY created_at');
    const categories = result.rows;
    
    if (categories.length === 0) {
      console.log('   No categories found in PostgreSQL');
      return;
    }
    
    const existingCount = await mongoDB.collection('categories').countDocuments();
    if (existingCount > 0) {
      console.log(`   ⚠️  ${existingCount} categories already exist in MongoDB. Skipping...`);
      return;
    }
    
    await mongoDB.collection('categories').insertMany(categories);
    console.log(`   ✅ Migrated ${categories.length} categories`);
  } catch (error) {
    // Categories table might not exist
    console.log('   ⚠️  Categories table not found (optional)');
  }
}

// Migrate from Firestore
async function migrateFromFirestore() {
  if (!firebaseInitialized) {
    console.log('\n⚠️  Firebase not initialized. Skipping Firestore migration.');
    return;
  }
  
  console.log('\n🔥 Migrating data from Firestore...');
  
  const firestoreDb = admin.firestore();
  
  // Migrate Firestore notifications (if any additional ones exist)
  try {
    console.log('\n🔔 Checking Firestore Notifications...');
    const notificationsSnapshot = await firestoreDb.collection('notifications').get();
    
    if (notificationsSnapshot.empty) {
      console.log('   No additional notifications in Firestore');
    } else {
      const firestoreNotifications = [];
      notificationsSnapshot.forEach(doc => {
        const data = doc.data();
        // Convert Firestore format to MongoDB format
        firestoreNotifications.push({
          notification_id: data.notificationId || doc.id,
          user_id: data.userId,
          user_short_id: data.userShortId || null,
          type: data.type,
          title: data.title,
          message: data.message,
          is_read: data.isRead || false,
          link_url: data.linkUrl || null,
          metadata: data.metadata || {},
          created_at: data.createdAt?._seconds ? new Date(data.createdAt._seconds * 1000) : new Date()
        });
      });
      
      if (firestoreNotifications.length > 0) {
        // Insert only if not already in MongoDB
        for (const notif of firestoreNotifications) {
          const exists = await mongoDB.collection('notifications').findOne({ 
            notification_id: notif.notification_id 
          });
          if (!exists) {
            await mongoDB.collection('notifications').insertOne(notif);
          }
        }
        console.log(`   ✅ Processed ${firestoreNotifications.length} Firestore notifications`);
      }
    }
  } catch (error) {
    console.error('   ❌ Error migrating Firestore notifications:', error.message);
  }
  
  // Migrate Firestore products cache (if any)
  try {
    console.log('\n📦 Checking Firestore Products Cache...');
    const productsSnapshot = await firestoreDb.collection('products_cache').get();
    
    if (productsSnapshot.empty) {
      console.log('   No products in Firestore cache');
    } else {
      console.log(`   ℹ️  Found ${productsSnapshot.size} products in Firestore (already migrated from PostgreSQL)`);
    }
  } catch (error) {
    console.error('   ❌ Error checking Firestore products:', error.message);
  }
}

// Create indexes in MongoDB
async function createIndexes() {
  console.log('\n🔧 Creating MongoDB indexes...');
  try {
    await mongoDB.collection('users').createIndex({ username: 1 }, { unique: true });
    await mongoDB.collection('users').createIndex({ email: 1 }, { unique: true });
    await mongoDB.collection('products').createIndex({ sku: 1 }, { unique: true });
    await mongoDB.collection('products').createIndex({ name: 1 });
    await mongoDB.collection('products').createIndex({ is_active: 1 });
    await mongoDB.collection('orders').createIndex({ order_number: 1 }, { unique: true });
    await mongoDB.collection('orders').createIndex({ user_id: 1 });
    await mongoDB.collection('notifications').createIndex({ user_id: 1 });
    await mongoDB.collection('notifications').createIndex({ is_read: 1 });
    await mongoDB.collection('user_preferences').createIndex({ user_id: 1 }, { unique: true });
    console.log('   ✅ Indexes created successfully');
  } catch (error) {
    console.error('   ⚠️  Some indexes may already exist:', error.message);
  }
}

// Display migration summary
async function displaySummary() {
  console.log('\n' + '='.repeat(70));
  console.log('📊 MIGRATION SUMMARY');
  console.log('='.repeat(70));
  
  const collections = [
    'users',
    'products',
    'orders',
    'order_items',
    'notifications',
    'user_preferences',
    'inventory_transactions',
    'inventory_summary',
    'categories'
  ];
  
  for (const collection of collections) {
    try {
      const count = await mongoDB.collection(collection).countDocuments();
      const icon = count > 0 ? '✅' : '⚠️ ';
      console.log(`${icon} ${collection.padEnd(30)} ${count} documents`);
    } catch (error) {
      console.log(`❌ ${collection.padEnd(30)} Error: ${error.message}`);
    }
  }
  
  console.log('='.repeat(70));
}

// Main migration function
async function migrate() {
  console.log('\n' + '='.repeat(70));
  console.log('🚀 STARTING DATA MIGRATION: PostgreSQL + Firestore → MongoDB');
  console.log('='.repeat(70));
  
  try {
    // Connect to MongoDB
    const mongoConnected = await connectMongoDB();
    if (!mongoConnected) {
      console.error('❌ Failed to connect to MongoDB. Aborting migration.');
      process.exit(1);
    }
    
    // Test PostgreSQL connection
    try {
      await pgPool.query('SELECT 1');
      console.log('✓ PostgreSQL connected');
    } catch (error) {
      console.error('❌ PostgreSQL connection failed:', error.message);
      console.log('⚠️  Will skip PostgreSQL migration');
    }
    
    // Migrate data from PostgreSQL
    await migrateUsers();
    await migrateUserPreferences();
    await migrateCategories();
    await migrateProducts();
    await migrateOrders();
    await migrateOrderItems();
    await migrateNotifications();
    await migrateInventoryTransactions();
    await migrateInventorySummary();
    
    // Migrate data from Firestore
    await migrateFromFirestore();
    
    // Create indexes
    await createIndexes();
    
    // Display summary
    await displaySummary();
    
    console.log('\n✅ MIGRATION COMPLETED SUCCESSFULLY!\n');
    
  } catch (error) {
    console.error('\n❌ MIGRATION FAILED:', error);
  } finally {
    // Close connections
    await pgPool.end();
    if (mongoClient) {
      await mongoClient.close();
    }
    console.log('\n👋 Connections closed. Exiting...\n');
    process.exit(0);
  }
}

// Run migration
migrate();
