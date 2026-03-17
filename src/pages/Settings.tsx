import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, User, Moon, Bell, Info, LogOut } from 'lucide-react';
import { motion } from 'motion/react';
import BottomNav from '../components/BottomNav';
import { auth } from '../firebase';

export default function Settings() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [theme, setTheme] = useState('Dark');
  const [notifications, setNotifications] = useState(true);

  useEffect(() => {
    const savedName = localStorage.getItem('userName') || 'Guest';
    setName(savedName);
  }, []);

  const handleSaveName = (e: React.ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value);
    localStorage.setItem('userName', e.target.value);
  };

  return (
    <div className="container" style={{ paddingBottom: '100px', paddingTop: '24px' }}>
      <header className="flex-between" style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button onClick={() => navigate(-1)}><ArrowLeft size={24} /></button>
          <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Settings</h1>
        </div>
      </header>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <motion.section 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="glass-card" 
          style={{ padding: '24px' }}
        >
          <h2 style={{ fontSize: '1.1rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <User size={20} color="var(--accent-primary)" /> Profile
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Display Name</label>
            <input 
              type="text" 
              value={name}
              onChange={handleSaveName}
              placeholder="Enter your name"
              style={{ width: '100%' }}
            />
          </div>
        </motion.section>

        <motion.section 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="glass-card" 
          style={{ padding: '24px' }}
        >
          <h2 style={{ fontSize: '1.1rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Moon size={20} color="var(--accent-secondary)" /> Preferences
          </h2>
          
          <div className="flex-between" style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid var(--glass-border)' }}>
            <div>
              <h3 style={{ fontSize: '1rem', marginBottom: '4px' }}>Theme</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Choose your dark mode style</p>
            </div>
            <select 
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              style={{ width: '120px' }}
            >
              <option value="Dark">Dark</option>
              <option value="AMOLED">AMOLED Dark</option>
            </select>
          </div>

          <div className="flex-between">
            <div>
              <h3 style={{ fontSize: '1rem', marginBottom: '4px' }}>Notifications</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Receive session summaries</p>
            </div>
            <label style={{ position: 'relative', display: 'inline-block', width: '48px', height: '24px' }}>
              <input 
                type="checkbox" 
                checked={notifications}
                onChange={(e) => setNotifications(e.target.checked)}
                style={{ opacity: 0, width: 0, height: 0 }}
              />
              <span style={{
                position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
                backgroundColor: notifications ? 'var(--accent-primary)' : 'var(--glass-border)',
                transition: '.4s', borderRadius: '24px'
              }}>
                <span style={{
                  position: 'absolute', content: '""', height: '16px', width: '16px', left: '4px', bottom: '4px',
                  backgroundColor: notifications ? '#000' : 'var(--text-muted)',
                  transition: '.4s', borderRadius: '50%',
                  transform: notifications ? 'translateX(24px)' : 'translateX(0)'
                }}></span>
              </span>
            </label>
          </div>
        </motion.section>

        <motion.section 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="glass-card" 
          style={{ padding: '24px' }}
        >
          <h2 style={{ fontSize: '1.1rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Info size={20} color="#f472b6" /> About
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
            <div className="flex-between">
              <span>Version</span>
              <span style={{ color: 'var(--text-primary)' }}>1.0.0 (Riley AI)</span>
            </div>
            <div className="flex-between">
              <span>Clinic</span>
              <span style={{ color: 'var(--text-primary)' }}>Wellness Partners</span>
            </div>
          </div>
        </motion.section>

        <button 
          onClick={() => navigate('/admin')}
          className="pill-btn ghost" 
          style={{ width: '100%', color: 'var(--text-muted)', border: '1px dashed var(--glass-border)' }}
        >
          <LogOut size={18} /> Admin Access
        </button>

        <button 
          onClick={() => {
            auth.signOut();
            localStorage.removeItem('isGuest');
            navigate('/');
          }}
          className="pill-btn ghost" 
          style={{ width: '100%', color: 'var(--error)', border: '1px dashed var(--error)' }}
        >
          <LogOut size={18} /> Sign Out
        </button>
      </div>

      <BottomNav />
    </div>
  );
}
