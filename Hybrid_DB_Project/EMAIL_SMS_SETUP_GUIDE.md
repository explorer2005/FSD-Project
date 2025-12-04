# 📧📱 Email & SMS Notifications Setup Guide

## Overview
Your Hybrid DB Project now supports **multi-channel notifications**:
- 📧 **Email** via Gmail/SMTP (Nodemailer)
- 📱 **SMS** via Twilio
- 🔥 **Firestore** for user preferences storage
- 🔔 **Real-time SSE** for in-app notifications

---

## Quick Start (5 Minutes)

### Step 1: Configure Email (Gmail)

1. **Create a Gmail App Password**:
   - Go to https://myaccount.google.com/security
   - Enable **2-Step Verification** (if not already enabled)
   - Go to https://myaccount.google.com/apppasswords
   - Select "Mail" and "Other" (custom name)
   - Click **Generate**
   - Copy the 16-character password (format: `xxxx xxxx xxxx xxxx`)

2. **Add to `.env` file**:
   ```env
   EMAIL_USER=your.email@gmail.com
   EMAIL_PASSWORD=abcd efgh ijkl mnop
   ```
   *(Remove spaces: `abcdefghijklmnop`)*

### Step 2: Configure SMS (Twilio) - Optional

1. **Sign up for Twilio**:
   - Go to https://www.twilio.com/try-twilio
   - Sign up (free $15 trial credit)
   - Verify your email and phone number

2. **Get Credentials**:
   - From Twilio Console dashboard:
     - Copy **Account SID**
     - Copy **Auth Token**
   - Go to **Phone Numbers** → **Manage** → **Buy a number**
   - Select a number (costs ~$1/month from trial credit)

3. **Add to `.env` file**:
   ```env
   TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   TWILIO_AUTH_TOKEN=your_auth_token_here
   TWILIO_PHONE_NUMBER=+1234567890
   ```

### Step 3: Create `.env` File

```powershell
cd backend
Copy-Item .env.example .env
# Now edit .env with your actual credentials
```

### Step 4: Restart Backend

```powershell
# Stop existing server (Ctrl+C)
node index.js
```

You should see:
```
✅ Email service initialized
✅ SMS service initialized
```

---

## How to Use

### 1. Open Settings Tab
- Start your application: `http://localhost:3000`
- Click **Settings** tab
- Enter your **email** and **phone number**
- Enable **Email** and/or **SMS** notifications
- Click **Save Preferences**

### 2. Test Notifications
- Click **Send Test Notification** button
- Check your email inbox and phone for messages!

### 3. Real-World Usage
Every time a notification is created (order placement, alerts, etc.), it will:
1. ✅ Save to **Postgres** database
2. ✅ Write to **Firestore** cloud database
3. ✅ Send **SSE event** to connected browsers
4. ✅ Send **Email** (if enabled)
5. ✅ Send **SMS** (if enabled)

---

## Testing Without Real Credentials (Demo Mode)

If you don't want to set up email/SMS yet, the system still works:
- ✅ Notifications are saved to database
- ✅ Real-time SSE still works
- ✅ Firestore still stores data
- ⚠️ Email/SMS will show warnings in logs but won't fail

The backend will show:
```
⚠️  Email service not configured
⚠️  SMS service not configured
```

---

## Architecture Flow

```
User Action (e.g., Place Order)
        ↓
Backend creates notification
        ↓
    ┌───┴───┐
    ↓       ↓
Postgres  Firestore
    ↓       ↓
NOTIFY   user_preferences lookup
    ↓       ↓
   SSE   Email & SMS sent
    ↓       ↓
Browser  Inbox & Phone
```

---

## Configuration Details

### Email Options

**Gmail (Recommended for testing)**:
```env
EMAIL_USER=your.email@gmail.com
EMAIL_PASSWORD=app_password_here
```

**Custom SMTP** (for production):
```env
EMAIL_HOST=smtp.your-provider.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=your.email@example.com
EMAIL_PASSWORD=your_password
```

