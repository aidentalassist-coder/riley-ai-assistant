import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebase';
import BottomNav from '../components/BottomNav';
import SearchFilterSort from '../components/SearchFilterSort';

export default function Appointments() {
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [isBooking, setIsBooking] = useState(false);

  // Search/Filter/Sort states
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    let unsubscribeSnap: (() => void) | null = null;
    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      if (unsubscribeSnap) {
        unsubscribeSnap();
        unsubscribeSnap = null;
      }

      const filterId = user?.uid;
      if (!filterId) {
        navigate('/');
        return;
      }

      const q = query(
        collection(db, 'appointments'),
        where('userId', '==', filterId)
      );

      unsubscribeSnap = onSnapshot(q, (snapshot) => {
        const fetchedApts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
        setAppointments(fetchedApts);
      });
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnap) unsubscribeSnap();
    };
  }, [navigate]);

  const filteredAndSorted = useMemo(() => {
    return appointments
      .filter(apt => {
        const matchesSearch = 
          apt.reason?.toLowerCase().includes(searchTerm.toLowerCase()) || 
          apt.date?.includes(searchTerm) || 
          apt.status?.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'all' || apt.status === statusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'date') {
          const dateA = new Date(`${a.date} ${a.time}`).getTime();
          const dateB = new Date(`${b.date} ${b.time}`).getTime();
          comparison = dateA - dateB;
        } else if (sortBy === 'createdAt') {
          comparison = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
        } else if (sortBy === 'reason') {
          comparison = (a.reason || '').localeCompare(b.reason || '');
        } else if (sortBy === 'status') {
          comparison = (a.status || '').localeCompare(b.status || '');
        }
        return sortOrder === 'desc' ? -comparison : comparison;
      });
  }, [appointments, searchTerm, statusFilter, sortBy, sortOrder]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!date || !time || !reason || !user) return;
    
    setIsBooking(true);
    try {
      const resp = await fetch('/api/appointments/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.uid,
          userEmail: user.email,
          userName: user.displayName || 'User',
          date,
          time,
          reason
        })
      });

      const data = await resp.json();
      
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to book appointment.');
      }

      setShowForm(false);
      setDate('');
      setTime('');
      setReason('');
      alert('✓ Appointment booked and synced successfully!');
    } catch (error) {
      console.error("Error booking appointment:", error);
      alert("Failed to book appointment.");
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <div className="container" style={{ paddingBottom: '100px', paddingTop: '24px' }}>
      <header className="flex-between" style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button onClick={() => navigate(-1)}><ArrowLeft size={24} /></button>
          <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Appointments</h1>
        </div>
        <button className="icon-btn" onClick={() => setShowForm(!showForm)}>
          <Plus size={24} />
        </button>
      </header>

      {showForm && (
        <motion.form 
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="glass-card"
          style={{ padding: '24px', marginBottom: '24px' }}
          onSubmit={handleBook}
        >
          <h2 style={{ fontSize: '1.2rem', marginBottom: '16px' }}>Book Appointment</h2>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Date</label>
              <input 
                type="date" 
                value={date} 
                onChange={e => setDate(e.target.value)}
                required
                style={{ width: '100%', padding: '12px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)', color: '#fff' }}
              />
            </div>
            
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Time</label>
              <input 
                type="time" 
                value={time} 
                onChange={e => setTime(e.target.value)}
                required
                style={{ width: '100%', padding: '12px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)', color: '#fff' }}
              />
            </div>
            
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Reason</label>
              <input 
                type="text" 
                value={reason} 
                onChange={e => setReason(e.target.value)}
                placeholder="E.g., Initial consultation"
                required
                style={{ width: '100%', padding: '12px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)', color: '#fff' }}
              />
            </div>

            <button 
              type="submit" 
              className="pill-btn" 
              style={{ marginTop: '8px', opacity: isBooking ? 0.7 : 1 }}
              disabled={isBooking}
            >
              {isBooking ? 'Booking...' : 'Request Appointment'}
            </button>
          </div>
        </motion.form>
      )}

      <SearchFilterSort 
        onSearch={setSearchTerm}
        onFilter={setStatusFilter}
        onSort={(s, o) => { setSortBy(s); setSortOrder(o); }}
        currentFilter={statusFilter}
        filterOptions={[
          { label: 'All', value: 'all' },
          { label: 'Pending', value: 'pending' },
          { label: 'Confirmed', value: 'confirmed' },
          { label: 'Rejected', value: 'rejected' }
        ]}
        sortOptions={[
          { label: 'Appointment Date', value: 'date' },
          { label: 'Registered Date', value: 'createdAt' },
          { label: 'Reason', value: 'reason' },
          { label: 'Status', value: 'status' }
        ]}
        placeholder="Search appointments..."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {filteredAndSorted.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
            <Calendar size={48} style={{ margin: '0 auto 16px', opacity: 0.5 }} />
            <p>No appointments found matching your criteria.</p>
          </div>
        ) : (
          filteredAndSorted.map((apt, i) => (
            <motion.div 
              key={apt.id}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card"
              style={{ padding: '20px' }}
            >
              <div className="flex-between" style={{ marginBottom: '12px' }}>
                <h3 style={{ fontWeight: 600, fontSize: '1.1rem' }}>{apt.reason}</h3>
                <span style={{ 
                  padding: '4px 12px', 
                  borderRadius: '20px', 
                  fontSize: '0.8rem',
                  background: apt.status === 'confirmed' ? 'rgba(16, 185, 129, 0.2)' : 
                              apt.status === 'rejected' ? 'rgba(248, 113, 113, 0.2)' : 
                              'rgba(245, 158, 11, 0.2)',
                  color: apt.status === 'confirmed' ? '#34d399' : 
                         apt.status === 'rejected' ? '#f87171' : 
                         '#fbbf24',
                  textTransform: 'capitalize'
                }}>
                  {apt.status}
                </span>
              </div>
              
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: apt.status === 'rejected' ? '12px' : '0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={14} />
                  {apt.date}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={14} />
                  {apt.time}
                </div>
                {apt.createdAt && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', opacity: 0.7 }}>
                     • Booked on {new Date(apt.createdAt).toLocaleDateString()}
                  </div>
                )}
              </div>

              {apt.status === 'rejected' && apt.rejectionReason && (
                <div style={{ background: 'rgba(248, 113, 113, 0.05)', borderLeft: '3px solid #f87171', padding: '12px', borderRadius: '4px' }}>
                  <p style={{ fontSize: '0.8rem', color: '#f87171', fontWeight: 600, marginBottom: '2px' }}>Reason for rejection:</p>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>{apt.rejectionReason}</p>
                </div>
              )}
            </motion.div>
          ))
        )}
      </div>

      <BottomNav />
    </div>
  );
}
