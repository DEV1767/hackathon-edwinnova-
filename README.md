# FishMandi Backend API

Backend service for managing fish inventory, buyers, orders, payments, auth sessions, and admin analytics.

## Tech Stack

- Node.js + Express (ESM)
- MongoDB + Mongoose
- Redis (session/cache support)
- JWT + cookie-based auth
- Multer (image uploads)
- Cloudinary (optional)
- Nodemailer (email support)

## Project Structure

- `index.js` - server bootstrap (DB + Redis + listen)
- `app.js` - middleware + route mounting
- `src/controller/` - business logic
- `src/routes/` - API endpoints
- `src/models/` - Mongoose models + DB connect
- `src/middleware/` - auth/role/validation middleware
- `src/config/` - Redis, Cloudinary, mail config
- `uploads/` - local upload storage
- `scripts/route-smoke.mjs` - utility to print registered routes
- `docs/admin-route-test-cases.txt` - API test case reference

## Prerequisites

- Node.js 18+
- MongoDB connection string
- Redis URL

## Installation

```bash
npm install
```

## Environment Variables

Create a `.env` file in the project root:

```env
PORT=8000
NODE_ENV=development

MONGO_URL=mongodb+srv://<user>:<pass>@<cluster>/<db>
REDIS_URL=rediss://<user>:<pass>@<host>:<port>

ACCESS_TOKEN_SECRET=your_access_secret
ACCESS_TOKEN_EXPIRY=15m
REFRESH_TOKEN_SECRET=your_refresh_secret
REFRESH_TOKEN_EXPIRY=7d
REFRESH_TTL_SECONDS=604800

OTP_EXPIRY=5

APP_EMAIL=your_email@example.com
APP_EMAIL_PASSWORD=your_email_app_password

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

PUBLIC_API_URL=http://localhost:8000
SERVER_URL=http://localhost:8000
BASE_URL=http://localhost:8000
```

Notes:
- Cloudinary keys are optional, but needed for Cloudinary upload workflows.
- Auth middleware expects valid JWT secrets and expiry values.

## Run Locally

```bash
npm run dev
```

Default server URL:

- `http://localhost:8000`

Health check:

- `GET /health`

## Available Script

- `npm run dev` - runs server with nodemon

Useful utility command:

```bash
node scripts/route-smoke.mjs
```

## API Base Paths

Mounted in `app.js`:

- `/v1/api/auth` - register/login/verify/refresh/logout/profile
- `/v1/api/user` - user operations
- `/v1/api/list` - listing operations
- `/v1/api/profile` - profile routes
- `/v1/api/contact` - contact routes
- `/api/shops` - shop routes

Admin and operational routes are mounted on both `/api/*` and `/v1/api/*` for frontend compatibility:

- `fish`
- `upcoming-fish`
- `orders`
- `buyers`
- `payments`
- `analytics`
- `notifications`
- `settings`
- `uploads`

Example:

- `/api/fish` and `/v1/api/fish` point to the same router.

## Auth Overview

- Uses access + refresh tokens.
- Protected endpoints require auth middleware.
- Admin-only endpoints require role authorization (`Admin`).
- Refresh/logout flows also use Redis + DB session handling.

## Uploads

- Local file serving: `/uploads/*`
- Fish image upload uses multer (`uploads/fish/`), with 5MB image limit.

## Testing and QA

- Admin API checklist is available in `docs/admin-route-test-cases.txt`.
- Use Postman/Insomnia with `Authorization: Bearer <token>` for protected routes.

## CORS

Current allowed origins in `app.js`:

- `http://localhost:5500`
- `https://arowanaa.netlify.app`

If your frontend runs elsewhere, update the origin allowlist.

## License

ISC
