// app.js
// Nexus Messaging App - Frontend JavaScript
// Handles auth, socket.io real-time messaging, DMs, groups, friends

// =============================================
// CONFIGURATION
// =============================================
// ⚠️  Replace this with your actual Render backend URL after deploying
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:5000'
  : 'https://YOUR-APP-NAME.onrender.com'; // <-- UPDATE THIS

// =============================================
// APP STATE
// =============================================
const state = {
  token: localStorage.getItem('nexus_token') || null,
  user: null,
  socket: null,
  activeChat: null, // { type: 'dm'|'group', id, name }
  friends: [],
  groups: [],
  unreadCounts: {},
  typingTimers: {},
};

// =============================================
// UTILITY FUNCTIONS
// =============================================

/** Make an authenticated API request */
async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
    ...options.headers,
  };
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

/** Format a timestamp for display */
function formatTime(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' +
    date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Show a brief notification toast */
function showToast(title, body, onClick) {
  const toast = document.getElementById('notification-toast');
  document.getElementById('toast-title').textContent = title;
  document.getElementById('toast-body').textContent = body;
  toast.classList.remove('hidden');
  toast.onclick = () => { toast.classList.add('hidden'); if (onClick) onClick(); };
  setTimeout(() => toast.classList.add('hidden'), 4000);
}

/** Show/hide error message in a form */
function showError(elementId, message) {
  const el = document.getElementById(elementId);
  el.textContent = message;
  el.classList.remove('hidden');
}

function clearError(elementId) {
  const el = document.getElementById(elementId);
  el.textContent = '';
  el.classList.add('hidden');
}

function showSuccess(elementId, message) {
  const el = document.getElementById(elementId);
  el.textContent = message;
  el.classList.remove('hidden');
}

/** Get initials for avatar from name */
function getInitials(name) {
  return name ? name.charAt(0).toUpperCase() : '?';
}

/** Open a modal */
function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

/** Close a modal */
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// =============================================
// AUTHENTICATION
// =============================================

/** Switch between login and signup tabs */
function initAuthTabs() {
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const formId = tab.dataset.tab + '-form';
      document.querySelectorAll('.auth-form').forEach(f => {
        f.classList.remove('active');
        f.classList.add('hidden');
      });
      document.getElementById(formId).classList.remove('hidden');
      document.getElementById(formId).classList.add('active');
    });
  });
}

/** Handle login form submission */
async function handleLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const btn = document.getElementById('login-btn');

  clearError('login-error');
  if (!username || !password) {
    showError('login-error', 'Please enter username and password.');
    return;
  }

  btn.disabled = true;
  btn.querySelector('span').textContent = 'Signing in...';
  btn.querySelector('.btn-loader').classList.remove('hidden');

  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('nexus_token', data.token);
    initChatScreen();
  } catch (err) {
    showError('login-error', err.message);
  } finally {
    btn.disabled = false;
    btn.querySelector('span').textContent = 'Sign In';
    btn.querySelector('.btn-loader').classList.add('hidden');
  }
}

