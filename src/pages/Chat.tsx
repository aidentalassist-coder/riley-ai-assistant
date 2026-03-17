import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Send, Mic } from 'lucide-react';
import { motion } from 'motion/react';
import { db, auth } from '../firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { generateRileyResponse, getRileyConfig } from '../services/aiService';

export default function Chat() {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<{role: string, content: string, timestamp: string}[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function initChat() {
      const config = await getRileyConfig();
      const initialMsg = {
        role: 'assistant',
        content: config.greetingMessage,
        timestamp: new Date().toISOString()
      };
      setMessages([initialMsg]);

      // Create session (either for auth user or guest)
      const isGuest = localStorage.getItem('isGuest') === 'true';
      const sessionUserId = auth.currentUser?.uid || (isGuest ? 'guest' : null);

      if (sessionUserId) {
        try {
          const docRef = await addDoc(collection(db, 'sessions'), {
            userId: sessionUserId,
            type: 'chat',
            startTime: new Date().toISOString(),
            duration: 0,
            messages: [initialMsg]
          });
          setSessionId(docRef.id);
        } catch (error) {
          console.error("Error creating session:", error);
        }
      }
    }
    initChat();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleSend = async () => {
    if (!input.trim()) return;
    
    const userMsg = { role: 'user', content: input, timestamp: new Date().toISOString() };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setIsTyping(true);

    let assistantContent = '';
    const assistantMsg = { role: 'assistant', content: '', timestamp: new Date().toISOString() };
    setMessages(prev => [...prev, assistantMsg]);

    await import('../services/aiService').then(async ({ streamRileyResponse }) => {
      await streamRileyResponse(newMessages, (chunk) => {
        setIsTyping(false);
        assistantContent += chunk;
        setMessages(prev => {
          const updated = [...prev];
          updated[updated.length - 1] = { ...assistantMsg, content: assistantContent };
          return updated;
        });
      });
    });

    const finalMessages = [...newMessages, { ...assistantMsg, content: assistantContent }];

    // Update session in Firestore
    const isGuest = localStorage.getItem('isGuest') === 'true';
    if (sessionId && (auth.currentUser || isGuest)) {
      // We would normally update the doc here, but for simplicity we can just append or overwrite
      // In a real app, we might use arrayUnion or just update the whole messages array
      import('firebase/firestore').then(({ doc, updateDoc }) => {
        updateDoc(doc(db, 'sessions', sessionId), {
          messages: finalMessages,
          duration: Date.now() - new Date(finalMessages[0].timestamp).getTime()
        }).catch(console.error);
      });
    }
  };

  const [isListening, setIsListening] = useState(false);

  const startListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in your browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
    };

    recognition.start();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <header className="flex-between glass-card" style={{ padding: '16px 24px', borderRadius: '0 0 20px 20px', position: 'sticky', top: 0, zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button onClick={() => navigate(-1)}><ArrowLeft size={24} /></button>
          <div>
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Riley</h2>
            <div className="status-badge" style={{ marginTop: '4px' }}>
              <div className="status-dot"></div>
              Online
            </div>
          </div>
        </div>
      </header>

      <main style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column' }}>
        {messages.map((msg, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`chat-bubble ${msg.role}`}
          >
            {msg.content}
          </motion.div>
        ))}
        {isTyping && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="chat-bubble assistant">
            <div className="typing-dot"></div>
            <div className="typing-dot"></div>
            <div className="typing-dot"></div>
          </motion.div>
        )}
        <div ref={messagesEndRef} />
      </main>

      <footer style={{ padding: '16px 24px', background: 'var(--bg-base)', borderTop: '1px solid var(--glass-border)' }}>
        <div className="flex-between glass-card" style={{ padding: '8px 16px', borderRadius: '9999px' }}>
          <button 
            onClick={startListening}
            style={{ 
              color: isListening ? 'var(--error)' : 'var(--text-muted)',
              animation: isListening ? 'pulse 1.5s infinite' : 'none'
            }}
          >
            <Mic size={20} />
          </button>
          <input 
            type="text" 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Type a message..." 
            style={{ flex: 1, background: 'transparent', border: 'none', boxShadow: 'none', padding: '8px 16px' }}
          />
          <button 
            onClick={handleSend}
            style={{ 
              background: input.trim() ? 'var(--accent-primary)' : 'var(--glass-bg)', 
              color: input.trim() ? '#000' : 'var(--text-muted)',
              width: '36px', height: '36px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'all 0.2s'
            }}
          >
            <Send size={16} style={{ marginLeft: '2px' }} />
          </button>
        </div>
      </footer>
    </div>
  );
}
