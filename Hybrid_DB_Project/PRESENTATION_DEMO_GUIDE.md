# 🎓 Teacher Presentation Demo Guide

## 📋 Complete Setup & Demonstration Flow

This guide will help you demonstrate your Hybrid Database Project to your teacher with proper terminal output visibility.

---

## ✅ Pre-Demo Checklist

### 1️⃣ Start Backend (Terminal 1)
```powershell
cd "C:\Users\dhruv\OneDrive\Desktop\sem5\DBMS\dbmsProject\Hybrid_DB_Project\backend"
node index.js
```

**Expected Output:**
```
✓ Firebase Admin initialized
✓ Test email service initialized
✓ PostgreSQL connected
🚀 Server running on http://localhost:4000
```

### 2️⃣ Start Frontend (Terminal 2)
```powershell
cd "C:\Users\dhruv\OneDrive\Desktop\sem5\DBMS\dbmsProject\Hybrid_DB_Project\frontend"
npm run dev
```

**Expected Output:**
```
VITE ready in 468 ms
➜  Local:   http://localhost:3002/
```

### 3️⃣ PostgreSQL Terminal (Terminal 3 - Optional)
```powershell
$env:PGPASSWORD='TQiPgZot281cV3bz'; & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U hybrid_user -d hybrid_project_db
```

---

## 🎬 Demo Script for Teacher

### **Part 1: Show the Application** (5 minutes)

1. **Open Browser**: `http://localhost:3002`

2. **Show Dashboard**:
   - Point out the React frontend
   - Explain it connects to Express backend on port 4000

3. **Navigate to Products Tab**:
   - Show products loaded from PostgreSQL
   - Explain: "Data is fetched via REST API from PostgreSQL"

---

### **Part 2: Demonstrate Order Creation** (10 minutes)

#### Step 1: Add Products to Cart
```
1. Go to "Products" tab
2. Click "Add to Cart" on 2-3 products
3. Show cart items appearing
```

#### Step 2: Checkout & Watch Terminal
```
4. Fill in shipping address (e.g., "123 Main St, City")
5. Click "Checkout" button
```

**🎯 POINT TO BACKEND TERMINAL** - Show teacher this output:

```
============================================================
🛒 NEW ORDER CREATED - CUSTOMER CHECKOUT
============================================================
📋 Order Number: ORD-1733584923456
👤 User ID:      user1
💳 Payment:      card
📍 Shipping:     123 Main St, City
⏰ Date:         12/7/2025, 2:15:23 PM
------------------------------------------------------------
PRODUCTS IN CART:
  • Wireless Mouse
    Quantity: 2 × $29.99 = $59.98
    Stock Updated: 50 → 48 (-2)
  • USB-C Cable
    Quantity: 1 × $12.99 = $12.99
    Stock Updated: 100 → 99 (-1)
------------------------------------------------------------
💰 SUBTOTAL:     $72.97
📊 TAX:          $0.00
🚚 SHIPPING:     $0.00
🎁 DISCOUNT:     -$0.00
💵 TOTAL AMOUNT: $72.97
============================================================
```

**Explain to Teacher**:
- ✅ Order created in PostgreSQL with transaction safety
- ✅ Product stock automatically updated (real-time inventory)
- ✅ All product details visible in terminal
- ✅ Database maintains ACID properties (BEGIN/COMMIT)

---

### **Part 3: Demonstrate Notifications** (5 minutes)

#### Step 1: Watch Notification Creation

**🎯 POINT TO BACKEND TERMINAL** - After checkout, show:

```
============================================================
🔔 NEW NOTIFICATION CREATED
============================================================
📋 ID:      a1b2c3d4-5678-90ab-cdef-1234567890ab
👤 User:    user1
📌 Type:    ORDER
📝 Title:   Order Placed
💬 Message: Your order ORD-1733584923456 was placed.
🔗 Link:    /orders/f9e8d7c6-5b4a-3c2d-1e0f-9876543210ab
⏰ Time:    12/7/2025, 2:15:24 PM
📊 Metadata: {"orderId":"f9e8d7c6-5b4a-3c2d-1e0f-9876543210ab","orderNumber":"ORD-1733584923456"}
============================================================

🔥 Order notification synced to Firestore
```

