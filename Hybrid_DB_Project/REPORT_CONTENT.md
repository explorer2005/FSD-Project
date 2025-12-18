# DBMS Project Report Content
## Comprehensive Documentation for Methodology, Normalization, and Hybrid Design

---

## 1. CURSOR PROCEDURE LOGIC
### (For Methodology + Normalization + Relational Design Sections)

#### Purpose
Advanced PL/pgSQL stored procedure using cursors to iterate through inventory and calculate aggregated statistics. Demonstrates procedural SQL capabilities and efficient database processing.

#### Implementation

```sql
CREATE OR REPLACE FUNCTION test_cursor_proc()
RETURNS TABLE(
    total_products INTEGER,
    total_stock_value DECIMAL,
    low_stock_count INTEGER,
    out_of_stock_count INTEGER
) AS $$
DECLARE
    product_rec RECORD;
    v_total_products INTEGER := 0;
    v_total_stock_value DECIMAL(12, 2) := 0;
    v_low_stock_count INTEGER := 0;
    v_out_of_stock_count INTEGER := 0;
    v_product_value DECIMAL(12, 2);
    
    -- Declare cursor to iterate through all active products
    product_cursor CURSOR FOR
        SELECT 
            product_id,
            name,
            stock_quantity,
            min_stock_level,
            price,
            cost_price
        FROM products
        WHERE is_active = TRUE
        ORDER BY product_id;
BEGIN
    -- Open the cursor
    OPEN product_cursor;
    
    -- Loop through all products using the cursor
    LOOP
        -- Fetch next row from cursor
        FETCH product_cursor INTO product_rec;
        
        -- Exit loop when no more rows
        EXIT WHEN NOT FOUND;
        
        -- Increment product count
        v_total_products := v_total_products + 1;
        
        -- Calculate product value (use cost_price if available)
        IF product_rec.cost_price IS NOT NULL AND product_rec.cost_price > 0 THEN
            v_product_value := product_rec.cost_price * product_rec.stock_quantity;
        ELSE
            v_product_value := COALESCE(product_rec.price * 0.7, 0) * product_rec.stock_quantity;
        END IF;
        
        -- Add to total stock value
        v_total_stock_value := v_total_stock_value + v_product_value;
        
        -- Check for low stock (stock <= min_stock_level)
        IF product_rec.stock_quantity <= product_rec.min_stock_level THEN
            v_low_stock_count := v_low_stock_count + 1;
        END IF;
        
        -- Check for out of stock
        IF product_rec.stock_quantity = 0 THEN
            v_out_of_stock_count := v_out_of_stock_count + 1;
        END IF;
        
    END LOOP;
    
    -- Close the cursor
    CLOSE product_cursor;
    
    -- Insert summary into inventory_summary table
    INSERT INTO inventory_summary (
        total_products,
        total_stock_value,
        low_stock_count,
        out_of_stock_count,
        last_updated
    ) VALUES (
        v_total_products,
        v_total_stock_value,
        v_low_stock_count,
        v_out_of_stock_count,
        CURRENT_TIMESTAMP
    );
    
    -- Return the calculated values
    RETURN QUERY SELECT 
        v_total_products,
        v_total_stock_value,
        v_low_stock_count,
        v_out_of_stock_count;
    
END;
$$ LANGUAGE plpgsql;
```

#### Key Features
1. **Cursor Declaration**: Declares cursor to iterate through active products
2. **Row-by-Row Processing**: Fetches each product record sequentially
3. **Business Logic**: 
   - Calculates inventory value using cost_price or estimated cost (70% of selling price)
   - Identifies low stock items (quantity <= minimum level)
   - Counts out-of-stock products (quantity = 0)
4. **Aggregation**: Accumulates statistics across all products
5. **Persistence**: Stores summary in `inventory_summary` table
6. **Return Values**: Returns computed statistics as table result

#### Methodology Benefits
- **Procedural Control**: Complex business logic handled at database level
- **Transaction Safety**: Atomic operation ensuring data consistency
- **Performance**: Single database roundtrip vs multiple queries
- **Audit Trail**: Historical summaries stored for trend analysis

---

## 2. RELATIONAL DATABASE SCHEMA
### PostgreSQL Database Design with Normalization

#### Core Tables

##### Users Table (3NF)
```sql
CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    role VARCHAR(20) DEFAULT 'customer' 
        CHECK (role IN ('customer', 'manufacturer', 'admin', 'manager', 'staff')),
    is_active BOOLEAN DEFAULT TRUE,
    email_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP WITH TIME ZONE
);
```

**Normalization**: 
- **1NF**: Atomic values, no repeating groups
- **2NF**: No partial dependencies (single key: user_id)
- **3NF**: No transitive dependencies (all non-key attributes depend only on user_id)

##### Products Table (3NF)
```sql
CREATE TABLE IF NOT EXISTS products (
    product_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sku VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category_id UUID REFERENCES categories(category_id) ON DELETE SET NULL,
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
    cost_price DECIMAL(10, 2) CHECK (cost_price >= 0),
    stock_quantity INTEGER DEFAULT 0 CHECK (stock_quantity >= 0),
    min_stock_level INTEGER DEFAULT 10 CHECK (min_stock_level >= 0),
    max_stock_level INTEGER CHECK (max_stock_level >= min_stock_level),
    weight_kg DECIMAL(8, 3),
    dimensions_cm VARCHAR(50),
    image_url TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    is_featured BOOLEAN DEFAULT FALSE,
    rating_average DECIMAL(3, 2) DEFAULT 0.00 
        CHECK (rating_average >= 0 AND rating_average <= 5),
    rating_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(user_id) ON DELETE SET NULL
);
```