/** Handle signup form submission */
async function handleSignup() {
  const username = document.getElementById('signup-username').value.trim();
  const password = document.getElementById('signup-password').value;
  const btn = document.getElementById('signup-btn');

  clearError('signup-error');
  if (!username || !password) {
    showError('signup-error', 'Please fill in all fields.');
    return;
  }

  btn.disabled = true;
  btn.querySelector('span').textContent = 'Creating account...';
  btn.querySelector('.btn-loader').classList.remove('hidden');

  try {
    const data = await api('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('nexus_token', data.token);
    initChatScreen();
  } catch (err) {
    showError('signup-error', err.message);
  } finally {
    btn.disabled = false;
    btn.querySelector('span').textContent = 'Create Account';
    btn.querySelector('.btn-loader').classList.add('hidden');
  }
}

/** Log out */
function logout() {
  if (state.socket) state.socket.disconnect();
  state.token = null;
  state.user = null;
  state.activeChat = null;
  localStorage.removeItem('nexus_token');
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('auth-screen').classList.add('active');
  document.getElementById('chat-screen').classList.add('hidden');
}

// =============================================
// SOCKET.IO
// =============================================

/** Initialize Socket.IO connection */
function initSocket() {
  state.socket = io(API_URL, {
    auth: { token: state.token },
    reconnectionAttempts: 5,
  });

  state.socket.on('connect', () => {
    console.log('✅ Socket connected');
  });

  state.socket.on('connect_error', (err) => {
    console.error('Socket connection error:', err.message);
  });

  // Receive a DM
  state.socket.on('receive_dm', (message) => {
    handleIncomingDM(message);
  });

  // Confirmation that your DM was saved and sent
  state.socket.on('dm_sent', (message) => {
    // If we're viewing this conversation, render it
    if (state.activeChat?.type === 'dm' && state.activeChat?.id === message.recipient) {
      appendMessage(message, true);
    }
  });

  // Receive a group message
  state.socket.on('receive_group_message', (message) => {
    handleIncomingGroupMessage(message);
  });

  // Typing indicators
  state.socket.on('user_typing', (data) => {
    const isDMChat = state.activeChat?.type === 'dm' && state.activeChat?.id === data.userId?.toString();
    const isGroupChat = state.activeChat?.type === 'group' && state.activeChat?.id === data.groupId?.toString();
    if (isDMChat || isGroupChat) {
      showTypingIndicator(data.username);
    }
  });

  state.socket.on('user_stop_typing', () => {
    hideTypingIndicator();
  });

  // Online status updates
  state.socket.on('friend_online', (data) => {
    updateFriendStatus(data.userId, true);
  });

  state.socket.on('friend_offline', (data) => {
    updateFriendStatus(data.userId, false, data.lastSeen);
  });

  state.socket.on('online_users', (userIds) => {
    // Update all friend statuses
    state.friends.forEach(friend => {
      const isOnline = userIds.includes(friend._id.toString());
      updateFriendStatus(friend._id, isOnline);
    });
  });

  state.socket.on('error', (err) => {
    console.error('Socket error:', err.message);
  });
}

// =============================================
// INCOMING MESSAGE HANDLERS
// =============================================

function handleIncomingDM(message) {
  const senderId = message.sender._id.toString();
  const isCurrentChat = state.activeChat?.type === 'dm' && state.activeChat?.id === senderId;

  if (isCurrentChat) {
    appendMessage(message, false);
    scrollToBottom();
  } else {
    // Increment unread count
    state.unreadCounts[senderId] = (state.unreadCounts[senderId] || 0) + 1;
    renderFriendList();
    // Show notification
    showToast(message.sender.username, message.content, () => {
      openDMChat(senderId, message.sender.username);
    });
  }
}

function handleIncomingGroupMessage(message) {
  const groupId = message.group.toString();
  const isCurrentChat = state.activeChat?.type === 'group' && state.activeChat?.id === groupId;

  if (isCurrentChat && message.sender._id.toString() !== state.user._id.toString()) {
    appendMessage(message, false);
    scrollToBottom();
  } else if (!isCurrentChat) {
    // Show notification
    const group = state.groups.find(g => g._id.toString() === groupId);
    if (group && message.sender._id.toString() !== state.user._id.toString()) {
      showToast(`#${group.name}`, `${message.sender.username}: ${message.content}`, () => {
        openGroupChat(groupId, group.name, group.members);
      });
    }
  }
}

// =============================================
// CHAT SCREEN INITIALIZATION
// =============================================

/** Called after successful login - load data and set up UI */
async function initChatScreen() {
  document.getElementById('auth-screen').classList.remove('active');
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('chat-screen').classList.remove('hidden');

  // Set user info in rail
  document.getElementById('rail-avatar').textContent = getInitials(state.user.username);

  // Load friends and groups in parallel
  await Promise.all([loadFriends(), loadGroups()]);

  // Connect socket
  initSocket();

  // Render initial view
  renderFriendList();
  renderGroupList();
}

/** Load friends from API */
async function loadFriends() {
  try {
    const data = await api('/api/users/friends');
    state.friends = data.friends;
  } catch (err) {
    console.error('Failed to load friends:', err);
  }
}

/** Load groups from API */
async function loadGroups() {
  try {
    const data = await api('/api/groups');
    state.groups = data.groups;
  } catch (err) {
    console.error('Failed to load groups:', err);
  }
}

// =============================================
// NAVIGATION RAIL
// =============================================

function initNavRail() {
  const panels = {
    'nav-dms': 'panel-dms',
    'nav-groups': 'panel-groups',
    'nav-friends': 'panel-friends',
  };

  Object.keys(panels).forEach(btnId => {
    document.getElementById(btnId).addEventListener('click', () => {
      // Update active rail button
      document.querySelectorAll('.rail-btn').forEach(b => b.classList.remove('active'));
      document.getElementById(btnId).classList.add('active');

      // Show correct panel
      Object.values(panels).forEach(panelId => {
        document.getElementById(panelId).classList.add('hidden');
      });
      document.getElementById(panels[btnId]).classList.remove('hidden');
    });
  });
}

// =============================================
// FRIEND LIST RENDERING
// =============================================

/** Render friend list in the DMs sidebar */
function renderFriendList() {
  const list = document.getElementById('dm-list');
  if (!state.friends.length) {
    list.innerHTML = '<div class="empty-state">No conversations yet.<br/>Add a friend to start chatting!</div>';
    return;
  }

  list.innerHTML = state.friends.map(friend => {
    const unread = state.unreadCounts[friend._id.toString()] || 0;
    const isActive = state.activeChat?.type === 'dm' && state.activeChat?.id === friend._id.toString();
    return `
      <div class="channel-item ${isActive ? 'active' : ''}" data-friend-id="${friend._id}" data-friend-name="${friend.username}">
        <div class="channel-avatar">
          ${getInitials(friend.username)}
          <div class="status-pip ${friend.isOnline ? 'online' : 'offline'}"></div>
        </div>
        <div class="channel-info">
          <div class="channel-name">${friend.username}</div>
          <div class="channel-preview">${friend.isOnline ? 'Online' : 'Offline'}</div>
        </div>
        ${unread > 0 ? `<div class="channel-meta"><div class="unread-badge">${unread}</div></div>` : ''}
      </div>
    `;
  }).join('');

  // Attach click handlers
  list.querySelectorAll('.channel-item').forEach(item => {
    item.addEventListener('click', () => {
      const friendId = item.dataset.friendId;
      const friendName = item.dataset.friendName;
      openDMChat(friendId, friendName);
    });
  });
}

/** Render friends in the friends panel */
function renderFriendsPanel() {
  const list = document.getElementById('friends-list');
  if (!state.friends.length) {
    list.innerHTML = '<div class="empty-state">No friends yet.<br/>Search for users above!</div>';
    return;
  }

  list.innerHTML = state.friends.map(friend => `
    <div class="friends-list-item" data-friend-id="${friend._id}" data-friend-name="${friend.username}">
      <div class="channel-avatar">
        ${getInitials(friend.username)}
        <div class="status-pip ${friend.isOnline ? 'online' : 'offline'}"></div>
      </div>
      <div class="channel-info">
        <div class="channel-name">${friend.username}</div>
        <div class="channel-preview">${friend.isOnline ? 'Online' : 'Offline'}</div>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.friends-list-item').forEach(item => {
    item.addEventListener('click', () => {
      openDMChat(item.dataset.friendId, item.dataset.friendName);
      // Switch to DMs panel
      document.getElementById('nav-dms').click();
    });
  });
}

/** Render group list */
function renderGroupList() {
  const list = document.getElementById('group-list');
  if (!state.groups.length) {
    list.innerHTML = '<div class="empty-state">No groups yet.<br/>Create one to get started!</div>';
    return;
  }

  list.innerHTML = state.groups.map(group => {
    const isActive = state.activeChat?.type === 'group' && state.activeChat?.id === group._id.toString();
    return `
      <div class="channel-item ${isActive ? 'active' : ''}" data-group-id="${group._id}" data-group-name="${group.name}">
        <div class="channel-avatar" style="font-size:12px">#</div>
        <div class="channel-info">
          <div class="channel-name">${group.name}</div>
          <div class="channel-preview">${group.members.length} members</div>
        </div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.channel-item').forEach(item => {
    item.addEventListener('click', () => {
      const group = state.groups.find(g => g._id.toString() === item.dataset.groupId);
      openGroupChat(item.dataset.groupId, item.dataset.groupName, group?.members || []);
    });
  });
}