#### Step 2: Show Notifications in UI
```
1. Go to "Notifications" tab in frontend
2. Show the "Order Placed" notification appeared instantly
```

**Explain to Teacher**:
- ✅ Notification saved to PostgreSQL (primary database)
- ✅ Simultaneously synced to Firebase Firestore (NoSQL cache)
- ✅ Real-time delivery to frontend via Server-Sent Events (SSE)
- ✅ **Hybrid Database**: PostgreSQL + Firestore working together
- ✅ Each notification has `notificationId` reference to PostgreSQL

---

### **Part 4: Database Query Demonstration** (5 minutes)

#### In PostgreSQL Terminal (Terminal 3):

**Query 1: View the order just created**
```sql
SELECT order_number, total_amount, status, payment_status, created_at 
FROM orders 
ORDER BY created_at DESC 
LIMIT 1;
```

**Query 2: View order items with product names**
```sql
SELECT 
    o.order_number,
    p.name as product_name,
    oi.quantity,
    oi.unit_price,
    oi.line_total
FROM orders o
JOIN order_items oi ON o.order_id = oi.order_id
JOIN products p ON oi.product_id = p.product_id
ORDER BY o.created_at DESC
LIMIT 5;
```

**Query 3: View inventory transactions**
```sql
SELECT 
    p.name,
    it.transaction_type,
    it.quantity_change,
    it.previous_quantity,
    it.new_quantity,
    it.created_at
FROM inventory_transactions it
JOIN products p ON it.product_id = p.product_id
ORDER BY it.created_at DESC
LIMIT 5;
```

**Query 4: View notifications**
```sql
SELECT 
    notification_id,
    user_short_id,
    type,
    title,
    message,
    created_at
FROM notifications
ORDER BY created_at DESC
LIMIT 5;
```

---

### **Part 5: Firebase Firestore Demonstration** (5 minutes)

#### Show Firebase Console:
1. Open: https://console.firebase.google.com/project/dbms-f81b8/firestore
2. Navigate to `notifications` collection

**Point Out to Teacher**:
```
✅ Each document has:
   - notificationId: (PostgreSQL UUID reference)
   - userId: user1
   - type: order
   - title: Order Placed
   - message: Your order ORD-xxx was placed
   - metadata: {orderId, orderNumber}
   - createdAt: Firestore timestamp
```

**Explain**:
- All notifications have proper PostgreSQL references (notificationId)
- This creates a **bidirectional link** between databases
- Can query from either PostgreSQL or Firestore
- Firebase provides real-time sync across devices
- PostgreSQL provides ACID compliance and complex queries

---

## 🎯 Key Points to Emphasize

### 1. **Hybrid Database Architecture**
```
Frontend (React)
    ↓ [HTTP/SSE]
Backend (Express.js)
    ↓              ↓
PostgreSQL    Firestore
 (Primary)     (Cache)
```

### 2. **Technologies Used**
- **Frontend**: React 18 + Vite + Axios
- **Backend**: Node.js + Express + CORS
- **PostgreSQL**: Primary database (ACID transactions)
- **Firestore**: NoSQL cache (real-time sync)
- **Real-time**: Server-Sent Events (SSE) + Postgres LISTEN/NOTIFY
- **Email**: Nodemailer (Ethereal test service)

### 3. **Database Features Demonstrated**
- ✅ **Transactions**: BEGIN/COMMIT/ROLLBACK for order processing
- ✅ **Foreign Keys**: User → Orders → Order Items → Products
- ✅ **Triggers/NOTIFY**: Real-time event broadcasting
- ✅ **Stored Procedures**: `test_cursor_proc()` for inventory
- ✅ **Inventory Tracking**: Automatic stock updates
- ✅ **Referential Integrity**: CASCADE on deletes

### 4. **Why Hybrid Database?**
- **PostgreSQL Strengths**:
  - ACID transactions for orders/payments
  - Complex JOINs for reporting
  - Data integrity with foreign keys
  - Mature backup/recovery

