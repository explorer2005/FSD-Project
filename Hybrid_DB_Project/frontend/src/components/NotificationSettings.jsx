import { useState, useEffect } from 'react'
import './NotificationSettings.css'
import axios from 'axios'

function NotificationSettings({ userId }) {
  const [preferences, setPreferences] = useState({
    email: '',
    phone: '',
    emailEnabled: false,
    smsEnabled: false,
    pushEnabled: false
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
        userShortId: userId,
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
              value={preferences.email}
              onChange={(e) => setPreferences({ ...preferences, email: e.target.value })}
              placeholder="your.email@example.com"
              disabled={saving}
            />
          </div>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.emailEnabled}
                onChange={(e) => setPreferences({ ...preferences, emailEnabled: e.target.checked })}
                disabled={saving}
              />
              <span>Enable email notifications</span>
            </label>
            <p className="help-text">
              You'll receive order confirmations, shipping updates, and alerts via email
            </p>
          </div>
        </div>

        <div className="form-section">
          <h3>📱 SMS Notifications</h3>
          <div className="form-group">
            <label htmlFor="phone">Phone Number</label>
            <input
              id="phone"
              type="tel"
              value={preferences.phone}
              onChange={(e) => setPreferences({ ...preferences, phone: e.target.value })}
              placeholder="+1234567890 (with country code)"
              disabled={saving}
            />
            <p className="help-text">
              Include country code (e.g., +1 for US, +91 for India)
            </p>
          </div>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.smsEnabled}
                onChange={(e) => setPreferences({ ...preferences, smsEnabled: e.target.checked })}
                disabled={saving}
              />
              <span>Enable SMS notifications</span>
            </label>
            <p className="help-text">
              Get instant text message alerts for important updates
            </p>
          </div>
        </div>

        <div className="form-section">
          <h3>🔔 Push Notifications</h3>
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={preferences.pushEnabled}
                onChange={(e) => setPreferences({ ...preferences, pushEnabled: e.target.checked })}
                disabled={true}
              />
              <span>Enable push notifications (Coming soon)</span>
            </label>
            <p className="help-text">
              Browser and mobile push notifications via Firebase Cloud Messaging
            </p>
          </div>
        </div>

        <div className="form-actions">
          <button 
            className="btn btn-primary"
            onClick={handleSave}
            disabled={saving || !userId}
          >
            {saving ? 'Saving...' : '💾 Save Preferences'}
          </button>
          
          <button 
            className="btn btn-secondary"
            onClick={handleTestNotification}
            disabled={saving || !userId || (!preferences.emailEnabled && !preferences.smsEnabled)}
          >
            🧪 Send Test Notification
          </button>
        </div>
      </div>

      <div className="settings-info">
        <h4>ℹ️ How it works:</h4>
        <ul>
          <li><strong>Email:</strong> Notifications sent via Gmail SMTP (configured in backend)</li>
          <li><strong>SMS:</strong> Notifications sent via Twilio API (requires Twilio account)</li>
          <li><strong>Storage:</strong> Preferences saved in Firebase Firestore</li>
          <li><strong>Privacy:</strong> Your phone and email are encrypted and stored securely</li>
        </ul>
        
        <div className="warning-box">
          <strong>⚠️ Important:</strong> To enable email and SMS delivery, the backend must be configured with:
          <ul>
            <li>EMAIL_USER and EMAIL_PASSWORD (Gmail app password)</li>
            <li>TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

export default NotificationSettings
