// =====================================================
// Notification Service - Email & SMS Delivery
// =====================================================
// Handles sending notifications via multiple channels:
// 1. Email (using Nodemailer with Gmail/SMTP)
// 2. SMS (using Twilio)
// 3. Push (via Firebase Cloud Messaging - future)
// =====================================================

const nodemailer = require('nodemailer');
const twilio = require('twilio');
require('dotenv').config();

// =====================================================
// Email Configuration (Gmail/SMTP)
// =====================================================
let emailTransporter = null;

const initializeEmailService = async () => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
    console.log('⚠️  Email service not configured (missing EMAIL_USER or EMAIL_PASSWORD)');
    return false;
  }

  try {
    // Check if using test mode (Ethereal)
    if (process.env.EMAIL_USER === 'test' || process.env.USE_TEST_EMAIL === 'true') {
      console.log('📧 Creating test email account with Ethereal...');
      const testAccount = await nodemailer.createTestAccount();
      
      emailTransporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass
        }
      });
      
      console.log('✅ Test email service initialized');
      console.log('📬 View sent emails at: https://ethereal.email/messages');
      console.log(`📧 Test account: ${testAccount.user}`);
      return true;
    }
    
    // Production Gmail/SMTP
    emailTransporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.EMAIL_PORT || '587'),
      secure: false, // use TLS
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD // App password for Gmail
      },
      tls: {
        rejectUnauthorized: false
      }
    });
    
    console.log('✅ Email service initialized');
    return true;
  } catch (error) {
    console.error('❌ Failed to initialize email service:', error.message);
    return false;
  }
};

// =====================================================
// SMS Configuration (Twilio)
// =====================================================
let twilioClient = null;

const initializeSMSService = () => {
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_PHONE_NUMBER) {
    console.log('⚠️  SMS service not configured (missing Twilio credentials)');
    return false;
  }

  try {
    twilioClient = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );
    
    console.log('✅ SMS service initialized');
    return true;
  } catch (error) {
    console.error('❌ Failed to initialize SMS service:', error.message);
    return false;
  }
};

