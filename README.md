# ⬡ Nexus — Real-Time Messaging App

A Discord-style real-time messaging application with authentication, friends, private DMs, and group chats. Built with Node.js, Express, Socket.IO, MongoDB Atlas, and vanilla JavaScript.

---

## ✨ Features

- **Authentication** — Secure signup/login with bcrypt-hashed passwords and JWT tokens
- **Friends System** — Search users, add friends (mutual), remove friends
- **Direct Messaging** — Real-time private one-to-one chat with message history
- **Group Chats** — Create groups, add friends, real-time group messaging
- **Online Status** — Live online/offline indicators via Socket.IO
- **Typing Indicators** — See when someone is typing in real time
- **Notifications** — Toast notifications for new messages in other conversations
- **Message History** — All messages persisted in MongoDB, loaded on chat open
- **Unread Counts** — Badge counters for unread DMs
- **Leave Groups** — Exit any group you're a member of

---

## 🗂 Project Structure

```
messaging-app/
├── backend/
│   ├── controllers/
│   │   ├── authController.js      # signup, login, getMe
│   │   ├── userController.js      # search, addFriend, getFriends
│   │   ├── messageController.js   # DM history, group history, unread counts
│   │   └── groupController.js     # create, getGroups, addMember, leave
│   ├── middleware/
│   │   └── auth.js                # JWT verification middleware
│   ├── models/
│   │   ├── User.js                # User schema (bcrypt pre-save hook)
│   │   ├── Message.js             # Message schema (DM + group)
│   │   └── Group.js               # Group schema with members/admins
│   ├── routes/
│   │   ├── auth.js
│   │   ├── users.js
│   │   ├── messages.js
│   │   └── groups.js
│   ├── server.js                  # Express + Socket.IO entry point
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── index.html                 # Full single-page app HTML
│   ├── style.css                  # Dark industrial UI with amber accents
│   ├── app.js                     # All frontend logic (auth, socket, chat)
│   └── netlify.toml               # Netlify deployment config
├── render.yaml                    # Render deployment config
├── .gitignore
└── README.md
```

---

## 🚀 Local Development Setup

### Prerequisites

