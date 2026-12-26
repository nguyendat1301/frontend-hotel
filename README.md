<div align="center">
  <img src="./public/favicon.svg" width="72" height="72" alt="Lakeside Hotel logo" />

  # Lakeside Hotel Web Application

  *Guest booking portal, AI reservation assistant, and role-protected hotel administration dashboard*

  [![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
  [![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
  [![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
  [![React Router](https://img.shields.io/badge/React_Router-7-CA4245?style=flat-square&logo=reactrouter&logoColor=white)](https://reactrouter.com/)

  [Features](#features) · [Getting started](#getting-started) · [Environment variables](#environment-variables) · [Routes](#application-routes) · [Project structure](#project-structure) · [Scripts](#available-scripts)
</div>

---

## Overview

`hotel-admin` is the React 19 frontend for the Lakeside Hotel platform. It combines a public guest booking portal, an interactive AI booking chatbot, post-booking manual and SePay online payment flows, and a role-protected administration dashboard.

All API calls go through [`src/services/api.jsx`](./src/services/api.jsx) to the [`hotel-back`](../hotel-back) Express API using credentialed cookies, automatic token refresh, and `X-CSRF-Token` headers.

## Features

### Guest portal

- Browse hotel information, rooms, amenities, policies, and FAQs.
- Search room availability by check-in date, check-out date, and guest count, and book one or multiple rooms with client-side customer field validation.
- View post-booking payment instructions (VietQR image, bank details, transfer reference `<PREFIX><bookingId>`, and one-click copy) from both **My Bookings** and the chatbot confirmation modal.
- Pay online via **SePay Payment Gateway** (signed POST form redirect with 8-second stall fallback) and verify actual database payment status on `/payment/sepay-return` (auto-rechecking `PENDING` transactions 3 times).
- Self-cancel unpaid bookings from **My Bookings** (automatically locked once a `PAID` payment is recorded).
- Register, sign in with email/password or Google OAuth, manage profile details, and reset passwords.
- Chat with the Gemini-powered assistant for availability and hotel policies; signed-in guests can confirm booking proposals, fill missing customer details inline when required, and finalize temporary booking drafts.

### Administration

- View KPIs, occupancy, collected revenue (`PAID` payments only), and booking trends across 7, 30, or 90 days.
- Manage room types, rooms, customers, users, and bookings.
- Reconcile pending bank transfers using expected transfer references, confirm or reject `PENDING` payments, record full remaining payments (`pay-full`), and update booking statuses.
- Restrict `/admin/*` routes to authenticated users with the `admin` role.

## Tech stack

| Area | Technology |
| --- | --- |
| Framework | React 19 |
| Build tool | Vite 8 |
| Routing | React Router 7 |
| Styling | Tailwind CSS 4, PostCSS |
| HTTP & Auth | Axios (credentialed cookies, refresh, CSRF), `@react-oauth/google` |
| Charts & Icons | Recharts, Lucide React, React Icons |

## Getting started

### Requirements

- Node.js 18 or later and npm
- A running [`hotel-back`](../hotel-back) API
- A Google OAuth web client ID (optional, required for Google sign-in)

### Installation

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

Vite serves the app at `http://localhost:5173` by default.

> [!NOTE]
> Restart the Vite dev server whenever you change `.env`. Make sure `hotel-back` sets `FRONTEND_URL=http://localhost:5173` (and `SEPAY_PG_RETURN_URL=http://localhost:5173/payment/sepay-return` when testing SePay).

## Environment variables

| Variable | Purpose | Example |
| --- | --- | --- |
| `VITE_BASE_URL` | Backend API base URL | `http://localhost:5000/api` |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth web client ID (must match backend `GOOGLE_CLIENT_ID`) | `123456789-example.apps.googleusercontent.com` |

## Application routes

| Area | Routes |
| --- | --- |
| Public & guest | `/`, `/home`, `/about`, `/faq-policy`, `/faq`, `/policy`, `/login`, `/register`, `/search`, `/booking`, `/my-bookings`, `/payment/sepay-return`, `/profile`, `/forgot-password`, `/reset-password` |
| Administration | `/admin/dashboard`, `/admin/users`, `/admin/room-types`, `/admin/rooms`, `/admin/bookings`, `/admin/customers` |

Administrative routes require an authenticated `admin` session; unauthenticated users are redirected to `/login` and non-admin users are redirected to `/`.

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
│   ├── data/
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   │   ├── Admin/
│   │   ├── BookingPage.jsx
│   │   ├── MyBookings.jsx
│   │   ├── SepayReturnPage.jsx
│   │   └── ...
│   ├── routes/
│   ├── services/
│   ├── utils/
│   │   ├── clipboard.js
│   │   ├── dateOnly.js
│   │   └── sepayCheckout.js
│   ├── App.jsx
│   └── main.jsx
├── eslint.config.js
├── package.json
└── vite.config.js
```

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint across the frontend |
