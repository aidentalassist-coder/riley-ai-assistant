import "dotenv/config";
import express, { Request, Response } from "express";
import { createServer as createViteServer } from "vite";
import nodemailer from "nodemailer";
import path from "path";
import { fileURLToPath } from "url";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, setDoc, collection, getDocs, query, where, addDoc } from "firebase/firestore";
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
  if (fs.existsSync(firebaseConfigPath)) {
    const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    console.log("Firebase (Client SDK) initialized for server-side use");
  } else {
    console.warn("firebase-applet-config.json not found. Firestore will be unavailable on server.");
  }
} catch (error) {
  console.error("Firebase initialization failed:", error);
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
    const oauthDoc = await getDoc(doc(db, 'settings', 'google_oauth'));
    if (!oauthDoc.exists()) return null;
    
    const tokens = oauthDoc.data();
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
    client.on('tokens', async (newTokens) => {
      console.log("Saving refreshed Google tokens...");
      await setDoc(doc(db, 'settings', 'google_oauth'), newTokens, { merge: true });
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
      
      const emailDoc = await getDoc(doc(db, 'config', 'email'));
      if (emailDoc.exists()) {
        console.log("Config doc found in Firestore");
        const data = emailDoc.data();
        if (data) {
          return res.json({
            ...data,
            pass: data.pass ? "********" : ""
          });
        }
      }
      
      console.log("No config doc in Firestore, using env/defaults");
      res.json({
        host: process.env.SMTP_HOST || "",
        port: process.env.SMTP_PORT || "587",
        user: process.env.SMTP_USER || "",
        pass: process.env.SMTP_PASS ? "********" : "",
        secure: process.env.SMTP_SECURE === "true"
      });
    } catch (error: any) {
      console.error("Error fetching SMTP config:", error);
      res.status(500).json({ error: error.message || "Failed to fetch config" });
    }
  });

  app.post("/api/config/smtp", async (req, res) => {
    const { host, port, user, pass, secure } = req.body;
    console.log("Saving SMTP config for user:", user);
    try {
      if (!db) throw new Error("Firebase not initialized.");
      
      const updateData: any = { host, port, user, secure };
      // Only update password if it's not the masked one
      if (pass && pass !== "********") {
        updateData.pass = pass;
      }
      
      await setDoc(doc(db, 'config', 'email'), updateData, { merge: true });
      console.log("SMTP config saved successfully to Firestore");
      res.json({ success: true });
    } catch (error: any) {
      console.error("Error saving SMTP config:", error);
      res.status(500).json({ error: error.message || "Failed to save config" });
    }
  });

  // --- Internal Email Helper ---
  const sendEmail = async ({ to, subject, text, type, data }: any) => {
    try {
      if (!db) throw new Error("Firebase not initialized.");
      const configDoc = await getDoc(doc(db, 'config', 'email'));
      const emailConfig = configDoc.exists() ? configDoc.data() : null;

      const host = emailConfig?.host || process.env.SMTP_HOST;
      const user = emailConfig?.user || process.env.SMTP_USER;
      const pass = emailConfig?.pass || process.env.SMTP_PASS;
      const port = emailConfig?.port || process.env.SMTP_PORT || 587;
      const secure = emailConfig ? emailConfig.secure : (process.env.SMTP_SECURE === "true");

      if (!host || !user || !pass) {
        throw new Error("SMTP credentials missing. Please configure them in the Admin panel.");
      }

      const transporter = nodemailer.createTransport({
        host,
        port: Number(port),
        secure,
        auth: { user, pass }
      });

      const emailHtml = type ? getEmailTemplate(type, data) : undefined;

      const info = await transporter.sendMail({
        from: `"Wellness Partners" <${user}>`,
        to,
        subject: subject || 'Appointment Update',
        text: text || '',
        html: emailHtml
      });

      console.log(`[Email] Sent: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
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
      const { host, port, user, pass, secure } = req.body;
      console.log("Testing SMTP for:", user);
      
      let actualPass = pass;
      if (pass === "********") {
        if (!db) throw new Error("Firebase not initialized. Cannot retrieve actual password.");
        console.log("Fetching password from DB...");
        const configDoc = await getDoc(doc(db, 'config', 'email'));
        actualPass = configDoc.exists() ? configDoc.data().pass : pass;
      }

      const transporter = nodemailer.createTransport({
        host: host,
        port: Number(port),
        secure: secure === "true" || secure === true,
        auth: { user, pass: actualPass },
      });

      console.log("Verifying transporter...");
      await transporter.verify();
      
      console.log("Sending test email...");
      const info = await transporter.sendMail({
        from: `"Riley AI Test" <${user}>`,
        to: user,
        subject: "SMTP Setup Success",
        text: "If you received this, your Riley AI email configuration is working correctly!",
      });
      
      console.log("Test success:", info.messageId);
      res.json({ success: true, messageId: info.messageId });
    } catch (error: any) {
      console.error("SMTP Test Error:", error);
      res.status(500).json({ success: false, error: error.message || "Unknown error during SMTP test" });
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
        await setDoc(doc(db, 'settings', 'google_oauth'), {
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
      const oauthDoc = await getDoc(doc(db, 'settings', 'google_oauth'));
      if (oauthDoc.exists()) {
        const data = oauthDoc.data();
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
        await setDoc(doc(db, 'settings', 'google_oauth'), {});
        // In practice, we might want to delete the doc or use deleteDoc
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to disconnect Google account" });
    }
  });

  app.get("/api/google/config", async (req, res) => {
    try {
      if (!db) throw new Error("DB not initialized");
      const configDoc = await getDoc(doc(db, 'settings', 'google_config'));
      res.json(configDoc.exists() ? configDoc.data() : { sheet_id: '', calendar_id: '' });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch Google config" });
    }
  });

  app.post("/api/google/config", async (req, res) => {
    try {
      if (!db) throw new Error("DB not initialized");
      await setDoc(doc(db, 'settings', 'google_config'), req.body, { merge: true });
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
      const aptQuery = query(
        collection(db, 'appointments'),
        where('date', '==', date),
        where('time', '==', time)
      );
      const existingApts = await getDocs(aptQuery);
      if (!existingApts.empty) {
        return res.status(409).json({ error: "This time slot is already booked. Please choose another time." });
      }

      const authClient = await getGoogleAuthClient();
      const configDoc = await getDoc(doc(db, 'settings', 'google_config'));
      const googleConfig = configDoc.exists() ? configDoc.data() : {};
      const timezone = googleConfig.timezone || "Asia/Karachi";

      // 1.5 Parse Date & Time using Timezone
      // We normalize the time string to handle formats like "10am", "2 PM", "14:00"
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
      
      // If still invalid, we keep the original string for display but use start of day for ISO
      const eventStartISO = finalDateTime.isValid ? finalDateTime.toISO() : DateTime.fromISO(date, { zone: timezone }).toISO();
      const eventEndISO = finalDateTime.isValid ? finalDateTime.plus({ hours: 1 }).toISO() : DateTime.fromISO(date, { zone: timezone }).plus({ hours: 1 }).toISO();

      // 2. Conflict Validation - Google Calendar
      if (authClient && googleConfig.calendar_id && eventStartISO && eventEndISO) {
        const calendar = google.calendar({ version: 'v3', auth: authClient });
        
        const events = await calendar.events.list({
          calendarId: googleConfig.calendar_id,
          timeMin: eventStartISO,
          timeMax: eventEndISO,
          singleEvents: true
        });

        if (events.data.items && events.data.items.length > 0) {
          return res.status(409).json({ error: "This time slot is already booked in Google Calendar. Please choose another time." });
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
      const docRef = await addDoc(collection(db, 'appointments'), appointmentData);
      const appointmentId = docRef.id;

      // 4. (Async) Save to Google Sheets & Calendar
      const integrations = [];

      if (authClient && googleConfig.sheet_id) {
        const sheets = google.sheets({ version: 'v4', auth: authClient });
        
        // Format for Sheets
        const formattedDate = finalDateTime.isValid ? finalDateTime.toFormat("MM/dd/yyyy") : date;
        const formattedTime = finalDateTime.isValid ? finalDateTime.toFormat("hh:mm a") : time;

        integrations.push(
          sheets.spreadsheets.values.append({
            spreadsheetId: googleConfig.sheet_id,
            range: 'Sheet1!A:H',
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
                DateTime.now().setZone(timezone).toFormat("yyyy-MM-dd HH:mm:ss")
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
      await Promise.all(integrations);

      // 5. Send Email
      try {
        await sendEmail({
          to: userEmail,
          subject: 'Appointment Requested - Wellness Partners',
          type: 'pending',
          data: { reason, date, time }
        });
      } catch (e) {
        console.error("Booking confirmation email trigger failed:", e);
      }

      res.json({ success: true, appointmentId });

    } catch (error: any) {
      console.error("Booking Error:", error);
      res.status(500).json({ error: error.message || "An error occurred during booking." });
    }
  });

  // --- Styled Email Template Helper ---
  const getEmailTemplate = (type: 'pending' | 'confirmed' | 'rejected', data: any) => {
    const accentColor = '#aaff00'; // Lime from app
    const bgColor = '#0a0a0b';     // Dark from app
    const cardColor = '#1a1a1c';
    
    const statusLabels = {
      pending: { title: 'Request Received', subtitle: 'Your appointment request is being reviewed.', color: '#fbbf24' },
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
    logToFile(`[Chat Proxy] Request received. Provider check...`);
    
    let key = process.env.OPENROUTER_API_KEY;
    let provider = 'openrouter';
    let geminiKey = process.env.GEMINI_API_KEY;

    // Fetch config from Firestore
    if (db) {
      try {
        const configDoc = await getDoc(doc(db, 'config', 'riley'));
        if (configDoc.exists()) {
          const dbConfig = configDoc.data();
          provider = dbConfig.aiProvider || 'openrouter';
          if (dbConfig.openrouter_key) key = dbConfig.openrouter_key;
          if (dbConfig.gemini_key) geminiKey = dbConfig.gemini_key;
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

        const response = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:streamGenerateContent?alt=sse&key=${geminiKey}`, {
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
            messages,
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
      res.status(500).json({ error: error.message });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // --- AI Connectivity Test ---
  app.post('/api/test-ai', async (req, res) => {
    const { provider, key } = req.body;
    if (!key) return res.status(400).json({ success: false, error: "API Key is required for testing." });

    try {
      if (provider === 'gemini') {
        const geminiBody = {
          contents: [{ role: 'user', parts: [{ text: "Respond with only the word 'OK' if you can hear me." }] }]
        };
        const response = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(geminiBody)
        });

        if (!response.ok) {
          const err = await response.json();
          throw new Error(err?.error?.message || `Gemini Status: ${response.status}`);
        }
        res.json({ success: true, model: "Gemini 1.5 Flash" });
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
