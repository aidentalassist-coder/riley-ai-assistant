import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, PhoneOff, Volume2, VolumeX, Maximize2 } from 'lucide-react';
import { motion } from 'motion/react';
import { db, auth } from '../firebase';
import { collection, addDoc, updateDoc, doc } from 'firebase/firestore';
import { generateRileyResponse, getRileyConfig } from '../services/aiService';

export default function Call() {
  const navigate = useNavigate();
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('Connecting to Riley...');
  const [messages, setMessages] = useState<{role: string, content: string, timestamp: string}[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [config, setConfig] = useState<any>(null);
  
  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis>(window.speechSynthesis);

  useEffect(() => {
    async function initCall() {
      const conf = await getRileyConfig();
      setConfig(conf);
      
      const initialMsg = {
        role: 'assistant',
        content: conf.greetingMessage,
        timestamp: new Date().toISOString()
      };
      setMessages([initialMsg]);
      setTranscript(conf.greetingMessage);

      if (auth.currentUser) {
        try {
          const docRef = await addDoc(collection(db, 'sessions'), {
            userId: auth.currentUser.uid,
            type: 'call',
            startTime: new Date().toISOString(),
            duration: 0,
            messages: [initialMsg]
          });
          setSessionId(docRef.id);
        } catch (error) {
          console.error("Error creating session:", error);
        }
      }

      speak(conf.greetingMessage, conf);
    }
    initCall();

    // Setup Speech Recognition
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = true;

      recognitionRef.current.onresult = (event: any) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        if (finalTranscript) {
          setTranscript(finalTranscript);
          handleUserSpeech(finalTranscript);
        } else if (interimTranscript) {
          setTranscript(interimTranscript);
        }
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }

    // Ensure voices are loaded
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = () => {
        // Voices loaded
      };
    }

    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
      if (synthRef.current) synthRef.current.cancel();
    };
  }, []);

  const speak = (text: string, conf: any) => {
    if (!synthRef.current || !isSpeaker) return;
    synthRef.current.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = conf?.voiceSpeed || 1;
    
    if (conf?.voiceName) {
      const voices = synthRef.current.getVoices();
      const selectedVoice = voices.find(v => v.name === conf.voiceName);
      if (selectedVoice) utterance.voice = selectedVoice;
    }

    utterance.onend = () => {
      if (!isMuted && recognitionRef.current) {
        try {
          recognitionRef.current.start();
          setIsListening(true);
        } catch (e) {}
      }
    };

    synthRef.current.speak(utterance);
  };

  const handleUserSpeech = async (text: string) => {
    const userMsg = { role: 'user', content: text, timestamp: new Date().toISOString() };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setTranscript('Riley is thinking...');

    const response = await generateRileyResponse(newMessages);
    
    const assistantMsg = { role: 'assistant', content: response, timestamp: new Date().toISOString() };
    const finalMessages = [...newMessages, assistantMsg];
    setMessages(finalMessages);
    setTranscript(response);

    speak(response, config);

    if (sessionId && auth.currentUser) {
      updateDoc(doc(db, 'sessions', sessionId), {
        messages: finalMessages,
        duration: Date.now() - new Date(finalMessages[0].timestamp).getTime()
      }).catch(console.error);
    }
  };

  const toggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      if (recognitionRef.current && !synthRef.current.speaking) {
        try { recognitionRef.current.start(); setIsListening(true); } catch(e) {}
      }
    } else {
      setIsMuted(true);
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        setIsListening(false);
      }
    }
  };

  const endCall = () => {
    if (recognitionRef.current) recognitionRef.current.stop();
    if (synthRef.current) synthRef.current.cancel();
    navigate('/home');
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'rgba(10, 10, 15, 0.95)', backdropFilter: 'blur(20px)' }}>
      <header className="flex-between" style={{ padding: '24px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
          <h2 style={{ fontSize: '1.2rem', margin: '0 0 8px 0', fontWeight: 600 }}>AI Buddy</h2>
          <div className="status-badge">
            <div className="status-dot"></div>
            Online
          </div>
        </div>
      </header>

      <main className="flex-center" style={{ flex: 1, flexDirection: 'column', position: 'relative' }}>
        <div className="orb-avatar" style={{ marginBottom: '40px' }}>
          {isListening && (
            <>
              <div className="ripple-ring"></div>
              <div className="ripple-ring"></div>
              <div className="ripple-ring"></div>
            </>
          )}
        </div>

        <div style={{ 
          width: '80%', 
          maxWidth: '400px', 
          height: '100px', 
          overflowY: 'auto', 
          textAlign: 'center',
          fontFamily: 'var(--font-mono)',
          color: 'var(--text-muted)',
          fontSize: '0.9rem',
          lineHeight: 1.5
        }}>
          {transcript}
        </div>
      </main>

      <footer style={{ padding: '40px 24px', display: 'flex', justifyContent: 'center', gap: '32px', alignItems: 'center', position: 'relative' }}>
        <button 
          onClick={toggleMute}
          style={{ 
            width: '64px', height: '64px', borderRadius: '50%', 
            background: isMuted ? 'rgba(255, 255, 255, 0.1)' : 'var(--glass-bg)', 
            border: '1px solid var(--glass-border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: isMuted ? 'var(--text-muted)' : 'var(--text-primary)'
          }}
        >
          {isMuted ? <MicOff size={28} /> : <Mic size={28} />}
        </button>

        <button 
          onClick={endCall}
          style={{ 
            width: '80px', height: '80px', borderRadius: '50%', 
            background: 'var(--error)', 
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 0 30px rgba(248, 113, 113, 0.4)'
          }}
        >
          <PhoneOff size={36} />
        </button>

        <button 
          onClick={() => setIsSpeaker(!isSpeaker)}
          style={{ 
            width: '64px', height: '64px', borderRadius: '50%', 
            background: !isSpeaker ? 'rgba(255, 255, 255, 0.1)' : 'var(--glass-bg)', 
            border: '1px solid var(--glass-border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: !isSpeaker ? 'var(--text-muted)' : 'var(--text-primary)'
          }}
        >
          {!isSpeaker ? <VolumeX size={28} /> : <Volume2 size={28} />}
        </button>

        <button style={{ position: 'absolute', right: '24px', bottom: '40px', color: 'var(--text-muted)' }}>
          <Maximize2 size={24} />
        </button>
      </footer>
    </div>
  );
}
