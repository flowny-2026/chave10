import React from 'react';
import ReactDOM from 'react-dom/client';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { initErrorMonitor } from './utils/errorMonitor'; // MONITOR DE ERROS GLOBAL
import './index.css';
import './styles/mobile.css';
import App from './App';

// Inicializa captura global de erros antes de qualquer componente
initErrorMonitor();

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

// ═══════════════════════════════════════════════════════════════════════════════
// 🚨 TRAVA: Em modo DEV, a API_URL não pode ser de produção (a menos que liberada)
// ═══════════════════════════════════════════════════════════════════════════════
if (import.meta.env.DEV) {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
  const allowProdApi = import.meta.env.VITE_ALLOW_PROD_API === 'true';
  
  if ((apiUrl.includes('onrender.com') || apiUrl.includes('vercel.app')) && !allowProdApi) {
    const errorMsg = `
❌ ERRO DE CONFIGURAÇÃO EM DEV
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
API_URL está apontando para PRODUÇÃO: ${apiUrl}

Em modo desenvolvimento (npm run dev), a API deve ser:
  http://localhost:3001/api

Solução:
1. Verifique .env.development (deve ter VITE_API_URL=http://localhost:3001/api)
2. Se usou .env.local recentemente, delete-o ou atualize-o
3. Reinicie: npm run dev

Este app NÃO será carregado até corrigir.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    `;
    console.error(errorMsg);
    document.body.innerHTML = `<pre style="color: red; font-family: monospace; white-space: pre-wrap; padding: 20px; background: #1a1a1a; line-height: 1.6">${errorMsg}</pre>`;
    throw new Error('DEV mode pointing to PRODUCTION API — stopped');
  }
  
  // Se VITE_ALLOW_PROD_API está liberado, avisar
  if (allowProdApi && (apiUrl.includes('onrender.com') || apiUrl.includes('vercel.app'))) {
    console.warn('⚠️ LOCAL → PRODUÇÃO: ações aqui gravam dados reais');
    document.title = '[PROD] ' + document.title;
  }
}

// Registra o Service Worker para habilitar PWA e notificações
// 🚫 EM DEV, o SW é desativado para evitar servir versão antiga em cache
if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(reg => {
        console.log('✅ SW registrado:', reg.scope);

        // Verifica por atualizações ao carregar
        reg.update();

        // Detecta quando há uma nova versão disponível e mostra banner
        // (sem forçar reload — o usuário decide quando atualizar)
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateBanner();
            }
          });
        });
      })
      .catch(err => console.warn('⚠️ SW falhou:', err));

    // Listener para mensagens do Service Worker
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'NAVIGATE') {
        window.location.href = event.data.url;
      }
    });
  });
} else if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  // Em DEV, desregistra qualquer SW anterior para evitar cache servindo versão antiga
  navigator.serviceWorker.getRegistrations().then(registrations => {
    registrations.forEach(reg => {
      reg.unregister().then(() => {
        console.log('🗑️ SW desregistrado em DEV mode para permitir live reload');
      });
    });
  }).catch(() => {
    // Silencioso se não houver registrations
  });
}

function showUpdateBanner() {
  if (document.getElementById('sw-update-banner')) return;
  const banner = document.createElement('div');
  banner.id = 'sw-update-banner';
  banner.innerHTML = `
    <div style="position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:9999;background:#1E3A5F;color:#fff;padding:14px 24px;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.25);display:flex;align-items:center;gap:14px;font-family:Inter,sans-serif;font-size:14px;animation:slideUp .3s ease">
      <span style="font-size:20px">🔄</span>
      <span>Nova versão disponível!</span>
      <button onclick="window.location.reload()" style="background:#F97316;color:#fff;border:none;padding:8px 16px;border-radius:8px;font-weight:700;font-size:13px;cursor:pointer">Atualizar</button>
      <button onclick="this.parentElement.parentElement.remove()" style="background:none;border:none;color:rgba(255,255,255,.5);font-size:18px;cursor:pointer;padding:0 4px">×</button>
    </div>
  `;
  document.body.appendChild(banner);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  </React.StrictMode>
);
