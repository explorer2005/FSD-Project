# Notifications System - Complete Guide

## **Features Implemented** ✅

### **1. Mark Single Notification as Read**
- Click **"Mark as Read"** button on any unread notification
- Instantly updates in both PostgreSQL and Firestore
- Visual feedback: notification becomes slightly transparent
- Status badge changes from "● Unread" to "✓ Read"

### **2. Mark All as Read**
- Click **"Mark All as Read"** button in header
- Marks ALL unread notifications for the logged-in user
- Updates both databases in batch
- Unread badge disappears

### **3. Delete Notification**
- Click **"Delete"** button on any notification
- Confirmation prompt before deletion
- Removes from both PostgreSQL and Firestore
- Updates unread count if deleted notification was unread

### **4. Unread Count Badge**
- Real-time unread count displayed in header
- Red badge shows number of unread notifications
- Updates automatically when:
  - New notification arrives (via EventSource)
  - Notification marked as read
  - Notification deleted

### **5. Real-time Updates**
- New notifications appear instantly via Server-Sent Events (SSE)
- No page refresh needed
- Unread count increments automatically

### **6. Auto Mark as Read on View**
- Clicking "View Details" automatically marks notification as read
- Seamless user experience

---

## **Backend API Endpoints**

### **1. Get Notifications for User**
```
GET /api/notifications/:userId
```
Returns all notifications for a user (filtered by UUID or short ID)

### **2. Mark Single as Read**
```
PATCH /api/notifications/:notificationId/read
```
- Updates PostgreSQL `is_read = true`
- Updates matching Firestore document
- Returns updated notification

### **3. Mark All as Read**
```
PATCH /api/notifications/:userId/read-all
```
- Updates all unread notifications for user in PostgreSQL
- Batch updates Firestore documents
- Returns count of updated notifications

### **4. Delete Notification**
```
DELETE /api/notifications/:notificationId
```
- Deletes from PostgreSQL
- Deletes from Firestore
- Returns deleted notification data

### **5. Get Unread Count**
```
GET /api/notifications/:userId/unread-count
```
Returns: `{ success: true, count: 5 }`

### **6. Create Notification**
```
POST /api/notifications
Body: {
  userId: "uuid",
  type: "order",
  title: "Order Placed",
  message: "Your order ORD-123 was placed",
  linkUrl: "/orders/order-id"
}
```

---

## **Frontend Components**

### **Notifications.jsx**

**New Functions:**
- `fetchUnreadCount()` - Gets unread count on mount
- `markAsRead(notificationId)` - Marks single notification as read
- `markAllAsRead()` - Marks all user's notifications as read
- `deleteNotification(notificationId)` - Deletes a notification

**State:**
- `notifications` - Array of notification objects
- `unreadCount` - Number of unread notifications
- `loading` - Loading state
- `error` - Error message

**Visual Indicators:**
- Unread notifications: Yellow background, bold
- Read notifications: Slightly transparent
- Unread badge: Red circle with count
- Status badge: "● Unread" (yellow) or "✓ Read" (green)

---

## **How It Works**

### **Flow 1: Customer Places Order**
```
1. Customer clicks "Checkout"
   ↓
2. Backend creates order in PostgreSQL
   ↓
3. Backend creates notification in PostgreSQL
   ↓
4. Backend executes NOTIFY notifications_channel
   ↓
5. Backend syncs notification to Firestore
   ↓
6. EventSource delivers notification to customer's browser
   ↓
7. UI displays new notification with unread badge
   ↓
8. Unread count increments automatically
```

### **Flow 2: User Marks as Read**
```
1. User clicks "Mark as Read" button
   ↓
2. Frontend calls PATCH /api/notifications/:id/read
   ↓
3. Backend updates PostgreSQL: SET is_read = true
   ↓
4. Backend updates Firestore: { isRead: true }
   ↓
5. Frontend updates local state
   ↓
6. UI shows visual feedback (opacity change)
   ↓
7. Unread count decrements
```