**Constraints & Integrity**:
- Foreign key to `categories` for hierarchical organization
- Foreign key to `users` (manufacturer who created product)
- CHECK constraints for data validation (price >= 0, rating 0-5)
- Unique constraint on SKU for inventory tracking

##### Orders Table (3NF)
```sql
CREATE TABLE IF NOT EXISTS orders (
    order_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id) ON DELETE RESTRICT,
    order_number VARCHAR(50) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' 
        CHECK (status IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
    subtotal DECIMAL(10, 2) NOT NULL CHECK (subtotal >= 0),
    tax_amount DECIMAL(10, 2) DEFAULT 0 CHECK (tax_amount >= 0),
    shipping_cost DECIMAL(10, 2) DEFAULT 0 CHECK (shipping_cost >= 0),
    discount_amount DECIMAL(10, 2) DEFAULT 0 CHECK (discount_amount >= 0),
    total_amount DECIMAL(10, 2) NOT NULL CHECK (total_amount >= 0),
    payment_method VARCHAR(50),
    payment_status VARCHAR(20) DEFAULT 'pending' 
        CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
    shipping_address TEXT NOT NULL,
    billing_address TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    shipped_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE
);
```

**Business Logic**:
- Separate fields for subtotal, tax, shipping, discount (audit trail)
- Status tracking through order lifecycle
- Payment method tracking (card, UPI, netbanking, COD, wallet)
- Timestamp tracking for shipped/delivered events

##### Order Items Table (3NF with Composite Key)
```sql
CREATE TABLE IF NOT EXISTS order_items (
    order_item_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(product_id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0),
    discount_percent DECIMAL(5, 2) DEFAULT 0 
        CHECK (discount_percent >= 0 AND discount_percent <= 100),
    line_total DECIMAL(10, 2) NOT NULL CHECK (line_total >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

**Normalization Benefits**:
- Eliminates redundancy (product details not duplicated)
- Captures historical price (unit_price stored at purchase time)
- Supports many-to-many relationship between orders and products

##### User Preferences Table (3NF)
```sql
CREATE TABLE IF NOT EXISTS user_preferences (
    preference_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    
    -- Contact information
    notification_email VARCHAR(255),
    notification_phone VARCHAR(20),
    
    -- Channel preferences
    email_enabled BOOLEAN DEFAULT FALSE,
    sms_enabled BOOLEAN DEFAULT FALSE,
    push_enabled BOOLEAN DEFAULT TRUE,
    
    -- Notification type preferences
    order_notifications BOOLEAN DEFAULT TRUE,
    low_stock_alerts BOOLEAN DEFAULT TRUE,
    system_alerts BOOLEAN DEFAULT TRUE,
    marketing_emails BOOLEAN DEFAULT FALSE,
    
    -- Email settings
    daily_digest BOOLEAN DEFAULT FALSE,
    weekly_summary BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

**Design Rationale**:
- Separates user authentication (users table) from preferences
- One-to-one relationship with users
- Allows notification email different from login email
- Granular control over notification channels and types

#### Inventory Transactions (Audit Trail)
```sql
CREATE TABLE IF NOT EXISTS inventory_transactions (
    transaction_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id UUID REFERENCES products(product_id) ON DELETE RESTRICT,
    transaction_type VARCHAR(20) NOT NULL 
        CHECK (transaction_type IN ('purchase', 'sale', 'adjustment', 'return', 'damage', 'expired')),
    quantity_change INTEGER NOT NULL,
    previous_quantity INTEGER NOT NULL,
    new_quantity INTEGER NOT NULL,
    unit_cost DECIMAL(10, 2),
    reference_id UUID,
    reference_type VARCHAR(50),
    notes TEXT,
    created_by UUID REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

**Audit Capabilities**:
- Complete history of inventory movements
- Links to originating transactions (orders, adjustments)
- Tracks who made changes (created_by)
- Immutable log (no updates, only inserts)

#### Notifications Table
```sql
CREATE TABLE IF NOT EXISTS notifications (
    notification_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(user_id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    link_url TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP WITH TIME ZONE
);
```

**Notification Types**:
- `order` - Order confirmations sent to customers
- `low_stock_alert` - Sent to manufacturers when product stock low
- `system_alerts` - System-wide announcements
- Uses JSONB for flexible metadata storage

#### Database Indexes (Performance Optimization)
```sql
-- Users indexes
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- Products indexes
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_stock ON products(stock_quantity);
CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);

-- Orders indexes
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);

-- Notifications indexes
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(is_read);
```

#### Database Triggers

##### Automatic Timestamp Updates
```sql
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_products_updated_at 
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

##### Automatic Rating Calculation
```sql
CREATE OR REPLACE FUNCTION update_product_rating()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE products
    SET 
        rating_average = (
            SELECT COALESCE(AVG(rating), 0)
            FROM product_reviews
            WHERE product_id = NEW.product_id AND is_approved = TRUE
        ),
        rating_count = (
            SELECT COUNT(*)
            FROM product_reviews
            WHERE product_id = NEW.product_id AND is_approved = TRUE
        )
    WHERE product_id = NEW.product_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_rating_on_review_insert
AFTER INSERT OR UPDATE OR DELETE ON product_reviews
FOR EACH ROW EXECUTE FUNCTION update_product_rating();
```