/** Update a friend's online status in the UI */
function updateFriendStatus(userId, isOnline, lastSeen) {
  const friend = state.friends.find(f => f._id.toString() === userId.toString());
  if (friend) {
    friend.isOnline = isOnline;
    if (lastSeen) friend.lastSeen = lastSeen;
  }

  // Update in UI
  const statusPips = document.querySelectorAll(`[data-friend-id="${userId}"] .status-pip`);
  statusPips.forEach(pip => {
    pip.className = `status-pip ${isOnline ? 'online' : 'offline'}`;
  });

  // Update active chat status if relevant
  if (state.activeChat?.type === 'dm' && state.activeChat?.id === userId.toString()) {
    const dot = document.getElementById('chat-status-dot');
    const text = document.getElementById('chat-status-text');
    dot.className = `status-dot ${isOnline ? 'online' : ''}`;
    text.textContent = isOnline ? 'Online' : 'Offline';
  }
}

// =============================================
// OPEN CHAT
// =============================================

/** Open a DM conversation */
async function openDMChat(friendId, friendName) {
  state.activeChat = { type: 'dm', id: friendId, name: friendName };

  // Clear unread count
  delete state.unreadCounts[friendId];
  renderFriendList();

  // Show chat view
  document.getElementById('welcome-screen').classList.add('hidden');
  const chatView = document.getElementById('chat-view');
  chatView.classList.remove('hidden');

  // Update chat header
  document.getElementById('chat-avatar').textContent = getInitials(friendName);
  document.getElementById('chat-name').textContent = friendName;
  document.getElementById('chat-info-btn').style.display = 'none';

  // Check online status
  const friend = state.friends.find(f => f._id.toString() === friendId);
  const isOnline = friend?.isOnline || false;
  document.getElementById('chat-status-dot').className = `status-dot ${isOnline ? 'online' : ''}`;
  document.getElementById('chat-status-text').textContent = isOnline ? 'Online' : 'Offline';

  // Update start info
  document.getElementById('start-avatar').textContent = getInitials(friendName);
  document.getElementById('start-name').textContent = friendName;
  document.getElementById('start-desc').textContent = `This is the beginning of your direct message history with ${friendName}`;

  // Load message history
  document.getElementById('messages-list').innerHTML = '';
  try {
    const data = await api(`/api/messages/dm/${friendId}`);
    renderMessages(data.messages);
  } catch (err) {
    console.error('Failed to load DM history:', err);
  }

  scrollToBottom();
  document.getElementById('message-input').focus();
}

