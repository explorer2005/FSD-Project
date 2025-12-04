# Notifications System - Complete Explanation

## Current Status: ✅ Partially Working

**What's Working:**
- ✅ Postgres-based notifications (primary system)
- ✅ Creating notifications via API
- ✅ Fetching notifications by user ID
- ✅ Real-time SSE (Server-Sent Events) streaming
- ✅ LISTEN/NOTIFY pub/sub pattern
- ✅ Firebase Admin SDK initialized
- ✅ Writing to Firestore on notification creation

**What's NOT Working:**
- ❌ Firestore query endpoint (missing composite index)
- ⚠️ Frontend SSE may not be connecting properly
- ⚠️ Notifications component needs Firestore integration clarification

---

## Architecture Overview

### Two-Tier Notification System

```
┌─────────────────────────────────────────────────────────────┐
│                    NOTIFICATION SOURCES                      │
├─────────────────────────────────────────────────────────────┤
│  1. Order Creation (POST /api/orders)                       │
│  2. Manual Creation (POST /api/notifications)               │
│  3. Low Stock Alerts (automatic from triggers - future)     │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                 BACKEND NOTIFICATION HANDLER                 │
│                  (POST /api/notifications)                   │
├─────────────────────────────────────────────────────────────┤
│  Step 1: INSERT into Postgres notifications table           │
│  Step 2: Execute NOTIFY notifications_channel with payload  │
│  Step 3: Write to Firestore notifications collection        │
└─────────────────────────────────────────────────────────────┘
                            ↓
        ┌───────────────────┴───────────────────┐
        ↓                                       ↓
┌───────────────────┐               ┌───────────────────────┐
│  POSTGRES PATH    │               │   FIRESTORE PATH      │
│  (Primary)        │               │   (Secondary/Cache)   │
├───────────────────┤               ├───────────────────────┤
│ • Stored in DB    │               │ • Stored in Cloud     │
│ • LISTEN/NOTIFY   │               │ • Real-time sync      │
│ • SSE dispatch    │               │ • Mobile app ready    │
└───────────────────┘               └───────────────────────┘
        ↓                                       ↓
┌───────────────────┐               ┌───────────────────────┐
│ SSE CLIENTS       │               │ FIRESTORE LISTENERS   │
│ (EventSource)     │               │ (onSnapshot)          │
├───────────────────┤               ├───────────────────────┤
│ GET /events?      │               │ Currently NOT used    │
│ userShortId=user1 │               │ in frontend           │
└───────────────────┘               └───────────────────────┘
        ↓
┌───────────────────────────────────────────────────────────┐
│            FRONTEND NOTIFICATIONS COMPONENT                │
│  • Initial load: GET /api/notifications/:userId           │
│  • Real-time: EventSource(/events) receives SSE           │
│  • Display: Notification cards with actions               │
└───────────────────────────────────────────────────────────┘
```

---

## How It Currently Works (Step-by-Step)

### 1. **Creating a Notification**

**Scenario**: User places an order

```javascript
// Frontend: Cart checkout
POST /api/orders
Body: {
  user_id: null,
  user_short_id: "user1", 
  items: [{product_id: "...", quantity: 2, unit_price: 199.99}]
}
```

**Backend Process** (`backend/index.js` lines 370-440):
```javascript
// Inside order creation transaction:
1. Create order record
2. Create order_items
3. Update product stock
4. Create inventory_transactions

// After successful order:
5. INSERT notification into Postgres:
   INSERT INTO notifications(user_id, user_short_id, type, title, message, ...)
   VALUES(null, 'user1', 'order', 'Order Placed', '...', ...)

6. Execute NOTIFY:
   NOTIFY notifications_channel, '{"id": "...", "userShortId": "user1", ...}'

7. Write to Firestore (if initialized):
   db.collection('notifications').add({
     userId: null,
     userShortId: 'user1',
     type: 'order',
     title: 'Order Placed',
     message: '...',
     createdAt: serverTimestamp()
   })
```