##### Default User Preferences Creation
```sql
CREATE OR REPLACE FUNCTION create_default_user_preferences()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO user_preferences (user_id, notification_email)
    VALUES (NEW.user_id, NEW.email)
    ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_create_default_preferences
AFTER INSERT ON users
FOR EACH ROW
EXECUTE FUNCTION create_default_user_preferences();
```

---

## 3. FIRESTORE DOCUMENT STRUCTURE
### (For NoSQL Report + Hybrid Model Discussion)

#### Overview
Firebase Firestore serves as the NoSQL component in our hybrid architecture, providing real-time capabilities and horizontal scalability for caching and real-time features.

#### Collections & Document Structure

##### Users Collection
```javascript
// Collection: users
// Document ID: {user_id from PostgreSQL}
{
  userId: "550e8400-e29b-41d4-a716-446655440000",
  username: "john_doe",
  email: "john@example.com",
  fullName: "John Doe",
  phone: "+1234567890",
  role: "customer",
  isActive: true,
  createdAt: Timestamp
}
```

**Sync Strategy**: 
- Written to Firestore during user registration (backend/index.js line 222-233)
- Used for real-time user presence and profile caching
- Falls back to PostgreSQL as source of truth

##### Products Cache Collection
```javascript
// Collection: products_cache
// Document ID: {product_id from PostgreSQL}
{
  productId: "660e8400-e29b-41d4-a716-446655440001",
  sku: "PROD-001",
  name: "Wireless Mouse",
  description: "Ergonomic wireless mouse with 2.4GHz connection",
  categoryId: "770e8400-e29b-41d4-a716-446655440002",
  price: 29.99,
  stockQuantity: 150,
  minStockLevel: 20,
  imageUrl: "https://example.com/images/mouse.jpg",
  isActive: true,
  isFeatured: true,
  ratingAverage: 4.5,
  ratingCount: 128,
  createdBy: "550e8400-e29b-41d4-a716-446655440000",
  createdAt: Timestamp,
  updatedAt: Timestamp
}
```

**Usage Pattern**:
- Read from Firestore for fast product listing (API: `/api/firestore/products`)
- PostgreSQL remains authoritative for stock updates
- Cache invalidation on product updates

##### Notifications Collection
```javascript
// Collection: notifications
// Document ID: Auto-generated by Firestore
{
  notificationId: "880e8400-e29b-41d4-a716-446655440003", // From PostgreSQL
  userId: "550e8400-e29b-41d4-a716-446655440000",
  type: "order" | "low_stock_alert" | "system_alert",
  title: "Order Placed",
  message: "Your order ORD-20241209-001 has been placed successfully!",
  isRead: false,
  linkUrl: "/orders/880e8400-e29b-41d4-a716-446655440003",
  metadata: {
    orderId: "880e8400-e29b-41d4-a716-446655440003",
    orderNumber: "ORD-20241209-001",
    totalAmount: 149.99
  },
  createdAt: Timestamp
}
```

**Real-Time Features**:
- Queried by userId with ordering: `where('userId', '==', userId).orderBy('createdAt', 'desc')`
- Real-time updates via Firestore listeners (frontend can subscribe)
- Synced from PostgreSQL after notification creation

##### Notification Sync Implementation
```javascript
// backend/index.js - Syncing notification to Firestore
if (firebaseInitialized) {
  const db = admin.firestore()
  await db.collection('notifications').add({
    notificationId: notif.notification_id,
    userId: prod.created_by,
    type: 'low_stock_alert',
    title: notif.title,
    message: notif.message,
    isRead: false,
    linkUrl: notif.link_url,
    metadata: notif.metadata,
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  })
}
```

#### Firestore API Endpoints

##### Get Products from Cache
```javascript
// GET /api/firestore/products
app.get('/api/firestore/products', async (req, res) => {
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
});
```

##### Get User Notifications
```javascript
// GET /api/firestore/notifications/:userId
app.get('/api/firestore/notifications/:userId', async (req, res) => {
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
});
```

#### Hybrid Data Flow

**Write Path** (PostgreSQL → Firestore):
1. Write to PostgreSQL (source of truth)
2. On success, async sync to Firestore
3. If Firestore fails, log warning but continue

**Read Path** (Firestore ↔ PostgreSQL):
1. Try reading from Firestore cache (fast)
2. If unavailable, fallback to PostgreSQL
3. Frontend receives same data structure regardless

**Update Notifications** (Dual Write):
```javascript
// Update notification as read in both databases
// PostgreSQL
await pool.query(
  'UPDATE notifications SET is_read = true WHERE notification_id = $1',
  [notificationId]
)

// Firestore
if (firebaseInitialized) {
  const db = admin.firestore()
  const snapshot = await db.collection('notifications')
    .where('notificationId', '==', notificationId)
    .get()
  snapshot.docs.forEach(async doc => {
    await doc.ref.update({ isRead: true })
  })
}
```

#### Advantages of Hybrid Approach

