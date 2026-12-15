/**
 * Chat Component with Lottie Side Animations
 * 
 * Example integration of Lottie animations in the chat UI
 * Shows thinking animations, success celebrations, and decorative elements
 */

import React, { useState } from 'react';
import { LottieAnimation, ThinkingAnimation, SuccessAnimation, SideDecoration } from '../../components/LottieAnimation';

export const ChatWithLottie: React.FC = () => {
  const [isThinking, setIsThinking] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showSideAnim, setShowSideAnim] = useState(true);

  const handleSendMessage = () => {
    // Simulate agent thinking
    setIsThinking(true);
    
    setTimeout(() => {
      setIsThinking(false);
      setShowSuccess(true);
      
      // Hide success animation after 2 seconds
      setTimeout(() => {
        setShowSuccess(false);
      }, 2000);
    }, 3000);
  };

  return (
    <div style={{ position: 'relative', height: '100vh', padding: '20px' }}>
      {/* Main Chat Area */}
      <div style={{ 
        maxWidth: '800px', 
        margin: '0 auto',
        background: 'white',
        borderRadius: '10px',
        padding: '20px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
      }}>
        <h1>Chat with Aivis 🤖</h1>
        
        <div style={{ marginTop: '20px' }}>
          <button 
            onClick={handleSendMessage}
            style={{
              padding: '10px 20px',
              background: '#667eea',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer',
              fontSize: '16px'
            }}
          >
            Send Message
          </button>
        </div>

        <div style={{ marginTop: '20px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <input 
              type="checkbox" 
              checked={showSideAnim}
              onChange={(e) => setShowSideAnim(e.target.checked)}
            />
            <span>Show Side Decoration</span>
          </label>
        </div>

        <div style={{ marginTop: '20px', color: '#666' }}>
          <p><strong>Demo Controls:</strong></p>
          <ul>
            <li>Click "Send Message" to see thinking → success animations</li>
            <li>Toggle "Show Side Decoration" to show/hide floating animation</li>
          </ul>
        </div>
      </div>

      {/* Lottie Animations */}
      <ThinkingAnimation show={isThinking} />
      <SuccessAnimation show={showSuccess} onComplete={() => console.log('Success!')} />
      
      {showSideAnim && (
        <SideDecoration 
          animationUrl="https://assets3.lottiefiles.com/packages/lf20_UJNc2t.json"
        />
      )}
    </div>
  );
};

export default ChatWithLottie;