- **Firestore Strengths**:
  - Real-time sync to mobile/web
  - Scalable for millions of users
  - Document-based flexibility
  - Built-in authentication

---

## 📊 Terminal Layout for Presentation

**Recommended Screen Setup**:
```
┌─────────────────────┬─────────────────────┐
│  Terminal 1         │  Browser            │
│  (Backend Logs)     │  (Application UI)   │
│                     │                     │
│  ORDER CREATED ✅   │  [Products] [Cart]  │
│  NOTIFICATION ✅    │  [Checkout Button]  │
│                     │                     │
├─────────────────────┼─────────────────────┤
│  Terminal 2         │  Terminal 3         │
│  (Frontend Vite)    │  (PostgreSQL)       │
│                     │                     │
│  VITE running...    │  SELECT * FROM...   │
│                     │                     │
└─────────────────────┴─────────────────────┘
```

---

## 🔍 Troubleshooting

### Backend won't start (Port 4000 in use)
```powershell
netstat -ano | findstr :4000
Stop-Process -Id <PID> -Force
node index.js
```

### Frontend won't start (Port 3002 in use)
```powershell
# Vite will auto-select next available port (3003, 3004, etc.)
# Just use the port shown in terminal output
```

### PostgreSQL won't connect
```powershell
# Verify PostgreSQL is running
Get-Service -Name postgresql*

# Check credentials in backend/.env or index.js
# Default: hybrid_user / TQiPgZot281cV3bz
```

---

## 🎓 Questions Teacher Might Ask

### Q1: "Why use both PostgreSQL and Firestore?"
**A:** PostgreSQL ensures ACID compliance for critical transactions (orders, payments), while Firestore provides real-time sync for notifications and user preferences across devices. This hybrid approach combines the best of both worlds.

### Q2: "How do you ensure data consistency between databases?"
**A:** PostgreSQL is the primary source of truth. Data is written to PostgreSQL first (with transactions), then asynchronously synced to Firestore. Each Firestore document includes a `notificationId` reference to PostgreSQL for consistency checks.

### Q3: "What happens if Firestore is down?"
**A:** The system continues working. PostgreSQL handles all critical operations. Notifications still get created and stored in PostgreSQL. The frontend can still query PostgreSQL via the `/api/notifications` endpoint.

### Q4: "How do you handle real-time updates?"
**A:** Three-layer approach:
1. PostgreSQL NOTIFY emits events when data changes
2. Backend listens and forwards to SSE clients
3. Frontend EventSource receives updates and re-renders React components

### Q5: "Show me the database transactions in action"
**A:** Point to the `BEGIN/COMMIT/ROLLBACK` in order creation code. Demonstrate by showing failed order (insufficient stock) doesn't affect database - automatic rollback.

---

## 📝 Final Checklist Before Demo

- [ ] Both terminals running (backend + frontend)
- [ ] Browser open to localhost:3002
- [ ] PostgreSQL terminal ready (optional)
- [ ] Firebase console open in browser tab
- [ ] Sample products exist in database
- [ ] Backend terminal visible to show logs
- [ ] Test one complete flow beforehand

---

## 🚀 Quick Demo Commands

### Reset database (if needed):
```powershell
$env:PGPASSWORD='TQiPgZot281cV3bz'; & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U hybrid_user -d hybrid_project_db -f "C:\Users\dhruv\OneDrive\Desktop\sem5\DBMS\dbmsProject\Hybrid_DB_Project\scripts\seed_postgres.sql"
```

### Check backend status:
```powershell
curl http://localhost:4000/health
```

### Quick product query:
```powershell
$env:PGPASSWORD='TQiPgZot281cV3bz'; & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U hybrid_user -d hybrid_project_db -c "SELECT name, stock_quantity, price FROM products LIMIT 5;"
```

---

**Good luck with your presentation! 🎉**

**Key Message**: This project demonstrates a production-ready hybrid database architecture combining PostgreSQL's reliability with Firestore's real-time capabilities, showcasing modern full-stack development practices.
