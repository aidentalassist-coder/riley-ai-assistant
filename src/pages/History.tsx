import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Mic, MessageSquare, Download, Trash2, Eye, Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { db, auth } from '../firebase';
import { collection, query, where, onSnapshot, deleteDoc, doc } from 'firebase/firestore';
import SearchFilterSort from '../components/SearchFilterSort';

export default function History() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<any[]>([]);
  const [filter, setFilter] = useState('All');
  
  // Search/Sort states
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      const filterId = user?.uid;

      if (filterId) {
        const q = query(
          collection(db, 'sessions'),
          where('userId', '==', filterId)
        );
        
        const unsubscribe = onSnapshot(q, (snapshot) => {
          const fetchedSessions = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
          setSessions(fetchedSessions);
        });
        return () => unsubscribe();
      } else {
        navigate('/');
      }
    });

    return () => unsubscribeAuth();
  }, [navigate]);

  const filteredAndSorted = useMemo(() => {
    return sessions
      .filter(s => {
        // Status filter (Existing)
        const matchesFilter = filter === 'All' || 
                             (filter === 'Chats' && s.type === 'chat') || 
                             (filter === 'Calls' && s.type === 'call');
        
        // Search filter
        const searchLower = searchTerm.toLowerCase();
        const lastMsg = s.messages && s.messages.length > 0 ? s.messages[s.messages.length - 1].content.toLowerCase() : '';
        const matchesSearch = s.type?.toLowerCase().includes(searchLower) || 
                             lastMsg.includes(searchLower) ||
                             (s.startTime && new Date(s.startTime).toLocaleDateString().includes(searchTerm));
        
        return matchesFilter && matchesSearch;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'date') {
          comparison = new Date(a.startTime || 0).getTime() - new Date(b.startTime || 0).getTime();
        } else if (sortBy === 'type') {
          comparison = (a.type || '').localeCompare(b.type || '');
        } else if (sortBy === 'duration') {
          comparison = (a.duration || 0) - (b.duration || 0);
        } else if (sortBy === 'messages') {
          comparison = (a.messages?.length || 0) - (b.messages?.length || 0);
        }
        return sortOrder === 'desc' ? -comparison : comparison;
      });
  }, [sessions, filter, searchTerm, sortBy, sortOrder]);

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this session?')) {
      try {
        await deleteDoc(doc(db, 'sessions', id));
      } catch (error) {
        console.error("Error deleting session:", error);
      }
    }
  };

  const [selectedSession, setSelectedSession] = useState<any>(null);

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
    <div className="container" style={{ paddingBottom: '100px', paddingTop: '24px' }}>
      <header className="flex-between" style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button onClick={() => navigate(-1)}><ArrowLeft size={24} /></button>
          <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Call & Chat History</h1>
        </div>
      </header>

      <SearchFilterSort 
        onSearch={setSearchTerm}
        onFilter={(f) => setFilter(f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1))}
        onSort={(s, o) => { setSortBy(s); setSortOrder(o); }}
        currentFilter={filter.toLowerCase()}
        filterOptions={[
          { label: 'All', value: 'all' },
          { label: 'Chats', value: 'chats' },
          { label: 'Calls', value: 'calls' }
        ]}
        sortOptions={[
          { label: 'Date', value: 'date' },
          { label: 'Type', value: 'type' },
          { label: 'Duration', value: 'duration' },
          { label: 'Messages Count', value: 'messages' }
        ]}
        placeholder="Search history content..."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {filteredAndSorted.length === 0 ? (
          <div className="flex-center" style={{ flexDirection: 'column', padding: '60px 20px', color: 'var(--text-muted)' }}>
            <Clock size={48} style={{ marginBottom: '16px', opacity: 0.5 }} />
            <p>No records found</p>
          </div>
        ) : (
          filteredAndSorted.map((session, i) => (
            <motion.div 
              key={session.id}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card" 
              style={{ padding: '20px' }}
            >
              <div className="flex-between" style={{ marginBottom: '12px' }}>
                <div className="status-badge" style={{ background: 'var(--glass-bg)', color: 'var(--text-primary)', border: '1px solid var(--glass-border)' }}>
                  {new Date(session.startTime).toLocaleDateString()}
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  {session.duration ? `${Math.round(session.duration / 1000)}s` : '0s'}
                </div>
              </div>
              
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', marginBottom: '20px' }}>
                <div style={{ background: session.type === 'call' ? 'rgba(170, 255, 0, 0.1)' : 'rgba(192, 132, 252, 0.1)', color: session.type === 'call' ? 'var(--accent-primary)' : 'var(--accent-secondary)', padding: '12px', borderRadius: '50%' }}>
                  {session.type === 'call' ? <Mic size={20} /> : <MessageSquare size={20} />}
                </div>
                <div style={{ flex: 1 }}>
                  <h4 style={{ fontWeight: 600, marginBottom: '4px' }}>{session.type === 'call' ? 'Voice Call' : 'Chat Session'}</h4>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {session.messages && session.messages.length > 0 ? session.messages[session.messages.length - 1].content : 'No messages'}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', borderTop: '1px solid var(--glass-border)', paddingTop: '16px' }}>
                <button 
                  onClick={() => setSelectedSession(session)}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)', fontSize: '0.85rem', flex: 1, justifyContent: 'center' }}
                >
                  <Eye size={16} /> View
                </button>
                <button 
                  onClick={() => handleDownload(session)}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-primary)', fontSize: '0.85rem', flex: 1, justifyContent: 'center', borderLeft: '1px solid var(--glass-border)', borderRight: '1px solid var(--glass-border)' }}
                >
                  <Download size={16} /> Download
                </button>
                <button 
                  onClick={() => handleDelete(session.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--error)', fontSize: '0.85rem', flex: 1, justifyContent: 'center' }}
                >
                  <Trash2 size={16} /> Delete
                </button>
              </div>
            </motion.div>
          ))
        )}
      </div>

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
              <button onClick={() => setSelectedSession(null)} style={{ color: 'var(--text-muted)' }}>Close</button>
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
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '4px', textAlign: m.role === 'user' ? 'right' : 'left' }}>
                    {new Date(m.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
