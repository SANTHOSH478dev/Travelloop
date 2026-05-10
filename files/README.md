# ✈️ Traveloop – Personalized Travel Planning

A full-stack travel planning application built for the Odoo Hackathon.

## 🏗️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vanilla HTML/CSS/JS (Single Page App) |
| Backend | Node.js + Express REST API |
| Database | JSON file-based (db.json) – no native modules needed |
| Auth | JWT + bcrypt |

## 📁 Project Structure

```
traveloop/
├── backend/
│   ├── server.js        # Express API server
│   ├── db.json          # Auto-created database file
│   └── package.json
└── frontend/
    └── index.html       # Complete SPA (all 14 screens)
```

## 🚀 Quick Start

### 1. Install dependencies
```bash
cd backend
npm install
```

### 2. Start the server
```bash
npm start
```

### 3. Open the app
Visit: **http://localhost:3001**

That's it! The frontend is served by the backend.

---

## 📱 Features (14 Screens)

1. **Login / Signup** – JWT-based auth with bcrypt password hashing
2. **Dashboard** – Stats, recent trips, recommended cities
3. **Create Trip** – Name, dates, description, cover emoji
4. **My Trips** – Grid view with edit/delete
5. **Itinerary Builder** – Add/remove stops and activities
6. **Itinerary View** – Timeline of cities and activities
7. **City Search** – 24 global cities with filters by region/cost
8. **Activity Search** – Browse activities by city and type
9. **Budget Breakdown** – Cost analysis with visual bars
10. **Packing Checklist** – Categorized items (docs, clothing, etc.)
11. **Trip Notes/Journal** – Notes tied to a trip
12. **Public Sharing** – Share trips via public URL
13. **User Profile** – Edit name, logout
14. **Admin Analytics** – User/trip/city stats dashboard

## 🔌 API Endpoints

### Auth
- `POST /api/auth/signup` – Register
- `POST /api/auth/login` – Login
- `GET /api/auth/me` – Current user
- `PUT /api/auth/profile` – Update profile

### Trips
- `GET /api/trips` – List user's trips
- `POST /api/trips` – Create trip
- `GET /api/trips/:id` – Get trip with stops/activities
- `PUT /api/trips/:id` – Update trip
- `DELETE /api/trips/:id` – Delete trip
- `GET /api/trips/:id/public` – Public trip view

### Stops
- `POST /api/trips/:tripId/stops` – Add stop
- `PUT /api/stops/:id` – Update stop
- `DELETE /api/stops/:id` – Delete stop

### Activities
- `POST /api/stops/:stopId/activities` – Add activity
- `PUT /api/activities/:id` – Update activity
- `DELETE /api/activities/:id` – Delete activity

### Notes
- `GET /api/trips/:tripId/notes` – List notes
- `POST /api/trips/:tripId/notes` – Add note
- `PUT /api/notes/:id` – Update note
- `DELETE /api/notes/:id` – Delete note

### Checklist
- `GET /api/trips/:tripId/checklist` – Get items
- `POST /api/trips/:tripId/checklist` – Add item
- `PUT /api/checklist/:id` – Toggle packed
- `DELETE /api/checklist/:id` – Remove item

### Search
- `GET /api/cities/search?q=&region=` – Search cities
- `GET /api/activities/search?q=&city=&type=` – Search activities

### Admin
- `GET /api/admin/stats` – Platform analytics

## 🔧 Environment

No environment variables needed for development. The JWT secret is hardcoded for the hackathon. For production, move it to a `.env` file.

## 💾 Database

Data is stored in `backend/db.json`. The file is auto-created on first run. To reset: delete `db.json`.

Schema:
```json
{
  "users": [],
  "trips": [],
  "stops": [],
  "activities": [],
  "notes": [],
  "checklists": []
}
```
