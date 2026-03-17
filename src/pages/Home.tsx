import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Mic, MessageSquare, Image as ImageIcon, Clock, MoreVertical, Trash2, Eye, X, Download } from 'lucide-react';
import BottomNav from '../components/BottomNav';
import { useEffect, useState } from 'react';
import { collection, query, where, orderBy, limit, onSnapshot, deleteDoc, doc } from 'firebase/firestore';
import { db, auth } from '../firebase';

export default function Home() {
  const navigate = useNavigate();
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [userName, setUserName] = useState('Guest');
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<any>(null);

  useEffect(() => {
    let unsubscribeSnap: (() => void) | null = null;
    const isGuest = localStorage.getItem('isGuest') === 'true';
    
    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      // Clean up previous snapshot listener if it exists
      if (unsubscribeSnap) {
        unsubscribeSnap();
        unsubscribeSnap = null;
      }

      const filterId = user?.uid || (isGuest ? 'guest' : null);
      
      if (filterId) {
        setUserName(user?.displayName || localStorage.getItem('userName') || (isGuest ? 'Guest' : 'Developer'));
        
        // Removed orderBy to avoid missing index errors as per USER's issue
        const q = query(
          collection(db, 'sessions'),
          where('userId', '==', filterId),
          limit(20)
        );
        
        unsubscribeSnap = onSnapshot(q, (snapshot) => {
          const sessions = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          // Sort in-memory instead of firestore orderBy
          sessions.sort((a: any, b: any) => 
            new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
          );
          setRecentSessions(sessions.slice(0, 3));
        });
      } else {
        const timer = setTimeout(() => {
          if (!auth.currentUser && !isGuest) navigate('/');
        }, 2000);
        return () => clearTimeout(timer);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnap) unsubscribeSnap();
    };
  }, [navigate]);

  const handleDelete = async (id: string) => {
    if (window.confirm('Delete this session?')) {
      try {
        await deleteDoc(doc(db, 'sessions', id));
        setActiveMenu(null);
      } catch (error) {
        console.error("Error deleting session:", error);
      }
    }
  };

  const handleDownload = (session: any) => {
    if (!session.messages) return;
    const text = session.messages.map((m: any) => `[${new Date(m.timestamp).toLocaleTimeString()}] ${m.role.toUpperCase()}: ${m.content}`).join('\n\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `riley-session-${session.id}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container" style={{ paddingBottom: '100px', paddingTop: '40px' }}>
      <header className="flex-between" style={{ marginBottom: '40px' }}>
        <div>
          <p style={{ color: 'var(--text-muted)' }}>Hi, {userName} 👋</p>
          <h1 style={{ fontSize: '2rem', marginTop: '4px' }}>How may I help<br/>you today?</h1>
        </div>
        <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          R
        </div>
      </header>

      <div className="grid-bento" style={{ marginBottom: '40px' }}>
        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="glass-card" 
          style={{ gridColumn: 'span 2', background: 'var(--accent-primary)', color: '#000', padding: '24px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          onClick={() => navigate('/call')}
        >
          <div>
            <h2 style={{ fontSize: '1.5rem', marginBottom: '8px' }}>Talk with Bot</h2>
            <p style={{ opacity: 0.8 }}>Start a voice call</p>
          </div>
          <div style={{ background: 'rgba(0,0,0,0.1)', padding: '16px', borderRadius: '50%' }}>
            <Mic size={32} />
          </div>
        </motion.div>

        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="glass-card" 
          style={{ background: 'var(--accent-secondary)', color: '#000', padding: '20px', cursor: 'pointer' }}
          onClick={() => navigate('/chat')}
        >
          <MessageSquare size={24} style={{ marginBottom: '16px' }} />
          <h3 style={{ fontWeight: 600 }}>Chat with Bot</h3>
        </motion.div>

        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="glass-card" 
          style={{ background: '#f472b6', color: '#000', padding: '20px', cursor: 'pointer' }}
          onClick={() => navigate('/appointments')}
        >
          <Clock size={24} style={{ marginBottom: '16px' }} />
          <h3 style={{ fontWeight: 600 }}>Appointments</h3>
        </motion.div>
      </div>

      <section>
        <div className="flex-between" style={{ marginBottom: '16px' }}>
          <h2 style={{ fontSize: '1.2rem' }}>History</h2>
          <button onClick={() => navigate('/history')} style={{ color: 'var(--accent-primary)', fontSize: '0.9rem' }}>See all</button>
        </div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {recentSessions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>No recent sessions</p>
          ) : (
            recentSessions.map((session, i) => (
              <motion.div 
                key={session.id}
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.4 + (i * 0.1) }}
                className="glass-card flex-between" 
                style={{ 
                  padding: '16px', 
                  position: 'relative', 
                  zIndex: activeMenu === session.id ? 50 : 1 
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div style={{ background: session.type === 'call' ? 'rgba(170, 255, 0, 0.1)' : 'rgba(192, 132, 252, 0.1)', color: session.type === 'call' ? 'var(--accent-primary)' : 'var(--accent-secondary)', padding: '12px', borderRadius: '50%' }}>
                    {session.type === 'call' ? <Mic size={20} /> : <MessageSquare size={20} />}
                  </div>
                  <div>
                    <h4 style={{ fontWeight: 600, marginBottom: '4px' }}>{session.type === 'call' ? 'Voice Call' : 'Chat Session'}</h4>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {new Date(session.startTime).toLocaleString()}
                    </p>
                  </div>
                </div>
                <div style={{ position: 'relative' }}>
                  <button onClick={() => setActiveMenu(activeMenu === session.id ? null : session.id)}>
                    <MoreVertical size={20} color="var(--text-muted)" />
                  </button>

                  {activeMenu === session.id && (
                    <div className="glass-card" style={{ 
                      position: 'absolute', 
                      right: 0, 
                      bottom: '100%', 
                      zIndex: 100, 
                      minWidth: '130px', 
                      padding: '8px', 
                      marginBottom: '8px',
                      background: 'var(--bg-base)',
                      boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
                      border: '1px solid var(--glass-border)'
                    }}>
                      <button 
                        onClick={() => { setSelectedSession(session); setActiveMenu(null); }}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '8px', fontSize: '0.85rem' }}
                      >
                        <Eye size={14} /> View
                      </button>
                      <button 
                        onClick={() => { handleDownload(session); setActiveMenu(null); }}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '8px', fontSize: '0.85rem' }}
                      >
                        <Download size={14} /> Download
                      </button>
                      <button 
                        onClick={() => handleDelete(session.id)}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '8px', fontSize: '0.85rem', color: 'var(--error)' }}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            ))
          )}
        </div>
      </section>

      {selectedSession && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="glass-card"
            style={{ width: '100%', maxWidth: '600px', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}
          >
            <div className="flex-between" style={{ padding: '20px', borderBottom: '1px solid var(--glass-border)' }}>
              <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Session Details</h2>
              <button onClick={() => setSelectedSession(null)} style={{ color: 'var(--text-muted)' }}><X size={20} /></button>
            </div>
            <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {selectedSession.messages?.map((m: any, idx: number) => (
                <div key={idx} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
                  <div style={{ 
                    background: m.role === 'user' ? 'var(--accent-primary)' : 'var(--glass-bg)', 
                    color: m.role === 'user' ? '#000' : 'var(--text-primary)',
                    padding: '12px 16px', 
                    borderRadius: '16px',
                    border: m.role === 'user' ? 'none' : '1px solid var(--glass-border)'
                  }}>
                    {m.content}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
