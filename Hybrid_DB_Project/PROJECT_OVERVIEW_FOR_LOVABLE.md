# Hybrid Database Project - Complete Overview

## Project Summary
A full-stack e-commerce inventory management system demonstrating **hybrid database architecture** using PostgreSQL (relational) and Firebase Firestore (NoSQL). The system supports real-time notifications, inventory tracking with PL/pgSQL cursor procedures, and role-based views for customers and manufacturers.

---

## Tech Stack

### Backend
- **Node.js + Express.js** - RESTful API server
- **PostgreSQL 18+** - Primary relational database with advanced features
- **Firebase Admin SDK** - Firestore integration for caching and notifications
- **pg** library - PostgreSQL client
- **CORS & dotenv** - Middleware and configuration

### Frontend
- **React 18** - Component-based UI
- **Vite** - Fast build tool and dev server
- **Axios** - HTTP client for API calls
- **Firebase Web SDK** - Client-side Firebase integration
- **EventSource API** - Server-Sent Events (SSE) for real-time updates

### Database Architecture
- **PostgreSQL** - 9 tables with triggers, views, indexes, and stored procedures
- **Firestore** - NoSQL cache for products and notifications
- **Hybrid sync** - Backend writes to both databases for redundancy

---

## Database Schema (PostgreSQL)

### Core Tables (9 total)

1. **users**
   - UUID primary keys
   - Roles: customer, admin, manager, staff
   - Authentication fields (password_hash, email_verified)
   - Timestamps (created_at, updated_at, last_login)

2. **categories**
   - Hierarchical structure (parent_category_id self-reference)
   - Product organization

3. **products**
   - SKU, name, description, price, cost_price
   - Stock management (stock_quantity, min_stock_level, max_stock_level)
   - Rating system (rating_average, rating_count)
   - Active/featured flags
   - Foreign key to categories and users (created_by)

4. **orders**
   - Order lifecycle tracking (pending → confirmed → processing → shipped → delivered)
   - Payment tracking (payment_status: pending, paid, failed, refunded)
   - Financial calculations (subtotal, tax_amount, shipping_cost, discount_amount, total_amount)
   - Addresses (shipping_address, billing_address)

5. **order_items**
   - Line items linking orders to products
   - Quantity, unit_price, discount_percent, line_total

6. **product_reviews**
   - Rating (1-5), title, comment
   - Verified purchase flag
   - Approval system (is_approved)
   - Helpful count for review ranking

7. **inventory_transactions**
   - Audit trail for all stock movements
   - Transaction types: purchase, sale, adjustment, return, damage, expired
   - Tracks previous_quantity and new_quantity
   - References to orders or other entities

8. **inventory_summary**
   - Aggregated statistics (populated by cursor procedure)
   - total_products, total_stock_value, low_stock_count, out_of_stock_count

9. **notifications**
   - User alerts and messages
   - Type-based categorization (order_confirmed, order_shipped, low_stock_alert, etc.)
   - Links to relevant resources (linkUrl)
   - Read/unread tracking
   - JSONB metadata field
   - **Dual ID support**: user_id (UUID) and user_short_id (VARCHAR) for flexible lookups

### Advanced PostgreSQL Features

#### Indexes (25+)
- B-tree indexes on commonly queried columns
- Composite indexes for multi-column queries
- Email, username, SKU unique indexes

#### Triggers (5)
- `update_updated_at_column()` - Auto-updates timestamps on all tables
- `update_product_rating()` - Recalculates product ratings when reviews change
- Ensures data consistency automatically

#### Functions (3)
1. **update_updated_at_column()** - Timestamp trigger function
2. **update_product_rating()** - Rating aggregation function
3. **test_cursor_proc()** - PL/pgSQL cursor procedure (see below)

