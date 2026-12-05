// Service Worker Aprimorado — Chave 10
// Network-first para HTML/JS/API, cache-first para assets estáticos
// Background Sync para operações offline

const CACHE_NAME = 'chave10-v64';
const RUNTIME_CACHE = 'chave10-runtime-v64';
const STATIC_ASSETS = [
  '/',
  '/favicon.jpeg',
  '/pwa.jpeg',
  '/teste sem fundo 1.png',
  '/teste sem fundo 2.png',
  '/logo 160x40.png',
  '/logo 250x50.png',
  '/logo 320x160.png',
];

// Rotas principais para pre-cache
const ROUTES_TO_CACHE = [
  '/app/dashboard',
  '/app/clientes',
  '/app/veiculos',
  '/app/os',
  '/app/orcamentos',
  '/app/agenda',
  '/app/financeiro',
  '/login',
];

// ===============================
// INSTALAÇÃO
// ===============================
self.addEventListener('install', (event) => {
  console.log('[SW] Instalando service worker v8...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Cache aberto, adicionando assets estáticos');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('[SW] Assets estáticos cacheados com sucesso');
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('[SW] Erro ao cachear assets:', error);
      })
  );
});

// ===============================
// ATIVAÇÃO
// ===============================
self.addEventListener('activate', (event) => {
  console.log('[SW] Ativando service worker v8...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME && name !== RUNTIME_CACHE)
            .map((name) => {
              console.log('[SW] Deletando cache antigo:', name);
              return caches.delete(name);
            })
        );
      })
      .then(() => {
        console.log('[SW] Service worker ativado e pronto');
        // Limpa RUNTIME_CACHE para forçar download dos JS/CSS mais recentes
        return caches.delete(RUNTIME_CACHE).then(() => self.clients.claim());
      })
      .then(() => {
        // 🔔 Notifica todos os clientes que há uma nova versão
        return self.clients.matchAll({ type: 'window' }).then(clients => {
          clients.forEach(client => {
            client.postMessage({ type: 'SW_UPDATED' });
          });
        });
      })
  );
});

// ===============================
// FETCH
// ===============================
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Ignora requisições não-GET
  if (request.method !== 'GET') {
    return;
  }

  // Ignora requisições de Chrome extensions
  if (url.protocol === 'chrome-extension:') {
    return;
  }

  // Ignora requisições cross-origin (fontes do Google, Google OAuth, CDNs).
  // O navegador as trata diretamente — evita conflito com CSP connect-src.
  if (url.origin !== self.location.origin) {
    return;
  }

  // ─── ESTRATÉGIA POR TIPO ───────────────────────

  // 1. APIs: Network-first SEM cache de respostas autenticadas
  // Nunca cacheamos dados de API — cada usuário tem dados diferentes (multi-tenant).
  // O cache de API causaria vazamento de dados entre contas no mesmo browser.
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request)
        .catch(() => {
          // Sem conexão — retorna erro claro ao invés de dados cacheados de outro usuário
          return new Response(
            JSON.stringify({ error: 'Sem conexão com o servidor. Verifique sua internet.' }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        })
    );
    return;
  }

  // 2. Imagens e Fontes: Cache-first
  if (request.destination === 'image' || request.destination === 'font') {
    event.respondWith(
      caches.match(request)
        .then((cached) => {
          if (cached) {
            return cached;
          }
          return fetch(request)
            .then((response) => {
              if (response.ok) {
                const clone = response.clone();
                caches.open(CACHE_NAME).then((cache) => {
                  cache.put(request, clone);
                });
              }
              return response;
            })
            .catch(() => {
              // Fallback: imagem placeholder se disponível, senão erro de rede
              return caches.match('/pwa.jpeg')
                .then((cached) => cached || new Response('', { status: 404 }));
            });
        })
        .catch(() => {
          // Safety net: sempre retorna uma Response
          return new Response('', { status: 503 });
        })
    );
    return;
  }

  // 3. JS e CSS: Network-first SEM cache no SW
  // Os assets já têm hash no nome e são servidos com Cache-Control: immutable pelo Vercel.
  // O cache do browser já cuida disso — o SW não precisa cachear, e não cachear
  // garante que versões novas do app sejam usadas imediatamente.
  if (request.destination === 'script' || request.destination === 'style') {
    event.respondWith(fetch(request));
    return;
  }

  // 4. Navegação (HTML): Network-first com fallback para index.html cacheado
  // SEMPRE retorna uma Response válida, nunca undefined
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request, { cache: 'no-store', redirect: 'follow' })
        .then((response) => {
          // Valida que é realmente uma Response (não undefined/null)
          if (!response || !response.ok) {
            throw new Error('Resposta inválida da rede');
          }
          return response;
        })
        .catch(() => {
          // Fallback 1: tenta servir index.html do cache (reconecta ao React Router)
          return caches.match('/index.html')
            .then((cached) => {
              if (cached) return cached;
              
              // Fallback 2: se nem index.html existe, retorna erro offline
              return new Response(
                '<!DOCTYPE html><html><body><h1>Offline</h1><p>Sem conexão com o servidor. Verifique sua internet.</p></body></html>',
                {
                  status: 503,
                  statusText: 'Service Unavailable',
                  headers: { 'Content-Type': 'text/html; charset=utf-8' },
                }
              );
            });
        })
    );
    return;
  }

  // 5. Default: Network-first — nunca cacheia requisições autenticadas
  // SEMPRE retorna uma Response válida
  event.respondWith(
    fetch(request)
      .then((response) => {
        // Não cacheia se tiver header de autorização (dados autenticados)
        if (response && response.ok && !request.headers.get('Authorization')) {
          const clone = response.clone();
          caches.open(RUNTIME_CACHE).then((cache) => {
            cache.put(request, clone);
          });
        }
        return response || new Response('', { status: 503 });
      })
      .catch(() => {
        // Fallback: tenta cache, se não existir retorna erro offline
        return caches.match(request)
          .then((cached) => {
            if (cached) return cached;
            
            // Último fallback: retorna erro de rede
            return new Response(
              JSON.stringify({ error: 'Sem conexão com o servidor' }),
              {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              }
            );
          });
      })
  );
});