**PostgreSQL Strengths**:
- ACID transactions for orders and inventory
- Complex joins and aggregations
- Referential integrity with foreign keys
- Mature tooling and backup strategies

**Firestore Strengths**:
- Real-time synchronization
- Horizontal scalability for reads
- Offline support (client-side caching)
- Simple document-based queries

**Trade-offs Managed**:
- Eventual consistency (Firestore may lag slightly)
- Dual-write complexity (handled with error logging)
- Data synchronization overhead (async to avoid blocking)

---

## 4. FRONTEND COMPONENT SUMMARY
### (GUI + Methodology + Conclusion)

#### Technology Stack
- **Framework**: React 18 with Vite
- **Styling**: CSS3 with custom properties
- **HTTP Client**: Axios for API calls
- **Real-time**: Server-Sent Events (SSE) for notifications
- **State Management**: React hooks (useState, useEffect)

#### Core Components Architecture

##### 1. Dashboard Component
```jsx
// Purpose: System overview with inventory statistics
// File: frontend/src/components/Dashboard.jsx

Key Features:
- Real-time inventory statistics display
- Calls cursor procedure via API: GET /api/inventory/summary
- Visual cards for:
  • Total Products (📦)
  • Inventory Value (💰) - formatted currency
  • Low Stock Items (⚠️) - warning state
  • Out of Stock (🚫) - danger state
- Refresh button for on-demand updates

Data Flow:
1. useEffect → fetchStats() on mount
2. Parallel API calls: /api/products + /api/inventory/summary
3. State update → Re-render with new stats
4. Display with formatting (currency, numbers)
```

##### 2. Products Component
```jsx
// Purpose: Product catalog display with cart integration
// File: frontend/src/components/Products.jsx

Key Features:
- Grid layout for product cards
- Stock status indicators (In Stock/Low Stock/Out of Stock)
- Dynamic CSS classes based on stock level
- Add to cart functionality (quantity selector)
- Rating display with star icon (⭐)
- Price formatting ($29.99)
- Role-based UI (customer vs manufacturer)

Stock Status Logic:
getStockStatus(stock, minStock) {
  if (stock === 0) return { label: 'Out of Stock', class: 'out-of-stock' }
  if (stock <= minStock) return { label: 'Low Stock', class: 'low-stock' }
  return { label: 'In Stock', class: 'in-stock' }
}

Cart Integration:
- Reads quantity from input field
- Calls parent's addToCart(product, qty) function
- Updates cart state in App.jsx
```

##### 3. Notifications Component
```jsx
// Purpose: Real-time notification center with SSE
// File: frontend/src/components/Notifications.jsx

Key Features:
- Real-time updates via Server-Sent Events (SSE)
- Unread count badge
- Mark as read functionality (single/all)
- Delete notifications
- Notification types with icons:
  • order - Order confirmations
  • low_stock_alert - Manufacturer alerts
  • system_alert - System announcements
- Click to open linked pages

Real-Time Implementation:
useEffect(() => {
  const es = new EventSource(
    `http://localhost:4000/events?userId=${userId}`
  );
  
  es.onmessage = (e) => {
    const data = JSON.parse(e.data);
    setNotifications(prev => [data, ...prev]);
    setUnreadCount(prev => prev + 1);
  };
  
  return () => es.close();
}, [userId]);

API Calls:
- GET /api/notifications/:userId - Fetch all notifications
- GET /api/notifications/:userId/unread-count - Badge count
- PATCH /api/notifications/:notificationId/read - Mark single as read
- PATCH /api/notifications/:userId/read-all - Mark all as read
- DELETE /api/notifications/:notificationId - Remove notification
```

##### 4. Inventory Component
```jsx
// Purpose: Detailed inventory summary from cursor procedure
// File: frontend/src/components/Inventory.jsx

Key Features:
- Displays results from cursor procedure
- Current inventory status cards
- Latest summary record from database
- Visual formatting with icons and colors
- Currency formatting for stock value
- Info box explaining cursor procedure usage

Data Display:
- Total Products (📦)
- Total Stock Value (💰) - formatted as currency
- Low Stock Items (⚠️) - warning styling
- Out of Stock (🚫) - danger styling

Technical Note:
"📊 This summary is generated using a PL/pgSQL cursor-based 
stored procedure that iterates through all products."
```

##### 5. Notification Settings Component
```jsx
// Purpose: User preference management for email/SMS notifications
// File: frontend/src/components/NotificationSettings.jsx

Key Features:
- Email address configuration
- Phone number input (for SMS)
- Channel toggles (Email/SMS/Push)
- Notification type preferences:
  • Order Notifications
  • Low Stock Alerts
  • System Alerts
  • Marketing Emails
- Test notification button
- Save preferences to database

Form Fields:
- notification_email (VARCHAR 255)
- notification_phone (VARCHAR 20)
- email_enabled (BOOLEAN)
- sms_enabled (BOOLEAN)
- order_notifications (BOOLEAN)
- low_stock_alerts (BOOLEAN)
- system_alerts (BOOLEAN)
- marketing_emails (BOOLEAN)

API Integration:
- GET /api/user-preferences/:userId - Load preferences
- POST /api/user-preferences - Save preferences
- POST /api/notifications/test - Send test notification

Test Feature:
Sends test notification to verify email configuration:
{
  userId: user.user_id,
  title: "Test Notification",
  message: "This is a test notification from Inventory Management System",
  type: "system_alert"
}
```

##### 6. Enhanced Shopping Cart (App.jsx)
```jsx
// Purpose: Complete checkout experience with tax, shipping, discounts
// File: frontend/src/App.jsx

Key Features:
- Order Summary with live calculations:
  • Subtotal (sum of line items)
  • Tax (8% of subtotal)
  • Shipping ($10, free if subtotal >= $100)
  • Discount (applied via coupon codes)
  • Total Amount
- Checkout Form:
  • Shipping Address (textarea)
  • Payment Method (dropdown: Card, UPI, Netbanking, COD, Wallet)
  • Coupon Code input
- Coupon System:
  • SAVE10 - 10% off subtotal
  • SAVE20 - 20% off subtotal
  • FREESHIP - Free shipping
- Form validation (shipping address required)
- Success feedback and form clearing

Calculation Logic:
const subtotal = cart.reduce((sum, item) => 
  sum + (item.price * item.quantity), 0
);
const tax = subtotal * 0.08;
const shipping = subtotal >= 100 ? 0 : 10;

let discount = 0;
if (couponCode === 'SAVE10') discount = subtotal * 0.1;
else if (couponCode === 'SAVE20') discount = subtotal * 0.2;
else if (couponCode === 'FREESHIP') discount = shipping;

const total = subtotal + tax + shipping - discount;

Checkout API:
POST /api/orders
{
  user_id: userId,
  items: [{ product_id, quantity }],
  subtotal, tax_amount, shipping_cost, discount_amount, total_amount,
  shipping_address, payment_method, coupon_code
}
```

##### 7. Header Component
```jsx
// Purpose: Navigation and user session management
// File: frontend/src/components/Header.jsx

Key Features:
- Navigation menu with role-based items
- Cart badge with item count
- Notification bell with unread count
- User dropdown menu
- Logout functionality
- Responsive design

Navigation Items:
- Dashboard (🏠)
- Products (📦)
- Inventory (📊) - admin/manager only
- Manufacturer (🏭) - manufacturer role only
- Notifications (🔔) with badge
- Settings (⚙️)
- Cart (🛒) with count - customer only
```

##### 8. Login & Registration Components
```jsx
// Purpose: Authentication and user onboarding
// Files: Login.jsx, Register.jsx

Login Features:
- Username/password authentication
- Role selection (Customer/Manufacturer/Admin)
- Session management with localStorage
- Error handling and validation

Register Features:
- Multi-step form (username, email, password, full name, phone)
- Role selection
- Password confirmation
- Email validation
- Automatic default preferences creation (trigger)

API Endpoints:
- POST /api/auth/login - Authenticate user
- POST /api/auth/register - Create new account
```

#### Component Communication

##### Parent-Child Props Flow
```javascript
// App.jsx (Parent) → Products (Child)
<Products 
  addToCart={addToCart}           // Function prop
  role={user?.role}               // Data prop
  refreshSignal={refreshSignal}   // Trigger prop
/>

// App.jsx (Parent) → Notifications (Child)
<Notifications 
  userId={user?.user_id}          // User context
  username={user?.username}       // Display name
  onOpenLink={(url) => navigate(url)} // Callback
/>
```

##### State Management Pattern
```javascript
// App.jsx - Centralized state
const [user, setUser] = useState(null);           // Current user
const [cart, setCart] = useState([]);             // Shopping cart
const [notifications, setNotifications] = useState([]);
const [shippingAddress, setShippingAddress] = useState('');
const [paymentMethod, setPaymentMethod] = useState('card');
const [couponCode, setCouponCode] = useState('');

// Child components receive and call setState functions
```

#### Styling Architecture

##### CSS Custom Properties (Variables)
```css
:root {
  --primary-color: #4a90e2;
  --success-color: #4caf50;
  --warning-color: #ff9800;
  --danger-color: #f44336;
  --background-color: #f5f5f5;
  --card-background: #ffffff;
  --text-primary: #333333;
  --text-secondary: #666666;
  --border-radius: 8px;
  --box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}
```

##### Component-Specific CSS
```css
/* Dashboard.css - Grid layout */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 20px;
  margin: 20px 0;
}

.stat-card {
  background: var(--card-background);
  border-radius: var(--border-radius);
  padding: 20px;
  box-shadow: var(--box-shadow);
  transition: transform 0.2s;
}

.stat-card:hover {
  transform: translateY(-5px);
}

/* Products.css - Product grid */
.products-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 24px;
}

/* Cart.css - Order summary */
.cart-summary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  padding: 20px;
  border-radius: 12px;
}

.summary-row {
  display: flex;
  justify-content: space-between;
  margin: 10px 0;
  font-size: 16px;
}

