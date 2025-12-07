# Firebase Collections Explained

## **Why Firebase/Firestore?**

Firebase provides **real-time synchronization** and **fast reads** without complex queries. While PostgreSQL is our primary database for transactions, Firestore complements it for specific use cases.

---

## **Firebase Collections in Your Project**

### **1. `users` Collection** 👤

**What it stores:**
```javascript
{
  userId: "5ed3f4b9-4fbe-4abd-8701-343bb61e7279",  // ← PostgreSQL UUID reference
  username: "guptaDhruv",
  email: "dhruv.gupta@example.com",
  fullName: "Dhruv Gupta",
  phone: "+1234567890",
  role: "customer",
  isActive: true,
  createdAt: Timestamp
}
```

**When it's synced:**
- ✅ After successful user registration in PostgreSQL
- ✅ After user profile updates

**Why needed:**
- Fast profile lookups for mobile apps
- Real-time user status updates
- Offline access to user data
- NO passwords stored (security - only in PostgreSQL)

**Used for:**
- Displaying user info in real-time
- User search/autocomplete
- Profile caching

---

### **2. `notifications` Collection** 🔔

**What it stores:**
```javascript
{
  notificationId: "uuid-from-postgres",  // ← Links to PostgreSQL notification
  userId: "5ed3f4b9-4fbe-4abd-8701-343bb61e7279",
  username: "guptaDhruv",
  type: "order",
  title: "Order Placed",
  message: "Your order ORD-1234 was placed.",
  isRead: false,
  linkUrl: "/orders/order-uuid",
  metadata: {
    orderId: "order-uuid",
    orderNumber: "ORD-1234"
  },
  createdAt: Timestamp
}
```

**When it's synced:**
- ✅ After creating notification in PostgreSQL
- ✅ After order placement
- ✅ After stock level changes

**Why needed:**
- **Real-time push notifications** (instant alerts)
- Live updates without page refresh
- Notification badges update instantly
- Mobile push notification support

**NOT used for:**
- Notification storage (PostgreSQL is primary)
- Historical notification queries

**Flow:**
1. User places order → PostgreSQL stores order
2. Notification created in PostgreSQL
3. PostgreSQL NOTIFY triggers event
4. Firestore syncs notification
5. All connected clients get **instant update**

---

### **3. `products_cache` Collection** 📦

**What it stores:**
```javascript
{
  productId: "uuid-from-postgres",
  sku: "MED-001",
  name: "Aspirin 500mg",
  description: "Pain reliever and fever reducer",
  price: 9.99,
  costPrice: 5.00,
  stockQuantity: 150,
  minStockLevel: 10,
  categoryId: "category-uuid",
  createdBy: "user-uuid",
  lastUpdated: Timestamp
}
```

**When it's synced:**
- ✅ When manufacturer creates a new product
- ✅ When stock levels are updated
- ✅ When product details are modified

**Why needed:**
- **Fast product browsing** (no JOIN queries needed)
- **Real-time stock updates** across all clients
- **Offline product catalog** for mobile apps
- **Reduced PostgreSQL load** for read-heavy operations
- **Search and filtering** without complex SQL

**Used for:**
- Product list displays
- Fast search functionality
- Real-time stock level monitoring
- Mobile app product catalogs

**Flow:**
1. Manufacturer creates product → PostgreSQL stores product ✅
2. Product synced to Firestore products_cache ✅
3. All clients see new product instantly 🔥
4. Stock updates sync in real-time 📊

---

### **4. Previously: `products` Collection (Removed)**

This collection was consolidated into `products_cache` for simplicity.

---

## **How Collections Work Together**

### **Example Flow: Customer Checkout**

```
STEP 1: PostgreSQL Transaction
├─ Create order
├─ Deduct stock
├─ Create order_items
└─ Create notification

STEP 2: PostgreSQL NOTIFY
└─ Broadcast notification event

STEP 3: Firestore Sync
├─ Sync notification to Firestore
└─ All connected users get INSTANT update

STEP 4: Client Receives
└─ EventSource (SSE) delivers to logged-in user
```

---

## **Current Implementation**

### **What's Currently Synced:**
✅ **Users** → Firestore (on registration)
✅ **Notifications** → Firestore (on creation, real-time delivery)
✅ **Products** → Firestore products_cache (on create/update)
❌ **Orders** → PostgreSQL only (transactions need ACID)
❌ **Inventory Transactions** → PostgreSQL only (audit trail)

### **Why Not Sync Everything?**

| Data Type | PostgreSQL | Firestore | Reason |
|-----------|------------|-----------|--------|
| **Orders** | ✅ Primary | ❌ No | Transactions need ACID compliance |
| **Users** | ✅ Primary | ✅ Cache | Fast profile access |
| **Notifications** | ✅ Primary | ✅ Real-time | Instant delivery |
| **Products** | ✅ Primary | ✅ Cache | Fast browsing, real-time stock |
| **Inventory** | ✅ Only | ❌ No | Critical data, audit trail |

---

## **Benefits of This Hybrid Approach**

### **PostgreSQL Handles:**
- ✅ Transactions (orders, payments)
- ✅ Complex queries (JOINs, aggregations)
- ✅ Data integrity (foreign keys, constraints)
- ✅ Authentication (password verification)

### **Firestore Handles:**
- ✅ Real-time notifications
- ✅ Fast reads (no JOINs needed)
- ✅ Offline support
- ✅ Scalable for mobile apps

---

## **For Your Presentation**

**Explain it like this:**

> "We use PostgreSQL as our primary database because it guarantees data integrity through ACID transactions. When a customer places an order, PostgreSQL handles the entire transaction atomically—creating the order, updating inventory, and ensuring payment records are consistent.
>
> However, for features like real-time notifications, we sync data to Firestore. This gives us instant push notifications without polling the database. When a customer's order is placed, they immediately see a notification on their screen because Firestore broadcasts the update in real-time.
>
> This hybrid approach gives us the best of both worlds: PostgreSQL's reliability for critical transactions, and Firestore's speed for real-time features."

---

## **Checking Firestore Data**

1. Go to Firebase Console: https://console.firebase.google.com
2. Select your project: `hybrid-db-project`
3. Navigate to **Firestore Database**
4. You'll see collections:
   - `users` → All registered users
   - `notifications` → User notifications with `notificationId` linking to PostgreSQL

---

## **Why User IDs Are Long (UUIDs)**

**Current:** `5ed3f4b9-4fbe-4abd-8701-343bb61e7279`

**Why UUIDs:**
- ✅ Globally unique (no collisions)
- ✅ Generated without database roundtrip
- ✅ Secure (hard to guess next ID)
- ✅ Industry standard

**If you want shorter IDs:**
- Option 1: Add `user_number` field (1, 2, 3...)
- Option 2: Use username as display ID
- Option 3: Create short codes (like "DG001")

For your demo, showing **username** instead of UUID is cleaner!