/** Open a group chat */
async function openGroupChat(groupId, groupName, members) {
  state.activeChat = { type: 'group', id: groupId, name: groupName, members };

  // Make sure we're in the group socket room
  state.socket?.emit('join_group', groupId);

  renderGroupList();

  // Show chat view
  document.getElementById('welcome-screen').classList.add('hidden');
  const chatView = document.getElementById('chat-view');
  chatView.classList.remove('hidden');

  // Update header
  document.getElementById('chat-avatar').textContent = '#';
  document.getElementById('chat-avatar').style.fontSize = '16px';
  document.getElementById('chat-name').textContent = groupName;
  document.getElementById('chat-status-dot').style.display = 'none';
  document.getElementById('chat-status-text').textContent = `${members.length} members`;
  document.getElementById('chat-info-btn').style.display = 'flex';

  // Update start info
  document.getElementById('start-avatar').textContent = '#';
  document.getElementById('start-name').textContent = groupName;
  document.getElementById('start-desc').textContent = `Beginning of #${groupName} group chat`;

  // Load message history
  document.getElementById('messages-list').innerHTML = '';
  try {
    const data = await api(`/api/messages/group/${groupId}`);
    renderMessages(data.messages);
  } catch (err) {
    console.error('Failed to load group history:', err);
  }

  scrollToBottom();
  document.getElementById('message-input').focus();
}