- **Node.js** v18 or higher — [nodejs.org](https://nodejs.org)
- **MongoDB Atlas account** (free) — [cloud.mongodb.com](https://cloud.mongodb.com)
- **Git** — [git-scm.com](https://git-scm.com)

---

### Step 1 — Clone / Download the Project

```bash
git clone https://github.com/YOUR_USERNAME/nexus-messaging.git
cd nexus-messaging
```

Or unzip the downloaded folder and navigate into it.

---

### Step 2 — Set Up MongoDB Atlas

1. Go to [cloud.mongodb.com](https://cloud.mongodb.com) and create a free account
2. Click **"Build a Database"** → choose **Free (M0)** tier → select a region
3. Create a database user:
   - Username: e.g. `nexus_user`
   - Password: generate a secure password and **save it**
4. Under **Network Access** → Add IP Address → **Allow Access from Anywhere** (`0.0.0.0/0`)
5. Go to your cluster → click **Connect** → **Drivers**
6. Copy the connection string — it looks like:
   ```
   mongodb+srv://nexus_user:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
7. Replace `<password>` with your actual password and add the database name:
   ```
   mongodb+srv://nexus_user:yourpassword@cluster0.xxxxx.mongodb.net/nexus?retryWrites=true&w=majority
   ```

---

### Step 3 — Configure Backend Environment

```bash
cd backend
cp .env.example .env
```

Edit `.env`:

```env
MONGODB_URI=mongodb+srv://nexus_user:yourpassword@cluster0.xxxxx.mongodb.net/nexus?retryWrites=true&w=majority
JWT_SECRET=change_this_to_a_long_random_string_at_least_32_characters
PORT=5000
FRONTEND_URL=http://localhost:5500
```

**Generating a secure JWT secret:**
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

### Step 4 — Install Backend Dependencies & Run

```bash
# Still inside backend/
npm install
npm run dev
```

You should see:
```
✅ Connected to MongoDB Atlas
🚀 Server running on port 5000
📡 Socket.IO ready for connections
```

---

### Step 5 — Run the Frontend

The frontend is plain HTML/CSS/JS — no build step needed.

**Option A: VS Code Live Server** (recommended for local dev)
- Install the [Live Server extension](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer)
- Right-click `frontend/index.html` → **Open with Live Server**
- It opens at `http://127.0.0.1:5500`

**Option B: Python HTTP Server**
```bash
cd frontend
python3 -m http.server 5500
# Open http://localhost:5500
```

**Option C: Node static server**
```bash
cd frontend
npx serve . -p 5500
```

> ⚠️ The frontend's `app.js` auto-detects `localhost` and points to `http://localhost:5000` for the API. No changes needed for local dev.

---

## ☁️ Deployment

### Deploy Backend to Render

1. Push your project to a **GitHub repository**
2. Go to [render.com](https://render.com) → **New** → **Web Service**
3. Connect your GitHub repo
4. Configure the service:
   - **Name:** `nexus-messaging-backend`
   - **Root Directory:** `backend`
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
5. Add **Environment Variables** in the Render dashboard:
   | Key | Value |
   |-----|-------|
   | `MONGODB_URI` | Your MongoDB Atlas connection string |
   | `JWT_SECRET` | Your long random secret |
   | `FRONTEND_URL` | Your Netlify URL (add after deploying frontend) |
   | `NODE_ENV` | `production` |
6. Click **Deploy** — Render will build and start your server
7. Copy your **Render URL** (e.g. `https://nexus-messaging-backend.onrender.com`)

> 💡 **Free tier note:** Render free services spin down after 15 minutes of inactivity. First request after sleep takes ~30s. Upgrade to Starter ($7/mo) to avoid this.

---

### Deploy Frontend to Netlify

1. **Update the API URL** in `frontend/app.js`:
   ```js
   // Line 8 — replace with your Render URL
   : 'https://nexus-messaging-backend.onrender.com';
   ```

2. Go to [app.netlify.com](https://app.netlify.com) → **Add new site** → **Deploy manually**
   - Drag and drop the `frontend/` folder onto the deploy zone
   - OR connect your GitHub repo and set **Publish Directory** to `frontend`

3. After deploy, copy your Netlify URL (e.g. `https://nexus-abc123.netlify.app`)

4. **Update CORS on Render:**
   - Go to Render dashboard → Your service → **Environment**
   - Update `FRONTEND_URL` to your Netlify URL
   - Render will auto-redeploy

---

### Final Checklist

- [ ] MongoDB Atlas: cluster created, user added, IP whitelist set to `0.0.0.0/0`
- [ ] Render: backend deployed with all 4 environment variables set
- [ ] Netlify: frontend deployed with correct Render URL in `app.js`
- [ ] Render: `FRONTEND_URL` updated to Netlify URL
- [ ] Test signup → login → add friend → send message

---

## 🔌 API Reference

### Auth
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/signup` | ❌ | Register new user |
| POST | `/api/auth/login` | ❌ | Login, receive JWT |
| GET | `/api/auth/me` | ✅ | Get current user |

### Users
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/users/search?q=<name>` | ✅ | Search users by username |
| GET | `/api/users/friends` | ✅ | Get friend list |
| POST | `/api/users/friends/add` | ✅ | Add friend by username |
| DELETE | `/api/users/friends/:id` | ✅ | Remove friend |
| GET | `/api/users/:id` | ✅ | Get user profile |

### Messages
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/messages/dm/:userId` | ✅ | DM history with user |
| GET | `/api/messages/group/:groupId` | ✅ | Group message history |
| GET | `/api/messages/unread` | ✅ | Unread message counts |

### Groups
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/groups` | ✅ | Create group |
| GET | `/api/groups` | ✅ | Get user's groups |
| GET | `/api/groups/:id` | ✅ | Get group details |
| POST | `/api/groups/:id/members` | ✅ | Add member to group |
| DELETE | `/api/groups/:id/leave` | ✅ | Leave group |

### Health
| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Server + DB status check |

---

## 🔌 Socket.IO Events

### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `send_dm` | `{ recipientId, content }` | Send a DM |
| `send_group_message` | `{ groupId, content }` | Send group message |
| `typing_start` | `{ recipientId? groupId? }` | User started typing |
| `typing_stop` | `{ recipientId? groupId? }` | User stopped typing |
| `join_group` | `groupId` | Join a group room |

### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `receive_dm` | Message object | New DM received |
| `dm_sent` | Message object | DM confirmed sent |
| `receive_group_message` | Message object | New group message |
| `user_typing` | `{ userId, username, groupId? }` | Someone is typing |
| `user_stop_typing` | `{ userId, groupId? }` | Stopped typing |
| `friend_online` | `{ userId, username }` | Friend came online |
| `friend_offline` | `{ userId, username, lastSeen }` | Friend went offline |
| `online_users` | `[userId, ...]` | Full online user list |

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend runtime | Node.js 18+ |
| Web framework | Express.js 4 |
| Real-time | Socket.IO 4 |
| Database | MongoDB Atlas (Mongoose 8) |
| Auth | bcryptjs + JSON Web Tokens |
| Frontend | Vanilla HTML/CSS/JS |
| Fonts | Syne, Inter, JetBrains Mono |
| Backend hosting | Render |
| Frontend hosting | Netlify |

---

## 🔒 Security Notes

- Passwords are hashed with **bcrypt** (12 salt rounds) — never stored in plain text
- JWTs expire after **7 days** and are stored in `localStorage`
- CORS is restricted to your specific frontend URL in production
- All protected routes require a valid JWT in the `Authorization: Bearer <token>` header
- HTML output is escaped to prevent XSS attacks
- MongoDB connection uses TLS by default (Atlas)

---

## 🐛 Troubleshooting

**"MongoServerError: Authentication failed"**
→ Check `MONGODB_URI` — make sure password has no special characters (URL-encode them if needed) and the database username/password match what you set in Atlas.

**CORS errors in browser console**
→ Make sure `FRONTEND_URL` in Render matches your Netlify URL exactly (including `https://`, no trailing slash).

**Socket.IO "Invalid token" on connect**
→ Token may have expired. Log out and log back in to get a fresh JWT.

**Render service returns 502 after sleep**
→ Free tier services sleep after inactivity. Wait 30–60 seconds for first request after sleep. Consider upgrading to Starter plan.

**Messages not appearing in real time**
→ Check browser console for socket errors. Ensure the backend URL in `app.js` is correct and the Render service is running.

**"User not found" when adding friend**
→ Usernames are stored lowercase. Ensure you're entering the exact username.