// =====================================================
// Send Email Notification
// =====================================================
const sendEmailNotification = async (email, notification) => {
  if (!emailTransporter) {
    console.log('⚠️  Email service not available, skipping email delivery');
    return { success: false, reason: 'Email service not configured' };
  }

  try {
    const mailOptions = {
      from: `"${process.env.APP_NAME || 'Hybrid DB Project'}" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: `🔔 ${notification.title}`,
      html: generateEmailHTML(notification),
      text: `${notification.title}\n\n${notification.message}\n\nType: ${notification.type}`
    };

    const info = await emailTransporter.sendMail(mailOptions);
    console.log('✅ Email sent:', info.messageId);
    
    return {
      success: true,
      messageId: info.messageId,
      channel: 'email'
    };
  } catch (error) {
    console.error('❌ Failed to send email:', error.message);
    return {
      success: false,
      error: error.message,
      channel: 'email'
    };
  }
};

// =====================================================
// Send SMS Notification
// =====================================================
const sendSMSNotification = async (phoneNumber, notification) => {
  if (!twilioClient) {
    console.log('⚠️  SMS service not available, skipping SMS delivery');
    return { success: false, reason: 'SMS service not configured' };
  }

  try {
    // Format phone number (must be E.164 format: +1234567890)
    const formattedPhone = phoneNumber.startsWith('+') ? phoneNumber : `+${phoneNumber}`;
    
    const message = await twilioClient.messages.create({
      body: `🔔 ${notification.title}\n\n${notification.message}\n\n- ${process.env.APP_NAME || 'Hybrid DB'}`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: formattedPhone
    });

    console.log('✅ SMS sent:', message.sid);
    
    return {
      success: true,
      messageId: message.sid,
      channel: 'sms'
    };
  } catch (error) {
    console.error('❌ Failed to send SMS:', error.message);
    return {
      success: false,
      error: error.message,
      channel: 'sms'
    };
  }
};

// =====================================================
// Generate Email HTML Template
// =====================================================
const generateEmailHTML = (notification) => {
  const typeColors = {
    order: '#4CAF50',
    order_confirmed: '#2196F3',
    order_shipped: '#FF9800',
    order_delivered: '#4CAF50',
    low_stock_alert: '#F44336',
    product_review: '#9C27B0',
    system_alert: '#FF5722',
    test: '#607D8B',
    general: '#9E9E9E'
  };

  const bgColor = typeColors[notification.type] || '#9E9E9E';
  
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${notification.title}</title>
    </head>
    <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f5f5;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px;">
        <tr>
          <td align="center">
            <table width="600" cellpadding="0" cellspacing="0" style="background-color: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
              <!-- Header -->
              <tr>
                <td style="background-color: ${bgColor}; padding: 30px 20px; text-align: center;">
                  <h1 style="margin: 0; color: white; font-size: 24px;">🔔 ${notification.title}</h1>
                </td>
              </tr>
              
              <!-- Content -->
              <tr>
                <td style="padding: 30px 20px;">
                  <p style="margin: 0 0 20px 0; font-size: 16px; color: #333; line-height: 1.6;">
                    ${notification.message}
                  </p>
                  
                  ${notification.linkUrl ? `
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td align="center" style="padding: 20px 0;">
                          <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}${notification.linkUrl}" 
                             style="display: inline-block; padding: 12px 30px; background-color: ${bgColor}; color: white; text-decoration: none; border-radius: 5px; font-weight: bold;">
                            View Details →
                          </a>
                        </td>
                      </tr>
                    </table>
                  ` : ''}
                  
                  <table width="100%" cellpadding="8" cellspacing="0" style="margin-top: 20px; border-top: 1px solid #eee;">
                    <tr>
                      <td style="color: #666; font-size: 14px;">
                        <strong>Type:</strong> ${notification.type}
                      </td>
                    </tr>
                    <tr>
                      <td style="color: #666; font-size: 14px;">
                        <strong>Time:</strong> ${new Date().toLocaleString()}
                      </td>
                    </tr>
                    ${notification.metadata && Object.keys(notification.metadata).length > 0 ? `
                    <tr>
                      <td style="color: #666; font-size: 14px;">
                        <strong>Details:</strong> ${JSON.stringify(notification.metadata)}
                      </td>
                    </tr>
                    ` : ''}
                  </table>
                </td>
              </tr>
              
              <!-- Footer -->
              <tr>
                <td style="background-color: #f9f9f9; padding: 20px; text-align: center; border-top: 1px solid #eee;">
                  <p style="margin: 0; color: #999; font-size: 12px;">
                    This is an automated notification from ${process.env.APP_NAME || 'Hybrid DB Project'}
                  </p>
                  <p style="margin: 10px 0 0 0; color: #999; font-size: 12px;">
                    Visit <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}" style="color: ${bgColor};">your dashboard</a> to manage your preferences
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
};

// =====================================================
// Send Multi-Channel Notification
// =====================================================
const sendMultiChannelNotification = async (userPreferences, notification) => {
  const results = {
    email: null,
    sms: null,
    push: null,
    timestamp: new Date().toISOString()
  };

  // Send Email if enabled and email provided
  if (userPreferences.emailEnabled && userPreferences.email) {
    results.email = await sendEmailNotification(userPreferences.email, notification);
  }

  // Send SMS if enabled and phone provided
  if (userPreferences.smsEnabled && userPreferences.phone) {
    results.sms = await sendSMSNotification(userPreferences.phone, notification);
  }

  // Future: Send Push Notification via FCM
  // if (userPreferences.pushEnabled && userPreferences.fcmToken) {
  //   results.push = await sendPushNotification(userPreferences.fcmToken, notification);
  // }

  return results;
};

// =====================================================
// Initialize All Services
// =====================================================
const initializeNotificationServices = async () => {
  console.log('\n📢 Initializing notification services...');
  
  const emailReady = await initializeEmailService();
  const smsReady = initializeSMSService();
  
  console.log('\n📊 Notification Services Status:');
  console.log(`   Email: ${emailReady ? '✅ Ready' : '⚠️  Not configured'}`);
  console.log(`   SMS:   ${smsReady ? '✅ Ready' : '⚠️  Not configured'}`);
  console.log(`   Push:  🚧 Coming soon (Firebase Cloud Messaging)\n`);
  
  return {
    emailReady,
    smsReady,
    pushReady: false
  };
};

// =====================================================
// Exports
// =====================================================
module.exports = {
  initializeNotificationServices,
  sendEmailNotification,
  sendSMSNotification,
  sendMultiChannelNotification
};
