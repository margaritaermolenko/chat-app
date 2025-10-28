# Java Rush Chat

A full-stack chat application built with **Node.js/Express**, **PostgreSQL**, and a **Vanilla JS/HTML/CSS frontend**, served via **Nginx** and orchestrated through **Docker Compose**.

---

## 🧱 Stack Overview

| Component | Technology | Description |
|------------|-------------|-------------|
| **Backend** | Node.js + Express (TypeScript) | REST API, file uploads, PostgreSQL access |
| **Database** | PostgreSQL | Persistent storage for users and chats |
| **Frontend** | Vanilla JS, HTML, CSS | Lightweight static UI |
| **Proxy/Hosting** | Nginx | Serves static frontend and proxies API requests |
| **Orchestration** | Docker Compose | Manages multi-container environment |

---

## ⚙️ Getting Started

### Prerequisites
- Node.js **v22+**
- Docker & Docker Compose
- PostgreSQL (optional — only for manual local backend)

---

### 🔧 Installation

Clone the repository:
```bash
git clone https://github.com/margaritaermolenko/java-rush-chat.git
cd java-rush-chat
```

Install backend dependencies:
```bash
cd backend
npm install
```

Create a `.env` file inside `backend/`:

```env
PORT=3001
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=chat_db
DB_HOST=localhost
DB_PORT=5432
AVATAR_UPLOAD_PATH=uploads
```

---

## 🚀 Running the App

### 🧩 Local Development (without Docker)
```bash
npm run build
npm run start
```

Then open the frontend manually:
```
web/index.html
```
or visit  
👉 `http://localhost:3000` (if you serve it yourself)

The backend runs by default at  
👉 `http://localhost:3001`

---

### 🐳 Using Docker Compose (recommended)

Run all services:
```bash
docker compose up --build
```

This will start:
- **Backend** at `http://localhost:3001`
- **Frontend** via **Nginx** at `http://localhost`
- **Database** (PostgreSQL) on port `5432`

Stop containers:
```bash
docker compose down
```

---

## 📂 Project Structure
```
.
├── backend/
│   ├── src/             # TypeScript source code
│   ├── uploads/         # Uploaded avatars
│   ├── package.json
│   ├── Dockerfile
│   └── .env
├── web/
│   ├── index.html
│   └── assets/
│       ├── index.css
│       └── index.js
├── nginx/
│   └── default.conf
├── db/
│   └── .env
└── docker-compose.yml
```

---

## 🌐 API Overview

**Base URL:** `http://localhost:3001/api`

| Method | Endpoint | Description |
|--------|-----------|-------------|
| `POST` | `/auth/register` | Register a new user |
| `POST` | `/auth/login` | Authenticate user |
| `GET`  | `/users` | Retrieve all users |
| `POST` | `/users/avatar` | Upload/change avatar |
| `GET`  | `/users/avatar/:id` | Retrieve user avatar |

> Exact routes may vary based on backend logic in `src/index.ts`.

---

## 🧰 Scripts

| Command | Description |
|----------|-------------|
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start` | Build and start server |
| `npm test` | Placeholder test script |

---

## 🧾 License

ISC © 2025 — Java Rush Chat Contributors
