import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Activity, Settings, Link, Mail, Database, BookOpen, Trash2, LogOut, 
  Download, Check, X, Shield, Terminal, ArrowLeft, RefreshCw, Calendar, 
  MessageSquare, AlertTriangle, Save, CheckCircle, XCircle, FileText, Plus,
  Lock, Menu
} from 'lucide-react';
import BottomNav from '../components/BottomNav';
import { motion, AnimatePresence } from 'motion/react';
import { db, auth } from '../firebase';
import { doc, getDoc, setDoc, collection, getDocs, addDoc, deleteDoc, onSnapshot, updateDoc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import SearchFilterSort from '../components/SearchFilterSort';

export default function Admin() {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  
  // Data states
  const [config, setConfig] = useState<any>({ 
    greetingMessage: '', 
    systemPrompt: '', 
    voiceSpeed: 1, 
    voiceName: '', 
    openrouter_key: '', 
    gemini_key: '', 
    groq_key: '',
    aiProvider: 'openrouter',
    groqModel: 'llama-3.3-70b-versatile'
  });
  const [knowledgeBase, setKnowledgeBase] = useState<any[]>([]);
  const [examples, setExamples] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [emailConfig, setEmailConfig] = useState<any>({ host: '', port: '587', user: '', pass: '', secure: false, brevo_api_key: '' });
  const [toast, setToast] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [testResults, setTestResults] = useState({ smtp: '', firebase: '', google: '', ai: '' });
  const [isTesting, setIsTesting] = useState({ smtp: false, firebase: false, google: false, ai: false });
  const [googleStatus, setGoogleStatus] = useState({ connected: false, email: '' });
  const [googleConfig, setGoogleConfig] = useState({ sheet_id: '', calendar_id: '', timezone: 'Asia/Karachi' });
  const [rejectModal, setRejectModal] = useState({ show: false, id: '', reason: '' });
  const [filter, setFilter] = useState('all');
  const [isSaving, setIsSaving] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  // Search/Filter/Sort states for different tabs
  const [aptSearch, setAptSearch] = useState('');
  const [aptSortBy, setAptSortBy] = useState('date');
  const [aptSortOrder, setAptSortOrder] = useState<'asc' | 'desc'>('desc');

  const [sessionSearch, setSessionSearch] = useState('');
  const [sessionSortBy, setSessionSortBy] = useState('date');
  const [sessionSortOrder, setSessionSortOrder] = useState<'asc' | 'desc'>('desc');

  const [kbSearch, setKbSearch] = useState('');
  const [kbSortBy, setKbSortBy] = useState('title');
  const [kbSortOrder, setKbSortOrder] = useState<'asc' | 'desc'>('asc');

  const [exSearch, setExSearch] = useState('');
  const [exSortBy, setExSortBy] = useState('userSays');
  const [exSortOrder, setExSortOrder] = useState<'asc' | 'desc'>('asc');

  const filteredAppointments = useMemo(() => {
    return appointments
      .filter(apt => {
        const matchesSearch = apt.reason?.toLowerCase().includes(aptSearch.toLowerCase()) || 
                             apt.userName?.toLowerCase().includes(aptSearch.toLowerCase()) || 
                             apt.userEmail?.toLowerCase().includes(aptSearch.toLowerCase());
        const matchesStatus = filter === 'all' ? apt.status !== 'rejected' : apt.status === 'rejected';
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        let comp = 0;
        if (aptSortBy === 'date') comp = new Date(`${a.date} ${a.time}`).getTime() - new Date(`${b.date} ${b.time}`).getTime();
        else if (aptSortBy === 'registered') comp = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
        else if (aptSortBy === 'userName') comp = (a.userName || '').localeCompare(b.userName || '');
        return aptSortOrder === 'desc' ? -comp : comp;
      });
  }, [appointments, aptSearch, filter, aptSortBy, aptSortOrder]);

  const filteredSessions = useMemo(() => {
    return sessions
      .filter(s => {
        const lastMsg = s.messages && s.messages.length > 0 ? s.messages[s.messages.length - 1].content.toLowerCase() : '';
        return s.type?.toLowerCase().includes(sessionSearch.toLowerCase()) || lastMsg.includes(sessionSearch.toLowerCase());
      })
      .sort((a, b) => {
        let comp = 0;
        if (sessionSortBy === 'date') comp = new Date(a.startTime || 0).getTime() - new Date(b.startTime || 0).getTime();
        else if (sessionSortBy === 'duration') comp = (a.duration || 0) - (b.duration || 0);
        return sessionSortOrder === 'desc' ? -comp : comp;
      });
  }, [sessions, sessionSearch, sessionSortBy, sessionSortOrder]);

  const filteredKB = useMemo(() => {
    return knowledgeBase
      .filter(k => k.title?.toLowerCase().includes(kbSearch.toLowerCase()) || k.content?.toLowerCase().includes(kbSearch.toLowerCase()))
      .sort((a, b) => {
        let comp = (a[kbSortBy] || '').localeCompare(b[kbSortBy] || '');
        return kbSortOrder === 'desc' ? -comp : comp;
      });
  }, [knowledgeBase, kbSearch, kbSortBy, kbSortOrder]);

  const filteredExamples = useMemo(() => {
    return examples
      .filter(e => e.userSays?.toLowerCase().includes(exSearch.toLowerCase()) || e.rileyResponds?.toLowerCase().includes(exSearch.toLowerCase()))
      .sort((a, b) => {
        let comp = (a[exSortBy] || '').localeCompare(b[exSortBy] || '');
        return exSortOrder === 'desc' ? -comp : comp;
      });
  }, [examples, exSearch, exSortBy, exSortOrder]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    // Check for URL params (OAuth callback)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('tab') === 'google') {
      setActiveTab('google');
      if (urlParams.get('connected') === 'true') {
        showToast('✓ Google Account connected successfully');
      } else if (urlParams.get('error') === 'true') {
        showToast('⚠ Google connection failed');
      }
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (user) {
        // We still check for admin data if they were ALREADY authenticated via password
        // But we don't auto-authenticate here
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        const isAdmin = userDoc.exists() && userDoc.data().role === 'admin';
        if (isAdmin || (user.email === 'aimanishaq52@gmail.com' && user.emailVerified)) {
          // If already authenticated by password, we load data
          if (isAuthenticated) loadAdminData();
        }
      }
    });

    return () => unsubscribe();
  }, [isAuthenticated]);

  const loadAdminData = async () => {
    try {
      // Load config
      const configDoc = await getDoc(doc(db, 'config', 'riley'));
      if (configDoc.exists()) setConfig(configDoc.data());

      // Load Email Config (Cache busted)
      const emailRes = await fetch(`/api/config/smtp?_=${Date.now()}`);
      if (emailRes.ok) {
        const emailData = await emailRes.json();
        // Skip setting if we got an error object instead of config
        if (!emailData.error) {
          setEmailConfig({
            host: emailData.host || '',
            port: emailData.port || '587',
            user: emailData.user || '',
            pass: emailData.pass || '',
            secure: emailData.secure || false,
            brevo_api_key: emailData.brevo_api_key || '',
            last_status: emailData.last_status,
            last_error: emailData.last_error,
            last_error_at: emailData.last_error_at,
            last_sent_at: emailData.last_sent_at,
            last_message_id: emailData.last_message_id
          });
        }
      }

      // Load knowledge base
      const kbSnapshot = await getDocs(collection(db, 'config', 'riley', 'knowledgeBase'));
      setKnowledgeBase(kbSnapshot.docs.map(d => ({ id: d.id, ...d.data() })));

      // Load examples
      const exSnapshot = await getDocs(collection(db, 'config', 'riley', 'examples'));
      setExamples(exSnapshot.docs.map(d => ({ id: d.id, ...d.data() })));

      // Load Google integration status
      const googleStatusRes = await fetch('/api/google/status');
      if (googleStatusRes.ok) setGoogleStatus(await googleStatusRes.json());

      // Load Google integration config
      const googleConfigRes = await fetch('/api/google/config');
      if (googleConfigRes.ok) {
        const gData = await googleConfigRes.json();
        setGoogleConfig({
          sheet_id: gData.sheet_id || '',
          calendar_id: gData.calendar_id || '',
          timezone: gData.timezone || 'Asia/Karachi'
        });
      }

      // Load sessions
      const unsubscribeSessions = onSnapshot(collection(db, 'sessions'), (snapshot) => {
        const sorted = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));
        sorted.sort((a, b) => new Date(b.startTime || 0).getTime() - new Date(a.startTime || 0).getTime());
        setSessions(sorted);
      }, (error) => {
        console.error("Session snapshot error:", error);
      });

      // Load appointments
      const unsubscribeAppointments = onSnapshot(collection(db, 'appointments'), (snapshot) => {
        const sorted = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as any));
        // Sort primarily by scheduled appointment date, then by creation time
        sorted.sort((a, b) => {
          const dateA = new Date(`${a.date} ${a.time}`).getTime();
          const dateB = new Date(`${b.date} ${b.time}`).getTime();
          if (dateA !== dateB) return dateB - dateA;
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        });
        setAppointments(sorted);
      }, (error) => {
        console.error("Appointments snapshot error:", error);
      });

      return () => {
        unsubscribeSessions();
        unsubscribeAppointments();
      };
    } catch (error: any) {
      console.error("Error loading admin data:", error);
      alert("Error loading admin data: " + error.message);
    }
  };

  const updateStatus = async (id: string, status: string, rejectionReason?: string) => {
    try {
      const resp = await fetch('/api/appointments/update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointmentId: id,
          status,
          rejectionReason
        })
      });

      if (!resp.ok) {
        throw new Error('Failed to update status on server');
      }

      setRejectModal({ show: false, id: '', reason: '' });
      showToast(`✓ Appointment ${status} successfully and synced`);
    } catch (error) {
      console.error("Error updating status:", error);
      showToast('⚠ Failed to update appointment status');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.trim() === 'wellness2024') {
      setIsAuthenticated(true);
      
      // Load data immediately on password success
      loadAdminData();
      
      if (auth.currentUser) {
        try {
          await setDoc(doc(db, 'users', auth.currentUser.uid), {
            name: auth.currentUser.displayName || 'Admin',
            role: 'admin'
          }, { merge: true });
        } catch (err: any) {
          console.error("User Role Update Error:", err);
        }
      }
    } else {
      setError(true);
      setTimeout(() => setError(false), 500);
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

   const saveConfig = async () => {
    setIsSaving(true);
    try {
      await setDoc(doc(db, 'config', 'riley'), config);
      showToast('✓ Config saved successfully');
    } catch (e) {
      showToast('⚠ Error saving config');
    } finally {
      setIsSaving(false);
    }
  };

  const addKnowledge = async () => {
    const newEntry = { title: 'New Topic', content: 'Details here', order: knowledgeBase.length };
    const docRef = await addDoc(collection(db, 'config', 'riley', 'knowledgeBase'), newEntry);
    setKnowledgeBase([...knowledgeBase, { id: docRef.id, ...newEntry }]);
  };

  const deleteKnowledge = async (id: string) => {
    await deleteDoc(doc(db, 'config', 'riley', 'knowledgeBase', id));
    setKnowledgeBase(knowledgeBase.filter(k => k.id !== id));
  };

  const addExample = async () => {
    const newEx = { userSays: 'Hello', rileyResponds: 'Hi there!', order: examples.length };
    const docRef = await addDoc(collection(db, 'config', 'riley', 'examples'), newEx);
    setExamples([...examples, { id: docRef.id, ...newEx }]);
  };

  const deleteExample = async (id: string) => {
    await deleteDoc(doc(db, 'config', 'riley', 'examples', id));
    setExamples(examples.filter(e => e.id !== id));
  };

  const clearSessions = async () => {
    if (window.confirm('Are you absolutely sure? This will delete all session history. This cannot be undone.')) {
      for (const session of sessions) {
        await deleteDoc(doc(db, 'sessions', session.id));
      }
      showToast('✓ All sessions cleared');
    }
  };

  const saveEmailConfig = async () => {
    setIsSaving(true);
    try {
      // 1. Save to Firestore directly from frontend (most reliable)
      const updateData: any = { 
        ...emailConfig,
        user: emailConfig.user.trim(),
        host: emailConfig.host.trim(),
        pass: emailConfig.pass.trim(),
        brevo_api_key: emailConfig.brevo_api_key.trim()
      };
      if (updateData.pass === '********' || updateData.brevo_api_key === '********') {
        const docSnap = await getDoc(doc(db, 'config', 'email'));
        if (docSnap.exists()) {
          if (updateData.pass === '********') updateData.pass = docSnap.data().pass;
          if (updateData.brevo_api_key === '********') updateData.brevo_api_key = docSnap.data().brevo_api_key;
        }
      }
      // Remove undefined values to prevent Firestore errors
      Object.keys(updateData).forEach(key => {
        if (updateData[key] === undefined) delete updateData[key];
      });

      await setDoc(doc(db, 'config', 'email'), updateData, { merge: true });

      // 2. Also notify server (explicit payload)
      const payload = {
        host: updateData.host,
        port: updateData.port,
        user: updateData.user,
        pass: updateData.pass,
        secure: updateData.secure,
        brevo_api_key: updateData.brevo_api_key
      };

      console.log("Saving config payload:", JSON.stringify(payload));

      const res = await fetch('/api/config/smtp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      if (res.ok) {
        showToast('✓ Email configuration saved');
      } else {
        showToast('⚠ Saved to DB, but server sync failed');
      }
    } catch (error: any) {
      console.error("Error saving email config:", error);
      alert("Failed to save email config: " + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const exportSessions = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(sessions, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "riley_sessions.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const connectGoogle = async () => {
    try {
      const res = await fetch('/api/google/auth-url');
      const { url } = await res.json();
      window.location.href = url;
    } catch (error) {
      showToast('⚠ Failed to start Google Auth');
    }
  };

  const disconnectGoogle = async () => {
    if (window.confirm('Are you sure you want to disconnect Google? Integrations will stop working.')) {
      try {
        const res = await fetch('/api/google/disconnect', { method: 'POST' });
        if (res.ok) {
          setGoogleStatus({ connected: false, email: '' });
          showToast('✓ Google Account disconnected');
        }
      } catch (error) {
        showToast('⚠ Disconnect failed');
      }
    }
  };

  const saveGoogleConfig = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/google/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(googleConfig)
      });
      if (res.ok) showToast('✓ Google integration config saved');
    } catch (error) {
      showToast('⚠ Config save failed');
    } finally {
      setIsSaving(false);
    }
  };

  const testSMTP = async () => {
    setIsTesting({ ...isTesting, smtp: true });
    setTestResults({ ...testResults, smtp: 'Testing...' });
    try {
      const res = await fetch('/api/test-smtp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(emailConfig)
      });
      
      if (!res.ok && res.status !== 500) {
        throw new Error(`Server responded with status ${res.status}: ${res.statusText}`);
      }
      
      const text = await res.text();
      console.log("SMTP Test Raw Response:", text);
      
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`Invalid JSON response (Status ${res.status}). Body: ${text.slice(0, 50)}...`);
      }

      if (data.success) {
        setTestResults({ ...testResults, smtp: '✓ Success! Connected as ' + data.message.split(': ')[1] });
      } else {
        setTestResults({ ...testResults, smtp: '⚠ Failed: ' + data.error });
      }
    } catch (error: any) {
      setTestResults({ ...testResults, smtp: '⚠ Error: ' + error.message });
    } finally {
      setIsTesting({ ...isTesting, smtp: false });
    }
  };

  const testFirebase = async () => {
    setIsTesting({ ...isTesting, firebase: true });
    setTestResults({ ...testResults, firebase: 'Testing...' });
    try {
      // Test read
      const configDoc = await getDoc(doc(db, 'config', 'riley'));
      // Test write (to a tiny test doc)
      await setDoc(doc(db, 'config', 'test_connection'), { lastTest: new Date().toISOString() });
      setTestResults({ ...testResults, firebase: '✓ Success! Firestore Read/Write OK' });
    } catch (error: any) {
      setTestResults({ ...testResults, firebase: '⚠ Error: ' + error.message });
    } finally {
      setIsTesting({ ...isTesting, firebase: false });
    }
  };

  const testAI = async () => {
    setIsTesting({ ...isTesting, ai: true });
    setTestResults({ ...testResults, ai: 'Connecting...' });
    try {
      const res = await fetch('/api/test-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          provider: config.aiProvider,
          key: config.aiProvider === 'gemini' ? config.gemini_key : (config.aiProvider === 'groq' ? config.groq_key : config.openrouter_key),
          groqModel: config.groqModel
        })
      });
      const data = await res.json();
      if (data.success) {
        setTestResults({ ...testResults, ai: `✓ Success! (Model: ${data.model})` });
      } else {
        setTestResults({ ...testResults, ai: `⚠ Failed: ${data.error}` });
      }
    } catch (error: any) {
      setTestResults({ ...testResults, ai: `⚠ Error: ${error.message}` });
    } finally {
      setIsTesting({ ...isTesting, ai: false });
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="flex-center" style={{ height: '100vh', flexDirection: 'column' }}>
        <motion.div 
          animate={error ? { x: [-10, 10, -10, 10, 0] } : {}}
          transition={{ duration: 0.4 }}
          className="glass-card" 
          style={{ padding: '40px', width: '90%', maxWidth: '400px', textAlign: 'center' }}
        >
          <div style={{ background: 'rgba(170, 255, 0, 0.1)', width: '64px', height: '64px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <Lock size={32} color="var(--accent-primary)" />
          </div>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '8px' }}>Admin Access</h1>
          <p style={{ color: 'var(--text-muted)', marginBottom: '32px' }}>Enter password to access Riley configuration.</p>
          
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <input 
              type="password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password" 
              style={{ width: '100%', borderColor: error ? 'var(--error)' : 'var(--glass-border)' }}
            />
            <button type="submit" className="pill-btn" style={{ width: '100%' }}>Enter Admin</button>
          </form>
          <button onClick={() => navigate('/')} style={{ marginTop: '24px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Return to App</button>
        </motion.div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', flexDirection: isMobile ? 'column' : 'row' }}>
      {/* Mobile Top Bar */}
      {isMobile && (
        <header className="glass-card" style={{ padding: '16px 24px', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 110, borderTop: 'none', borderLeft: 'none', borderRight: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <h2 style={{ fontSize: '1.1rem', color: 'var(--accent-primary)', margin: 0 }}>Riley Admin</h2>
          </div>
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="icon-btn">
            {isSidebarOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </header>
      )}

      {/* Sidebar */}
      <AnimatePresence>
        {(isSidebarOpen || !isMobile) && (
          <motion.aside 
            initial={isMobile ? { x: -300 } : false}
            animate={{ x: 0 }}
            exit={isMobile ? { x: -300 } : false}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="glass-card" 
            style={{ 
              width: isMobile ? '280px' : '250px', 
              borderRadius: 0, 
              borderTop: 'none', borderBottom: 'none', borderLeft: 'none', 
              display: 'flex', flexDirection: 'column', padding: '24px 0',
              position: isMobile ? 'fixed' : 'relative',
              top: 0, left: 0, height: '100vh',
              zIndex: 120,
              background: 'var(--bg-base)',
            }}
          >
            <div style={{ padding: '0 24px', marginBottom: '32px' }}>
              <h2 style={{ fontSize: '1.2rem', color: 'var(--accent-primary)' }}>Riley Admin</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Wellness Partners</p>
            </div>

            <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, overflowY: 'auto' }}>
              {[
                { id: 'overview', icon: Activity, label: 'Overview' },
                { id: 'appointments', icon: Calendar, label: 'Appointments' },
                { id: 'config', icon: Settings, label: 'AI Configuration' },
                { id: 'google', icon: Link, label: 'Google Integration' },
                { id: 'email', icon: Mail, label: 'Email Config' },
                { id: 'knowledge', icon: Database, label: 'Knowledge Base' },
                { id: 'examples', icon: MessageSquare, label: 'Example Q&A' },
                { id: 'health', icon: Activity, label: 'System Health' },
                { id: 'danger', icon: AlertTriangle, label: 'Danger Zone' },
              ].map(item => (
                <button 
                  key={item.id}
                  onClick={() => { setActiveTab(item.id); if (isMobile) setIsSidebarOpen(false); }}
                  style={{ 
                    display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 24px',
                    background: activeTab === item.id ? 'rgba(170, 255, 0, 0.1)' : 'transparent',
                    color: activeTab === item.id ? 'var(--accent-primary)' : 'var(--text-muted)',
                    borderRight: activeTab === item.id ? '3px solid var(--accent-primary)' : '3px solid transparent',
                    textAlign: 'left', width: '100%'
                  }}
                >
                  <item.icon size={20} /> {item.label}
                </button>
              ))}
            </nav>

            <div style={{ padding: '24px' }}>
              <button 
                onClick={() => navigate('/')} 
                style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--text-muted)', width: '100%' }}
              >
                <LogOut size={20} /> Exit Admin
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Overlay for mobile */}
      {isMobile && isSidebarOpen && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsSidebarOpen(false)}
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 115, backdropFilter: 'blur(4px)' }}
        />
      )}

      {/* Main Content */}
      <main style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '24px' : '40px' }}>
        {toast && (
          <motion.div 
            initial={{ y: -50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            style={{ position: 'fixed', top: '24px', right: '24px', background: 'var(--success)', color: '#000', padding: '12px 24px', borderRadius: '8px', fontWeight: 600, zIndex: 1000 }}
          >
            {toast}
          </motion.div>
        )}

        {activeTab === 'overview' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '2rem', marginBottom: '32px' }}>Overview</h1>
            <div className="grid-bento" style={{ gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', marginBottom: '40px' }}>
              <div className="glass-card" style={{ padding: '24px' }}>
                <h3 style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '8px' }}>Total Sessions</h3>
                <p style={{ fontSize: '2.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>{sessions.length}</p>
              </div>
              <div className="glass-card" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <h3 style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>AI Engine Status</h3>
                  <Shield size={16} color="var(--accent-primary)" />
                </div>
                <p style={{ fontSize: '1.4rem', fontWeight: 600, margin: '8px 0', textTransform: 'capitalize' }}>
                  {config.aiProvider === 'gemini' ? 'Google Gemini' : (config.aiProvider === 'groq' ? 'Groq AI' : 'OpenRouter')}
                </p>
                <div style={{ fontSize: '0.8rem', color: (config.aiProvider === 'gemini' ? config.gemini_key : (config.aiProvider === 'groq' ? config.groq_key : config.openrouter_key)) ? 'var(--accent-primary)' : 'var(--error)' }}>
                  ● {(config.aiProvider === 'gemini' ? config.gemini_key : (config.aiProvider === 'groq' ? config.groq_key : config.openrouter_key)) ? 'API Key Active' : 'Key Missing'}
                </div>
              </div>
              <div className="glass-card" style={{ padding: '24px' }}>
                <h3 style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '8px' }}>Appointments</h3>
                <p style={{ fontSize: '2.5rem', fontWeight: 700, color: 'var(--accent-secondary)' }}>{appointments.length}</p>
              </div>
            </div>
            
            <div className="glass-card" style={{ padding: '24px' }}>
              <div className="flex-between" style={{ marginBottom: '24px' }}>
                <h2 style={{ fontSize: '1.2rem' }}>Session Logs</h2>
                <button onClick={exportSessions} className="pill-btn ghost" style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
                  <Download size={16} /> Export JSON
                </button>
              </div>

              <SearchFilterSort 
                onSearch={setSessionSearch}
                onSort={(s, o) => { setSessionSortBy(s); setSessionSortOrder(o); }}
                sortOptions={[
                  { label: 'Date', value: 'date' },
                  { label: 'Duration', value: 'duration' }
                ]}
                placeholder="Search sessions..."
              />

              <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '12px 0' }}>Date</th>
                    <th>Type</th>
                    <th>Duration</th>
                    <th>Messages</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSessions.map(s => (
                    <tr key={s.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                      <td style={{ padding: '16px 0' }}>{new Date(s.startTime).toLocaleString()}</td>
                      <td>
                        <span className="status-badge" style={{ background: s.type === 'call' ? 'rgba(170, 255, 0, 0.1)' : 'rgba(192, 132, 252, 0.1)', color: s.type === 'call' ? 'var(--accent-primary)' : 'var(--accent-secondary)' }}>
                          {s.type}
                        </span>
                      </td>
                      <td>{Math.round((s.duration || 0) / 1000)}s</td>
                      <td>{s.messages?.length || 0}</td>
                    </tr>
                  ))}
                  {filteredSessions.length === 0 && (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No sessions found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {activeTab === 'appointments' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '2rem', marginBottom: '32px' }}>Appointments</h1>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
              
              <SearchFilterSort 
                onSearch={setAptSearch}
                onFilter={(f) => setFilter(f)}
                onSort={(s, o) => { setAptSortBy(s); setAptSortOrder(o); }}
                currentFilter={filter}
                filterOptions={[
                  { label: 'Active', value: 'all' },
                  { label: 'Rejected', value: 'rejected' }
                ]}
                sortOptions={[
                  { label: 'Date', value: 'date' },
                  { label: 'Registered', value: 'registered' },
                  { label: 'User Name', value: 'userName' }
                ]}
                placeholder="Search by reason, name or email..."
              />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {filteredAppointments.map(apt => (
                  <div key={apt.id} className="glass-card" style={{ padding: '24px' }}>
                    <div className="flex-between" style={{ marginBottom: '16px' }}>
                      <div>
                        <h3 style={{ fontSize: '1.2rem', marginBottom: '4px' }}>{apt.userName}</h3>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{apt.userEmail}</p>
                      </div>
                      <select 
                        value={apt.status}
                        onChange={(e) => {
                          if (e.target.value === 'rejected') {
                            setRejectModal({ show: true, id: apt.id, reason: '' });
                          } else {
                            updateStatus(apt.id, e.target.value);
                          }
                        }}
                        style={{ background: 'var(--bg-base)', padding: '6px 12px' }}
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                      <div>
                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>SERVICE</label>
                        <p style={{ fontWeight: 500 }}>{apt.reason}</p>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>APPOINTMENT DATE</label>
                        <p style={{ fontWeight: 500 }}>{apt.date} at {apt.time}</p>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>REGISTERED ON</label>
                        <p style={{ fontWeight: 500 }}>{apt.createdAt ? new Date(apt.createdAt).toLocaleDateString() : 'N/A'}</p>
                      </div>
                    </div>

                    {apt.status === 'rejected' && apt.rejectionReason && (
                      <div style={{ background: 'rgba(248, 113, 113, 0.1)', borderLeft: '3px solid var(--error)', padding: '12px', borderRadius: '4px' }}>
                        <p style={{ fontSize: '0.85rem', color: 'var(--error)', fontWeight: 600, marginBottom: '4px' }}>Rejection Reason:</p>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{apt.rejectionReason}</p>
                      </div>
                    )}
                  </div>
                ))}
                {filteredAppointments.length === 0 && (
                  <div className="glass-card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    No {filter === 'rejected' ? 'rejected' : 'active'} appointments found.
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'config' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="flex-between" style={{ marginBottom: '32px' }}>
              <h1 style={{ fontSize: isMobile ? '1.5rem' : '2rem' }}>AI Configuration</h1>
              <button 
                onClick={saveConfig} 
                className="pill-btn" 
                style={{ gap: '8px', opacity: isSaving ? 0.7 : 1 }}
                disabled={isSaving}
              >
                <Save size={18} /> {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
            
            <div className="glass-card" style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Greeting Message</label>
                <textarea 
                  value={config.greetingMessage}
                  onChange={(e) => setConfig({...config, greetingMessage: e.target.value})}
                  style={{ width: '100%', minHeight: '80px' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>System Prompt (Core Personality)</label>
                <textarea 
                  value={config.systemPrompt}
                  onChange={(e) => setConfig({...config, systemPrompt: e.target.value})}
                  style={{ width: '100%', minHeight: '200px', fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}
                />
              </div>
              <div className="grid-bento" style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Voice Speed ({config.voiceSpeed}x)</label>
                  <input 
                    type="range" min="0.5" max="2" step="0.1" 
                    value={config.voiceSpeed}
                    onChange={(e) => setConfig({...config, voiceSpeed: parseFloat(e.target.value)})}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Voice Name</label>
                  <select 
                    value={config.voiceName}
                    onChange={(e) => setConfig({...config, voiceName: e.target.value})}
                    style={{ width: '100%' }}
                  >
                    <option value="">Default Voice</option>
                    {voices.map(v => (
                      <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>
                    ))}
                  </select>
                </div>
              </div>
              <div style={{ borderTop: '1px solid var(--glass-border)', paddingTop: '24px' }}>
                <label style={{ display: 'block', marginBottom: '16px', color: 'var(--text-muted)' }}>AI Chat Engine</label>
                <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexDirection: isMobile ? 'column' : 'row' }}>
                  <button 
                    onClick={() => setConfig({...config, aiProvider: 'openrouter'})}
                    className={`pill-btn ${config.aiProvider === 'openrouter' ? 'active' : ''}`}
                    style={{ 
                      flex: 1, 
                      background: config.aiProvider === 'openrouter' ? 'var(--accent-primary)' : 'rgba(255,255,255,0.05)',
                      color: config.aiProvider === 'openrouter' ? '#000' : 'var(--text-white)',
                      border: '1px solid ' + (config.aiProvider === 'openrouter' ? 'var(--accent-primary)' : 'var(--glass-border)')
                    }}
                  >
                    OpenRouter (Free/Pro)
                  </button>
                  <button 
                    onClick={() => setConfig({...config, aiProvider: 'gemini'})}
                    className={`pill-btn ${config.aiProvider === 'gemini' ? 'active' : ''}`}
                    style={{ 
                      flex: 1, 
                      background: config.aiProvider === 'gemini' ? 'var(--accent-primary)' : 'rgba(255,255,255,0.05)',
                      color: config.aiProvider === 'gemini' ? '#000' : 'var(--text-white)',
                      border: '1px solid ' + (config.aiProvider === 'gemini' ? 'var(--accent-primary)' : 'var(--glass-border)')
                    }}
                  >
                    Google Gemini (Direct)
                  </button>
                  <button 
                    onClick={() => setConfig({...config, aiProvider: 'groq'})}
                    className={`pill-btn ${config.aiProvider === 'groq' ? 'active' : ''}`}
                    style={{ 
                      flex: 1, 
                      background: config.aiProvider === 'groq' ? 'var(--accent-primary)' : 'rgba(255,255,255,0.05)',
                      color: config.aiProvider === 'groq' ? '#000' : 'var(--text-white)',
                      border: '1px solid ' + (config.aiProvider === 'groq' ? 'var(--accent-primary)' : 'var(--glass-border)')
                    }}
                  >
                    Groq (High Speed)
                  </button>
                </div>

                {config.aiProvider === 'openrouter' && (
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>OpenRouter API Key</label>
                    <input 
                      type="password" 
                      value={config.openrouter_key || ''}
                      onChange={(e) => setConfig({...config, openrouter_key: e.target.value})}
                      placeholder="sk-or-v1-..."
                      style={{ width: '100%', color: 'var(--accent-primary)' }}
                    />
                  </div>
                )}
                
                {config.aiProvider === 'gemini' && (
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Gemini API Key</label>
                    <input 
                      type="password" 
                      value={config.gemini_key || ''}
                      onChange={(e) => setConfig({...config, gemini_key: e.target.value})}
                      placeholder="AIzaSy..."
                      style={{ width: '100%', color: 'var(--accent-primary)' }}
                    />
                  </div>
                )}

                {config.aiProvider === 'groq' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Groq Model Selector</label>
                      <select 
                        value={config.groqModel || "llama-3.3-70b-versatile"}
                        onChange={(e) => setConfig({...config, groqModel: e.target.value})}
                        style={{ width: '100%', color: 'var(--accent-primary)' }}
                      >
                        <option value="llama-3.3-70b-versatile">Llama 3.3 70B Versatile (High Performance)</option>
                        <option value="llama-3.1-8b-instant">Llama 3.1 8B Instant (Higher Rate Limits)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Groq API Key</label>
                      <input 
                        type="password" 
                        value={config.groq_key || ''}
                        onChange={(e) => setConfig({...config, groq_key: e.target.value})}
                        placeholder="gsk_..."
                        style={{ width: '100%', color: 'var(--accent-primary)' }}
                      />
                    </div>
                  </div>
                )}
                
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '12px' }}>
                  The selected provider will handle all AI chat responses. Make sure to provide the correct key for the active provider.
                </p>

                <div style={{ marginTop: '24px', paddingTop: '24px', borderTop: '1px solid var(--glass-border)', display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', gap: '16px', flexDirection: isMobile ? 'column' : 'row' }}>
                  <button 
                    onClick={testAI}
                    disabled={isTesting.ai}
                    className="pill-btn"
                    style={{ background: 'var(--glass-bg)', color: 'var(--text-white)', minWidth: isMobile ? '100%' : '160px' }}
                  >
                    {isTesting.ai ? 'Testing...' : 'Test AI Connection'}
                  </button>
                  {testResults.ai && (
                    <span style={{ 
                      fontSize: '0.9rem', 
                      color: testResults.ai.includes('Success') ? 'var(--accent-primary)' : 'var(--error)'
                    }}>
                      {testResults.ai}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'email' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="flex-between" style={{ marginBottom: '32px', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'center', gap: isMobile ? '16px' : '0' }}>
              <h1 style={{ fontSize: isMobile ? '1.5rem' : '2rem', margin: 0 }}>Email Configuration</h1>
              <button 
                onClick={saveEmailConfig} 
                className="pill-btn" 
                style={{ gap: '8px', opacity: isSaving ? 0.7 : 1, width: isMobile ? '100%' : 'auto' }}
                disabled={isSaving}
              >
                <Save size={18} /> {isSaving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>

            {emailConfig.last_status === 'error' && (
              <div style={{ marginBottom: '24px', padding: '16px', background: 'rgba(240, 82, 82, 0.1)', border: '1px solid var(--error)', borderRadius: '16px', color: 'var(--error)', fontSize: '0.9rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <strong style={{ fontSize: '1rem' }}>⚠ Email Sending Failed</strong>
                </div>
                <p style={{ margin: 0 }}>{emailConfig.last_error}</p>
                <div style={{ marginTop: '8px', fontSize: '0.75rem', opacity: 0.8 }}>
                  Last failure: {new Date(emailConfig.last_error_at).toLocaleString()}
                </div>
              </div>
            )}
            {emailConfig.last_status === 'success' && (
              <div style={{ marginBottom: '24px', padding: '16px', background: 'rgba(49, 196, 141, 0.1)', border: '1px solid var(--success)', borderRadius: '16px', color: 'var(--success)', fontSize: '0.9rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '1rem' }}>✓ Email System Active</strong>
                </div>
                <div style={{ marginTop: '4px', fontSize: '0.75rem', opacity: 0.8 }}>
                  Last email sent successfully at {new Date(emailConfig.last_sent_at).toLocaleString()}
                </div>
              </div>
            )}
            
            <div className="glass-card" style={{ padding: isMobile ? '20px' : '32px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div className="grid-bento" style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Sender Email (Brevo Verified)</label>
                  <input 
                    type="text" 
                    value={emailConfig.user}
                    onChange={e => setEmailConfig({...emailConfig, user: e.target.value})}
                    placeholder="your-email@gmail.com"
                    style={{ width: '100%' }}
                    autoComplete="off"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Brevo API Key</label>
                  <input 
                    type="password" 
                    name="brevo_api_key"
                    value={emailConfig.brevo_api_key || ''}
                    onChange={e => setEmailConfig({...emailConfig, brevo_api_key: e.target.value})}
                    placeholder="xkeysib-..."
                    style={{ width: '100%' }}
                    autoComplete="new-password"
                  />
                </div>
              </div>

              <div style={{ padding: '16px', border: '1px dashed var(--glass-border)', borderRadius: '12px', background: 'rgba(255,255,255,0.02)' }}>
                <h3 style={{ fontSize: '0.9rem', marginBottom: '16px', color: 'var(--text-muted)' }}>Advanced / Legacy SMTP Settings</h3>
                <div className="grid-bento" style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>SMTP Host</label>
                    <input 
                      type="text" 
                      value={emailConfig.host}
                      onChange={e => setEmailConfig({...emailConfig, host: e.target.value})}
                      placeholder="smtp-relay.brevo.com"
                      style={{ width: '100%', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>SMTP Pass (Legacy)</label>
                    <input 
                      type="password" 
                      value={emailConfig.pass}
                      onChange={e => setEmailConfig({...emailConfig, pass: e.target.value})}
                      placeholder="********"
                      style={{ width: '100%', fontSize: '0.9rem' }}
                      autoComplete="new-password"
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginTop: '12px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input 
                    type="checkbox" 
                    id="secure-checkbox"
                    checked={emailConfig.secure}
                    onChange={e => setEmailConfig({...emailConfig, secure: e.target.checked})}
                    style={{ cursor: 'pointer' }}
                  />
                  <label htmlFor="secure-checkbox" style={{ color: 'var(--text-muted)', fontSize: '0.9rem', cursor: 'pointer' }}>Use TLS Secure</label>
                </div>
                
                <button 
                  onClick={() => testSMTP()}
                  disabled={isTesting.smtp}
                  className="pill-btn ghost"
                  style={{ fontSize: '0.8rem', padding: '8px 20px', background: 'rgba(255,255,255,0.05)' }}
                >
                  {isTesting.smtp ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <RefreshCw className="spin" size={14} /> Testing...
                    </span>
                  ) : 'Verify & Send Test Email'}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'google' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="flex-between" style={{ marginBottom: '32px' }}>
              <h1 style={{ fontSize: '2rem' }}>Google Integration</h1>
              <button 
                onClick={saveGoogleConfig} 
                className="pill-btn" 
                style={{ gap: '8px', opacity: isSaving ? 0.7 : 1 }}
                disabled={isSaving}
              >
                <Save size={18} /> {isSaving ? 'Saving...' : 'Save Config'}
              </button>
            </div>

            <div className="grid-bento" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: '24px' }}>
              <div className="glass-card" style={{ padding: '32px' }}>
                <h3 style={{ fontSize: '1.2rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Link size={20} color="var(--accent-primary)" /> OAuth2 Connection
                </h3>
                
                <div style={{ marginBottom: '24px' }}>
                  <div style={{ padding: '12px', background: 'rgba(255,255,255,0.05)', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {googleStatus.connected ? (
                      <>
                        <CheckCircle size={20} color="var(--success)" />
                        <div>
                          <p style={{ margin: 0, fontSize: '0.9rem' }}>Connected as</p>
                          <p style={{ margin: 0, fontWeight: 600 }}>{googleStatus.email}</p>
                        </div>
                      </>
                    ) : (
                      <>
                        <XCircle size={20} color="var(--error)" />
                        <p style={{ margin: 0 }}>Google Account Not Connected</p>
                      </>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '12px' }}>
                  {googleStatus.connected ? (
                    <button onClick={disconnectGoogle} className="pill-btn ghost" style={{ flex: 1, borderColor: 'var(--error)', color: 'var(--error)' }}>
                      Disconnect
                    </button>
                  ) : (
                    <button onClick={connectGoogle} className="pill-btn" style={{ flex: 1 }}>
                      Connect Google Account
                    </button>
                  )}
                </div>
              </div>

              <div className="glass-card" style={{ padding: '32px' }}>
                <h3 style={{ fontSize: '1.2rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Activity size={20} color="var(--accent-secondary)" /> Integration Status
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--glass-border)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>OAuth Tokens</span>
                    <span style={{ color: googleStatus.connected ? 'var(--success)' : 'var(--error)' }}>{googleStatus.connected ? 'Active' : 'Missing'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--glass-border)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Google Sheets</span>
                    <span style={{ color: googleConfig.sheet_id && googleStatus.connected ? 'var(--success)' : 'var(--text-muted)' }}>
                      {googleConfig.sheet_id && googleStatus.connected ? 'Ready' : 'Not Configured'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Google Calendar</span>
                    <span style={{ color: googleConfig.calendar_id && googleStatus.connected ? 'var(--success)' : 'var(--text-muted)' }}>
                      {googleConfig.calendar_id && googleStatus.connected ? 'Ready' : 'Not Configured'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '32px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <Activity size={18} color="var(--text-muted)" />
                  <label style={{ color: 'var(--text-muted)' }}>Business Timezone</label>
                </div>
                <select 
                  value={googleConfig.timezone}
                  onChange={e => setGoogleConfig({...googleConfig, timezone: e.target.value})}
                  style={{ width: '100%' }}
                >
                  <option value="Asia/Karachi">Asia/Karachi (Pakistan Standard Time)</option>
                  <option value="Asia/Kolkata">Asia/Kolkata (India Standard Time)</option>
                  <option value="America/New_York">America/New_York (US Eastern Time)</option>
                  <option value="America/Los_Angeles">America/Los_Angeles (US Pacific Time)</option>
                  <option value="Europe/London">Europe/London (UK Time)</option>
                  <option value="Asia/Dubai">Asia/Dubai (UAE Time)</option>
                  <option value="Asia/Riyadh">Asia/Riyadh (Saudi Arabia Time)</option>
                  <option value="Australia/Sydney">Australia/Sydney (Australia Eastern Time)</option>
                  <option value="UTC">UTC (Universal Time)</option>
                </select>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                  This timezone will be used for all Google Calendar events and Google Sheets timestamps.
                </p>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <FileText size={18} color="var(--text-muted)" />
                  <label style={{ color: 'var(--text-muted)' }}>Google Sheet ID</label>
                </div>
                <input 
                  type="text" 
                  value={googleConfig.sheet_id}
                  onChange={e => setGoogleConfig({...googleConfig, sheet_id: e.target.value})}
                  placeholder="1aB2c3D4e5F6g7H8i9J0..."
                  style={{ width: '100%' }}
                />
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                  The long ID in the Google Sheets URL. Ensure your connected service account has edit access.
                </p>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <Calendar size={18} color="var(--text-muted)" />
                  <label style={{ color: 'var(--text-muted)' }}>Google Calendar ID</label>
                </div>
                <input 
                  type="text" 
                  value={googleConfig.calendar_id}
                  onChange={e => setGoogleConfig({...googleConfig, calendar_id: e.target.value})}
                  placeholder="primary or your-calendar-id@group.calendar.google.com"
                  style={{ width: '100%' }}
                />
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                  Usually 'primary' for your main calendar, or a specific Calendar ID found in settings.
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'knowledge' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="flex-between" style={{ marginBottom: '32px', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'center', gap: isMobile ? '16px' : '0' }}>
              <h1 style={{ fontSize: isMobile ? '1.5rem' : '2rem' }}>Knowledge Base</h1>
              <button onClick={addKnowledge} className="pill-btn" style={{ width: isMobile ? '100%' : 'auto' }}><Plus size={18} /> Add Entry</button>
            </div>

            <SearchFilterSort 
              onSearch={setKbSearch}
              onSort={(s, o) => { setKbSortBy(s); setKbSortOrder(o); }}
              sortOptions={[
                { label: 'Title', value: 'title' },
                { label: 'Content', value: 'content' }
              ]}
              placeholder="Search knowledge..."
            />
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '24px' }}>
              {filteredKB.map((entry) => (
                <div key={entry.id} className="glass-card" style={{ padding: '24px' }}>
                  <div className="flex-between" style={{ marginBottom: '16px' }}>
                    <input 
                      type="text" 
                      value={entry.title}
                      onChange={(e) => {
                        const newKb = [...knowledgeBase];
                        const idx = newKb.findIndex(k => k.id === entry.id);
                        if (idx === -1) return;
                        newKb[idx].title = e.target.value;
                        setKnowledgeBase(newKb);
                        setDoc(doc(db, 'config', 'riley', 'knowledgeBase', entry.id), newKb[idx]);
                      }}
                      style={{ fontSize: '1.1rem', fontWeight: 600, background: 'transparent', border: 'none', padding: 0, width: '80%' }}
                    />
                    <button onClick={() => deleteKnowledge(entry.id)} style={{ color: 'var(--error)' }}><Trash2 size={20} /></button>
                  </div>
                  <textarea 
                    value={entry.content}
                    onChange={(e) => {
                      const newKb = [...knowledgeBase];
                      const idx = newKb.findIndex(k => k.id === entry.id);
                      if (idx === -1) return;
                      newKb[idx].content = e.target.value;
                      setKnowledgeBase(newKb);
                      setDoc(doc(db, 'config', 'riley', 'knowledgeBase', entry.id), newKb[idx]);
                    }}
                    style={{ width: '100%', minHeight: '100px' }}
                  />
                </div>
              ))}
              {filteredKB.length === 0 && (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No entries found.</div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'examples' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="flex-between" style={{ marginBottom: '32px', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'center', gap: isMobile ? '16px' : '0' }}>
              <h1 style={{ fontSize: isMobile ? '1.5rem' : '2rem' }}>Example Q&A Pairs</h1>
              <button onClick={addExample} className="pill-btn" style={{ width: isMobile ? '100%' : 'auto' }}><Plus size={18} /> Add Pair</button>
            </div>

            <SearchFilterSort 
              onSearch={setExSearch}
              onSort={(s, o) => { setExSortBy(s); setExSortOrder(o); }}
              sortOptions={[
                { label: 'User Says', value: 'userSays' },
                { label: 'Riley Responds', value: 'rileyResponds' }
              ]}
              placeholder="Search examples..."
            />
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '24px' }}>
              {filteredExamples.map((ex) => (
                <div key={ex.id} className="glass-card" style={{ padding: '24px', display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px', display: 'block' }}>User Says</label>
                      <input 
                        type="text" 
                        value={ex.userSays}
                        onChange={(e) => {
                          const newEx = [...examples];
                          const idx = newEx.findIndex(item => item.id === ex.id);
                          if (idx === -1) return;
                          newEx[idx].userSays = e.target.value;
                          setExamples(newEx);
                          setDoc(doc(db, 'config', 'riley', 'examples', ex.id), newEx[idx]);
                        }}
                        style={{ width: '100%' }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', marginBottom: '4px', display: 'block' }}>Riley Responds</label>
                      <textarea 
                        value={ex.rileyResponds}
                        onChange={(e) => {
                          const newEx = [...examples];
                          const idx = newEx.findIndex(item => item.id === ex.id);
                          if (idx === -1) return;
                          newEx[idx].rileyResponds = e.target.value;
                          setExamples(newEx);
                          setDoc(doc(db, 'config', 'riley', 'examples', ex.id), newEx[idx]);
                        }}
                        style={{ width: '100%', minHeight: '80px' }}
                      />
                    </div>
                  </div>
                  <button onClick={() => deleteExample(ex.id)} style={{ color: 'var(--error)', padding: '8px' }}><Trash2 size={20} /></button>
                </div>
              ))}
              {filteredExamples.length === 0 && (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No pairs found.</div>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'health' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '2rem', marginBottom: '32px' }}>System Health</h1>
            
            <div className="grid-bento" style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr' }}>
              <div className="glass-card" style={{ padding: '32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
                  <div style={{ background: 'rgba(170, 255, 0, 0.1)', width: '48px', height: '48px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Mail color="var(--accent-primary)" size={24} />
                  </div>
                  <h3 style={{ fontSize: '1.2rem' }}>Brevo API Connection</h3>
                </div>
                <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.9rem' }}>Verify your email settings. Riley will use the Brevo HTTP API to deliver emails reliably.</p>
                <div style={{ padding: '16px', background: 'rgba(0,0,0,0.2)', borderRadius: '12px', marginBottom: '24px', minHeight: '60px', border: '1px solid var(--glass-border)' }}>
                  <p style={{ margin: 0, color: testResults.smtp.includes('✓') ? 'var(--success)' : testResults.smtp.includes('⚠') ? 'var(--error)' : 'white' }}>
                    {testResults.smtp || 'Ready to test'}
                  </p>
                </div>
                <button 
                  onClick={testSMTP} 
                  disabled={isTesting.smtp}
                  className="pill-btn ghost" 
                  style={{ width: '100%' }}
                >
                  {isTesting.smtp ? 'Testing...' : 'Test Brevo Connection'}
                </button>
              </div>

              <div className="glass-card" style={{ padding: '32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
                  <div style={{ background: 'rgba(192, 132, 252, 0.1)', width: '48px', height: '48px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Database color="var(--accent-secondary)" size={24} />
                  </div>
                  <h3 style={{ fontSize: '1.2rem' }}>Firebase Firestore</h3>
                </div>
                <p style={{ color: 'var(--text-muted)', marginBottom: '24px', fontSize: '0.9rem' }}>Verify database connectivity. Performs a small read/write operation to ensure rules are set correctly.</p>
                <div style={{ padding: '16px', background: 'rgba(0,0,0,0.2)', borderRadius: '12px', marginBottom: '24px', minHeight: '60px', border: '1px solid var(--glass-border)' }}>
                  <p style={{ margin: 0, color: testResults.firebase.includes('✓') ? 'var(--success)' : testResults.firebase.includes('⚠') ? 'var(--error)' : 'white' }}>
                    {testResults.firebase || 'Ready to test'}
                  </p>
                </div>
                <button 
                  onClick={testFirebase} 
                  disabled={isTesting.firebase}
                  className="pill-btn ghost" 
                  style={{ width: '100%' }}
                >
                  {isTesting.firebase ? 'Testing...' : 'Test Firebase Integration'}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'danger' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <h1 style={{ fontSize: isMobile ? '1.5rem' : '2rem', marginBottom: '32px', color: 'var(--error)' }}>Danger Zone</h1>
            
            <div className="glass-card" style={{ padding: '32px', border: '1px solid rgba(248, 113, 113, 0.2)' }}>
              <div className="flex-between" style={{ marginBottom: '24px' }}>
                <div>
                  <h3 style={{ fontSize: '1.2rem', marginBottom: '8px' }}>Clear All Sessions</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Permanently delete all chat and call history. This cannot be undone.</p>
                </div>
                <button onClick={clearSessions} className="pill-btn ghost" style={{ color: 'var(--error)', borderColor: 'var(--error)' }}>
                  Clear Sessions
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </main>
      <BottomNav />

      {/* Rejection Modal */}
      {rejectModal.show && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass-card" style={{ width: '100%', maxWidth: '400px', padding: '32px' }}>
            <h2 style={{ fontSize: '1.5rem', marginBottom: '16px' }}>Reject Appointment</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>Please provide a reason for the rejection. This will be visible to the user.</p>
            
            <textarea 
              value={rejectModal.reason}
              onChange={(e) => setRejectModal({...rejectModal, reason: e.target.value})}
              placeholder="e.g., Doctor is unavailable at this time."
              style={{ width: '100%', minHeight: '100px', marginBottom: '24px', background: 'var(--bg-base)' }}
            />

            <div style={{ display: 'flex', gap: '12px' }}>
              <button 
                onClick={() => setRejectModal({ show: false, id: '', reason: '' })}
                className="pill-btn ghost" 
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button 
                onClick={() => updateStatus(rejectModal.id, 'rejected', rejectModal.reason)}
                className="pill-btn" 
                style={{ flex: 1, background: 'var(--error)', color: '#fff' }}
                disabled={!rejectModal.reason.trim()}
              >
                Reject Now
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