Popular providers:
- **SendGrid**: https://sendgrid.com (100 emails/day free)
- **Mailgun**: https://www.mailgun.com (5,000 emails/month free)
- **AWS SES**: https://aws.amazon.com/ses/ (62,000 emails/month free)

### SMS Options

**Twilio (Easiest)**:
- Free trial: $15 credit
- Cost: ~$0.0075 per SMS in US
- International supported
- Reliable delivery

**Alternatives**:
- **Nexmo/Vonage**: https://www.vonage.com/communications-apis/sms/
- **MessageBird**: https://messagebird.com
- **AWS SNS**: https://aws.amazon.com/sns/

### Phone Number Format

**Important**: Phone numbers must be in E.164 format:
- ✅ `+1234567890` (US)
- ✅ `+919876543210` (India)
- ✅ `+447911123456` (UK)
- ❌ `234-567-8901` (invalid)
- ❌ `9876543210` (missing country code)

---

## Firestore Schema

### Collection: `user_preferences`

Document ID: `user1`, `user2`, etc. (matches `userShortId`)

```json
{
  "email": "user@example.com",
  "phone": "+1234567890",
  "emailEnabled": true,
  "smsEnabled": true,
  "pushEnabled": false,
  "updatedAt": "Firestore Timestamp"
}
```

### Why Firestore?

1. **Real-time sync** - Changes reflect instantly across devices
2. **Scalability** - Handles millions of users effortlessly
3. **Security rules** - Built-in access control
4. **Mobile ready** - Same preferences in web and mobile apps
5. **No SQL needed** - Document-based storage

---

## Email Template

The system sends beautiful HTML emails with:
- 📧 Branded header with notification type color
- 📝 Clear message content
- 🔗 Action button (if linkUrl provided)
- 📊 Metadata table
- 📱 Responsive design for mobile

Example:
```
┌─────────────────────────────┐
│ 🔔 Order Placed             │ (Green header)
├─────────────────────────────┤
│ Your order ORD-123 was      │
│ placed successfully.        │
│                             │
│   [View Details →]          │
│                             │
│ Type: order                 │
│ Time: Dec 4, 2025 10:30 AM  │
└─────────────────────────────┘
```

---

## SMS Template

Simple, concise text messages:
```
🔔 Order Placed

Your order ORD-123 was placed successfully.

- Hybrid DB
```

Character limit: ~160 characters (standard SMS)

---

## Security & Privacy

### Credentials Storage
- ❌ **Never** commit `.env` to git
- ✅ `.gitignore` already excludes it
- ✅ Use environment variables in production
- ✅ Rotate credentials regularly

### User Data
- 🔒 Phone/email stored in Firestore (encrypted at rest)
- 🔒 No passwords stored for notifications
- 🔒 Users control their own preferences
- 🔒 Can disable notifications anytime

### Best Practices
1. Use **app passwords** for Gmail (not main password)
2. Use **Twilio sub-accounts** in production
3. Implement **rate limiting** for SMS (prevent abuse)
4. Add **unsubscribe link** in emails (legal requirement)
5. Get **user consent** before sending (GDPR compliance)

---

## Troubleshooting

### Email Not Sending

**Error: "Invalid login"**
- ✅ Use app password, not Gmail password
- ✅ Enable 2-Step Verification first
- ✅ Remove spaces from app password

**Error: "EAUTH"**
- ✅ Check EMAIL_USER is correct
- ✅ Regenerate app password
- ✅ Allow less secure apps (not recommended)

**Emails go to Spam**
- ✅ Add "from" address to contacts
- ✅ Use verified domain in production
- ✅ Set up SPF/DKIM records

### SMS Not Sending

**Error: "Phone number not verified"**
- ✅ Twilio trial requires verified numbers
- ✅ Add recipient number in Twilio console
- ✅ Upgrade to paid account ($20 minimum)

