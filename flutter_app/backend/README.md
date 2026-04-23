# Flip Attend Backend

Node + Express backend for users, attendance, leave approvals, notifications, and face image upload.

## Setup

1. Copy env file:

   - `cp .env.example .env`

2. Install dependencies:

   - `npm install`

3. Run server:
   - `npm run dev`

Server starts at `http://localhost:4000`.

## Core Endpoints

- `GET /health`
- `POST /auth/login`
- `POST /users`
- `GET /users?companyName=...&role=...&requesterId=...`
- `PATCH /users/:id`
- `DELETE /users/:id`
- `POST /users/:userId/face-image` (multipart/form-data with `image`)
- `POST /attendance`
- `GET /attendance?companyName=...&role=...&requesterId=...&search=...`
- `POST /leaves`
- `GET /leaves?companyName=...&role=...&requesterId=...`
- `PATCH /leaves/:id/review`
- `POST /notifications`
- `GET /notifications?targetUserId=...&companyName=...&role=...`
- `PATCH /notifications/read-all`
- `GET /dashboard/admin?companyName=...`

## Notes

- SQLite DB file: `backend/data/flip_attend.db`
- Uploaded face images: `backend/uploads`
- Admin username validation (`admin@...`) is enforced in API.
- Access filtering is implemented by role + company in fetch endpoints.
- Extra profile fields persisted: `department`, `designation`, `shiftStart`, `shiftEnd`, `faceImagePath`.

## Flutter Integration

App can target backend URL with:

- `flutter run --dart-define=BACKEND_URL=http://<your-ip>:4000`

Examples:

- Android emulator: `http://10.0.2.2:4000`
- Physical phone on same Wi-Fi: `http://<laptop-lan-ip>:4000`