#### PL/pgSQL Cursor Procedure
```sql
test_cursor_proc() RETURNS TABLE(...)
```
- **Purpose**: Demonstrates cursor-based iteration over products
- **Logic**: 
  - Opens cursor on all active products
  - Iterates row-by-row calculating inventory value
  - Tracks low stock and out-of-stock counts
  - Inserts summary into inventory_summary table
  - Returns calculated statistics
- **Use case**: Inventory auditing and reporting

#### Views (3)
1. **product_catalog** - Products with category names, active only
2. **order_summary** - Orders with user info and item counts
3. **low_stock_products** - Products below min_stock_level with shortage calculation

#### LISTEN/NOTIFY
- Postgres pub/sub for real-time notification dispatch
- Backend listener forwards notifications to SSE clients

---

## Backend API Endpoints

### Health & Status
- `GET /health` - Service health check (PostgreSQL + Firebase status)
- `GET /` - API documentation endpoint

### Products
- `GET /api/products` - List all active products
- `GET /api/products/:id` - Get product by ID
- `POST /api/products` - Create new product (manufacturer)
- `POST /api/products/stock` - Update product stock (add inventory)

### Orders
- `POST /api/orders` - Create order (checkout)
- `GET /api/orders/:id` - Get order details with items

### Inventory
- `GET /api/inventory/summary` - Execute cursor procedure, return inventory stats

### Notifications (Postgres-backed)
- `GET /api/notifications/:userId` - Get user notifications (supports UUID or short string IDs)
- `POST /api/notifications` - Create notification (writes to both Postgres and Firestore)

### Notifications (Firestore, optional)
- `GET /api/firestore/notifications/:userId` - Get notifications from Firestore cache

### Real-time (SSE)
- `GET /events?userShortId=<id>` - Server-Sent Events endpoint for live notifications
  - Opens persistent connection
  - Streams notification events as they arrive
  - Backend uses Postgres LISTEN/NOTIFY to forward events

### Firestore Cache (optional)
- `GET /api/firestore/products` - Get cached products from Firestore

---

## Frontend Features

### Component Architecture

#### App.jsx (Main Container)
- Tab navigation system
- Role switcher (Customer / Manufacturer)
- Cart state management
- User ID input for notifications
- Routing between views

#### Dashboard.jsx
- Real-time statistics from PostgreSQL
- Displays: total products, inventory value, low stock alerts, out of stock count
- Auto-refresh capability
- Calls `/api/inventory/summary` endpoint

#### Products.jsx
- Product catalog grid display
- Stock status indicators:
  - 🟢 In Stock (> min_stock_level)
  - 🟡 Low Stock (<= min_stock_level but > 0)
  - 🔴 Out of Stock (0)
- Add to cart functionality
- Price and rating display
- Refresh on product creation

#### Manufacturer.jsx
- Product creation form (shown when role = 'manufacturer')
- Fields: SKU, name, description, category, price, cost price, stock quantity
- Integrates with POST `/api/products`
- Triggers product list refresh after creation

#### Inventory.jsx
- Displays cursor procedure results
- Shows inventory summary statistics
- Low stock and out-of-stock product lists

#### Notifications.jsx
- Dual data source: Postgres + Firestore
- **SSE integration**: Real-time notification streaming
- User ID input (supports both UUID and short IDs like "user1")
- Notification cards with:
  - Type badges (order, alert, system, etc.)
  - Read/unread status
  - Priority indicators (high, normal, low)
  - Action buttons (View details)
  - Links to order details
- Error handling with retry mechanism

#### OrderDetails.jsx
- Order information display
- Order items list with product names
- Order status and payment info

#### HealthStatus.jsx
- Backend connectivity indicator
- PostgreSQL connection status
- Firebase connection status
- System uptime

#### Cart View (in App.jsx)
- Cart item list with quantity controls
- Remove item functionality
- Checkout button
- Calls POST `/api/orders` endpoint

### Real-time Features

1. **Server-Sent Events (SSE)**
   - Frontend opens persistent connection to `/events` endpoint
   - Backend pushes notifications as they arrive
   - Auto-reconnection on disconnect
   - Prepends new notifications to list

