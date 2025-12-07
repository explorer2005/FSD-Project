# =====================================================
# EMAIL & SMS NOTIFICATION CONFIGURATION GUIDE
# =====================================================
# Complete step-by-step guide to enable email and SMS
# notifications in your Hybrid DB Project
# =====================================================

## 📧 PART 1: Gmail Email Setup

### Step 1: Enable 2-Factor Authentication
1. Go to https://myaccount.google.com/security
2. Click "2-Step Verification" 
3. Follow the steps to enable 2FA (required for app passwords)

### Step 2: Generate Gmail App Password
1. Go to https://myaccount.google.com/apppasswords
2. Click "Select app" → Choose "Mail"
3. Click "Select device" → Choose "Other (Custom name)"
4. Type "Hybrid DB Project" 
5. Click "Generate"
6. **COPY THE 16-CHARACTER PASSWORD** (no spaces)
7. This is NOT your regular Gmail password!

### Step 3: Add to backend/.env
```env
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your.email@gmail.com
EMAIL_PASSWORD=abcdefghijklmnop
APP_NAME=Hybrid DB Project
FRONTEND_URL=http://localhost:3000
```

---

## 📱 PART 2: Twilio SMS Setup (Optional)

### Step 1: Create Free Twilio Account
1. Go to https://www.twilio.com/try-twilio
2. Sign up (get $15 free credits = ~500 SMS)
3. Verify your phone number

### Step 2: Get a Twilio Phone Number
1. Twilio Console → Phone Numbers → Buy a number
2. Select country and search
3. Buy a number (uses free credits)

### Step 3: Get Credentials
1. Twilio Dashboard → Account Info
2. Copy Account SID
3. Copy Auth Token

### Step 4: Add to backend/.env
```env
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your-auth-token-here
TWILIO_PHONE_NUMBER=+1234567890
```

---

## 🧪 TEST MODE (No Gmail/Twilio needed)

```env
USE_TEST_EMAIL=true
EMAIL_USER=test
EMAIL_PASSWORD=test
```

Emails go to https://ethereal.email (check backend terminal for link)

---

## 📋 COMPLETE .env FILE EXAMPLE

```env
# Database
DB_USER=hybrid_user
DB_HOST=localhost
DB_NAME=hybrid_project_db
DB_PASSWORD=TQiPgZot281cV3bz
DB_PORT=5432

# Server
PORT=4000
APP_NAME=Hybrid DB Project
FRONTEND_URL=http://localhost:3000

# Email (Gmail)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your.email@gmail.com
EMAIL_PASSWORD=your-16-char-app-password

# SMS (Twilio) - Optional
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your-auth-token-here
TWILIO_PHONE_NUMBER=+1234567890
```

---

## 🚀 INSTALLATION STEPS

### 1. Run Database Migration
```powershell
cd C:\Users\dhruv\OneDrive\Desktop\sem5\DBMS\dbmsProject\Hybrid_DB_Project
$env:PGPASSWORD='TQiPgZot281cV3bz'
psql -U hybrid_user -h localhost -d hybrid_project_db -f scripts/add_email_preferences.sql
```

### 2. Configure backend/.env
```powershell
cd backend
notepad .env
# Add EMAIL_USER, EMAIL_PASSWORD, etc.
```

### 3. Restart Backend
```powershell
node index.js
```

Should show:
```
✅ Email service initialized
✅ SMS service initialized
🚀 Server running on http://localhost:4000
```

### 4. Test in App
1. Login at http://localhost:3000
2. Go to **Settings** tab
3. Enter your email
4. Enable email notifications
5. Click "Save Preferences"
6. Click "Send Test Notification"
7. Check your inbox! 📧

---

## 🔍 TROUBLESHOOTING

### Email not working?
- ✅ Use App Password, not regular Gmail password
- ✅ Enable 2FA on Gmail first
- ✅ Remove spaces from password
- ✅ Restart backend after changing .env

### SMS not working?
- ✅ Verify recipient phone in Twilio Console (trial limitation)
- ✅ Include country code: +1 for US, +91 for India
- ✅ Check Twilio credits

### Backend says "not configured"?
- ✅ Create backend/.env file if missing
- ✅ Set EMAIL_USER and EMAIL_PASSWORD
- ✅ Restart server

---

## 💡 HOW IT WORKS

```
Order placed
    ↓
Notification created in PostgreSQL
    ↓
Check user_preferences table
    ↓
If email_enabled: Send email via Gmail
If sms_enabled: Send SMS via Twilio
Always: Show in-app notification (real-time)
```

---

## ✅ BEFORE PRESENTATION CHECKLIST

- [ ] Database migration completed
- [ ] .env configured with Gmail credentials
- [ ] Backend starts with "✅ Email service initialized"
- [ ] Settings tab opens
- [ ] Can save email preferences
- [ ] Test notification sends email
- [ ] Order creates automatic email notification

---

## 🎉 YOU'RE READY!

Your system now has:
- ✅ Real-time in-app notifications (PostgreSQL LISTEN/NOTIFY)
- ✅ Email delivery (Gmail SMTP)
- ✅ SMS delivery (Twilio API)
- ✅ User preference management
- ✅ Beautiful HTML email templates
- ✅ Hybrid database sync

Perfect for your DBMS demo! 🚀

---

For detailed help:
- Gmail: https://support.google.com/accounts/answer/185833
- Twilio: https://www.twilio.com/docs/usage/tutorials/how-to-use-your-free-trial-account
