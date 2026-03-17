import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db } from '../firebase';
import { 
  GoogleAuthProvider, 
  signInWithPopup, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { Mail, Lock, User, ArrowLeft, Loader2 } from 'lucide-react';

type AuthView = 'splash' | 'login' | 'signup' | 'forgot';

export default function Splash() {
  const navigate = useNavigate();
  const [view, setView] = useState<AuthView>('splash');
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) navigate('/home');
    });
    return () => unsubscribe();
  }, [navigate]);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      navigate('/home');
    } catch (err: any) {
      console.error(err);
      setError(err.code === 'auth/unauthorized-domain' 
        ? "Domain not authorized. Please check Firebase console." 
        : "Google Sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) return setError("Please fill all fields");
    setLoading(true);
    setError('');
    try {
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(user, { displayName: name });
      
      // Store user record in Firestore
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        name,
        email,
        role: 'user',
        createdAt: new Date().toISOString()
      });
      
      localStorage.setItem('userName', name);
      navigate('/home');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return setError("Please fill all fields");
    setLoading(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate('/home');
    } catch (err: any) {
      setError("Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return setError("Please enter your email");
    setLoading(true);
    setError('');
    try {
      await sendPasswordResetEmail(auth, email);
      alert("Password reset link sent to your email!");
      setView('login');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const renderView = () => {
    switch (view) {
      case 'splash':
        return (
          <motion.div 
            key="splash"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            style={{ textAlign: 'center' }}
          >
            <h1 style={{ fontSize: '2.5rem', marginBottom: '8px' }}>How may I help<br/>you today!</h1>
            <p style={{ color: 'var(--text-muted)', marginBottom: '32px' }}>Wellness Partners · Powered by Riley</p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button className="pill-btn" onClick={() => setView('login')}>
                Sign in
              </button>
              <button className="pill-btn ghost" onClick={() => setView('signup')}>
                Create an Account
              </button>
              <div style={{ margin: '12px 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>OR</div>
              <button className="pill-btn" style={{ background: '#fff', color: '#000' }} onClick={handleGoogleLogin}>
                Continue with Google
              </button>
            </div>
          </motion.div>
        );

      case 'login':
      case 'signup':
      case 'forgot':
        return (
          <motion.div 
            key={view}
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -20, opacity: 0 }}
            className="glass-card"
            style={{ width: '100%', maxWidth: '360px', padding: '32px' }}
          >
            <button onClick={() => setView('splash')} style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '24px' }}>
              <ArrowLeft size={16} /> Back
            </button>

            <h2 style={{ fontSize: '1.5rem', marginBottom: '8px' }}>
              {view === 'login' ? 'Welcome Back' : view === 'signup' ? 'Join Riley' : 'Reset Password'}
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '24px' }}>
              {view === 'login' ? 'Enter your details to continue.' : view === 'signup' ? 'Start your wellness journey today.' : 'Enter your email to get a reset link.'}
            </p>

            {error && <div style={{ background: 'rgba(240, 68, 68, 0.1)', color: 'var(--error)', padding: '12px', borderRadius: '12px', fontSize: '0.85rem', marginBottom: '20px', border: '1px solid rgba(240, 68, 68, 0.2)' }}>{error}</div>}

            <form onSubmit={view === 'signup' ? handleEmailSignup : view === 'login' ? handleEmailLogin : handleResetPassword}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {view === 'signup' && (
                  <div className="input-group">
                    <User size={18} className="input-icon" />
                    <input type="text" placeholder="Full Name" value={name} onChange={e => setName(e.target.value)} required />
                  </div>
                )}
                
                <div className="input-group">
                  <Mail size={18} className="input-icon" />
                  <input type="email" placeholder="Email Address" value={email} onChange={e => setEmail(e.target.value)} required />
                </div>

                {view !== 'forgot' && (
                  <div className="input-group">
                    <Lock size={18} className="input-icon" />
                    <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
                  </div>
                )}

                {view === 'login' && (
                  <button type="button" onClick={() => setView('forgot')} style={{ alignSelf: 'flex-end', fontSize: '0.85rem', color: 'var(--accent-primary)', textDecoration: 'underline' }}>
                    Forgot password?
                  </button>
                )}

                <button className="pill-btn" type="submit" disabled={loading} style={{ marginTop: '8px' }}>
                  {loading ? <Loader2 className="spinning" size={18} /> : (view === 'login' ? 'Sign In' : view === 'signup' ? 'Create Account' : 'Send Link')}
                </button>
              </div>
            </form>

            <div style={{ marginTop: '24px', textAlign: 'center', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              {view === 'login' ? (
                <>Don't have an account? <span onClick={() => setView('signup')} style={{ color: 'var(--accent-primary)', cursor: 'pointer', fontWeight: 600 }}>Sign up</span></>
              ) : view === 'signup' ? (
                <>Already have an account? <span onClick={() => setView('login')} style={{ color: 'var(--accent-primary)', cursor: 'pointer', fontWeight: 600 }}>Log in</span></>
              ) : (
                <span onClick={() => setView('login')} style={{ color: 'var(--accent-primary)', cursor: 'pointer', fontWeight: 600 }}>Back to Login</span>
              )}
            </div>
          </motion.div>
        );
    }
  };

  return (
    <div className="flex-center" style={{ height: '100vh', flexDirection: 'column', gap: '40px', padding: '20px' }}>
      <motion.div 
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1 }}
        className="orb-avatar"
      />
      
      <AnimatePresence mode="wait">
        {renderView()}
      </AnimatePresence>
    </div>
  );
}