### 2. **Real-time Delivery (LISTEN/NOTIFY + SSE)**

**Backend Listener Setup** (`backend/index.js` lines 35-58):
```javascript
// On server startup, create dedicated Postgres client:
const listenerClient = await pool.connect()
await listenerClient.query('LISTEN notifications_channel')

// When NOTIFY event received:
listenerClient.on('notification', (msg) => {
  const payload = JSON.parse(msg.payload)
  
  // Find all SSE clients subscribed to this user:
  const targets = new Set()
  if (payload.userId) targets.add(payload.userId)
  if (payload.userShortId) targets.add(payload.userShortId)
  
  // Send to each connected client:
  targets.forEach(key => {
    const clients = sseClients.get(key) || []
    clients.forEach(res => res.write(`data: ${JSON.stringify(payload)}\n\n`))
  })
})
```

**Frontend SSE Connection** (`frontend/src/components/Notifications.jsx` lines 13-38):
```javascript
useEffect(() => {
  // Open persistent HTTP connection to backend:
  const es = new EventSource(`http://localhost:4000/events?userShortId=${userId}`)
  
  // When message arrives:
  es.onmessage = (e) => {
    const data = JSON.parse(e.data)
    setNotifications(prev => [data, ...prev]) // Prepend to list
  }
  
  // Cleanup on unmount:
  return () => es.close()
}, [userId])
```

### 3. **Initial Load (REST API)**

**Frontend Initial Fetch** (`frontend/src/components/Notifications.jsx` lines 40-67):
```javascript
useEffect(() => {
  // On component mount, fetch existing notifications:
  fetchNotifications('user1')
}, [])

const fetchNotifications = async (id) => {
  const response = await axios.get(`http://localhost:4000/api/notifications/${id}`)
  setNotifications(response.data.data) // Array of notifications
}
```

**Backend Handler** (`backend/index.js` lines 268-295):
```javascript
app.get('/api/notifications/:userId', async (req, res) => {
  const userId = req.params.userId
  
  // Query Postgres (supports both UUID and short string IDs):
  const result = await pool.query(
    `SELECT notification_id, user_id, user_short_id, type, title, message, 
            is_read, link_url, metadata, created_at 
     FROM notifications 
     WHERE (user_id::text = $1 OR user_short_id = $1) 
     ORDER BY created_at DESC LIMIT 50`,
    [userId]
  )
  
  // Normalize response (Firestore-compatible format):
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
    createdAt: { _seconds: Math.floor(new Date(r.created_at).getTime() / 1000) }
  }))
  
  res.json({ success: true, count: notifications.length, data: notifications })
})
```

---

## Firebase/Firestore Integration

### Current Implementation

**What Firestore DOES:**
1. ✅ **Backend writes notifications** - Every notification created via POST `/api/notifications` is written to Firestore
2. ✅ **Redundant storage** - Acts as a backup/cache of Postgres data
3. ✅ **Mobile-ready** - If you build a mobile app, it can use Firestore real-time listeners

**What Firestore DOESN'T DO (yet):**
1. ❌ **Frontend doesn't use Firestore** - Frontend only uses Postgres API + SSE
2. ❌ **No Firestore real-time listeners** - Frontend uses SSE, not `onSnapshot()`
3. ❌ **Missing composite index** - Firestore query endpoint fails (see below)

### The Firestore Index Issue

**Error When Calling** `GET /api/firestore/notifications/:userId`:
```
"error": "9 FAILED_PRECONDITION: The query requires an index. 
You can create it here: https://console.firebase.google.com/..."
```

**Why It Happens:**
Firestore query uses two filters:
```javascript
db.collection('notifications')
  .where('userId', '==', userId)  // Filter 1
  .orderBy('createdAt', 'desc')   // Filter 2 (requires index)
  .limit(50)
