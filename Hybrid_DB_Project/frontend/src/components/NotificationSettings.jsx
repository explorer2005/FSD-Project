import { useState, useEffect } from 'react'
import './NotificationSettings.css'
import axios from 'axios'

function NotificationSettings({ userId }) {
  const [preferences, setPreferences] = useState({
    notification_email: '',
    notification_phone: '',
    email_enabled: false,
    sms_enabled: false,
    push_enabled: false,
    order_notifications: true,
    low_stock_alerts: true,
    system_alerts: true,
    marketing_emails: false,
    daily_digest: false,
    weekly_summary: false
  })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (userId) {
      fetchPreferences()
    }
  }, [userId])

  const fetchPreferences = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await axios.get(`http://localhost:4000/api/user-preferences/${userId}`)
      setPreferences(response.data.data)
    } catch (err) {
      setError('Failed to load preferences: ' + (err.response?.data?.error || err.message))
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      setError(null)
      setMessage(null)
      
      const response = await axios.post(`http://localhost:4000/api/user-preferences/${userId}`, preferences)
      setMessage('✅ ' + response.data.message)
      
      // Clear message after 3 seconds
      setTimeout(() => setMessage(null), 3000)
    } catch (err) {
      setError('Failed to save: ' + (err.response?.data?.error || err.message))
    } finally {
      setSaving(false)
    }
  }

  const handleTestNotification = async () => {
    try {
      setMessage('📤 Sending test notification...')
      
      const response = await axios.post('http://localhost:4000/api/notifications', {
        userId: userId,
        type: 'test',
        title: 'Test Notification',
        message: 'This is a test notification from Hybrid DB Project! If you received this via email or SMS, your notification system is working correctly. 🎉',
        metadata: { source: 'notification_settings', test: true }
      })
      
      setMessage('✅ Test notification sent! Check your email and/or phone.')
      setTimeout(() => setMessage(null), 5000)
    } catch (err) {
      setError('Failed to send test: ' + (err.response?.data?.error || err.message))
    }
  }

  if (loading) {
    return <div className="notification-settings loading">Loading preferences...</div>
  }

  return (
    <div className="notification-settings">
      <div className="settings-header">
        <h2>⚙️ Notification Settings</h2>
        <p>Configure how you want to receive notifications</p>
      </div>

      {message && (
        <div className="alert alert-success">
          {message}
        </div>
      )}

      {error && (
        <div className="alert alert-error">
          {error}
          <button onClick={() => setError(null)}>✕</button>
        </div>
      )}

      <div className="settings-form">
        <div className="form-section">
          <h3>📧 Email Notifications</h3>
          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="email"
              value={preferences.notification_email || ''}
              onChange={(e) => setPreferences({ ...preferences, notification_email: e.target.value })}
              placeholder="your.email@example.com"
              disabled={saving}
            />
            <p className="help-text">
              Enter the email where you want to receive notifications
            </p>
          </div>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.email_enabled}
                onChange={(e) => setPreferences({ ...preferences, email_enabled: e.target.checked })}
                disabled={saving}
              />
              <span>✅ Enable email notifications</span>
            </label>
            <p className="help-text">
              Receive order confirmations, shipping updates, and alerts via email
            </p>
          </div>
        </div>

        <div className="form-section">
          <h3>📱 SMS Notifications</h3>
          <div className="form-group">
            <label htmlFor="phone">Phone Number (with country code)</label>
            <input
              id="phone"
              type="tel"
              value={preferences.notification_phone || ''}
              onChange={(e) => setPreferences({ ...preferences, notification_phone: e.target.value })}
              placeholder="+1234567890"
              disabled={saving}
            />
            <p className="help-text">
              Must include country code (e.g., +1 for US, +91 for India)
            </p>
          </div>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.sms_enabled}
                onChange={(e) => setPreferences({ ...preferences, sms_enabled: e.target.checked })}
                disabled={saving}
              />
              <span>✅ Enable SMS notifications</span>
            </label>
            <p className="help-text">
              Get instant text message alerts for important updates
            </p>
          </div>
        </div>

        <div className="form-section">
          <h3>🔔 In-App Notifications</h3>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.push_enabled}
                onChange={(e) => setPreferences({ ...preferences, push_enabled: e.target.checked })}
                disabled={saving}
              />
              <span>✅ Enable in-app notifications</span>
            </label>
            <p className="help-text">
              Show real-time notifications in the app (always recommended)
            </p>
          </div>
        </div>

        <div className="form-section">
          <h3>🔕 Notification Types</h3>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.order_notifications}
                onChange={(e) => setPreferences({ ...preferences, order_notifications: e.target.checked })}
                disabled={saving}
              />
              <span>🛒 Order notifications</span>
            </label>
          </div>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.low_stock_alerts}
                onChange={(e) => setPreferences({ ...preferences, low_stock_alerts: e.target.checked })}
                disabled={saving}
              />
              <span>📦 Low stock alerts</span>
            </label>
          </div>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.system_alerts}
                onChange={(e) => setPreferences({ ...preferences, system_alerts: e.target.checked })}
                disabled={saving}
              />
              <span>⚠️ System alerts</span>
            </label>
          </div>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.marketing_emails}
                onChange={(e) => setPreferences({ ...preferences, marketing_emails: e.target.checked })}
                disabled={saving}
              />
              <span>📰 Marketing emails</span>
            </label>
          </div>
        </div>

        <div className="form-actions">
          <button 
            className="btn btn-primary"
            onClick={handleSave}
            disabled={saving || !userId}
          >
            {saving ? '⏳ Saving...' : '💾 Save Preferences'}
          </button>
          
          <button 
            className="btn btn-secondary"
            onClick={handleTestNotification}
            disabled={saving || !userId}
          >
            🧪 Send Test Notification
          </button>
        </div>
      </div>

      <div className="settings-info">
        <h4>ℹ️ How it works:</h4>
        <ul>
          <li><strong>Email:</strong> Notifications sent via Nodemailer with Gmail SMTP</li>
          <li><strong>SMS:</strong> Notifications sent via Twilio API (requires account)</li>
          <li><strong>Storage:</strong> Preferences saved in PostgreSQL database</li>
          <li><strong>Privacy:</strong> Your contact info is stored securely</li>
        </ul>
        
        <div className="warning-box">
          <strong>⚠️ Backend Configuration Required:</strong>
          <p>To enable email and SMS delivery, add these to your <code>.env</code> file:</p>
          <ul>
            <li><code>EMAIL_USER</code> - Your Gmail address</li>
            <li><code>EMAIL_PASSWORD</code> - Gmail app password (not your regular password)</li>
            <li><code>TWILIO_ACCOUNT_SID</code> - From Twilio dashboard</li>
            <li><code>TWILIO_AUTH_TOKEN</code> - From Twilio dashboard</li>
            <li><code>TWILIO_PHONE_NUMBER</code> - Your Twilio phone number</li>
          </ul>
          <p>Without this configuration, only in-app notifications will work.</p>
        </div>
      </div>
    </div>
  )
}

export default NotificationSettings