// =============================================
// MESSAGE RENDERING
// =============================================

let lastSenderId = null;

/** Render a list of historical messages */
function renderMessages(messages) {
  const list = document.getElementById('messages-list');
  list.innerHTML = '';
  lastSenderId = null;
  messages.forEach(msg => {
    const el = createMessageElement(msg);
    list.appendChild(el);
    lastSenderId = msg.sender._id.toString();
  });
}

/** Append a single new message (real-time) */
function appendMessage(message, isSent) {
  const list = document.getElementById('messages-list');
  const el = createMessageElement(message);
  list.appendChild(el);
  lastSenderId = message.sender._id.toString();
  scrollToBottom();
}

/** Create a message DOM element */
function createMessageElement(message) {
  const isMe = message.sender._id.toString() === state.user._id.toString();
  const isContinuation = lastSenderId === message.sender._id.toString();

  const row = document.createElement('div');
  row.className = `message-row ${isMe ? 'is-me' : ''} ${isContinuation ? 'msg-continuation' : ''}`;
  row.dataset.messageId = message._id;

  row.innerHTML = `
    <div class="msg-avatar ${isMe ? 'me' : ''}">${getInitials(message.sender.username)}</div>
    <div class="msg-content">
      <div class="msg-header">
        <span class="msg-username">${message.sender.username}</span>
        <span class="msg-time">${formatTime(message.createdAt)}</span>
      </div>
      <div class="msg-bubble">${escapeHtml(message.content)}</div>
    </div>
  `;

  return row;
}

/** Escape HTML to prevent XSS */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

/** Scroll messages to bottom */
function scrollToBottom() {
  const area = document.getElementById('messages-area');
  area.scrollTop = area.scrollHeight;
}

// =============================================
// TYPING INDICATOR
// =============================================

let typingDisplayTimer = null;

function showTypingIndicator(username) {
  const indicator = document.getElementById('typing-indicator');
  document.getElementById('typing-text').textContent = `${username} is typing...`;
  indicator.classList.remove('hidden');
  scrollToBottom();
  // Auto-hide after 3 seconds
  clearTimeout(typingDisplayTimer);
  typingDisplayTimer = setTimeout(hideTypingIndicator, 3000);
}

function hideTypingIndicator() {
  document.getElementById('typing-indicator').classList.add('hidden');
}

// =============================================
// SEND MESSAGE
// =============================================

/** Send a message (DM or group) */
function sendMessage() {
  const input = document.getElementById('message-input');
  const content = input.value.trim();

  if (!content || !state.activeChat) return;

  if (state.activeChat.type === 'dm') {
    state.socket.emit('send_dm', {
      recipientId: state.activeChat.id,
      content,
    });
    // Optimistically render the message immediately
    const optimisticMsg = {
      _id: `temp-${Date.now()}`,
      sender: { _id: state.user._id, username: state.user.username },
      recipient: state.activeChat.id,
      content,
      type: 'dm',
      createdAt: new Date().toISOString(),
    };
    appendMessage(optimisticMsg, true);
  } else if (state.activeChat.type === 'group') {
    state.socket.emit('send_group_message', {
      groupId: state.activeChat.id,
      content,
    });
    // Optimistic render for group messages too
    const optimisticMsg = {
      _id: `temp-${Date.now()}`,
      sender: { _id: state.user._id, username: state.user.username },
      group: state.activeChat.id,
      content,
      type: 'group',
      createdAt: new Date().toISOString(),
    };
    appendMessage(optimisticMsg, true);
  }

  input.value = '';
  autoResizeTextarea(input);

  // Stop typing indicator
  if (state.activeChat.type === 'dm') {
    state.socket.emit('typing_stop', { recipientId: state.activeChat.id });
  } else {
    state.socket.emit('typing_stop', { groupId: state.activeChat.id });
  }
}

