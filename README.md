<div align="center">
  <img src="./public/favicon.svg" width="72" height="72" alt="Lakeside Hotel logo" />

  # Lakeside Hotel Web Application

  *Guest booking portal and role-protected hotel administration dashboard*

  [![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
  [![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
  [![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
  [![React Router](https://img.shields.io/badge/React_Router-7-CA4245?style=flat-square&logo=reactrouter&logoColor=white)](https://reactrouter.com/)

  [Features](#features) · [Getting started](#getting-started) · [Environment variables](#environment-variables) · [Project structure](#project-structure) · [Scripts](#available-scripts)
</div>

---

## Overview

`hotel-admin` is the React frontend for the Lakeside Hotel platform. It combines a customer-facing booking experience with an administration dashboard for hotel operations.

The application communicates with the [`hotel-back`](../hotel-back) Express API using an Axios client with credentialed requests and CSRF-token headers. Authentication state is restored from the backend profile endpoint.

## Features

### Guest portal

- Browse hotel information, rooms, amenities, policies, and FAQs.
- Search room availability by check-in date, check-out date, and guest requirements.
- Create bookings for one or multiple rooms.
- Review, cancel, and pay for bookings from "My Bookings".
- Register, sign in with email/password or Google OAuth, update a profile, and recover a password.
- Ask the Gemini-powered chatbot hotel questions without signing in; authenticated guests can create a temporary booking draft and review its rooms, dates, total, and cancellation policy before confirming or cancelling.

### Administration

- View business KPIs, occupancy, revenue, and booking trends by 7, 30, or 90-day ranges.
- Manage room types, rooms, customers, users, and bookings.
- Update booking status and process full payment.
- Restrict administrative routes to authenticated users with the `admin` role.

## Tech stack

| Area | Technology |
| --- | --- |
| Framework | React 19 |
| Build tool | Vite 8 |
| Routing | React Router 7 |
| Styling | Tailwind CSS 4, PostCSS |
| HTTP | Axios with credentials and CSRF handling |
| Authentication | Google OAuth, backend JWT cookies |
| Charts | Recharts |
| Icons | Lucide React, React Icons |

## Getting started

### Requirements

- Node.js 18 or later
- npm
- A running [`hotel-back`](../hotel-back) API
- A Google OAuth client ID for Google sign-in

### Installation

From the frontend directory:

```bash
npm install
```

Create `.env` in `hotel-admin/`:

```ini
VITE_BASE_URL=http://localhost:5000/api
VITE_GOOGLE_CLIENT_ID=your_google_oauth_client_id.apps.googleusercontent.com
```

Start the development server:

```bash
npm run dev
```

Vite opens the application at `http://localhost:5173` by default.

> [!NOTE]
> Restart Vite after changing variables in `.env`.

## Environment variables

| Variable | Purpose | Example |
| --- | --- | --- |
| `VITE_BASE_URL` | Backend API base URL | `http://localhost:5000/api` |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth web client ID | `123456789-example.apps.googleusercontent.com` |

The API must allow this frontend origin through `FRONTEND_URL` and support credentialed CORS. Configure the matching Google client ID in the backend as `GOOGLE_CLIENT_ID`.

## Application routes

| Area | Routes |
| --- | --- |
| Public pages | `/`, `/home`, `/about`, `/faq-policy`, `/login`, `/register`, `/search`, `/booking`, `/my-bookings`, `/profile`, `/forgot-password`, `/reset-password` |
| Administration | `/admin/dashboard`, `/admin/users`, `/admin/room-types`, `/admin/rooms`, `/admin/bookings`, `/admin/customers` |

The administration layout requires a valid authenticated profile with the `admin` role. Unauthenticated users are redirected to `/login`; non-admin users are redirected to `/`.

## Project structure

```text
hotel-admin/
├── public/
│   ├── favicon.svg
│   ├── icons.svg
│   └── image/
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── Admin/
│   │   ├── BookingPages/
│   │   ├── ChatbotWidget.jsx
│   │   ├── Customer/
│   │   ├── Home/
│   │   └── common/
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   ├── routes/
│   ├── services/
│   ├── App.jsx
│   ├── main.jsx
│   └── index.css
├── eslint.config.js
├── package.json
├── postcss.config.js
├── tailwind.config.js
└── vite.config.js
```

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint |
