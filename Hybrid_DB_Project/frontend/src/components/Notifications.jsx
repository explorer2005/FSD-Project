import { useState, useEffect } from 'react'
import './Notifications.css'
import axios from 'axios'

function Notifications({ onOpenLink, userId: loggedInUserId, username }) {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let es
    if (loggedInUserId) {
      try {
        // subscribe using user ID for real-time notifications
        es = new EventSource(`http://localhost:4000/events?userId=${encodeURIComponent(loggedInUserId)}`)
        es.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data)
            setNotifications(prev => [data, ...prev])
          } catch (err) {
            console.error('Failed to parse SSE data', err)
          }
        }
        es.onerror = (err) => {
          console.warn('SSE error', err)
          // keep existing notifications; SSE will auto-retry
        }
      } catch (e) {
        console.warn('Failed to open EventSource:', e.message)
      }
    }
    return () => {
      if (es) es.close()
    }
  }, [loggedInUserId])

  const fetchNotifications = async () => {
    if (!loggedInUserId) {
      setError('No user logged in')
      return
    }
    try {
      setLoading(true)
      // Use Postgres-backed notifications endpoint filtered by user ID
      const response = await axios.get(`http://localhost:4000/api/notifications/${encodeURIComponent(loggedInUserId)}`)
      setNotifications(response.data.data || [])
      setError(null)
    } catch (err) {
      // Provide detailed error to help debugging
      let message = 'Failed to fetch notifications.'
      if (err.response) {
        const status = err.response.status
        const body = err.response.data && typeof err.response.data === 'object' ? JSON.stringify(err.response.data) : String(err.response.data)
        message += ` Server responded ${status}: ${body}`
      } else if (err.request) {
        message += ` No response received (network/CORS/connection). ${err.message}`
      } else {
        message += ` ${err.message}`
      }
      setError(message)
      setNotifications([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (loggedInUserId) {
      fetchNotifications()
    }
  }, [loggedInUserId])

  return (
    <div className="notifications">
      <div className="notifications-header">
        <div>
          <h2>My Notifications</h2>
          <p>Live notifications for {username} — real-time updates enabled</p>
        </div>
        <div className="user-input">
          <button onClick={() => fetchNotifications()}>Refresh Notifications</button>
        </div>
      </div>

      {loading && <div className="loading">Loading notifications...</div>}
      {error && (
        <div className="error">
          {error}
          <button onClick={() => fetchNotifications()}>Retry</button>
        </div>
      )}

      {!loading && !error && notifications.length === 0 && (
        <div className="empty-state">No notifications found for this user.</div>
      )}

      <div className="notifications-grid">
        {notifications.map((item) => {
          // normalize created time: support Firestore-like {_seconds} or postgres ISO string
          let createdAtStr = ''
          if (item.createdAt && item.createdAt._seconds) {
            createdAtStr = new Date(item.createdAt._seconds * 1000).toLocaleString()
          } else if (item.created_at) {
            createdAtStr = new Date(item.created_at).toLocaleString()
          } else if (item.createdAt && typeof item.createdAt === 'string') {
            createdAtStr = new Date(item.createdAt).toLocaleString()
          }

          return (
            <div key={item.id} className={`notification-card ${item.priority || 'normal'}`}>
              <div className="notification-header">
                <span className="type">{item.type || 'general'}</span>
                <span className={`status ${item.isRead ? 'read' : 'unread'}`}>
                  {item.isRead ? 'Read' : 'Unread'}
                </span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.message}</p>
              {item.linkUrl && (
                <button className="view-details" onClick={() => {
                  // prefer using onOpenLink handler from parent to navigate to order view
                  if (onOpenLink) {
                    // extract orderId if link is like /orders/:id
                    const m = (item.linkUrl || '').match(/\/?orders\/?([0-9a-fA-F-]+)/)
                    const orderId = m ? m[1] : null
                    onOpenLink(orderId || item.linkUrl)
                  } else {
                    window.open(item.linkUrl, '_blank')
                  }
                }}>View details →</button>
              )}
              <div className="meta">
                <span>Priority: {item.priority || (item.metadata && item.metadata.priority) || 'normal'}</span>
                {createdAtStr && <span>{createdAtStr}</span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default Notifications

