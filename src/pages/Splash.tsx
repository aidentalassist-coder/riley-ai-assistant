import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { auth } from '../firebase';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

export default function Splash() {
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) {
        navigate('/home');
      }
    });
    return () => unsubscribe();
  }, [navigate]);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      navigate('/home');
    } catch (error: any) {
      console.error("Error signing in with Google:", error);
      if (error.code === 'auth/unauthorized-domain') {
        alert("Domain Not Authorized: Please follow the instructions I sent to add 'localhost' to your Firebase Console. \n\nStarting Guest Mode for now...");
        handleGuestLogin();
      } else {
        alert("Failed to sign in. Please try again.");
      }
    }
  };

  const handleGuestLogin = () => {
    localStorage.setItem('isGuest', 'true');
    localStorage.setItem('userName', 'Developer');
    navigate('/home');
  };

  return (
    <div className="flex-center" style={{ height: '100vh', flexDirection: 'column', gap: '40px' }}>
      <motion.div 
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1 }}
        className="orb-avatar"
      />
      
      <motion.div 
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.8 }}
        style={{ textAlign: 'center' }}
      >
        <h1 style={{ fontSize: '2.5rem', marginBottom: '8px' }}>How may I help<br/>you today!</h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '32px' }}>Wellness Partners · Powered by Riley</p>
        
        <button className="pill-btn" onClick={handleLogin}>
          Sign in with Google
        </button>

        <div style={{ marginTop: '16px' }}>
          <button 
            onClick={handleGuestLogin}
            style={{ background: 'transparent', color: 'var(--text-muted)', fontSize: '0.9rem', border: 'none', textDecoration: 'underline', cursor: 'pointer' }}
          >
            Continue as Guest (Developer Mode)
          </button>
        </div>
      </motion.div>
    </div>
  );
}
