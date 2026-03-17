# Riley AI - Wellness Partners Assistant

Riley AI is a premium, agentic AI appointment scheduling assistant designed for **Wellness Partners**. It provides a high-performance, real-time chat interface for users and a robust administrative backend for management.

## 🚀 Key Features

### 1. Agentic AI Chat
- **Real-time Streaming**: Responses stream in character-by-character for a modern, fluid experience (ChatGPT-style).
- **Tool Integration**: Riley can perform actions like booking appointments and sending emails directly during a conversation.
- **Knowledge Base Driven**: AI responses are grounded in a customizable set of facts managed via the Admin panel.

### 2. Powerful Admin Dashboard
- **System Health**: Dedicated tab to verify connectivity for both SMTP (Email) and Firebase (Database).
- **Live Configuration**: Update the AI's personality (System Prompt), greeting message, and voice speed on the fly.
- **Appointment Management**: View and export all booked appointments for administrative review.
- **Knowledge Base Editor**: Add, edit, or remove factual entries that guide the AI's knowledge.

### 3. Integrated Email System
- **SMTP Support**: Configure your own mail server (Gmail, Outlook, etc.) to send professional appointment confirmations.
- **Auto-Sync**: Settings are stored in Firestore, meaning the backend automatically picks up your latest SMTP credentials without needing a server restart.

### 4. Direct Firestore Persistence
- Developed with a "Shared Persistence" model where both the Frontend and Backend use the Firebase Client SDK. This eliminates the need for complex Service Account keys in local development environments while maintaining real-time data synchronization.

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS 4 |
| **Backend** | Node.js (Express), TypeScript (`tsx`) |
| **Database** | Firebase Firestore |
| **Styling/UI** | Lucide Icons, Framer Motion (Animations) |
| **Email** | Nodemailer |
| **AI Engine** | OpenRouter API (Streaming) |

---

## 📂 Project Structure

- `/src/pages/Chat.tsx`: The main user interface for the AI assistant.
- `/src/pages/Admin.tsx`: The primary dashboard for system configuration and health checks.
- `/src/services/aiService.ts`: Core logic for managing streaming AI responses and tool-calling.
- `server.ts`: The Express backend that manages SMTP testing, email sending, and serves the static build.
- `firestore.rules`: Security rules determining who can read/write to the database.

---

## 🏁 Getting Started

### 1. Installation
```bash
npm install
```

### 2. Configuration
Create a `.env` file in the root directory:
```env
OPENROUTER_API_KEY=your_key_here
PORT=3000
```
Ensure your `firebase-applet-config.json` is present with your specific Firebase Project credentials.

### 3. Environment Variables
Create a `.env` file in the root directory:
```env
PORT=8080
FIREBASE_SERVICE_ACCOUNT=... (Base64 or path)
BREVO_API_KEY=xkeysib-...
OPENROUTER_API_KEY=sk-or-...
GEMINI_API_KEY=...
GROQ_API_KEY=...
```
Ensure your `firebase-applet-config.json` is present with your specific Firebase Project credentials.

### 4. Development Mode
Runs the frontend and backend simultaneously with auto-restart on code changes:
```bash
npm run dev
```

### 4. Production Build
Builds the optimized frontend and prepares the project for deployment:
```bash
npm run build
```

---

## 🛡️ Security Note
The project currently uses permissive Firestore rules for local development. Before deploying to a public environment, ensure that `firestore.rules` are updated to restrict access based on the `isAdmin()` logic provided in the rules file.

---

## 🌟 Roadmap to Enterprise Level

To maximize client value and conversion, we have outlined the following strategic transformation plan to take Riley AI from a smart assistant to a **Full Clinic Concierge Platform**.

### Phase 1: Immersive Real-Time Voice (WebRTC)
- **Objective**: Move beyond "Record & Wait" to true real-time streaming conversations.
- **Value**: Allows patients to interrupt, ask follow-up questions, and receive instant verbal feedback without lag, replicating a human front-desk experience.

### Phase 2: Multimodal Clinical Intelligence (Vision AI)
- **Objective**: Enable Riley to "see" and analyze dental symptoms via photos.
- **Value**: Patients can upload a photo of a toothache; Riley provides professional clinical observations and urgency levels, significantly increasing appointment conversion rates through immediate "Visual Triage."

### Phase 3: HIPAA-Compliant Patient Portal
- **Objective**: Centralized dashboard for patient intake forms and history.
- **Value**: Automates the onboarding process. Patients fill out medical history and insurance forms directly in the Riley interface, which auto-syncs to the clinic's management software.

### Phase 4: Predictor Analytics & Dashboard
- **Objective**: AI-driven insights for clinic owners.
- **Value**: Visualizes peak booking times, sentiment trends, and "Lost Opportunity" analysis (times when patients asked for slots that were full).

### Phase 5: Whitelabel & Multi-Clinic Architecture
- **Objective**: Support for franchised or multi-location dental groups.
- **Value**: A single admin panel can manage multiple locations, each with its own logo, colors, and Riley "Personality" specialized for local demographics.

---

### 🗓️ Google Integration Setup
To enable Google Sheets and Calendar integration:
1.  Go to the [Google Cloud Console](https://console.cloud.google.com/).
2.  Create a project and enable **Google Sheets API** and **Google Calendar API**.
3.  Configure the **OAuth Consent Screen** (internal or external).
4.  Create **OAuth 2.0 Client IDs** (Web Application).
    *   Authorized Redirect URI: `https://your-app.render.com/api/google/callback` (or `http://localhost:3000/api/google/callback` for local testing).
5.  Add the following environment variables to Render.com:
    *   `GOOGLE_CLIENT_ID`: Your Google Client ID.
    *   `GOOGLE_CLIENT_SECRET`: Your Google Client Secret.
    *   `GOOGLE_REDIRECT_URI`: Your redirect URI.

Once configured, go to the **Admin > Google Integration** tab in the app to connect your account and set your Sheet/Calendar IDs.