2. **Postgres NOTIFY**
   - Backend creates a dedicated listener client
   - Listens on `notifications_channel`
   - Forwards payloads to SSE clients matching user ID

---

## Key Workflows

### 1. Customer Purchase Flow
1. Customer browses products (Products tab)
2. Adds items to cart with quantity
3. Reviews cart
4. Clicks Checkout
5. **Backend**:
   - Creates order record
   - Creates order_items
   - Decrements product stock_quantity
   - Creates inventory_transactions (type: 'sale')
   - Creates notification for user
   - Emits Postgres NOTIFY
6. Notification appears in real-time via SSE
7. User can click notification to view order details

### 2. Manufacturer Stock Addition Flow
1. Manufacturer switches role to "Manufacturer"
2. Creates new product OR updates existing product stock
3. **Backend**:
   - Inserts/updates product record
   - Creates inventory_transaction (type: 'adjustment' or 'purchase')
   - Product list refreshes automatically

### 3. Inventory Summary Flow
1. User navigates to Inventory tab
2. Frontend calls `/api/inventory/summary`
3. **Backend**:
   - Executes `test_cursor_proc()` stored procedure
   - Cursor iterates through all products
   - Calculates total value, low stock, out of stock counts
   - Inserts summary record
   - Returns current stats
4. Frontend displays results with visual indicators

### 4. Real-time Notification Flow
1. User opens Notifications tab
2. Frontend establishes SSE connection with user ID
3. Backend event occurs (order placed, stock alert, etc.)
4. Backend:
   - Inserts notification in Postgres
   - Optionally writes to Firestore
   - Emits Postgres NOTIFY with payload
5. Listener client receives NOTIFY
6. Dispatches to SSE clients matching user ID
7. Frontend receives SSE message
8. Prepends notification to list in real-time

---

## Data Flow Diagrams

### Write Path (Order Creation)
```
Frontend (Checkout)
    ↓ POST /api/orders
Backend API
    ↓
PostgreSQL Transaction:
  - Insert orders
  - Insert order_items
  - Update products.stock_quantity
  - Insert inventory_transactions
  - Insert notifications
    ↓
Postgres NOTIFY
    ↓
Backend Listener
    ↓
SSE Clients (matching user)
    ↓
Frontend Real-time Update
```

### Read Path (Notifications)
```
Frontend (Notifications Tab)
    ↓ EventSource.onopen
SSE Connection (/events?userShortId=user1)
    ↓
Backend adds client to sseClients map
    ↓ (initial load)
Frontend calls GET /api/notifications/user1
    ↓
Backend queries Postgres
    ↓
Returns notification list
    ↓
Frontend displays notifications

(Real-time updates via SSE stream)
```

---

## Environment Configuration

### Backend (.env)
```env
# PostgreSQL
DB_USER=hybrid_user
DB_HOST=localhost
DB_NAME=hybrid_project_db
DB_PASSWORD=<password>
DB_PORT=5432

# Server
PORT=4000

# Firebase (optional)
FIREBASE_SERVICE_ACCOUNT_PATH=../scripts/firebase-service-account.json
```

### Frontend (Vite proxy in vite.config.js)
```javascript
server: {
  proxy: {
    '/api': 'http://localhost:4000'
  }
}
```

---

## Sample Data (Seed)

### Users (4)
- admin_user (role: admin)
- john_doe (role: customer) - UUID: b2c3d4e5-f6a7-4890-b123-456789012345
- jane_smith (role: customer)
- manager1 (role: manager)

### Categories (5)
- Electronics
- Clothing
- Books
- Home & Garden
- Sports

### Products (14)
Examples:
- Wireless Bluetooth Headphones ($199.99, 45 in stock)
- Smart Watch Pro ($349.99, 28 in stock)
- USB-C Charging Cable ($19.99, 5 in stock - LOW STOCK)
- Wireless Mouse ($29.99, 0 in stock - OUT OF STOCK)
- Cotton T-Shirt ($24.99, 120 in stock)

