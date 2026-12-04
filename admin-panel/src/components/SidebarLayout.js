import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.js';
import {
  loadAdminNotifications,
  loadAdminNotificationSettings,
  saveAdminNotifications,
  subscribeToAdminNotifications
} from '../services/adminNotificationService.js';
import { subscribeToCustomerChats } from '../services/pageService.js';
import '../css/SidebarLayout.css';

const formatNotificationTime = (value) => {
  const date = new Date(value || '');
  if (Number.isNaN(date.getTime())) return 'Vừa xong';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const MenuIcon = ({ name, size = 20 }) => {
  const icons = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    products: (
      <>
        <path d="M21 8l-9-5-9 5 9 5 9-5z" />
        <path d="M3 8v9l9 5 9-5V8M12 13v9" />
      </>
    ),
    categories: (
      <>
        <path d="M3 7h6l2 2h10v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
        <path d="M3 7V5a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v2" />
      </>
    ),
    seo: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M15.5 15.5L21 21M8 10.5h5M10.5 8v5" />
      </>
    ),
    orders: (
      <>
        <path d="M6 2h12a2 2 0 0 1 2 2v16H4V4a2 2 0 0 1 2-2z" />
        <path d="M8 7h8M8 11h8M8 15h5" />
      </>
    ),
    payment: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20M6 15h4" />
      </>
    ),
    customers: (
      <>
        <circle cx="9" cy="8" r="3" />
        <circle cx="17" cy="9" r="2" />
        <path d="M3 19c.5-4 3-6 6-6s5.5 2 6 6M14 14c3-.8 5.5.7 6.5 4" />
      </>
    ),
    banner: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <circle cx="8" cy="10" r="1.5" />
        <path d="M3 16l5-4 4 3 3-2 6 5" />
      </>
    ),
    megaphone: (
      <>
        <path d="M3 11v2a2 2 0 0 0 2 2h3l9 5V4L8 9H5a2 2 0 0 0-2 2z" />
        <path d="M8 15l1 5h4l-2-4M21 9v6" />
      </>
    ),
    voucher: (
      <>
        <path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6V8z" />
        <path d="M13 7v10M9.5 10l7 4" />
      </>
    ),
    loyalty: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M9 12l-2 8 5-3 5 3-2-8M8 5l-2-2M16 5l2-2" />
      </>
    ),
    flash: <path d="M13 2L4 14h7l-1 8 10-13h-7l0-7z" />,
    store: (
      <>
        <path d="M3 9l2-5h14l2 5" />
        <path d="M5 9v11h14V9M9 20v-6h6v6" />
        <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
      </>
    ),
    phone: (
      <>
        <path d="M6.5 3h3l1.5 5-2 2c1.5 3 3.5 5 6.5 6.5l2-2 4 1.5v3c0 1.1-.9 2-2 2C10 20 4 14 4 5.5c0-1.1.9-2.5 2.5-2.5z" />
      </>
    ),
    chat: (
      <>
        <path d="M21 15a3 3 0 0 1-3 3H9l-6 3v-5a3 3 0 0 1-1-2V6a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3v9z" />
        <path d="M7 8h10M7 12h7" />
      </>
    ),
    information: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7h.01" />
      </>
    ),
    news: (
      <>
        <path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5" />
        <path d="M2 6v12a2 2 0 0 0 2 2h16" />
      </>
    )
  };

  return (
    <svg
      className="menu-icon-svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name] || icons.dashboard}
    </svg>
  );
};

const countCustomerMessagesAwaitingReply = (chats) => chats.reduce((total, chat) => {
  const lastShopMessageIndex = chat.messages.reduce(
    (lastIndex, message, index) => message.sender === 'shop' ? index : lastIndex,
    -1
  );
  return total + chat.messages
    .slice(lastShopMessageIndex + 1)
    .filter((message) => message.sender === 'customer')
    .length;
}, 0);

const SidebarLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth > 768
  );
  const location = useLocation();
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState(loadAdminNotifications);
  const [notificationSettings, setNotificationSettings] = useState(loadAdminNotificationSettings);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [customerChatMessageCount, setCustomerChatMessageCount] = useState(0);
  const [customerChatCountError, setCustomerChatCountError] = useState('');

  const addNotification = useCallback((notification) => {
    setNotifications((current) => {
      if (current.some((item) => item.id === notification.id)) return current;
      return [notification, ...current].slice(0, 100);
    });
  }, []);

  useEffect(() => {
    saveAdminNotifications(notifications);
  }, [notifications]);

  useEffect(() => subscribeToAdminNotifications(
    notificationSettings,
    addNotification,
    () => setNotificationError('Một số thông báo chưa thể đồng bộ.')
  ), [notificationSettings, addNotification]);

  useEffect(() => subscribeToCustomerChats(
    (chats) => {
      setCustomerChatMessageCount(countCustomerMessagesAwaitingReply(chats));
      setCustomerChatCountError('');
    },
    (error) => {
      console.error('Không thể tải số tin nhắn khách hàng:', error);
      setCustomerChatCountError('Không thể tải số tin nhắn khách hàng.');
    }
  ), []);

  useEffect(() => {
    if (!isNotificationOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsNotificationOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isNotificationOpen]);

  const mainMenuItems = [
    { title: 'Dashboard', path: '/dashboard', icon: 'dashboard' },
    { title: 'Quản lý Sản phẩm', path: '/products', icon: 'products' },
    { title: 'Danh mục sản phẩm', path: '/categories', icon: 'categories' },
    { title: 'SEO & Google', path: '/seo', icon: 'seo' },
    { title: 'Quản lý Đơn hàng', path: '/orders', icon: 'orders' },
    { title: 'Cài đặt thanh toán', path: '/payment-settings', icon: 'payment' },
    { title: 'Tài khoản khách', path: '/customers', icon: 'customers' },
    { title: 'Quản lý Banner', path: '/banner', icon: 'banner' },
  ];
  const marketingItems = [
    { title: 'Quản lý Voucher', path: '/vouchers', icon: 'voucher' },
    { title: 'Tích điểm & hạng', path: '/loyalty', icon: 'loyalty' },
    { title: 'Flash Sale', path: '/flash-sales', icon: 'flash' },
    { title: 'Kênh TMĐT', path: '/marketplace-channels', icon: 'store' },
  ];
  const informationItems = [
    { title: 'Liên hệ cửa hàng', path: '/contact', icon: 'phone' },
    { title: 'Tin nhắn khách hàng', path: '/contact-messages', icon: 'chat' },
    { title: 'Giới thiệu cửa hàng', path: '/introduction', icon: 'information' },
    { title: 'Tin tức', path: '/news', icon: 'news' },
  ];
  const allMenuItems = [...mainMenuItems, ...marketingItems, ...informationItems];
  const [expandedGroups, setExpandedGroups] = useState(() => ({
    marketing: marketingItems.some((item) => item.path === location.pathname),
    information: informationItems.some((item) => item.path === location.pathname),
  }));

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  const toggleGroup = (group) => {
    if (!isSidebarOpen) {
      setIsSidebarOpen(true);
      setExpandedGroups((groups) => ({ ...groups, [group]: true }));
      return;
    }

    setExpandedGroups((groups) => ({ ...groups, [group]: !groups[group] }));
  };

  const renderMenuItems = (items) => items.map((item) => (
    <li key={item.path} className="nav-item">
      <Link
        to={item.path}
        className={`nav-link ${location.pathname === item.path ? 'active' : ''}`}
        onClick={() => {
          if (window.innerWidth <= 768) setIsSidebarOpen(false);
        }}
      >
        <span className="nav-icon"><MenuIcon name={item.icon} /></span>
        <span className="nav-text">{item.title}</span>
      </Link>
    </li>
  ));
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  const markAllNotificationsRead = () => {
    setNotifications((current) => current.map((notification) => ({ ...notification, read: true })));
  };

  const clearReadNotifications = () => {
    setNotifications((current) => current.filter((notification) => !notification.read));
  };

  return (
    <div className={`sidebar-layout ${isSidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="logo">
            <img src="/npfood-logo.png" alt="NP Food" className="logo-icon" />
            <span className="logo-text">
              <strong>NP FOOD</strong>
              <small>QUẢN TRỊ CỬA HÀNG</small>
            </span>
          </div>
          <button type="button" className="toggle-btn" onClick={toggleSidebar} aria-label="Thu gọn menu">
            {isSidebarOpen ? '◀' : '▶'}
          </button>
        </div>

        <nav className="sidebar-nav">
          <ul className="nav-list">
            {renderMenuItems(mainMenuItems)}
            {[
              { key: 'marketing', title: 'Marketing', icon: 'megaphone', items: marketingItems },
              { key: 'information', title: 'Thông tin', icon: 'information', items: informationItems },
            ].map((group) => {
              const isActive = group.items.some((item) => item.path === location.pathname);
              const isExpanded = expandedGroups[group.key];

              return (
                <li key={group.key} className="nav-group">
                  <button
                    type="button"
                    className={`nav-link nav-group-toggle ${isActive ? 'active' : ''}`}
                    aria-expanded={isExpanded}
                    aria-controls={`${group.key}-menu`}
                    onClick={() => toggleGroup(group.key)}
                  >
                    <span className="nav-icon"><MenuIcon name={group.icon} /></span>
                    <span className="nav-text">{group.title}</span>
                    <span className="nav-group-chevron" aria-hidden="true">
                      {isExpanded ? '⌄' : '›'}
                    </span>
                  </button>
                  {isExpanded && (
                    <ul id={`${group.key}-menu`} className="nav-sublist">
                      {renderMenuItems(group.items)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="sidebar-footer">
          <div className="user-info">
            <div className="user-avatar">{user?.displayName?.[0]?.toUpperCase() || '👤'}</div>
            <div className="user-details">
              <span className="user-name">{user?.displayName || user?.email || 'Admin'}</span>
              <span className="user-role">Administrator</span>
            </div>
          </div>
          <button type="button" className="sidebar-logout" onClick={logout}>Đăng xuất</button>
        </div>
      </aside>

      {isSidebarOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Đóng menu"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className="main-content">
        <header className="top-header">
          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label={isSidebarOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={isSidebarOpen}
            onClick={toggleSidebar}
          >
            ☰
          </button>
          <div className="header-left">
            <h1 className="page-title">
              {location.pathname === '/settings'
                ? 'Cài đặt thông báo'
                : allMenuItems.find((item) => item.path === location.pathname)?.title || 'Dashboard'}
            </h1>
          </div>
          <div className="header-right">
            <div className="header-actions">
              <Link
                to="/contact-messages"
                className="action-btn customer-chat-header-trigger"
                title={customerChatCountError || 'Tin nhắn khách hàng'}
                aria-label={customerChatCountError || `Tin nhắn khách hàng, ${customerChatMessageCount} tin đang chờ trả lời`}
              >
                <span aria-hidden="true">💬</span>
                <span className="customer-chat-header-label">Tin nhắn khách hàng</span>
                {customerChatMessageCount > 0 && (
                  <span className="notification-badge">
                    {customerChatMessageCount > 99 ? '99+' : customerChatMessageCount}
                  </span>
                )}
              </Link>
              <div className="notification-menu-wrap">
                <button
                  type="button"
                  className="action-btn notification-trigger"
                  aria-label={unreadCount ? `Thông báo, ${unreadCount} chưa đọc` : 'Thông báo'}
                  aria-expanded={isNotificationOpen}
                  aria-controls="admin-notification-menu"
                  onClick={() => setIsNotificationOpen((isOpen) => !isOpen)}
                >
                  <span aria-hidden="true">🔔</span>
                  {unreadCount > 0 && (
                    <span className="notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
                  )}
                </button>
                {isNotificationOpen && (
                  <section
                    className="admin-notification-panel"
                    id="admin-notification-menu"
                    aria-label="Danh sách thông báo"
                  >
                    <div className="admin-notification-header">
                      <div>
                        <h2>Thông báo</h2>
                        <small>{unreadCount} thông báo chưa đọc</small>
                      </div>
                      <div className="admin-notification-header-actions">
                        <button type="button" onClick={markAllNotificationsRead} disabled={unreadCount === 0}>
                          Đọc hết
                        </button>
                        <button
                          type="button"
                          onClick={clearReadNotifications}
                          disabled={notifications.every((notification) => !notification.read)}
                          aria-label="Xóa thông báo đã đọc"
                        >
                          Xóa đã đọc
                        </button>
                      </div>
                    </div>
                    {notificationError && (
                      <p className="admin-notification-error" role="status">{notificationError}</p>
                    )}
                    {notifications.length === 0 ? (
                      <div className="admin-notification-empty">
                        <span aria-hidden="true">🔕</span>
                        <p>Chưa có thông báo mới.</p>
                      </div>
                    ) : (
                      <ul className="admin-notification-list">
                        {notifications.map((notification) => (
                          <li key={notification.id}>
                            <Link
                              to={notification.link}
                              className={`admin-notification-item ${notification.read ? 'read' : 'unread'}`}
                              onClick={() => {
                                setNotifications((current) => current.map((item) => item.id === notification.id
                                  ? { ...item, read: true }
                                  : item));
                                setIsNotificationOpen(false);
                              }}
                            >
                              <span className={`admin-notification-icon ${notification.type}`} aria-hidden="true">
                                {notification.type === 'order' ? '🧾' : notification.type === 'contact' ? '✉️' : '📦'}
                              </span>
                              <span className="admin-notification-copy">
                                <strong>{notification.title}</strong>
                                <small>{notification.message}</small>
                                <time>{formatNotificationTime(notification.createdAt)}</time>
                              </span>
                              {!notification.read && <span className="admin-notification-unread-dot" aria-label="Chưa đọc" />}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </div>
              <Link to="/settings" className="action-btn" title="Cài đặt thông báo" aria-label="Cài đặt thông báo">
                ⚙️
              </Link>
            </div>
          </div>
        </header>

        <div className="content-area">
          <Outlet context={{ notificationSettings, setNotificationSettings }} />
        </div>
      </main>
    </div>
  );
};

export default SidebarLayout;