/** Auto-resize textarea as user types */
function autoResizeTextarea(textarea) {
  textarea.style.height = 'auto';
  textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
}

// =============================================
// FRIENDS MANAGEMENT
// =============================================

/** Search for users to add as friends */
async function searchUsers(query) {
  if (!query.trim()) {
    document.getElementById('search-results').classList.add('hidden');
    return;
  }

  try {
    const data = await api(`/api/users/search?q=${encodeURIComponent(query)}`);
    const results = document.getElementById('search-results');

    if (!data.users.length) {
      results.innerHTML = '<div style="padding:12px;color:var(--text-muted);font-size:12px;">No users found</div>';
    } else {
      results.innerHTML = data.users.map(user => `
        <div class="search-result-item" data-user-id="${user._id}" data-username="${user.username}">
          <div class="channel-avatar" style="width:28px;height:28px;font-size:11px">${getInitials(user.username)}</div>
          <span style="font-size:13px">${user.username}</span>
          <div class="member-status ${user.isOnline ? 'online' : ''}"></div>
        </div>
      `).join('');

      results.querySelectorAll('.search-result-item').forEach(item => {
        item.addEventListener('click', () => {
          document.getElementById('add-friend-input').value = item.dataset.username;
          results.classList.add('hidden');
          openModal('add-friend-modal');
        });
      });
    }

    results.classList.remove('hidden');
  } catch (err) {
    console.error('Search error:', err);
  }
}

/** Add a friend by username */
async function addFriend(username) {
  clearError('add-friend-error');
  const el = document.getElementById('add-friend-success');
  el.classList.add('hidden');

  try {
    const data = await api('/api/users/friends/add', {
      method: 'POST',
      body: JSON.stringify({ username }),
    });

    // Update local state
    state.friends.push(data.friend);
    renderFriendList();
    renderFriendsPanel();

    showSuccess('add-friend-success', `${data.friend.username} added as a friend!`);
    document.getElementById('add-friend-input').value = '';

    // Join any group rooms they might share
    if (state.socket) {
      state.groups.forEach(g => {
        if (g.members.some(m => m._id?.toString() === data.friend._id?.toString())) {
          state.socket.emit('join_group', g._id);
        }
      });
    }
  } catch (err) {
    showError('add-friend-error', err.message);
  }
}

// =============================================
// GROUP MANAGEMENT
// =============================================

/** Populate friend checkboxes in create group modal */
function populateFriendCheckboxes(containerId) {
  const container = document.getElementById(containerId);
  if (!state.friends.length) {
    container.innerHTML = '<div class="empty-state" style="padding:8px;font-size:12px">Add some friends first!</div>';
    return;
  }
  container.innerHTML = state.friends.map(friend => `
    <label class="friend-checkbox-item">
      <input type="checkbox" value="${friend._id}" name="group-member" />
      <div class="channel-avatar" style="width:28px;height:28px;font-size:11px">${getInitials(friend.username)}</div>
      <span style="font-size:13px">${friend.username}</span>
    </label>
  `).join('');
}