### Orders (4)
- Order statuses: delivered, shipped, processing, pending
- Linked to customers with order items

### Notifications (5+)
- Order confirmations
- Shipment updates
- Low stock alerts
- Product reviews
- System alerts

---

## Firebase Integration Details

### Firestore Collections

1. **products_cache**
   - Cached product data from PostgreSQL
   - Fields: productId, sku, name, price, stock, rating, lastSynced, syncedFrom
   - Purpose: Fast read access, offline capability

2. **notifications**
   - Notification documents
   - Fields: userId, userShortId, type, title, message, isRead, linkUrl, priority, createdAt, metadata
   - Purpose: Real-time sync, mobile app support

### Firebase Admin SDK (Backend)
- Initialized with service account JSON
- Writes notifications to Firestore when creating them
- Optional Firestore endpoints for cached data reads

### Firebase Web SDK (Frontend)
- Config in `firebase-config.js`
- Currently not actively used (notifications via Postgres API)
- Available for future Firestore real-time listeners

---

## Security Features

1. **SQL Injection Prevention**
   - Parameterized queries ($1, $2, etc.)
   - No string concatenation in SQL

2. **Type Safety**
   - UUID casting in queries to handle type mismatches
   - Validation of required fields

3. **CORS**
   - Enabled for frontend-backend communication

4. **Credentials Management**
   - .gitignore excludes sensitive files
   - Environment variables for passwords
   - Service account JSON excluded from git

5. **Transaction Safety**
   - Order creation wrapped in BEGIN/COMMIT/ROLLBACK
   - Stock updates use FOR UPDATE locking

---

## Performance Optimizations

1. **Database Indexes**
   - 25+ indexes on frequently queried columns
   - Composite indexes for multi-column searches

2. **Connection Pooling**
   - pg.Pool for efficient database connections
   - Reuses connections across requests

3. **Cursor Procedure**
   - Efficient row-by-row processing
   - Avoids loading entire dataset into memory

4. **SSE Instead of Polling**
   - Persistent connections eliminate constant polling
   - Backend pushes updates only when needed

5. **Firestore Caching**
   - Optional product cache for fast reads
   - Reduces PostgreSQL load

---

## Error Handling

### Backend
- Try-catch blocks on all endpoints
- Detailed error messages with status codes
- Transaction rollback on failures
- PostgreSQL connection error logging

### Frontend
- Axios error handling with detailed messages
- Network error detection (CORS, connection refused)
- Server error response parsing
- Retry mechanisms on failures
- Loading states during API calls

---

## Development Setup

### Prerequisites
- Node.js 18+
- PostgreSQL 18+
- npm
- Firebase account (optional)

### Installation Steps
```bash
# 1. Clone repository
git clone <repo-url>
cd dbmsProject/Hybrid_DB_Project

# 2. Install backend dependencies
cd backend
npm install

# 3. Install frontend dependencies
cd ../frontend
npm install

# 4. Setup PostgreSQL database
# Run scripts/schema.sql
# Run scripts/seed_postgres.sql
# Run scripts/cursor_procedure.sql

# 5. (Optional) Setup Firebase
# Place service account JSON in scripts/
cd ../scripts
node seed_firestore.js firebase-service-account.json

# 6. Configure environment
# Create backend/.env with database credentials

# 7. Start backend
cd ../backend
node index.js

# 8. Start frontend (new terminal)
cd ../frontend
npm run dev

# 9. Open browser
# http://localhost:3000
```

---

