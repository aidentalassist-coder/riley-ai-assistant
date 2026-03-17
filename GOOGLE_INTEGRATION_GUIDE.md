# Google Sheets & Calendar Integration Guide

This document explains the technical architecture and workflow of the Google Integration implemented in the Riley AI Assistant.

## 🏗️ Technical Architecture

The integration follows a "Server-Side Hub" pattern. Instead of the frontend talking directly to Google APIs, all complex logic and security-sensitive operations are handled by the `server.ts` backend.

### 1. OAuth2 Authentication Flow
We use the **OAuth2 Authorization Code Grant** flow to allow the admin to connect their Google account.

- **Storage**: Tokens (`access_token`, `refresh_token`, `expiry_date`) are stored in the `settings/google_oauth` collection in Firestore.
- **Auto-Sync**: The server reads these tokens on-demand. If the `access_token` is expired, the `googleapis` library automatically uses the `refresh_token` to get a new one. The server then listens for these refresh events and updates Firestore.
- **Security**: Client credentials (ID and Secret) are kept as environment variables on the server (Render.com), never exposed to the frontend.

### 2. Centralized Booking Workflow (`/api/appointments/book`)
The core scheduling logic has been moved from direct Firestore writes to a dedicated backend endpoint. This allows for transactional-style validation across multiple platforms.

#### Phase 1: Conflict Validation
Before any data is saved, the server performs two checks:
1.  **Firestore Check**: Queries the `appointments` collection for any existing booking at the same `date` and `time`.
2.  **Google Calendar Check**: If connected, it queries the Google Calendar API (`events.list`) for the specific time slot.
3.  **Result**: If either check finds an event, the server returns a `409 Conflict` error, preventing duplicate bookings.

#### Phase 2: Multi-Platform Persistence
If validation passes, the server performs three actions in parallel (or near-parallel):
1.  **Firebase**: Saves the appointment data (status: `pending`).
2.  **Google Sheets**: Appends a new row to the configured Sheet ID.
3.  **Google Calendar**: Creates a new event in the configured Calendar ID.

### 3. Graceful Error Handling
Integrations are designed to be "non-blocking" for the core user experience. If Google APIs fail (e.g., deleted sheet, revoked permissions), the server logs the error but still completes the Firebase save and sends the confirmation email.

---

## 🛠️ Components Explained

### `server.ts` (The Backend)
- Handles the OAuth redirect and token storage.
- Provides status APIs for the Admin panel to show if the account is connected.
- Manages the Google API clients (Sheets V4, Calendar V3).

### `aiService.ts` (The AI Brain)
- Instead of using `addDoc` to Firestore, it now calls `fetch('/api/appointments/book')`.
- It processes the response from the server. If the server returns an "Already Booked" error, Riley tells the user and asks them to pick a different time.

### `Admin.tsx` (The Dashboard)
- **Google Integration Tab**: A new management UI.
- **OAuth Connect**: Triggers the Google login popup.
- **Config Management**: Stores `sheet_id` and `calendar_id` in Firestore (`settings/google_config`).

---

## 🚀 How to Set Up

### 1. Google Cloud Console
1.  Enable **Google Sheets API** and **Google Calendar API**.
2.  Setup **OAuth Consent Screen** (Internal for your own clinic, or External).
3.  Create **Credentials** -> **OAuth 2.0 Client ID** (Web Application).
4.  **Authorized Redirect URI**: `http://localhost:3000/api/google/callback` (for local) or `https://your-domain.com/api/google/callback` (for production).

### 2. Environment Variables
Add these to your `.env` or Render.com dashboard:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`

### 3. Connect in App
1.  Log into the **Riley Admin Panel**.
2.  Go to **Google Integration**.
3.  Click **Connect Google Account** and follow the prompts.
4.  Paste your **Sheet ID** (from the URL of your Google Sheet) and **Calendar ID** (usually `primary`).
