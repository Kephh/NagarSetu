# nagarsathi Project Info

## What This Project Is

nagarsathi is a civic incident reporting and resolution platform for citizens, NGOs, and authorities. The system is centered on public issue reporting, community validation, contradiction handling, workflow routing, SLA tracking, contact requests, and karma-based reputation.

## Main Parts

- Backend: Node.js + Express API with MongoDB/Mongoose, Socket.IO, media upload handling, security middleware, and seeded demo data.
- Frontend: Vite + React SPA with routing for feed, map, incident detail, profile, worklist, groups, dashboard, area pages, login, and admin login.

## Core User Roles

- Citizens report incidents, vote, comment, follow posts, and resolve their own reports when they have proof.
- NGOs review incidents, dispatch volunteers, add field reports, and escalate issues.
- Authorities accept escalations, reassign work, and close cases.
- Admins have elevated access for operational control.

## Key Features

- Incident feed, map view, and area pages.
- OTP-based user auth and admin login.
- Voting with karma-weighted scoring and optional presence verification.
- Contradiction handling and duplicate detection.
- Workflow stages from reported to closed.
- SLA tracking and dashboard analytics.
- Group context switching for NGO and authority operations.
- Contact requests with Socket.IO notifications.

## How It Starts

- Backend start script: `npm run dev` in `backend/`.
- Frontend start script: `npm run dev` in `frontend/`.
- Backend defaults to `http://localhost:5000` and the frontend API client points to `http://localhost:5000/api` unless overridden by environment variables.

## Notable Backend Behavior

- If `MONGODB_URI` is unavailable, the backend falls back to an in-memory MongoDB server.
- A system admin account and demo records are seeded on startup when the database is mostly empty.
- The backend exposes health, auth, incidents, votes, users, areas, contradictions, resolution, karma, workflow, contact, dashboard, and groups routes.