## Project Structure
```
Hybrid_DB_Project/
├── backend/
│   ├── index.js              # Express server (main file)
│   ├── package.json          # Dependencies: express, pg, firebase-admin, cors, dotenv
│   └── .env                  # Environment variables (not in git)
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx           # Main app component with routing
│   │   ├── main.jsx          # React entry point
│   │   ├── index.css         # Global styles
│   │   └── components/
│   │       ├── Dashboard.jsx
│   │       ├── Products.jsx
│   │       ├── Manufacturer.jsx
│   │       ├── Inventory.jsx
│   │       ├── Notifications.jsx
│   │       ├── OrderDetails.jsx
│   │       ├── HealthStatus.jsx
│   │       └── Header.jsx
│   ├── firebase-config.js    # Firebase web config
│   ├── vite.config.js        # Vite configuration
│   ├── index.html            # HTML entry point
│   └── package.json          # Dependencies: react, vite, axios, firebase
│
├── scripts/
│   ├── schema.sql            # Database schema (9 tables, indexes, triggers)
│   ├── seed_postgres.sql     # Sample data insertion
│   ├── cursor_procedure.sql  # PL/pgSQL cursor procedure
│   ├── seed_firestore.js     # Firestore seeding script
│   ├── firebase-service-account.json  # Firebase admin credentials (not in git)
│   ├── postgres_credentials.txt       # Database password (not in git)
│   └── *.md                  # Setup documentation
│
├── README.md                 # Project documentation
├── HOW_TO_RUN.md            # Quick start guide
└── .gitignore               # Excludes credentials and node_modules
```

---

## Key Innovations

1. **Hybrid Database Pattern**
   - Leverages strengths of both SQL and NoSQL
   - PostgreSQL for transactional integrity
   - Firestore for real-time sync and caching

2. **Real-time Notifications**
   - Postgres LISTEN/NOTIFY + SSE
   - No external message queue needed
   - Low latency, efficient

3. **Cursor Procedure**
   - Educational demonstration of PL/pgSQL
   - Real-world inventory calculation logic
   - Row-by-row processing pattern

4. **Dual ID System**
   - Supports both UUID and short string IDs
   - Flexible user identification
   - Handles type mismatches gracefully

5. **Role-based UI**
   - Single app with customer/manufacturer views
   - Context-appropriate functionality
   - Dynamic component rendering

---

## Future Enhancements

### Suggested Improvements
1. **Authentication**
   - JWT tokens
   - Login/logout
   - Password hashing (bcrypt)
   - Session management

2. **Authorization**
   - Role-based access control
   - Protected routes
   - API endpoint permissions

3. **Testing**
   - Unit tests (Jest)
   - Integration tests (Supertest)
   - E2E tests (Playwright)

4. **UI/UX**
   - Material-UI or Tailwind CSS
   - Responsive design
   - Dark mode
   - Better form validation

5. **Features**
   - Product search and filtering
   - Order history
   - Review submission
   - Admin dashboard
   - Analytics charts

6. **Performance**
   - Redis caching layer
   - GraphQL for efficient queries
   - Pagination for large lists
   - Image optimization

7. **DevOps**
   - Docker containerization
   - CI/CD pipeline
   - Environment-based configs
   - Monitoring and logging

---

## Success Metrics

✅ **Completed Features**
- [x] Hybrid database architecture
- [x] PostgreSQL with 9 tables, triggers, views, indexes
- [x] PL/pgSQL cursor procedure
- [x] Firebase Admin SDK integration
- [x] RESTful API with 15+ endpoints
- [x] React frontend with 8 components
- [x] Real-time notifications (SSE + LISTEN/NOTIFY)
- [x] Shopping cart and checkout
- [x] Inventory management
- [x] Product creation (manufacturer)
- [x] Order tracking
- [x] Dual ID support for notifications
- [x] Health monitoring

---

## Common Issues & Solutions

### Issue: "Network Error" in Notifications
**Cause**: Backend not running or wrong URL
**Solution**: Ensure backend is on port 4000, check CORS

### Issue: "operator does not exist: character varying = uuid"
**Cause**: Type mismatch in SQL query
**Solution**: Cast UUID to text or use separate conditions (FIXED in current version)

