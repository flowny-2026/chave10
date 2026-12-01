import { useState, useEffect } from 'react';

export default function UpdateNotification() {
  const [showUpdate, setShowUpdate] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data.type === 'SW_UPDATED') {
          console.log('🔄 Nova versão disponível');
          setShowUpdate(true);
        }
      });
    }
  }, []);

  if (!showUpdate) return null;

  return (
    <div style={{
      position: 'fixed',
      bottom: 70,
      right: 20,
      background: 'var(--brand)',
      color: '#fff',
      padding: '14px 18px',
      borderRadius: 10,
      boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
      zIndex: 9998,
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      maxWidth: 320,
      animation: 'slideUp 0.3s ease'
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
          Nova versão disponível
        </div>
        <div style={{ fontSize: 12, opacity: 0.9 }}>
          Clique em "Atualizar" para ver as melhorias
        </div>
      </div>
      <button
        onClick={() => window.location.reload()}
        style={{
          background: '#fff',
          color: 'var(--brand)',
          border: 'none',
          padding: '8px 16px',
          borderRadius: 6,
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap'
        }}
      >
        Atualizar
      </button>
      <button
        onClick={() => setShowUpdate(false)}
        style={{
          background: 'none',
          border: 'none',
          color: '#fff',
          cursor: 'pointer',
          fontSize: 18,
          padding: 4,
          opacity: 0.7
        }}
      >
        ✕
      </button>
    </div>
  );
}
