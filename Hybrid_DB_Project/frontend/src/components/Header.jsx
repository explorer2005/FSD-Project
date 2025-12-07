import './Header.css'

function Header({ user, onLogout }) {
  return (
    <header className="header">
      <div className="header-content">
        <div>
          <h1>🔄 Hybrid DB Project</h1>
          <p>PostgreSQL + Firebase Integration</p>
        </div>
        {user && (
          <div className="user-info">
            <span className="user-role">{user.role.toUpperCase()}</span>
            <span className="user-name">{user.full_name || user.username}</span>
            <button onClick={onLogout} className="btn-logout">Logout</button>
          </div>
        )}
      </div>
    </header>
  )
}

export default Header