.total-row {
  font-size: 24px;
  font-weight: bold;
  border-top: 2px solid rgba(255, 255, 255, 0.3);
  padding-top: 15px;
}
```

#### User Experience Flow

##### Customer Journey
1. **Login/Register** → Authenticate as customer
2. **Products** → Browse catalog, view stock status
3. **Add to Cart** → Select quantity, add items
4. **View Cart** → See order summary with calculations
5. **Checkout** → Enter address, select payment, apply coupon
6. **Place Order** → Submit order, receive confirmation
7. **Notifications** → Receive order confirmation email + in-app notification
8. **Settings** → Configure email preferences

##### Manufacturer Journey
1. **Login/Register** → Authenticate as manufacturer
2. **Manufacturer Page** → Create new products
3. **Products** → View all products (including own)
4. **Inventory** → Monitor stock levels
5. **Notifications** → Receive low stock alerts when inventory drops
6. **Settings** → Enable low_stock_alerts email notifications

##### Admin Journey
1. **Login** → Authenticate as admin
2. **Dashboard** → Overview of system statistics
3. **Inventory** → View cursor procedure results
4. **Products** → Manage all products
5. **System Monitoring** → Health checks, logs

#### Real-Time Features Implementation

##### Server-Sent Events (SSE)
```javascript
// Backend: Event stream endpoint
app.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  
  const userId = req.query.userId;
  
  // PostgreSQL LISTEN for notifications
  const client = await pool.connect();
  await client.query('LISTEN notifications_channel');
  
  client.on('notification', (msg) => {
    const data = JSON.parse(msg.payload);
    if (data.userId === userId) {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  });
});

// Frontend: EventSource connection
const es = new EventSource(`http://localhost:4000/events?userId=${userId}`);
es.onmessage = (event) => {
  const notification = JSON.parse(event.data);
  // Update UI immediately
  addNotification(notification);
};
```

##### PostgreSQL NOTIFY for Real-Time
```javascript
// Backend: After creating notification in database
const payload = JSON.stringify({ 
  id: notif.notification_id, 
  userId: user_id,
  type: 'order',
  title: 'Order Placed',
  message: `Order ${orderNumber} confirmed`,
  createdAt: { _seconds: Math.floor(Date.now() / 1000) }
});

const escapedPayload = payload.replace(/'/g, "''");
await pool.query(`NOTIFY notifications_channel, '${escapedPayload}'`);
```

#### Responsive Design Patterns

##### Mobile-First Approach
```css
/* Mobile base styles */
.products-grid {
  grid-template-columns: 1fr; /* Single column on mobile */
}

/* Tablet breakpoint */
@media (min-width: 768px) {
  .products-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

/* Desktop breakpoint */
@media (min-width: 1024px) {
  .products-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
```

##### Touch-Friendly UI
```css
/* Larger tap targets for mobile */
.add-cart-btn {
  min-height: 44px;  /* Apple's recommended touch target */
  padding: 12px 24px;
  font-size: 16px;
}

/* Hover effects only on non-touch devices */
@media (hover: hover) {
  .product-card:hover {
    transform: scale(1.02);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.15);
  }
}
```

#### Error Handling & User Feedback

##### Loading States
```jsx
if (loading) {
  return <div className="loading">Loading products...</div>
}
```

##### Error Display
```jsx
if (error) {
  return (
    <div className="error">
      <p>{error}</p>
      <button onClick={fetchProducts}>Retry</button>
    </div>
  )
}
```

##### Success Feedback
```javascript
const checkout = async () => {
  try {
    await axios.post('/api/orders', orderData);
    alert('✅ Order placed successfully!');
    setCart([]); // Clear cart
    setShippingAddress(''); // Reset form
  } catch (err) {
    alert('❌ Failed to place order: ' + err.message);
  }
}
```

#### Performance Optimizations

##### Debounced Search (Not implemented yet, but recommended)
```javascript
const [searchQuery, setSearchQuery] = useState('');

const debouncedSearch = useMemo(
  () => debounce((query) => {
    // API call to search products
  }, 300),
  []
);

useEffect(() => {
  debouncedSearch(searchQuery);
}, [searchQuery]);
```

##### Memoization for Expensive Calculations
```javascript
const cartTotal = useMemo(() => {
  return cart.reduce((sum, item) => 
    sum + (item.price * item.quantity), 0
  );
}, [cart]);
```

##### Lazy Loading Components (Future Enhancement)
```javascript
const Inventory = lazy(() => import('./components/Inventory'));

<Suspense fallback={<div>Loading...</div>}>
  <Inventory />
</Suspense>
```

---

## 5. EMAIL NOTIFICATION SYSTEM
### Complete Multi-Channel Notification Architecture

#### Email Configuration (Nodemailer + Gmail SMTP)

##### Environment Variables (.env)
```env
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=managerinventory1315@gmail.com
EMAIL_PASSWORD=hdyflwbozxxhikil   # Gmail App Password
```

##### Nodemailer Setup
```javascript
// backend/index.js
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: false,  // true for 465, false for other ports
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD
  }
});