### **Flow 3: User Deletes Notification**
```
1. User clicks "Delete" button
   ↓
2. Confirmation prompt
   ↓
3. Frontend calls DELETE /api/notifications/:id
   ↓
4. Backend deletes from PostgreSQL
   ↓
5. Backend deletes from Firestore
   ↓
6. Frontend removes from local state
   ↓
7. Notification disappears from UI
   ↓
8. Unread count updates if needed
```

---

## **Database Sync**

### **PostgreSQL (Primary)**
```sql
UPDATE notifications 
SET is_read = true 
WHERE notification_id = 'uuid';
```

### **Firestore (Cache)**
```javascript
await db.collection('notifications')
  .where('notificationId', '==', 'uuid')
  .limit(1)
  .get()
  .then(snapshot => {
    snapshot.docs[0].ref.update({ isRead: true })
  })
```

**Key Point:** PostgreSQL is updated first, then Firestore syncs. If Firestore sync fails, PostgreSQL still has the correct data.

---

## **Terminal Logging**

### **Mark as Read:**
```
✅ Notification marked as read: uuid-123
🔥 Firestore notification updated to read
```

### **Mark All as Read:**
```
✅ Marked 5 notifications as read for user uuid-456
🔥 Updated 5 Firestore notifications to read
```

### **Delete:**
```
🗑️  Notification deleted: uuid-789
🔥 Firestore notification deleted
```

---

## **Testing Instructions**

### **1. Test Mark as Read**
1. Login as customer
2. Place an order (notification created)
3. Go to Notifications tab
4. See unread notification with yellow background
5. Click "Mark as Read"
6. Notification becomes transparent
7. Unread count decreases
8. Check terminal for confirmation logs

### **2. Test Mark All as Read**
1. Create multiple orders (multiple notifications)
2. Go to Notifications tab
3. See unread badge with count (e.g., "3")
4. Click "Mark All as Read"
5. All notifications marked as read
6. Unread badge disappears
7. Check terminal for batch update logs

### **3. Test Delete**
1. Go to Notifications tab
2. Click "Delete" on any notification
3. Confirm deletion
4. Notification removed from list
5. Unread count updates
6. Check terminal for delete logs

### **4. Test Real-time Updates**
1. Open app in two browser windows
2. Login as same user in both
3. Go to Notifications in Window 1
4. Place order in Window 2
5. Window 1 instantly shows new notification
6. Unread count updates automatically

### **5. Test Auto Mark on View**
1. Have unread notification with link
2. Click "View Details"
3. Notification marked as read automatically
4. Navigates to order details

---

## **UI/UX Features**

### **Visual States**
- **Unread:** Yellow/orange background, bold text
- **Read:** Semi-transparent, normal weight
- **Hover:** Lift effect with shadow
- **High Priority:** Red left border
- **Normal Priority:** Purple left border
- **Low Priority:** Teal left border

### **Buttons**
- **View Details:** Blue, opens order page
- **Mark as Read:** Green, marks single notification
- **Delete:** Red text on gray, with confirmation
- **Mark All as Read:** Green, in header (only shows if unread exist)
- **Refresh:** Purple, reloads notifications

### **Responsive Design**
- Desktop: Grid layout, multiple columns
- Mobile: Single column, full-width buttons

---

## **Error Handling**

### **If Firestore Sync Fails:**
- PostgreSQL still updated (data safe)
- Warning logged to terminal
- User sees success (frontend uses PostgreSQL data)

### **If API Call Fails:**
- Error displayed to user
- Local state not changed
- Option to retry

### **If Notification Not Found:**
- 404 error returned
- Frontend shows error message
- No state changes

---

## **For Presentation**

**Demonstrate:**
1. "When customer places order, notification appears instantly" → Show real-time
2. "Unread badge shows exactly how many notifications need attention" → Point to badge
3. "Mark as read with one click" → Click button, show visual change
4. "Or mark all as read at once" → Click header button
5. "Users can delete old notifications" → Delete with confirmation
6. "Everything syncs to both databases" → Show terminal logs

**Key Points:**
- Real-time updates (no refresh needed)
- Clean, intuitive UI
- Both PostgreSQL and Firestore stay in sync
- Terminal logging for debugging/auditing
- User-friendly with visual feedback