**Error: "Invalid phone number"**
- ✅ Use E.164 format (+country code)
- ✅ Check Twilio supports country
- ✅ Remove spaces/dashes

**Error: "Insufficient balance"**
- ✅ Check Twilio account balance
- ✅ Top up account
- ✅ Each SMS costs ~$0.0075

### Backend Issues

**"Email service not configured"**
- ✅ Check `.env` file exists in `backend/` folder
- ✅ Verify `EMAIL_USER` and `EMAIL_PASSWORD` are set
- ✅ Restart backend server

**"Firebase not initialized"**
- ✅ Check `firebase-service-account.json` exists
- ✅ Verify path in `.env` is correct
- ✅ Check JSON file is valid

---

## Cost Estimation

### Free Tier (Testing)
- Gmail: **Unlimited** (use personal account)
- Twilio: **$15 credit** = ~2,000 SMS
- Firestore: **Free** (50K reads, 20K writes/day)
- **Total: $0** for development

### Paid Tier (Production - 1000 users)
- SendGrid: **$15/month** (40K emails)
- Twilio: **$100/month** (~13,000 SMS)
- Firestore: **~$5/month** (1M operations)
- **Total: ~$120/month**

---

## Advanced Features (Future)

### Push Notifications (Firebase Cloud Messaging)
```javascript
// Coming soon!
const messaging = admin.messaging()
await messaging.send({
  token: userFCMToken,
  notification: {
    title: notification.title,
    body: notification.message
  },
  webpush: {
    fcmOptions: {
      link: notification.linkUrl
    }
  }
})
```

### Notification Preferences
Add more options:
- Notification frequency (immediate, hourly digest, daily)
- Notification types (orders only, alerts only, etc.)
- Quiet hours (no notifications 10 PM - 8 AM)
- Language preferences

### Analytics
Track:
- Delivery rate (email/SMS success rate)
- Open rate (email opens)
- Click rate (link clicks)
- User engagement

---

## API Reference

### Create Notification
```http
POST /api/notifications
Content-Type: application/json

{
  "userShortId": "user1",
  "type": "order",
  "title": "Order Placed",
  "message": "Your order was successful",
  "linkUrl": "/orders/123",
  "metadata": {"orderId": "123"}
}
```

### Get User Preferences
```http
GET /api/user-preferences/user1
```

### Save User Preferences
```http
POST /api/user-preferences/user1
Content-Type: application/json

{
  "email": "user@example.com",
  "phone": "+1234567890",
  "emailEnabled": true,
  "smsEnabled": true
}
```

---

## Demo Scenario

### Complete Workflow Test

1. **Setup (one-time)**:
   ```powershell
   cd backend
   Copy-Item .env.example .env
   # Edit .env with your Gmail and Twilio credentials
   node index.js
   ```

2. **Configure preferences**:
   - Open `http://localhost:3000`
   - Go to **Settings** tab
   - Enter your email and phone
   - Enable both notifications
   - Save

3. **Test notification**:
   - Click **Send Test Notification**
   - Check email (Gmail inbox)
   - Check phone (SMS)
   - See real-time notification in Notifications tab

4. **Real order flow**:
   - Go to **Products** tab
   - Add item to cart
   - Checkout
   - You'll receive:
     - ✅ Email: "Order Placed"
     - ✅ SMS: "Order Placed"
     - ✅ Real-time browser notification
     - ✅ Entry in Notifications tab

**You've successfully demonstrated Firebase + multi-channel notifications!** 🎉

---

## Support

### Documentation
- Nodemailer: https://nodemailer.com
- Twilio: https://www.twilio.com/docs
- Firestore: https://firebase.google.com/docs/firestore

### Debugging
Enable debug logs:
```env
DEBUG=true
NODE_ENV=development
```

Backend will show detailed logs for email/SMS delivery.

---

**Last Updated**: December 4, 2025  
**Version**: 2.0 (Multi-channel notifications)