### Issue: SSE connection closes immediately
**Cause**: Wrong variable in `req.on('close')` handler
**Solution**: Use `userKey` instead of `userId` (FIXED in current version)

### Issue: Firebase not initialized
**Cause**: Service account JSON missing
**Solution**: Place firebase-service-account.json in scripts/ folder

### Issue: Port already in use
**Cause**: Previous instance still running
**Solution**: Kill process with `Stop-Process -Id <PID>` or change port

---

## Educational Value

This project demonstrates:
- **Database Design**: Normalization, constraints, relationships
- **Advanced SQL**: Triggers, functions, views, cursors, indexes
- **Backend Development**: REST APIs, middleware, error handling
- **Frontend Development**: React hooks, state management, component design
- **Real-time Systems**: SSE, pub/sub patterns
- **Hybrid Architecture**: SQL + NoSQL integration
- **Transaction Management**: ACID properties, locking, rollback
- **Security**: Parameterized queries, CORS, credentials management
- **DevOps**: Environment configuration, process management

---

## Conclusion

This is a **production-ready architecture** for a hybrid database e-commerce system. It showcases advanced PostgreSQL features (cursor procedures, LISTEN/NOTIFY), Firebase integration, real-time communication, and a clean React frontend. The codebase is well-structured, documented, and follows best practices for security and performance.

Perfect for:
- Database management system (DBMS) course projects
- Learning hybrid database patterns
- Building e-commerce applications
- Understanding real-time notification systems
- Demonstrating full-stack development skills

---

## Lovable.dev Prompt Template

Use this prompt to recreate the project in Lovable:

```
Create a full-stack hybrid database e-commerce application with these specifications:

BACKEND (Node.js + Express):
- PostgreSQL database with 9 tables: users, categories, products, orders, order_items, product_reviews, inventory_transactions, inventory_summary, notifications
- Tables use UUID primary keys, timestamps, proper foreign keys, and constraints
- 25+ indexes on frequently queried columns
- 5 triggers for auto-updating timestamps and product ratings
- PL/pgSQL cursor procedure (test_cursor_proc) that iterates through products calculating inventory value, low stock count, out of stock count
- 3 views: product_catalog, order_summary, low_stock_products
- Firebase Admin SDK integration for Firestore
- RESTful API with endpoints: /health, /api/products (GET, POST), /api/products/:id, /api/orders (POST), /api/orders/:id, /api/inventory/summary, /api/notifications/:userId (GET, POST), /api/products/stock (POST)
- Server-Sent Events endpoint (/events) for real-time notifications
- Postgres LISTEN/NOTIFY for pub/sub
- Dual ID support: notifications table has both user_id (UUID) and user_short_id (VARCHAR)

FRONTEND (React + Vite):
- Components: App, Dashboard, Products, Manufacturer, Inventory, Notifications, OrderDetails, HealthStatus, Header
- Tab navigation: Dashboard, Products, Inventory, System Health, Notifications
- Role switcher: Customer / Manufacturer (changes available actions)
- Shopping cart with add/remove/checkout
- Manufacturer view: create products, add stock
- Notifications with real-time SSE updates
- Inventory summary showing cursor procedure results
- Health status showing backend/database connectivity

KEY FEATURES:
- Customer can browse products, add to cart, checkout
- Orders create inventory_transactions and notifications
- Manufacturer can create products and add stock
- Real-time notifications via SSE when orders are placed
- Cursor procedure calculates total inventory value and stock alerts
- Hybrid database: Postgres for transactions, Firestore for caching
- Support both UUID and short string user IDs in notifications

STYLING:
- Modern, clean UI with cards and grids
- Color-coded stock status (green=in stock, yellow=low, red=out)
- Notification cards with type badges and priority indicators
- Responsive layout

Use proper error handling, loading states, and transaction safety.
```

---

**Generated**: December 1, 2025  
**Version**: 1.0  
**Project**: Hybrid_DB_Project
