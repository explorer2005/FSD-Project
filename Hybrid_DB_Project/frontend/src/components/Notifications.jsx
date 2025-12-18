import { useState, useEffect } from 'react'
import './Notifications.css'
import axios from 'axios'

function Notifications({ onOpenLink, userId: loggedInUserId, username }) {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)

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
            // Increment unread count for new notification
            setUnreadCount(prev => prev + 1)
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
      fetchUnreadCount()
    }
  }, [loggedInUserId])

  const fetchUnreadCount = async () => {
    if (!loggedInUserId) return
    try {
      const response = await axios.get(`http://localhost:4000/api/notifications/${encodeURIComponent(loggedInUserId)}/unread-count`)
      setUnreadCount(response.data.count || 0)
    } catch (err) {
      console.error('Failed to fetch unread count:', err)
    }
  }

  const markAsRead = async (notificationId) => {
    console.log('Marking as read:', notificationId)
    try {
      const response = await axios.patch(`http://localhost:4000/api/notifications/${notificationId}/read`)
      console.log('Mark as read response:', response.data)
      // Update local state
      setNotifications(prev => prev.map(n => 
        n.id === notificationId ? { ...n, isRead: true } : n
      ))
      setUnreadCount(prev => Math.max(0, prev - 1))
    } catch (err) {
      console.error('Failed to mark as read:', err)
      console.error('Error response:', err.response?.data)
      alert('Failed to mark as read: ' + (err.response?.data?.error || err.message))
    }
  }

  const markAllAsRead = async () => {
    if (!loggedInUserId) return
    try {
      await axios.patch(`http://localhost:4000/api/notifications/${encodeURIComponent(loggedInUserId)}/read-all`)
      // Update all to read
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
      setUnreadCount(0)
    } catch (err) {
      console.error('Failed to mark all as read:', err)
      alert('Failed to mark all as read')
    }
  }

  const deleteNotification = async (notificationId) => {
    if (!confirm('Delete this notification?')) return
    
    // Check if notification is unread BEFORE deleting
    const notificationToDelete = notifications.find(n => n.id === notificationId)
    const wasUnread = notificationToDelete && !notificationToDelete.isRead
    
    try {
      const response = await axios.delete(`http://localhost:4000/api/notifications/${notificationId}`)
      console.log('Delete response:', response.data)
      
      // Remove from local state
      setNotifications(prev => prev.filter(n => n.id !== notificationId))
      
      // Update unread count if it was unread
      if (wasUnread) {
        setUnreadCount(prev => Math.max(0, prev - 1))
      }
    } catch (err) {
      console.error('Failed to delete notification:', err)
      console.error('Error details:', err.response?.data)
      alert('Failed to delete notification: ' + (err.response?.data?.error || err.message))
    }
  }

  return (
    <div className="notifications">
      <div className="notifications-header">
        <div>
          <h2>My Notifications {unreadCount > 0 && <span className="unread-badge">{unreadCount}</span>}</h2>
          <p>Live notifications for {username} — real-time updates enabled</p>
        </div>
        <div className="user-input">
          <button onClick={() => fetchNotifications()}>Refresh</button>
          {unreadCount > 0 && (
            <button onClick={markAllAsRead} className="mark-all-read">Mark All as Read</button>
          )}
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
          // Debug log
          if (!item.id) {
            console.warn('Notification missing id:', item)
          }
          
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
            <div key={item.id} className={`notification-card ${item.priority || 'normal'} ${item.isRead ? 'read' : 'unread'}`}>
              <div className="notification-header">
                <span className="type">{item.type || 'general'}</span>
                <span className={`status ${item.isRead ? 'read' : 'unread'}`}>
                  {item.isRead ? '✓ Read' : '● Unread'}
                </span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.message}</p>
              <div className="notification-actions">
                {item.linkUrl && (
                  <button className="view-details" onClick={() => {
                    // Mark as read when clicking
                    if (!item.isRead) {
                      markAsRead(item.id)
                    }
                    // Navigate to link
                    if (onOpenLink) {
                      const m = (item.linkUrl || '').match(/\/?orders\/?([0-9a-fA-F-]+)/)
                      const orderId = m ? m[1] : null
                      onOpenLink(orderId || item.linkUrl)
                    } else {
                      window.open(item.linkUrl, '_blank')
                    }
                  }}>View Details →</button>
                )}
                {!item.isRead && (
                  <button className="mark-read-btn" onClick={() => markAsRead(item.id)}>
                    Mark as Read
                  </button>
                )}
                <button className="delete-btn" onClick={() => deleteNotification(item.id)}>
                  Delete
                </button>
              </div>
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

