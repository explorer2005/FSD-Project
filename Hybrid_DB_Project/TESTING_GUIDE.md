# 🧪 Testing Guide - Email & SMS Notifications

## Quick Testing (10 Minutes)

Follow these steps to test your notification system right now!

---

## ⚡ Option 1: Quick Test (No Email/SMS Setup Required)

This tests that everything is working except actual email/SMS delivery.

### Step 1: Start Backend
```powershell
cd "c:\Users\dhruv\OneDrive\Desktop\sem5\DBMS\dbmsProject\Hybrid_DB_Project\backend"
node index.js
```

**Expected output:**
```
⚠️  Email service not configured (missing EMAIL_USER or EMAIL_PASSWORD)
⚠️  SMS service not configured (missing Twilio credentials)
✓ Firebase Admin initialized
🚀 Server running on http://localhost:4000
✓ PostgreSQL connected
```

### Step 2: Start Frontend
Open a **new PowerShell window**:
```powershell
cd "c:\Users\dhruv\OneDrive\Desktop\sem5\DBMS\dbmsProject\Hybrid_DB_Project\frontend"
npm run dev
```

**Expected output:**
```
VITE v5.x.x  ready in xxx ms
➜  Local:   http://localhost:3000/
```

### Step 3: Test in Browser
1. Open browser: `http://localhost:3000`
2. Go to **Settings** tab
3. Enter:
   - Email: `test@example.com`
   - Phone: `+1234567890`
   - ✅ Enable Email
   - ✅ Enable SMS
4. Click **Save Preferences**
5. Click **Send Test Notification**

**Result:** You'll see notification in the **Notifications** tab in real-time, but no actual email/SMS sent.

---

## 📧 Option 2: Test Email Only (5 Minutes Setup)

### Step 1: Get Gmail App Password

1. Go to: https://myaccount.google.com/security
2. Make sure **2-Step Verification** is ON
3. Go to: https://myaccount.google.com/apppasswords
4. Select:
   - App: **Mail**
   - Device: **Other** (type "Hybrid DB")
5. Click **Generate**
6. Copy the 16-character password (like: `abcd efgh ijkl mnop`)

### Step 2: Create .env File
```powershell
cd "c:\Users\dhruv\OneDrive\Desktop\sem5\DBMS\dbmsProject\Hybrid_DB_Project\backend"

# Copy the example file
Copy-Item .env.example .env

# Open in notepad
notepad .env
```

### Step 3: Edit .env File
Add these lines (replace with your info):
```env
EMAIL_USER=your.email@gmail.com
EMAIL_PASSWORD=abcdefghijklmnop
```
*(Remove spaces from the app password)*

**Save and close notepad**

### Step 4: Restart Backend
```powershell
# Stop the current backend (Ctrl+C in backend terminal)
# Start again:
node index.js
```

**Expected output:**
```
✅ Email service initialized
⚠️  SMS service not configured
✓ Firebase Admin initialized
```

### Step 5: Test Email
1. Go to `http://localhost:3000`
2. Go to **Settings** tab
3. Enter **YOUR REAL EMAIL**
4. ✅ Enable Email notifications
5. Click **Save Preferences**
6. Click **Send Test Notification**
7. **Check your email inbox!** 📧

**You should receive a beautiful HTML email within seconds!**

---

## 📱 Option 3: Test SMS (10 Minutes Setup)

### Step 1: Sign Up for Twilio

1. Go to: https://www.twilio.com/try-twilio
2. Click **Sign up** (free trial)
3. Enter your email, password
4. **Verify your phone number** (this will be a verified recipient)
5. Answer the survey questions

### Step 2: Get Twilio Credentials

1. From Twilio Console dashboard:
   - Find **Account SID** (starts with AC...)
   - Find **Auth Token** (click to reveal)
   - Copy both

2. Get a Phone Number:
   - Click **Get a Twilio phone number**
   - Click **Choose this number**
   - Copy the phone number (format: +1234567890)

### Step 3: Add to .env File
```powershell
notepad backend\.env
```

Add these lines:
```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1234567890
```

**Save and close**

### Step 4: Restart Backend
```powershell
# Stop backend (Ctrl+C)
node index.js
```

**Expected output:**
```
✅ Email service initialized
✅ SMS service initialized
```

### Step 5: Test SMS
1. Go to `http://localhost:3000`
2. Go to **Settings** tab
3. Enter **YOUR PHONE NUMBER** (the one you verified with Twilio)
4. ✅ Enable SMS notifications
5. Click **Save Preferences**
6. Click **Send Test Notification**
7. **Check your phone!** 📱

**You should receive an SMS within seconds!**

---

## 🎯 Full Test: Order Notification Flow

Test the complete real-world scenario:

### Step 1: Configure Your Settings
1. Go to **Settings** tab
2. Enter your email and phone
3. Enable both Email and SMS
4. Save

### Step 2: Place an Order
1. Go to **Products** tab
2. Click **Add to Cart** on any product
3. Go to **Cart** (top right)
4. Click **Checkout**

### Step 3: Check All Channels
You should receive notifications via:
- ✅ **Browser** - Real-time notification in Notifications tab
- ✅ **Email** - "Order Placed" email in your inbox
- ✅ **SMS** - Text message on your phone
- ✅ **Firestore** - Saved in Firebase Console

