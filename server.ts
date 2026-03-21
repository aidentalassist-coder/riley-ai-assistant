import "dotenv/config";
import express, { Request, Response } from "express";
import { createServer as createViteServer } from "vite";
// import nodemailer from "nodemailer";
import path from "path";
import { fileURLToPath } from "url";
import admin from "firebase-admin";
import fs from "fs";
import { google } from "googleapis";
import { DateTime } from "luxon";

console.log("--- Riley Server Starting [v1.0.1] ---");

const logFile = path.join(process.cwd(), 'server_debug.log');
const logToFile = (msg: string) => {
  const timestamp = new Date().toISOString();
  fs.appendFileSync(logFile, `[${timestamp}] ${msg}\n`);
};
logToFile("--- Server Started ---");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Global DB variable
let db: any;

try {
  const firebaseConfigPath = path.join(process.cwd(), 'firebase-applet-config.json');
  const serviceAccountPath = path.join(process.cwd(), 'service-account.json');

  if (admin.apps.length === 0) {
    let credential;

    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
      logToFile("Initializing Firebase Admin via FIREBASE_SERVICE_ACCOUNT env var");
      credential = admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
    } else if (fs.existsSync(serviceAccountPath)) {
      logToFile("Initializing Firebase Admin via service-account.json file");
      credential = admin.credential.cert(serviceAccountPath);
    } else {
      logToFile("No Service Account found. Falling back to Application Default Credentials (ADC).");
      credential = admin.credential.applicationDefault();
    }

    admin.initializeApp({
      credential,
      // We still need the projectId for many operations
      projectId: fs.existsSync(firebaseConfigPath)
        ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')).projectId
        : process.env.GOOGLE_CLOUD_PROJECT || "ai-asstence"
    });

    db = admin.firestore();

    db.collection('config').doc('email').get().then((snap: any) => {
      if (snap.exists) {
        const d = snap.data();
        if (d?.user?.includes('smtp-brevo.com')) {
          logToFile(`[Startup] Fixing bad sender: ${d.user}`);
          db.collection('config').doc('email').set(
            { user: process.env.VERIFIED_SENDER_EMAIL || '' },
            { merge: true }
          );
        }
      }
    }).catch((e: any) => logToFile(`[Startup] Self-heal error: ${e.message}`));

    logToFile("Firebase Admin initialized successfully.");
  }
} catch (error: any) {
  console.error("Firebase Admin initialization failed:", error);
  logToFile(`Firebase Admin initialization failed: ${error.message}`);
  // If admin fails, we might want a fallback to client-only, 
  // but since the rest of the code uses db.collection(), it's better to fail early or guide the user.
}
// Google OAuth2 Config
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/api/google/callback";

const oauth2Client = new google.auth.OAuth2(
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI
);

// Helper to get authenticated Google Client
async function getGoogleAuthClient() {
  if (!db) return null;
  try {
    const oauthSnap = await db.collection('settings').doc('google_oauth').get();
    if (!oauthSnap.exists) return null;

    const tokens = oauthSnap.data();
    const client = new google.auth.OAuth2(
      GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI
    );

    client.setCredentials({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: tokens.expiry_date
    });

    // Handle token refresh
    client.on('tokens', async (newTokens: any) => {
      console.log("Saving refreshed Google tokens...");
      await db.collection('settings').doc('google_oauth').set(newTokens, { merge: true });
    });

    return client;
  } catch (error) {
    console.error("Error getting Google Auth Client:", error);
    return null;
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  // Request Logging Middleware for API
  app.use("/api", (req, res, next) => {
    console.log(`[API] ${req.method} ${req.url}`);
    next();
  });

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // No longer needed as we use Firestore
  // let smtpConfig: any = null;

  app.get("/api/config/smtp", async (req, res) => {
    console.log("Fetching SMTP config from Firestore...");
    try {
      if (!db) throw new Error("Firebase not initialized.");

      const emailSnap = await db.collection('config').doc('email').get();
      if (emailSnap.exists) {
        console.log("Config doc found in Firestore");
        const data = emailSnap.data();
        if (data) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          return res.json({
            host: data.host || "",
            port: data.port || "587",
            user: data.user || "",
            pass: data.pass ? "********" : "",
            secure: data.secure || false,
            brevo_api_key: data.brevo_api_key ? "********" : "",
            last_status: data.last_status,
            last_error: data.last_error,
            last_error_at: data.last_error_at,
            last_sent_at: data.last_sent_at,
            last_message_id: data.last_message_id
          });
        }
      }

      console.log("No config doc in Firestore, using env/defaults");
      res.json({
        host: process.env.SMTP_HOST || "",
        port: process.env.SMTP_PORT || "587",
        user: process.env.SMTP_USER || "",
        pass: process.env.SMTP_PASS ? "********" : "",
        secure: process.env.SMTP_SECURE === "true",
        brevo_api_key: process.env.BREVO_API_KEY ? "********" : ""
      });
    } catch (error: any) {
      console.error("Error fetching SMTP config:", error);
      res.status(500).json({ error: error.message || "Failed to fetch config" });
    }
  });

  app.post("/api/config/smtp", async (req, res) => {
    const { host, port, user, pass, secure, brevo_api_key } = req.body;
    console.log("Saving SMTP/Brevo config for user:", user);
    try {
      if (!db) throw new Error("Firebase not initialized.");

      const safeUser = (user && !user.includes('smtp-brevo.com')) ? user.trim() : (process.env.VERIFIED_SENDER_EMAIL || '');
      const updateData: any = { host, port, user: safeUser, secure };
      // Only update Sensitive fields if they are NOT the masked one
      if (pass && pass !== "********") {
        updateData.pass = pass;
      }
      if (brevo_api_key && brevo_api_key !== "********") {
        updateData.brevo_api_key = brevo_api_key;
      }

      logToFile(`[Config] Attempting to save email config. API Key provided: ${brevo_api_key ? (brevo_api_key === '********' ? 'MASKED' : 'REAL') : 'NONE'}`);

      await db.collection('config').doc('email').set(updateData, { merge: true });
      logToFile(`[Config] Email config saved successfully to Firestore. Merged keys: ${JSON.stringify(Object.keys(updateData))}`);
      console.log("Email config saved successfully to Firestore");
      res.json({ success: true });
    } catch (error: any) {
      console.error("Error saving SMTP config:", error);
      res.status(500).json({ error: error.message || "Failed to save config" });
    }
  });

  // --- Internal Email Helper ---
  const sendEmail = async ({ to, subject, text, type, data, adminNotify = false }: any) => {
    const targetEmail = to?.trim();
    logToFile(`[Email] Attempting to send ${type} email to ${targetEmail}...`);
    try {
      if (!db) throw new Error("Firebase not initialized.");
      const emailSnap = await db.collection('config').doc('email').get();
      const emailConfig = emailSnap.exists ? emailSnap.data() : null;

      if (emailConfig) {
        logToFile(`[Email Debug] Firestore Data Keys: ${JSON.stringify(Object.keys(emailConfig))}`);
      } else {
        logToFile(`[Email Debug] Firestore Doc 'config/email' NOT FOUND or EMPTY`);
      }

      // Prioritize Firestore but fallback to Env if Firestore is empty/missing
      const apiKey = (emailConfig?.brevo_api_key && emailConfig.brevo_api_key !== "********")
        ? emailConfig.brevo_api_key
        : process.env.BREVO_API_KEY;

      const rawEmail = (emailConfig?.user || process.env.SMTP_USER || '').trim();
      const fromEmail = rawEmail.includes('smtp-brevo.com')
        ? (process.env.VERIFIED_SENDER_EMAIL || '')
        : rawEmail;

      logToFile(`[Email] Config Source: ${emailConfig?.brevo_api_key ? 'Firestore' : 'Environment'}. Key starts with: ${apiKey ? apiKey.substring(0, 10) : 'NULL'}...`);

      if (!apiKey) throw new Error("Brevo API key missing. Set BREVO_API_KEY in env or Admin Panel.");
      if (!fromEmail) throw new Error("Sender email missing.");

      logToFile(`[Email] Sending from: ${fromEmail} to: ${targetEmail} (Admin Notify: ${adminNotify})`);

      const emailHtml = type ? getEmailTemplate(type, data) : undefined;

      // Construct recipients
      const recipients: any[] = [{ email: targetEmail }];

      // Construct payload for Brevo
      const brevoPayload: any = {
        sender: { name: "Wellness Partners", email: fromEmail },
        to: recipients,
        subject: subject || "Appointment Update",
        htmlContent: emailHtml || `<p>${text || ''}</p>`
      };

      // Add BCC to admin if requested
      if (adminNotify && fromEmail.includes('@') && fromEmail !== targetEmail) {
        brevoPayload.bcc = [{ email: fromEmail }];
      }

      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(brevoPayload)
      });

      if (!response.ok) {
        const err = await response.json() as any;
        logToFile(`[Email Error] Brevo API error (${response.status}): ${JSON.stringify(err)}`);

        await db.collection('config').doc('email').set({
          last_status: 'error',
          last_error: err?.message || `Brevo API error: ${response.status}`,
          last_error_at: new Date().toISOString()
        }, { merge: true });

        throw new Error(err?.message || `Brevo API error: ${response.status}`);
      }

      const result = await response.json() as any;
      logToFile(`[Email] Sent via Brevo API: ${result.messageId}`);
      console.log(`[Email] Sent via Brevo API: ${result.messageId}`);

      await db.collection('config').doc('email').set({
        last_status: 'success',
        last_message_id: result.messageId,
        last_sent_at: new Date().toISOString()
      }, { merge: true });

      return { success: true, messageId: result.messageId };
    } catch (error: any) {
      console.error("[Email Error]", error.message);
      throw error;
    }
  };

  app.post("/api/send-email", async (req, res) => {
    try {
      const result = await sendEmail(req.body);
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/test-smtp", async (req, res) => {
    try {
      let apiKey = req.body.brevo_api_key;
      let fromEmail = req.body.user;

      logToFile(`[Test Email] Testing connection with user: ${fromEmail}. Key provided: ${apiKey === '********' ? 'MASKED' : 'REAL'}`);

      if ((!apiKey || apiKey === "********") && db) {
        logToFile(`[Test Email] Pulling API Key from Firestore...`);
        const snap = await db.collection('config').doc('email').get();
        if (snap.exists) {
          const data = snap.data() || {};
          if (!apiKey || apiKey === "********") apiKey = data.brevo_api_key;
          if (!fromEmail) fromEmail = data.user;
        }
      }

      if ((!apiKey || apiKey === "********")) apiKey = process.env.BREVO_API_KEY;

      if (!apiKey || apiKey === "********") throw new Error("Brevo API key not found or still masked.");
      if (!fromEmail) throw new Error("Sender email (user) not found.");

      // Test 1: Account Connection
      logToFile(`[Test Email] Verifying account with Brevo API...`);
      const r = await fetch("https://api.brevo.com/v3/account", {
        headers: { "api-key": apiKey }
      });
      if (!r.ok) {
        const err = await r.json() as any;
        throw new Error(`Brevo API Key Invalid: ${err.message || r.status}`);
      }
      const account = await r.json() as any;
      logToFile(`[Test Email] Account verified: ${account.email}`);

      // Test 2: Send actual test email via helper
      logToFile(`[Test Email] Sending test email from ${fromEmail}...`);
      await sendEmail({
        to: fromEmail,
        subject: "Brevo Verification Success!",
        text: "Your Riley AI assistant can now send emails through Brevo.",
        type: 'confirmed',
        data: { reason: 'System Health Check', date: new Date().toLocaleDateString(), time: new Date().toLocaleTimeString() }
      });

      res.json({ success: true, message: `Connected as: ${account.email}` });
    } catch (error: any) {
      logToFile(`[Test Email Error] ${error.message}`);
      console.error("[Test Email Error]", error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // --- Google Integration Routes ---

  app.get("/api/google/auth-url", (req, res) => {
    const scopes = [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/userinfo.email'
    ];
    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'select_account'
    });
    res.json({ url });
  });

  app.get("/api/google/callback", async (req, res) => {
    const { code } = req.query;
    try {
      const { tokens } = await oauth2Client.getToken(code as string);

      // Get user email
      oauth2Client.setCredentials(tokens);
      const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
      const userInfo = await oauth2.userinfo.get();

      if (db) {
        await db.collection('settings').doc('google_oauth').set({
          ...tokens,
          connected_email: userInfo.data.email,
          updatedAt: new Date().toISOString()
        });
      }

      res.redirect("/admin?tab=google&connected=true");
    } catch (error) {
      console.error("Google Auth Callback Error:", error);
      res.redirect("/admin?tab=google&error=true");
    }
  });

  app.get("/api/google/status", async (req, res) => {
    try {
      if (!db) return res.json({ connected: false });
      const oauthSnap = await db.collection('settings').doc('google_oauth').get();
      if (oauthSnap.exists) {
        const data = oauthSnap.data();
        return res.json({
          connected: true,
          email: data.connected_email
        });
      }
      res.json({ connected: false });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch Google status" });
    }
  });

  app.post("/api/google/disconnect", async (req, res) => {
    try {
      if (db) {
        await db.collection('settings').doc('google_oauth').set({});
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to disconnect Google account" });
    }
  });

  app.get("/api/google/config", async (req, res) => {
    try {
      if (!db) throw new Error("DB not initialized");
      const configSnap = await db.collection('settings').doc('google_config').get();
      res.json(configSnap.exists ? configSnap.data() : { sheet_id: '', calendar_id: '' });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch Google config" });
    }
  });

  app.post("/api/google/config", async (req, res) => {
    try {
      if (!db) throw new Error("DB not initialized");
      await db.collection('settings').doc('google_config').set(req.body, { merge: true });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to save Google config" });
    }
  });

  // --- Integrated Booking Route ---

  app.post("/api/appointments/book", async (req, res) => {
    const { userId, userEmail, userName, date, time, reason } = req.body;

    if (!db) return res.status(500).json({ error: "Firebase not initialized" });

    try {
      // 1. Conflict Validation - Firebase
      const existingApts = await db.collection('appointments')
        .where('date', '==', date)
        .where('time', '==', time)
        .get();

      if (!existingApts.empty) {
        return res.status(409).json({ error: "This time slot is already booked. Please choose another time." });
      }

      logToFile(`[Booking] Starting booking for ${userEmail}`);

      let authClient;
      try {
        authClient = await getGoogleAuthClient();
        if (!authClient) {
          logToFile(`[Booking] getGoogleAuthClient returned null (missing tokens or client config)`);
        }
      } catch (authError: any) {
        logToFile(`[Booking] getGoogleAuthClient ERROR: ${authError.message}`);
        console.error("Auth Client Error:", authError);
      }

      const configSnap = await db.collection('settings').doc('google_config').get();
      const googleConfig = configSnap.exists ? configSnap.data() : {};
      logToFile(`[Booking] Google Config: ${JSON.stringify(googleConfig)}`);

      const timezone = googleConfig.timezone || "Asia/Karachi";

      // 1.5 Parse Date & Time using Timezone
      const normalizedTime = time.toLowerCase().trim();
      let finalDateTime = DateTime.fromFormat(`${date} ${normalizedTime}`, "yyyy-MM-dd h:mm a", { zone: timezone });

      if (!finalDateTime.isValid) {
        finalDateTime = DateTime.fromFormat(`${date} ${normalizedTime}`, "yyyy-MM-dd h a", { zone: timezone });
      }
      if (!finalDateTime.isValid) {
        finalDateTime = DateTime.fromFormat(`${date} ${normalizedTime}`, "yyyy-MM-dd ha", { zone: timezone });
      }
      if (!finalDateTime.isValid) {
        finalDateTime = DateTime.fromFormat(`${date} ${normalizedTime}`, "yyyy-MM-dd HH:mm", { zone: timezone });
      }

      const eventStartISO = finalDateTime.isValid ? finalDateTime.toISO() : DateTime.fromISO(date, { zone: timezone }).toISO();
      const eventEndISO = finalDateTime.isValid ? finalDateTime.plus({ hours: 1 }).toISO() : DateTime.fromISO(date, { zone: timezone }).plus({ hours: 1 }).toISO();

      logToFile(`[Booking] Proposed Slot: ${eventStartISO} to ${eventEndISO}`);

      // 2. Conflict Validation - Google Calendar
      if (authClient && googleConfig.calendar_id && eventStartISO && eventEndISO) {
        try {
          const calendar = google.calendar({ version: 'v3', auth: authClient });
          logToFile(`[Booking] Checking Google Calendar conflict...`);
          const events = await calendar.events.list({
            calendarId: googleConfig.calendar_id,
            timeMin: eventStartISO,
            timeMax: eventEndISO,
            singleEvents: true
          });

          if (events.data.items && events.data.items.length > 0) {
            logToFile(`[Booking] CONFLICT: Slot already booked in Google Calendar`);
            return res.status(409).json({ error: "This time slot is already booked in Google Calendar. Please choose another time." });
          }
        } catch (calError: any) {
          logToFile(`[Booking] Google Calendar Error: ${calError.message}`);
          console.error("Google Calendar Error:", calError);
          // Special case for 'invalid_client' which often comes from Google SDK
          if (calError.message.includes('invalid_client')) {
            return res.status(500).json({ error: "Google Integration Error: invalid_client. Please check Admin Google settings." });
          }
        }
      }

      // 3. Save to Firebase
      const appointmentData = {
        userId: userId || 'anonymous',
        userEmail,
        userName: userName || 'User',
        date,
        time,
        timezone, // Save the configured timezone
        reason,
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      const docRef = await db.collection('appointments').add(appointmentData);
      const appointmentId = docRef.id;

      // 4. (Async) Save to Google Sheets & Calendar
      const integrations = [];
      logToFile(`[Booking] Initializing integrations... authClient: ${!!authClient}`);

      if (authClient && googleConfig.sheet_id) {
        const sheets = google.sheets({ version: 'v4', auth: authClient });

        // Format for Sheets
        const formattedDate = finalDateTime.isValid ? finalDateTime.toFormat("MM/dd/yyyy") : date;
        const formattedTime = finalDateTime.isValid ? finalDateTime.toFormat("hh:mm a") : time;

        integrations.push(
          sheets.spreadsheets.values.append({
            spreadsheetId: googleConfig.sheet_id,
            range: 'Sheet1!A:J',
            valueInputOption: 'USER_ENTERED',
            requestBody: {
              values: [[
                userName || 'User',
                userEmail,
                '', // Phone
                reason,
                formattedDate,
                formattedTime,
                `Firebase ID: ${appointmentId}`,
                DateTime.now().setZone(timezone).toFormat("yyyy-MM-dd HH:mm:ss"),
                'pending', // Column I: Status
                appointmentId // Column J: Raw ID for Sync
              ]]
            }
          }).catch(e => console.error("Google Sheets Sync Failed:", e))
        );
      }

      if (authClient && googleConfig.calendar_id && eventStartISO && eventEndISO) {
        const calendar = google.calendar({ version: 'v3', auth: authClient });

        integrations.push(
          calendar.events.insert({
            calendarId: googleConfig.calendar_id,
            requestBody: {
              summary: `Appointment: ${reason}`,
              description: `Client: ${userName}\nEmail: ${userEmail}\nReason: ${reason}\nDate: ${date}\nTime: ${time}\nTimezone: ${timezone}`,
              start: { dateTime: eventStartISO, timeZone: timezone },
              end: { dateTime: eventEndISO, timeZone: timezone }
            }
          }).catch(e => console.error("Google Calendar Sync Failed:", e))
        );
      }

      // Wait for integrations (gracefully)
      logToFile(`[Booking] Awaiting ${integrations.length} integrations...`);
      await Promise.all(integrations);
      logToFile(`[Booking] Integrations finalized.`);

      // 5. Send Email
      logToFile(`[Booking] Preparing confirmation email...`);
      try {
        await sendEmail({
          to: userEmail,
          adminNotify: true,
          subject: 'Appointment Requested - Wellness Partners',
          type: 'pending',
          data: { reason, date, time, userName, userEmail }
        });
      } catch (e: any) {
        logToFile(`[Booking] ERROR: Email trigger failed: ${e.message}`);
        console.error("Booking confirmation email trigger failed:", e);
      }

      res.json({ success: true, appointmentId });

    } catch (error: any) {
      console.error("Booking Error:", error);
      res.status(500).json({ error: error.message || "An error occurred during booking." });
    }
  });

  app.post("/api/appointments/update-status", async (req, res) => {
    const { appointmentId, status, rejectionReason } = req.body;
    if (!db) return res.status(500).json({ error: "Firebase not initialized" });

    try {
      logToFile(`[Admin] Updating status for appointment ${appointmentId} to ${status}`);
      
      // 1. Update Firestore
      const aptRef = db.collection('appointments').doc(appointmentId);
      const aptSnap = await aptRef.get();
      if (!aptSnap.exists) return res.status(404).json({ error: "Appointment not found" });
      const aptData = aptSnap.data();

      const updateData: any = { status };
      if (rejectionReason) updateData.rejectionReason = rejectionReason;
      await aptRef.update(updateData);
      logToFile(`[Admin] Firestore updated for ${appointmentId}`);

      // 2. Sync with Google Sheets
      const authClient = await getGoogleAuthClient();
      const configSnap = await db.collection('settings').doc('google_config').get();
      const googleConfig = configSnap.exists ? configSnap.data() : {};

      if (authClient && googleConfig.sheet_id) {
        try {
          const sheets = google.sheets({ version: 'v4', auth: authClient });
          logToFile(`[Admin] Fetching Column G from Sheet: ${googleConfig.sheet_id}`);
          
          const response = await sheets.spreadsheets.values.get({
            spreadsheetId: googleConfig.sheet_id,
            range: 'Sheet1!G:J' // Search from G across to J (Raw ID)
          });

          const rows = response.data.values;
          if (rows) {
            const rowIndex = rows.findIndex(r => {
              const colG = String(r[0] || '').trim();
              const colJ = String(r[3] || '').trim(); // J is the 4th column in G:J (G, H, I, J)
              return colG === `Firebase ID: ${appointmentId}` || colG === appointmentId || colJ === appointmentId;
            });

            if (rowIndex !== -1) {
              await sheets.spreadsheets.values.update({
                spreadsheetId: googleConfig.sheet_id,
                range: `Sheet1!I${rowIndex + 1}`,
                valueInputOption: 'USER_ENTERED',
                requestBody: { values: [[status]] }
              });
              logToFile(`[Admin] Updated Google Sheet row ${rowIndex + 1} with status: ${status}`);
            } else {
              logToFile(`[Admin] WARNING: Appointment ID ${appointmentId} not found in Column G of Sheet.`);
            }
          }
        } catch (sheetError: any) {
          logToFile(`[Admin] Google Sheet Sync Failed: ${sheetError.message}`);
        }
      }

      // 4. Send Confirmation/Rejection Email
      logToFile(`[Admin] Sending ${status} email to: ${aptData.userEmail}`);
      await sendEmail({
        to: aptData.userEmail,
        adminNotify: true, 
        subject: status === 'confirmed' ? 'Appointment Confirmed - Wellness Partners' : 'Appointment Update - Wellness Partners',
        type: status as 'confirmed' | 'rejected',
        data: { 
          reason: aptData.reason, 
          date: aptData.date, 
          time: aptData.time,
          rejectionReason: rejectionReason
        }
      });
      logToFile(`[Admin] Status update workflow completed for ${appointmentId}`);

      res.json({ success: true });
    } catch (error: any) {
      console.error("Update Status Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/google/webhook", async (req, res) => {
    const { appointmentId, rejectionReason } = req.body;
    let { status } = req.body;
    if (status) status = status.toString().trim().toLowerCase();

    if (!db) return res.status(500).json({ error: "Firebase not initialized" });

    try {
      logToFile(`[Webhook] Incoming update from Google Sheet for ${appointmentId} to ${status}`);
      
      const aptRef = db.collection('appointments').doc(appointmentId);
      const aptSnap = await aptRef.get();
      if (!aptSnap.exists) {
        logToFile(`[Webhook] ERROR: Appointment ${appointmentId} not found in Firestore.`);
        return res.status(404).json({ error: "Appointment not found" });
      }
      const aptData = aptSnap.data();

      // Only update if status actually changed to avoid email loops
      if (aptData.status === status) {
        logToFile(`[Webhook] Status already '${status}' in Firestore. Skipping to prevent loop.`);
        return res.json({ success: true, message: "Status already up to date" });
      }

      await aptRef.update({ 
        status, 
        rejectionReason: rejectionReason || null,
        updatedAt: new Date().toISOString()
      });

      // Trigger Email
      await sendEmail({
        to: aptData.userEmail,
        adminNotify: true,
        subject: status === 'confirmed' ? 'Appointment Confirmed - Wellness Partners' : 'Appointment Update - Wellness Partners',
        type: status as 'confirmed' | 'rejected',
        data: { 
          reason: aptData.reason, 
          date: aptData.date, 
          time: aptData.time,
          rejectionReason: rejectionReason
        }
      });

      logToFile(`[Webhook] Successfully synced ${appointmentId} from Sheet to Firestore & Email SENT.`);
      res.json({ success: true });
    } catch (error: any) {
      logToFile(`[Webhook Error] ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  });

  // --- Styled Email Template Helper ---
  const getEmailTemplate = (type: 'pending' | 'confirmed' | 'rejected', data: any) => {
    const accentColor = '#aaff00'; // Lime from app
    const bgColor = '#0a0a0b';     // Dark from app
    const cardColor = '#1a1a1c';

    const statusLabels = {
      pending: { title: 'Request Received', subtitle: 'Your request has been received. We will be sending you a confirmation email soon.', color: '#fbbf24' },
      confirmed: { title: 'Booking Confirmed', subtitle: 'Great news! Your session is officially scheduled.', color: accentColor },
      rejected: { title: 'Update on Request', subtitle: 'We were unable to confirm your booking.', color: '#f87171' }
    };

    const label = statusLabels[type];

    return `
      <div style="background-color: ${bgColor}; color: #ffffff; font-family: 'Inter', Helvetica, Arial, sans-serif; padding: 40px 20px; line-height: 1.6;">
        <div style="max-width: 600px; margin: 0 auto;">
          <div style="text-align: center; margin-bottom: 32px;">
            <h1 style="color: ${accentColor}; font-size: 28px; font-weight: 700; margin: 0;">Wellness Partners</h1>
            <p style="color: #88888b; font-size: 14px; text-transform: uppercase; letter-spacing: 2px;">Your AI Health Assistant</p>
          </div>

          <div style="background-color: ${cardColor}; border-radius: 24px; padding: 40px; border: 1px solid rgba(255,255,255,0.05); box-shadow: 0 20px 40px rgba(0,0,0,0.4);">
            <div style="width: 64px; height: 64px; background: rgba(170, 255, 0, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 24px; border: 1px solid rgba(170, 255, 0, 0.2); line-height: 64px; text-align: center;">
              <span style="font-size: 32px;">${type === 'confirmed' ? '✅' : type === 'pending' ? '⏳' : '❌'}</span>
            </div>

            <h2 style="text-align: center; font-size: 24px; margin-bottom: 8px; color: ${label.color};">${label.title}</h2>
            <p style="text-align: center; color: #a1a1a6; margin-bottom: 32px; font-size: 16px;">${label.subtitle}</p>

            <div style="background: rgba(255,255,255,0.02); border-radius: 16px; padding: 24px; margin-bottom: 32px;">
              <div style="margin-bottom: 16px; border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom: 16px;">
                <p style="color: #88888b; font-size: 12px; text-transform: uppercase; margin-bottom: 4px;">Service</p>
                <p style="font-size: 18px; font-weight: 600; margin: 0;">${data.reason}</p>
              </div>
              <table width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="50%">
                    <p style="color: #88888b; font-size: 12px; text-transform: uppercase; margin-bottom: 4px;">Date</p>
                    <p style="font-size: 16px; font-weight: 500; margin: 0;">${data.date}</p>
                  </td>
                  <td width="50%">
                    <p style="color: #88888b; font-size: 12px; text-transform: uppercase; margin-bottom: 4px;">Time</p>
                    <p style="font-size: 16px; font-weight: 500; margin: 0;">${data.time}</p>
                  </td>
                </tr>
              </table>
            </div>

            ${type === 'confirmed' ? `
              <div style="text-align: center;">
                <a href="https://localhost:3000/appointments" style="display: inline-block; background-color: ${accentColor}; color: #000000; padding: 16px 32px; border-radius: 12px; font-weight: 700; text-decoration: none; font-size: 16px;">View My Appointments</a>
              </div>
            ` : ''}
            
            ${type === 'rejected' && data.rejectionReason ? `
              <div style="padding: 16px; background: rgba(248, 113, 113, 0.1); border-left: 4px solid #f87171; border-radius: 8px;">
                <p style="color: #f87171; font-weight: 600; margin: 0 0 4px 0;">Reason for Update:</p>
                <p style="color: #ffffff; margin: 0; font-size: 14px;">${data.rejectionReason}</p>
              </div>
            ` : ''}
          </div>

          <div style="text-align: center; margin-top: 40px;">
            <p style="color: #88888b; font-size: 12px;">© ${new Date().getFullYear()} Wellness Partners. All rights reserved.</p>
            <p style="color: #555558; font-size: 11px; margin-top: 8px;">This is an automated message, please do not reply to this email.</p>
          </div>
        </div>
      </div>
    `;
  };

  // --- AI Chat Proxy ---
  app.post('/api/chat', async (req, res) => {
    const { messages, tools, tool_choice, stream } = req.body;

    // Clean messages to remove unsupported properties like 'timestamp'
    const cleanMessages = messages.map((m: any) => {
      const cleaned: any = { role: m.role, content: m.content };
      if (m.tool_calls) cleaned.tool_calls = m.tool_calls;
      if (m.tool_call_id) cleaned.tool_call_id = m.tool_call_id;
      if (m.name) cleaned.name = m.name;
      return cleaned;
    });

    logToFile(`[Chat Proxy] Request received. Provider check...`);

    let key = process.env.OPENROUTER_API_KEY;
    let provider = 'openrouter';
    let geminiKey = process.env.GEMINI_API_KEY;

    let dbConfig: any = null;

    // Fetch config from Firestore
    if (db) {
      try {
        const configSnap = await db.collection('config').doc('riley').get();
        if (configSnap.exists) {
          dbConfig = configSnap.data();
          provider = dbConfig.aiProvider || 'openrouter';
          if (dbConfig.openrouter_key) key = dbConfig.openrouter_key;
          if (dbConfig.gemini_key) geminiKey = dbConfig.gemini_key;
          if (dbConfig.groq_key && provider === 'groq') key = dbConfig.groq_key;
        }
      } catch (e) {
        logToFile(`[Chat Proxy] Config fetch error: ${e}`);
      }
    }

    logToFile(`[Chat Proxy] Active Provider: ${provider}`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 45000); // 45s for AI

    try {
      if (provider === 'gemini') {
        if (!geminiKey) throw new Error("Gemini API Key is missing");

        // Transform OpenAI messages to Gemini
        const systemMsg = messages.find((m: any) => m.role === 'system');
        const userMsgs = messages.filter((m: any) => m.role !== 'system').map((m: any) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        }));

        const geminiBody = {
          contents: userMsgs,
          system_instruction: systemMsg ? { parts: [{ text: systemMsg.content }] } : undefined,
          generationConfig: { maxOutputTokens: 2048, temperature: 0.7 }
        };

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:streamGenerateContent?alt=sse&key=${geminiKey}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(geminiBody),
          signal: controller.signal
        });

        if (!response.ok) throw new Error(`Gemini API Error: ${response.status}`);

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');

        const reader = response.body?.getReader();
        if (!reader) throw new Error("No reader from Gemini");

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          // Gemini SSE sends blocks starting with "data: ". We need to parse them to extract text
          // and wrap them in OpenAI format so the frontend understands.
          const chunk = new TextDecoder().decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (text) {
                  const openaiChunk = { choices: [{ delta: { content: text } }] };
                  res.write(`data: ${JSON.stringify(openaiChunk)}\n\n`);
                }
              } catch (e) { /* skip partials */ }
            }
          }
        }
        res.end();
      } else if (provider === 'groq') {
        // --- Groq Logic (OpenAI Compatible) ---
        if (!key) throw new Error("Groq API Key is missing");

        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${key}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: dbConfig.groqModel || "llama-3.3-70b-versatile", // Dynamic or High performance default
            messages: cleanMessages,
            tools,
            tool_choice,
            stream
          }),
          signal: controller.signal
        });

        if (!response.ok) {
          const error = await response.json();
          logToFile(`[Chat Proxy] Groq ERROR: ${JSON.stringify(error)}`);
          return res.status(response.status).json(error);
        }

        if (stream) {
          res.setHeader('Content-Type', 'text/event-stream');
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Connection', 'keep-alive');
          const reader = response.body?.getReader();
          if (!reader) throw new Error("No reader");
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(value);
          }
          res.end();
        } else {
          res.json(await response.json());
        }
      } else {
        // --- OpenRouter Logic ---
        if (!key) throw new Error("OpenRouter API Key is missing");

        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${key}`,
            "HTTP-Referer": "http://localhost:3000",
            "X-Title": "Riley AI Assistant",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "openrouter/free",
            messages: cleanMessages,
            tools,
            tool_choice,
            stream
          }),
          signal: controller.signal
        });

        if (!response.ok) {
          const error = await response.json();
          logToFile(`[Chat Proxy] OpenRouter ERROR: ${JSON.stringify(error)}`);
          return res.status(response.status).json(error);
        }

        if (stream) {
          res.setHeader('Content-Type', 'text/event-stream');
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Connection', 'keep-alive');
          const reader = response.body?.getReader();
          if (!reader) throw new Error("No reader");
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(value);
          }
          res.end();
        } else {
          res.json(await response.json());
        }
      }
    } catch (error: any) {
      logToFile(`[Chat Proxy] CRITICAL: ${error.message}`);
      if (stream) {
        const errorChunk = { error: { message: error.message } };
        res.write(`data: ${JSON.stringify(errorChunk)}\n\n`);
        res.end();
      } else {
        res.status(500).json({ error: error.message });
      }
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // --- AI Connectivity Test ---
  app.post('/api/test-ai', async (req, res) => {
    const { provider, key, groqModel } = req.body;
    if (!key) return res.status(400).json({ success: false, error: "API Key is required for testing." });

    try {
      if (provider === 'gemini') {
        const geminiBody = {
          contents: [{ role: 'user', parts: [{ text: "Respond with only the word 'OK' if you can hear me." }] }]
        };
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(geminiBody)
        });

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err?.error?.message || `Gemini Status: ${response.status}`);
        }
        res.json({ success: true, model: "Gemini 1.5 Flash" });
      } else if (provider === 'groq') {
        const configSnap = await db.collection('config').doc('riley').get();
        const dbConfig = configSnap.exists ? configSnap.data() : {};
        
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${key}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: groqModel || dbConfig.groqModel || "llama-3.3-70b-versatile",
            messages: [{ role: "user", content: "Say OK" }]
          })
        });

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err?.error?.message || `Groq Status: ${response.status}`);
        }
        const data = await response.json();
        res.json({ success: true, model: data.model || "Groq Llama-3" });
      } else {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${key}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "openrouter/free",
            messages: [{ role: "user", content: "Say OK" }]
          })
        });

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err?.error?.message || `OpenRouter Status: ${response.status}`);
        }
        const data = await response.json();
        res.json({ success: true, model: data.model || "OpenRouter Free" });
      }
    } catch (error: any) {
      console.error("[Test AI Error]", error.message);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // 404 for unmatched API routes
  app.use("/api/*", (req, res) => {
    console.warn(`[API] 404 Not Found: ${req.method} ${req.originalUrl}`);
    res.status(404).json({ error: `Not Found: ${req.originalUrl}` });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