/** Create a new group */
async function createGroup() {
  const name = document.getElementById('group-name-input').value.trim();
  const description = document.getElementById('group-desc-input').value.trim();
  clearError('create-group-error');

  if (!name) {
    showError('create-group-error', 'Group name is required.');
    return;
  }

  const memberIds = Array.from(
    document.querySelectorAll('#friends-checkboxes input[name="group-member"]:checked')
  ).map(cb => cb.value);

  try {
    const data = await api('/api/groups', {
      method: 'POST',
      body: JSON.stringify({ name, description, memberIds }),
    });

    state.groups.push(data.group);
    renderGroupList();

    // Join socket room for this group
    if (state.socket) state.socket.emit('join_group', data.group._id);

    closeModal('create-group-modal');
    document.getElementById('group-name-input').value = '';
    document.getElementById('group-desc-input').value = '';

    // Open the new group chat
    openGroupChat(data.group._id, data.group.name, data.group.members);
    document.getElementById('nav-groups').click();
  } catch (err) {
    showError('create-group-error', err.message);
  }
}

/** Show group info modal */
async function showGroupInfo() {
  if (!state.activeChat || state.activeChat.type !== 'group') return;

  try {
    const data = await api(`/api/groups/${state.activeChat.id}`);
    const group = data.group;

    document.getElementById('group-info-name').textContent = group.name;

    // Render members
    const membersList = document.getElementById('group-members-list');
    membersList.innerHTML = group.members.map(m => `
      <div class="member-item">
        <div class="channel-avatar" style="width:28px;height:28px;font-size:11px">${getInitials(m.username)}</div>
        <span style="font-size:13px;flex:1">${m.username}${m._id.toString() === group.createdBy._id?.toString() ? ' 👑' : ''}</span>
        <div class="member-status ${m.isOnline ? 'online' : ''}"></div>
      </div>
    `).join('');

    // Show friends who aren't in the group yet (for adding)
    const memberIds = group.members.map(m => m._id.toString());
    const addableFriends = state.friends.filter(f => !memberIds.includes(f._id.toString()));
    const addableContainer = document.getElementById('addable-friends');
    const addSection = document.getElementById('add-member-section');

    if (addableFriends.length) {
      addSection.style.display = '';
      addableContainer.innerHTML = addableFriends.map(friend => `
        <label class="friend-checkbox-item">
          <input type="checkbox" value="${friend._id}" name="add-member" />
          <div class="channel-avatar" style="width:28px;height:28px;font-size:11px">${getInitials(friend.username)}</div>
          <span style="font-size:13px">${friend.username}</span>
        </label>
      `).join('');
    } else {
      addSection.style.display = 'none';
    }

    openModal('group-info-modal');
  } catch (err) {
    console.error('Failed to load group info:', err);
  }
}