// ===============================
// BACKGROUND SYNC
// ===============================
self.addEventListener('sync', (event) => {
  console.log('[SW] Background Sync event:', event.tag);
  
  if (event.tag === 'sync-offline-queue') {
    event.waitUntil(
      syncOfflineQueue()
    );
  }
});

async function syncOfflineQueue() {
  console.log('[SW] Iniciando sincronização da fila offline...');
  
  try {
    // Notifica a aplicação para sincronizar
    const clients = await self.clients.matchAll({ type: 'window' });
    
    for (const client of clients) {
      client.postMessage({
        type: 'SYNC_OFFLINE_QUEUE',
        timestamp: new Date().toISOString(),
      });
    }
    
    console.log('[SW] Mensagem de sincronização enviada para', clients.length, 'cliente(s)');
  } catch (error) {
    console.error('[SW] Erro ao sincronizar fila offline:', error);
    throw error;
  }
}

// ===============================
// MENSAGENS
// ===============================
self.addEventListener('message', (event) => {
  console.log('[SW] Mensagem recebida:', event.data);
  
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  
  if (event.data && event.data.type === 'CACHE_ROUTES') {
    event.waitUntil(
      cacheRoutes(event.data.routes || ROUTES_TO_CACHE)
    );
  }
  
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((names) => {
        return Promise.all(names.map((name) => caches.delete(name)));
      })
    );
  }
});

// Pre-cache de rotas
async function cacheRoutes(routes) {
  console.log('[SW] Pre-caching rotas:', routes);
  
  const cache = await caches.open(RUNTIME_CACHE);
  
  for (const route of routes) {
    try {
      const response = await fetch(route);
      if (response.ok) {
        await cache.put(route, response);
        console.log('[SW] Rota cacheada:', route);
      }
    } catch (error) {
      console.warn('[SW] Falha ao cachear rota:', route, error);
    }
  }
}

// ===============================
// NOTIFICAÇÕES PUSH
// ===============================
self.addEventListener('push', (event) => {
  console.log('[SW] Push recebido:', event);
  
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : 'Nova notificação do Chave 10' };
  }
  
  const options = {
    body: data.body || 'Nova notificação do Chave 10',
    icon: data.icon || '/pwa.jpeg',
    badge: '/favicon.jpeg',
    vibrate: [200, 100, 200],
    tag: data.tag || 'chave10-notification',
    requireInteraction: data.requireInteraction || false,
    data: data.data || {},
    actions: data.actions || [],
  };
  
  event.waitUntil(
    self.registration.showNotification(data.title || 'Chave 10', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  console.log('[SW] Notificação clicada:', event);
  
  event.notification.close();
  
  // Obtém URL de destino dos dados da notificação
  const urlToOpen = event.notification.data?.url || '/app/dashboard';
  
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Se já tem uma janela aberta, foca nela
        for (const client of clientList) {
          if (client.url.includes('/app/') && 'focus' in client) {
            return client.focus().then((client) => {
              // Envia mensagem para navegar para URL específica
              if (client.url !== urlToOpen) {
                client.postMessage({
                  type: 'NAVIGATE',
                  url: urlToOpen,
                });
              }
              return client;
            });
          }
        }
        // Se não tem janela aberta, abre uma nova
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});

// Handler para ações de notificação (futuro)
self.addEventListener('notificationclose', (event) => {
  console.log('[SW] Notificação fechada:', event);
});

// ===============================
// LOGGING & DEBUG
// ===============================
console.log('[SW] Service Worker v12 carregado');
console.log('[SW] Cache principal:', CACHE_NAME);
console.log('[SW] Cache runtime:', RUNTIME_CACHE);
console.log('[SW] Assets estáticos:', STATIC_ASSETS.length);