// Initialize and verify connection
transporter.verify((error, success) => {
  if (error) {
    console.error('❌ Email service error:', error);
  } else {
    console.log('✅ Email service initialized');
  }
});
```

#### Multi-Channel Notification Function

```javascript
async function sendMultiChannelNotification(preferences, notification) {
  const results = { email: null, sms: null };
  
  // Send Email if enabled
  if (preferences.emailEnabled && preferences.email) {
    try {
      const emailInfo = await transporter.sendMail({
        from: `"Inventory Management" <${process.env.EMAIL_USER}>`,
        to: preferences.email,
        subject: notification.title,
        text: notification.message,
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px;">
            <h2>${notification.title}</h2>
            <p>${notification.message.replace(/\n/g, '<br>')}</p>
            ${notification.linkUrl ? 
              `<a href="${notification.linkUrl}" 
                 style="background: #4a90e2; color: white; 
                        padding: 10px 20px; text-decoration: none; 
                        border-radius: 5px; display: inline-block;">
                View Details
               </a>` 
              : ''}
          </div>
        `
      });
      
      results.email = {
        success: true,
        messageId: emailInfo.messageId
      };
      console.log('✅ Email sent:', emailInfo.messageId);
    } catch (error) {
      results.email = {
        success: false,
        error: error.message
      };
      console.error('❌ Email failed:', error.message);
    }
  }
  
  // Send SMS if enabled (Twilio integration - requires setup)
  if (preferences.smsEnabled && preferences.phone) {
    // SMS logic here
    console.log('📱 SMS sending (requires Twilio configuration)');
  }
  
  return results;
}
```

#### Notification Triggers

##### 1. Order Confirmation Email
```javascript
// Triggered after successful order creation
// backend/index.js - Lines 1160-1210

// Get user preferences
const prefsResult = await pool.query(
  'SELECT * FROM user_preferences WHERE user_id = $1',
  [user_id]
);

if (prefsResult.rows.length > 0) {
  const prefs = prefsResult.rows[0];
  
  if (prefs.email_enabled && prefs.order_notifications !== false) {
    await sendMultiChannelNotification({
      email: prefs.notification_email,
      phone: prefs.notification_phone,
      emailEnabled: prefs.email_enabled,
      smsEnabled: prefs.sms_enabled && prefs.order_notifications !== false
    }, {
      title: 'Order Placed',
      message: `Your order ${orderNumber} has been placed successfully!
      
Total Amount: $${totalAmount.toFixed(2)}
Items: ${items.length}
Payment Method: ${paymentMethod}

Thank you for your order!`,
      type: 'order',
      linkUrl: `/orders/${orderId}`,
      metadata: { 
        orderId, 
        orderNumber, 
        totalAmount,
        itemCount: items.length 
      }
    });
  }
}
```

**Email Content**:
- Subject: "Order Placed"
- Body: Order number, total amount, item count, payment method
- HTML formatted with styling
- Link to order details page

##### 2. Low Stock Alert Email (Manufacturer)
```javascript
// Triggered during order processing when stock drops below minimum
// backend/index.js - Lines 1045-1095

// Check if stock is low after order update
const minStockLevel = product.min_stock_level || 10;
if (newQuantity <= minStockLevel && product.created_by) {
  
  // Create notification in database
  const lowStockNotif = await pool.query(
    `INSERT INTO notifications(user_id, type, title, message, is_read, link_url, metadata)
     VALUES($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      product.created_by,
      'low_stock_alert',
      '⚠️ Low Stock Alert',
      `Product "${product.name}" is running low! 
Only ${newQuantity} units remaining. 
Minimum stock level: ${minStockLevel}`,
      false,
      `/products/${productId}`,
      { productId, currentStock: newQuantity, minStockLevel, productName: product.name }
    ]
  );
  
  // Get manufacturer preferences
  const manufacturerPrefs = await pool.query(
    'SELECT * FROM user_preferences WHERE user_id = $1',
    [product.created_by]
  );
  
  if (manufacturerPrefs.rows.length > 0) {
    const prefs = manufacturerPrefs.rows[0];
    
    if (prefs.email_enabled && prefs.low_stock_alerts !== false) {
      await sendMultiChannelNotification({
        email: prefs.notification_email,
        phone: prefs.notification_phone,
        emailEnabled: prefs.email_enabled,
        smsEnabled: prefs.sms_enabled && prefs.low_stock_alerts !== false
      }, {
        title: '⚠️ Low Stock Alert',
        message: `Your product "${product.name}" is running low!

Current Stock: ${newQuantity} units
Minimum Stock Level: ${minStockLevel} units

Please restock soon to avoid stockouts.`,
        type: 'low_stock_alert',
        linkUrl: `/products/${productId}`,
        metadata: { productId, currentStock: newQuantity, minStockLevel }
      });
    }
  }
}
```

**Email Content**:
- Subject: "⚠️ Low Stock Alert"
- Body: Product name, current stock, minimum level, restock reminder
- Sent only to manufacturer who created the product
- Respects `low_stock_alerts` preference setting

##### 3. Test Notification
```javascript
// API endpoint for testing email configuration
// POST /api/notifications/test

app.post('/api/notifications/test', async (req, res) => {
  const { userId, title, message, type } = req.body;
  
  // Get user preferences
  const prefsResult = await pool.query(
    'SELECT * FROM user_preferences WHERE user_id = $1',
    [userId]
  );
  
  if (prefsResult.rows.length === 0) {
    return res.status(404).json({ 
      success: false, 
      error: 'User preferences not found' 
    });
  }
  
  const prefs = prefsResult.rows[0];
  
  if (!prefs.email_enabled) {
    return res.status(400).json({ 
      success: false, 
      error: 'Email notifications are disabled' 
    });
  }
  
  // Send test notification
  const results = await sendMultiChannelNotification({
    email: prefs.notification_email,
    phone: prefs.notification_phone,
    emailEnabled: prefs.email_enabled,
    smsEnabled: false  // Don't send SMS for test
  }, {
    title: title || 'Test Notification',
    message: message || 'This is a test notification from Inventory Management System',
    type: type || 'system_alert',
    linkUrl: null,
    metadata: { test: true }
  });
  
  res.json({ success: true, results });
});
```

**Usage**: Frontend Settings component sends test to verify email configuration

#### Notification Preferences API

##### Get User Preferences
```javascript
// GET /api/user-preferences/:userId
app.get('/api/user-preferences/:userId', async (req, res) => {
  const { userId } = req.params;
  
  const result = await pool.query(
    'SELECT * FROM user_preferences WHERE user_id = $1',
    [userId]
  );
  
  if (result.rows.length === 0) {
    return res.status(404).json({ 
      success: false, 
      error: 'Preferences not found' 
    });
  }
  
  res.json({ success: true, data: result.rows[0] });
});
```

##### Update User Preferences
```javascript
// POST /api/user-preferences
app.post('/api/user-preferences', async (req, res) => {
  const {
    userId,
    notificationEmail,
    notificationPhone,
    emailEnabled,
    smsEnabled,
    orderNotifications,
    lowStockAlerts,
    systemAlerts,
    marketingEmails
  } = req.body;
  
  const result = await pool.query(
    `INSERT INTO user_preferences (
      user_id, notification_email, notification_phone,
      email_enabled, sms_enabled,
      order_notifications, low_stock_alerts, system_alerts, marketing_emails
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT (user_id) DO UPDATE SET
      notification_email = EXCLUDED.notification_email,
      notification_phone = EXCLUDED.notification_phone,
      email_enabled = EXCLUDED.email_enabled,
      sms_enabled = EXCLUDED.sms_enabled,
      order_notifications = EXCLUDED.order_notifications,
      low_stock_alerts = EXCLUDED.low_stock_alerts,
      system_alerts = EXCLUDED.system_alerts,
      marketing_emails = EXCLUDED.marketing_emails,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *`,
    [userId, notificationEmail, notificationPhone, emailEnabled, smsEnabled,
     orderNotifications, lowStockAlerts, systemAlerts, marketingEmails]
  );
  
  res.json({ success: true, data: result.rows[0] });
});
```

#### Terminal Logging for Debugging

```javascript
// Order email logging
console.log(`🔍 Checking order email for user_id: ${user_id}`);
console.log(`🔍 Found ${prefsResult.rows.length} preferences`);
console.log(`🔍 Email enabled: ${prefs.email_enabled}`);
console.log(`📧 Sending order confirmation email to: ${prefs.notification_email}`);
console.log(`✅ Email sent: ${emailInfo.messageId}`);

// Low stock alert logging
console.log(`⚠️ LOW STOCK ALERT: ${product.name} (${newQuantity} units remaining)`);
console.log(`📧 Sending low stock alert email to manufacturer`);
```

---

## 6. METHODOLOGY SUMMARY

### Development Approach
1. **Database-First Design**: Schema with normalization (3NF)
2. **Hybrid Architecture**: PostgreSQL + Firestore integration
3. **RESTful API**: Express.js backend with proper endpoint design
4. **Component-Based UI**: React modular architecture
5. **Real-Time Features**: SSE + PostgreSQL LISTEN/NOTIFY
6. **Multi-Channel Notifications**: Email (Nodemailer) + In-app + Future SMS

### Key Technical Achievements
- ✅ Cursor-based stored procedure for inventory aggregation
- ✅ Automatic triggers for ratings, timestamps, default preferences
- ✅ Hybrid database synchronization (PostgreSQL ↔ Firestore)
- ✅ Real-time notifications via Server-Sent Events
- ✅ Multi-channel notification system (Email + In-app)
- ✅ Complete e-commerce checkout with tax/shipping/discounts
- ✅ Role-based access control (Customer/Manufacturer/Admin)
- ✅ Responsive UI with modern CSS Grid/Flexbox

### Normalization Benefits Demonstrated
- Eliminated data redundancy (orders reference products, not duplicate)
- Referential integrity (foreign keys with CASCADE/RESTRICT)
- Flexible schema (easy to add features like preferences table)
- Efficient querying (proper indexes on foreign keys)

### Hybrid Model Advantages
- **Transactional Integrity**: Critical operations in PostgreSQL (orders, inventory)
- **Real-Time Sync**: Firestore for notifications and caching
- **Scalability**: Firestore handles read-heavy workloads
- **Flexibility**: NoSQL for evolving notification metadata

---

## CONCLUSION

This project successfully demonstrates:

1. **Advanced PostgreSQL Features**:
   - Cursors for procedural data processing
   - Triggers for automatic business logic
   - Views for simplified querying
   - LISTEN/NOTIFY for real-time events

2. **Hybrid Database Architecture**:
   - PostgreSQL as source of truth for ACID transactions
   - Firestore for real-time features and caching
   - Bidirectional synchronization strategies

3. **Modern Full-Stack Development**:
   - React frontend with hooks and modern patterns
   - Express backend with proper API design
   - Real-time communication via SSE
   - Multi-channel notifications

4. **Production-Ready Features**:
   - Email notifications with HTML formatting
   - User preference management
   - E-commerce checkout with tax/shipping/discounts
   - Role-based access control
   - Responsive UI design

5. **Scalability Considerations**:
   - Indexed database queries
   - Async notification sending (non-blocking)
   - Component-based frontend (easy to extend)
   - Environment-based configuration

The system is ready for demonstration and showcases comprehensive understanding of database management systems, both relational and NoSQL, along with modern web application development practices.

---

**End of Report Content**