```

**Solution:**
Click the URL in the error message to auto-create the composite index in Firebase Console.

---

## Why Two Systems? (Postgres vs Firestore)

### Postgres Advantages
- ✅ **ACID transactions** - Guarantees consistency
- ✅ **Complex queries** - JOINs, aggregations, views
- ✅ **Data integrity** - Foreign keys, constraints, triggers
- ✅ **Single source of truth** - All data starts here
- ✅ **LISTEN/NOTIFY** - Built-in pub/sub (no external queue needed)

### Firestore Advantages
- ✅ **Real-time sync** - Native `onSnapshot()` listeners
- ✅ **Offline support** - Mobile apps work without internet
- ✅ **Scalability** - Auto-scales for millions of users
- ✅ **Global CDN** - Fast reads from anywhere
- ✅ **Mobile SDKs** - Easy iOS/Android integration

### Hybrid Strategy
1. **Postgres = Primary** - All writes go here first
2. **Firestore = Cache/Replica** - Backend copies data here
3. **SSE for Web** - Fast, efficient for browser clients
4. **Firestore for Mobile** - Future mobile apps use Firestore listeners

---

## Testing the System

### 1. Test Backend Health
```powershell
Invoke-WebRequest -Uri "http://localhost:4000/health" -UseBasicParsing
# Should show: {"postgresql": 1, "firebase": 1}
```

### 2. Create Test Notification
```powershell
$body = @{
  userId = $null
  userShortId = 'user1'
  type = 'test'
  title = 'Test Notification'
  message = 'This is a test'
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:4000/api/notifications" `
  -Method POST -Body $body -ContentType "application/json" -UseBasicParsing
```

### 3. Fetch Notifications (Postgres)
```powershell
Invoke-WebRequest -Uri "http://localhost:4000/api/notifications/user1" `
  -UseBasicParsing | Select-Object -ExpandProperty Content
```

### 4. Test SSE (Manual)
Open browser console on `http://localhost:3000`:
```javascript
const es = new EventSource('http://localhost:4000/events?userShortId=user1')
es.onmessage = (e) => console.log('Received:', JSON.parse(e.data))
es.onerror = (e) => console.error('SSE Error:', e)

// Then create a notification via PowerShell - you should see it in console
```

### 5. Check Firestore (Web Console)
1. Go to https://console.firebase.google.com
2. Select project: **dbms-f81b8**
3. Go to **Firestore Database**
4. Check **notifications** collection
5. You should see documents written by backend

---

## Common Issues & Fixes

### Issue 1: "Network Error" in Frontend
**Symptoms**: Notifications tab shows "Failed to fetch notifications. No response received"

**Causes:**
- Backend not running
- Backend crashed
- Wrong URL (should be `http://localhost:4000`)

**Fix:**
```powershell
# Check if backend is running:
netstat -ano | findstr :4000

# If not running, start it:
cd backend
node index.js
```

### Issue 2: SSE Not Connecting
**Symptoms**: No real-time updates when creating notifications

**Causes:**
- Browser blocked EventSource
- CORS issue
- SSE endpoint crashed

**Debug:**
```javascript
// Add to Notifications.jsx:
es.onopen = () => console.log('SSE Connected!')
es.onerror = (e) => console.error('SSE Error:', e)
```

### Issue 3: Firestore Query Fails
**Symptoms**: Error about missing index

**Fix:**
1. Click the URL in the error message
2. Firebase Console opens with index creation form
3. Click "Create Index"
4. Wait 2-5 minutes for index to build
5. Retry query

### Issue 4: Notifications Not Appearing
**Symptoms**: Notification created but doesn't show in UI

**Debug Checklist:**
```javascript
// 1. Check backend logs for NOTIFY:
//    Should see: "NOTIFY notifications_channel sent"

// 2. Check if SSE client is in the map:
console.log('SSE clients:', sseClients.size) // Backend

// 3. Check frontend receives SSE message:
es.onmessage = (e) => console.log('SSE Data:', e.data) // Frontend

// 4. Check if userShortId matches:
//    Backend sends to: payload.userShortId
//    Frontend listens as: ?userShortId=user1
```

---

## Recommended Improvements

### 1. Fix Firestore Index
```bash
# Option A: Click the error URL and create index in console

# Option B: Use Firebase CLI:
firebase firestore:indexes
# Add to firestore.indexes.json:
{
  "indexes": [
    {
      "collectionGroup": "notifications",
      "queryScope": "COLLECTION",
      "fields": [
        {"fieldPath": "userId", "order": "ASCENDING"},
        {"fieldPath": "createdAt", "order": "DESCENDING"}
      ]
    }
  ]
}
firebase deploy --only firestore:indexes
```

### 2. Add Firestore Listeners (Optional)
```javascript
// Alternative to SSE in Notifications.jsx:
import { getFirestore, collection, query, where, onSnapshot, orderBy } from 'firebase/firestore'
import { app } from '../firebase-config'

const db = getFirestore(app)
const q = query(
  collection(db, 'notifications'),
  where('userShortId', '==', userId),
  orderBy('createdAt', 'desc')
)

const unsubscribe = onSnapshot(q, (snapshot) => {
  const notifications = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }))
  setNotifications(notifications)
})

// Cleanup:
return () => unsubscribe()
```

### 3. Improve Error Handling
```javascript
// Better SSE error handling:
es.onerror = (err) => {
  if (es.readyState === EventSource.CLOSED) {
    console.log('SSE connection closed, reconnecting...')
    setTimeout(() => {
      // Reconnect logic
    }, 5000)
  }
}
```

### 4. Add Read Status Toggle
```javascript
// Mark notification as read:
const markAsRead = async (notificationId) => {
  await axios.patch(`/api/notifications/${notificationId}`, {
    isRead: true
  })
  // Update local state
  setNotifications(prev => prev.map(n => 
    n.id === notificationId ? {...n, isRead: true} : n
  ))
}
```

---

## Decision: Which System to Use?

### Current Recommendation: **Postgres + SSE**
**Reasons:**
1. ✅ Already working end-to-end
2. ✅ Simpler architecture (no index setup needed)
3. ✅ Lower latency (no cloud round-trip)
4. ✅ Better for web apps (SSE is standard)
5. ✅ No additional Firebase costs

### When to Switch to Firestore:
1. 🔄 Building a mobile app (iOS/Android)
2. 🔄 Need offline support
3. 🔄 Users from multiple regions (global CDN)
4. 🔄 Real-time collaboration features
5. 🔄 Want to reduce backend server load

### Hybrid Approach (Best of Both):
Keep both systems but use them strategically:
- **Web frontend**: Postgres + SSE (current implementation)
- **Mobile apps**: Firestore real-time listeners
- **Backend**: Writes to both (already doing this)
- **Benefit**: One backend serves all platforms

---

## Summary

### ✅ What's Working Now
1. **Backend creates notifications** → Saves to Postgres → Writes to Firestore
2. **Backend NOTIFY** → Listener receives → Forwards to SSE clients
3. **Frontend fetches** → Displays notifications from Postgres API
4. **Frontend SSE** → Should receive real-time updates (verify in browser)

### 🔧 What Needs Fixing
1. **Firestore composite index** → Create in Firebase Console
2. **Verify SSE connection** → Check browser dev tools Network tab
3. **Add error logging** → Better debugging for SSE failures

### 🚀 Next Steps
1. Open `http://localhost:3000`, go to Notifications tab
2. Open browser Dev Tools → Console
3. Create a test notification (via checkout or API)
4. You should see it appear in real-time
5. If not, check console for SSE errors

### 📝 Key Takeaway
Your system uses **Postgres as primary** with **Firestore as backup/cache**. The frontend currently relies on **Postgres + SSE**, not Firestore. This is a valid architecture! Firestore is there for future mobile apps or if you want to migrate to Firestore listeners later.

---

**Generated**: December 4, 2025  
**Backend Status**: ✅ Running with Firebase initialized  
**Frontend Status**: ⚠️ Needs SSE connection verification  
**Firestore Status**: ⚠️ Needs composite index created