/** Add selected members to group */
async function addMembersToGroup() {
  const selectedIds = Array.from(
    document.querySelectorAll('#addable-friends input[name="add-member"]:checked')
  ).map(cb => cb.value);

  if (!selectedIds.length) return;

  for (const userId of selectedIds) {
    try {
      await api(`/api/groups/${state.activeChat.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId }),
      });
    } catch (err) {
      console.error('Failed to add member:', err);
    }
  }

  closeModal('group-info-modal');
  await loadGroups();
  renderGroupList();
}

/** Leave the current group */
async function leaveGroup() {
  if (!state.activeChat || state.activeChat.type !== 'group') return;

  if (!confirm('Are you sure you want to leave this group?')) return;

  try {
    await api(`/api/groups/${state.activeChat.id}/leave`, { method: 'DELETE' });

    // Remove from local state
    state.groups = state.groups.filter(g => g._id.toString() !== state.activeChat.id);
    renderGroupList();

    // Close modal and reset chat
    closeModal('group-info-modal');
    state.activeChat = null;
    document.getElementById('chat-view').classList.add('hidden');
    document.getElementById('welcome-screen').classList.remove('hidden');
  } catch (err) {
    console.error('Failed to leave group:', err);
  }
}

// =============================================
// AUTO-LOGIN (if token exists)
// =============================================

async function tryAutoLogin() {
  if (!state.token) return false;
  try {
    const data = await api('/api/auth/me');
    state.user = data.user;
    state.friends = data.user.friends || [];
    state.groups = data.user.groups || [];
    return true;
  } catch (err) {
    // Token invalid, clear it
    localStorage.removeItem('nexus_token');
    state.token = null;
    return false;
  }
}

// =============================================
// MAIN INITIALIZATION
// =============================================

async function main() {
  // Attach auth handlers
  initAuthTabs();
  document.getElementById('login-btn').addEventListener('click', handleLogin);
  document.getElementById('signup-btn').addEventListener('click', handleSignup);

  // Enter key submits forms
  document.getElementById('login-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleLogin();
  });
  document.getElementById('signup-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleSignup();
  });

  // Try auto-login
  const isLoggedIn = await tryAutoLogin();
  if (isLoggedIn) {
    initChatScreen();
  }

  // Navigation rail
  initNavRail();

  // Friends panel
  document.getElementById('nav-friends').addEventListener('click', () => {
    renderFriendsPanel();
  });

  // Logout
  document.getElementById('logout-btn').addEventListener('click', logout);

  // Add friend modal
  document.getElementById('add-friend-btn').addEventListener('click', () => {
    document.getElementById('add-friend-input').value = '';
    clearError('add-friend-error');
    document.getElementById('add-friend-success').classList.add('hidden');
    openModal('add-friend-modal');
  });
  document.getElementById('add-friend-btn-2').addEventListener('click', () => {
    document.getElementById('add-friend-input').value = '';
    clearError('add-friend-error');
    document.getElementById('add-friend-success').classList.add('hidden');
    openModal('add-friend-modal');
  });
  document.getElementById('add-friend-submit').addEventListener('click', () => {
    const username = document.getElementById('add-friend-input').value.trim();
    if (username) addFriend(username);
  });
  document.getElementById('add-friend-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const username = e.target.value.trim();
      if (username) addFriend(username);
    }
  });

  // Create group modal
  document.getElementById('create-group-btn').addEventListener('click', () => {
    populateFriendCheckboxes('friends-checkboxes');
    clearError('create-group-error');
    openModal('create-group-modal');
  });
  document.getElementById('create-group-submit').addEventListener('click', createGroup);

  // Group info modal
  document.getElementById('chat-info-btn').addEventListener('click', showGroupInfo);
  document.getElementById('add-member-submit').addEventListener('click', addMembersToGroup);
  document.getElementById('leave-group-btn').addEventListener('click', leaveGroup);

  // Modal close buttons
  document.querySelectorAll('.modal-close, .btn-secondary[data-modal]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.modal));
  });
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  // Message input
  const messageInput = document.getElementById('message-input');
  let typingTimer = null;

  messageInput.addEventListener('input', () => {
    autoResizeTextarea(messageInput);

    if (!state.activeChat || !state.socket) return;

    // Emit typing start
    if (state.activeChat.type === 'dm') {
      state.socket.emit('typing_start', { recipientId: state.activeChat.id });
    } else {
      state.socket.emit('typing_start', { groupId: state.activeChat.id });
    }

    // Stop typing after 1.5s of inactivity
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      if (state.activeChat.type === 'dm') {
        state.socket.emit('typing_stop', { recipientId: state.activeChat.id });
      } else {
        state.socket.emit('typing_stop', { groupId: state.activeChat.id });
      }
    }, 1500);
  });

  messageInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  document.getElementById('send-btn').addEventListener('click', sendMessage);

  // User search in friends panel
  let searchDebounce = null;
  document.getElementById('user-search').addEventListener('input', e => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => searchUsers(e.target.value), 300);
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.friend-search-wrap')) {
      document.getElementById('search-results').classList.add('hidden');
    }
  });

  // DM search filter
  document.getElementById('dm-search').addEventListener('input', e => {
    const query = e.target.value.toLowerCase();
    document.querySelectorAll('#dm-list .channel-item').forEach(item => {
      const name = item.dataset.friendName?.toLowerCase() || '';
      item.style.display = name.includes(query) ? '' : 'none';
    });
  });
}

// Start the app
document.addEventListener('DOMContentLoaded', main);
