# QuickBite Campus ??

> A full-stack campus food ordering system built with Node.js, Express, MongoDB Atlas, and vanilla HTML/CSS/JS.

---

## Team

| Name | Roll |
|------|------|
| Tanuj | 250589 |
| Harsh | 250386 |
| Taksh Mehlawat | 250582 |
| Paras Yadav | 250480 |

---

## Project Structure

```
quickbite-campus-fullstack/
+-- server.js              ? Main Express server (all API routes)
+-- package.json
+-- .env                   ? MongoDB URI & PORT (not committed)
+-- .env.example           ? Template for .env
+-- data/
¦   +-- menu.json          ? Local JSON fallback for menu
¦   +-- orders.json        ? Local JSON fallback for orders
¦   +-- users.json         ? Local JSON fallback for users (not committed)
+-- index.html             ? Home page (live weather banner via External API)
+-- menu.html / menu.css / Menu.js
+-- mycart.html / mycart.css / mycart.js
+-- checkout.html / checkout.css / PaymentPortal.js
+-- order.html / order.css / order.js
+-- about.html / about.css
+-- login.html / login.css / auth_local.js
+-- style.css / home.css   ? Global + home-page styles
+-- test-all-requirements.js ? Full evaluation test suite (20 tests)
```

---

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
```bash
cp .env.example .env
# Edit .env and fill in your MongoDB Atlas URI
```

### 3. Start the server
```bash
npm start          # production
npm run dev        # development with nodemon
```

Server starts at **http://localhost:3000**

---

## Course Evaluation Requirements

### Module 1 — External API Integration
Calls two real third-party APIs and exposes them via Express routes:

| Endpoint | External API Used |
|----------|-------------------|
| `GET /api/external/weather` | Open-Meteo (BMU Campus lat/lon) |
| `GET /api/external/meals`   | TheMealDB (random meal suggestion) |

The home page (`index.html`) shows a live weather strip using `/api/external/weather`.

---

### Module 2 — Node.js & Express Server
| Endpoint | Description |
|----------|-------------|
| `GET /` | Serves `index.html` |
| `GET /api/status` | Server health check with uptime & timestamp |
| `GET /style.css` | Static CSS |

---

### Module 3 — Local JSON File APIs (CRUD)
| Endpoint | Description |
|----------|-------------|
| `GET /api/json/menu` | Read `data/menu.json` |
| `POST /api/json/menu` | Append item to `data/menu.json` |
| `GET /api/json/orders` | Read `data/orders.json` |
| `POST /api/json/orders` | Append order to `data/orders.json` |
| `GET /api/json/users` | Read `data/users.json` |
| `POST /api/json/users` | Append user to `data/users.json` |

---

### Module 4 — MongoDB Atlas CRUD
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/menu` | GET | List all menu items from MongoDB |
| `/api/menu` | POST | Add new menu item |
| `/api/menu/:id` | PUT | Update menu item |
| `/api/menu/:id` | DELETE | Delete menu item |
| `/api/orders` | GET | List all orders |
| `/api/orders` | POST | Place new order |
| `/api/orders/:id` | PUT | Update order status |
| `/api/orders/:id` | DELETE | Delete order |
| `/api/auth/signup` | POST | Register user |
| `/api/auth/login` | POST | Login user |

**Database:** MongoDB Atlas — `quickbite_campus` database  
Collections: `menuitems`, `orders`, `users`

---

## Running the Test Suite

```bash
npm test
# or
node test-all-requirements.js
```

Runs **20 automated tests** covering all 4 evaluation modules.  
Expected output: `20 Passed | 0 Failed ?`

---

## Default Login (seeded on first start)

| Field | Value |
|-------|-------|
| Email | taksh.mehlawat.25cse@bmu.edu.in |
| Password | Campus@123 |

---

## Environment Variables

| Variable | Description |
|----------|-------------|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `PORT` | Server port (default: 3000) |

---

## Tech Stack

- **Backend:** Node.js v24, Express 4
- **Database:** MongoDB Atlas (Mongoose ODM)
- **Frontend:** Vanilla HTML5, CSS3, JavaScript (ES6+)
- **External APIs:** Open-Meteo, TheMealDB
- **Dev Tools:** nodemon, dotenv
