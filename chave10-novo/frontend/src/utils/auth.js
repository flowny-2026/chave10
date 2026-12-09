/**
 * auth.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Funções auxiliares de autenticação.
 * ─────────────────────────────────────────────────────────────────────────────
 */

/**
 * Recupera o token JWT do localStorage.
 * @returns {string|null} Token JWT ou null se não autenticado
 */
export function getAuthToken() {
  try {
    return localStorage.getItem('c10_token');
  } catch (error) {
    console.error('Erro ao recuperar token:', error);
    return null;
  }
}

/**
 * Verifica se o usuário está autenticado.
 * @returns {boolean}
 */
export function isAuthenticated() {
  return !!getAuthToken();
}