### Step 4: Verify in Firebase Console
1. Go to: https://console.firebase.google.com
2. Select project: **dbms-f81b8**
3. Go to **Firestore Database**
4. Check **user_preferences** collection → your user document
5. Check **notifications** collection → see your notifications

---

## 🔍 Troubleshooting

### Backend won't start
```powershell
# Check if port 4000 is in use:
netstat -ano | findstr :4000

# If yes, kill the process (replace PID):
Stop-Process -Id <PID> -Force
```

### Frontend won't start
```powershell
# Check if port 3000 is in use:
netstat -ano | findstr :3000

# Install dependencies if needed:
cd frontend
npm install
```

### Email errors

**"Invalid login: 535"**
- Use app password, not your Gmail password
- Make sure 2-Step Verification is enabled
- Remove all spaces from the password

**"EAUTH authentication failed"**
- Double-check EMAIL_USER is your full Gmail address
- Regenerate app password and try again

### SMS errors

**"The number +1234567890 is unverified"**
- With Twilio trial, you can only send to verified numbers
- Go to Twilio Console → Phone Numbers → Verified Caller IDs
- Add your recipient phone number

**"Insufficient balance"**
- Check Twilio account balance (you start with $15 credit)
- Each SMS costs about $0.0075

### No notifications received

**Check Settings tab:**
- Make sure email/phone are saved
- Make sure checkboxes are enabled

**Check backend logs:**
```
📧 Sending multi-channel notification for user: user1
📊 Delivery results: { email: { success: true }, sms: { success: true } }
```

**Check Firestore:**
- Open Firebase Console
- Check if user_preferences document exists for your user

---

## 📊 What to Show for Demo

### For Your Professor/Presentation:

1. **Show the Settings UI:**
   - Clean interface for entering phone/email
   - Toggle switches for each channel
   - Test button

2. **Show Email:**
   - Open your email inbox
   - Show the professionally formatted HTML email
   - Show the "View Details" button works

3. **Show SMS:**
   - Open your phone
   - Show the text message received
   - Explain it's from Twilio (real SMS provider)

4. **Show Firebase Console:**
   - Open Firestore Database
   - Show user_preferences collection
   - Show notifications collection
   - Explain real-time sync

5. **Show Real-time Flow:**
   - Place an order
   - Show notification appears instantly in browser
   - Show email arrives in inbox (refresh)
   - Show SMS arrives on phone
   - **All within seconds!**

6. **Show Backend Logs:**
   ```
   ✅ Email service initialized
   ✅ SMS service initialized
   ✓ Firebase Admin initialized
   📧 Sending multi-channel notification for user: user1
   ✅ Email sent: <message-id>
   ✅ SMS sent: SMxxxxxxxxxx
   ```

---

## 💡 Pro Tips

### Save Money on SMS
- Twilio trial gives you $15 (~2000 SMS)
- Only enable SMS for important notifications
- Use email for most notifications

### Professional Email
- The HTML email template looks very professional
- Customize APP_NAME in .env for branding
- Add your logo URL to the template

### Demo Without Credentials
If you can't set up email/SMS:
- The system still works!
- Notifications save to database
- Real-time SSE still works
- Firestore still stores data
- Just explain "email/SMS would be sent here"

---

## ✅ Success Checklist

Before your demo, verify:
- [ ] Backend starts without errors
- [ ] Frontend loads at localhost:3000
- [ ] Settings tab opens and saves preferences
- [ ] Test notification button works
- [ ] Order placement creates notification
- [ ] Notification appears in Notifications tab
- [ ] Email received (if configured)
- [ ] SMS received (if configured)
- [ ] Firebase Console shows data
- [ ] All features work smoothly

---

## 🎬 Demo Script (30 seconds)

> "Let me show you our multi-channel notification system powered by Firebase Firestore.
> 
> First, I'll configure my notification preferences - email and phone number - which are stored in Firestore for real-time sync.
> 
> Now when I place an order... watch - notification appears instantly in the app via Server-Sent Events.
> 
> And here's my email inbox - professionally formatted notification.
> 
> And my phone - SMS received from Twilio.
> 
> All this happens automatically. The backend reads preferences from Firestore, sends via Nodemailer and Twilio, and everything is logged.
> 
> This demonstrates how Firebase Firestore enables real-time, multi-device notification delivery for modern applications."

---

## 📞 Need Help?

### Check These Files:
- Backend: `backend/index.js` (notification creation)
- Service: `backend/notificationService.js` (email/SMS logic)
- Frontend: `frontend/src/components/NotificationSettings.jsx`
- Setup: `EMAIL_SMS_SETUP_GUIDE.md` (detailed instructions)

### Common Commands:
```powershell
# Start backend
cd backend
node index.js

# Start frontend (new terminal)
cd frontend  
npm run dev

# Check backend logs
# (Already visible in backend terminal)

# Test API directly
Invoke-WebRequest -Uri "http://localhost:4000/health"

# Create test notification via API
$body = @{userShortId='user1'; type='test'; title='Test'; message='Hello'} | ConvertTo-Json
Invoke-WebRequest -Uri "http://localhost:4000/api/notifications" -Method POST -Body $body -ContentType "application/json"
```

---

**You're all set! Start with Option 1 to verify everything works, then add email (Option 2) and/or SMS (Option 3) when you're ready.** 🚀

**Good luck with your demo!** 🎉
