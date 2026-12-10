/**
 * Sanitizer — Remove credenciais e dados sensíveis de strings antes de logs/erros
 * Protege contra exposição acidental de DATABASE_URL, tokens, chaves API, etc.
 */

/**
 * Mascara credenciais em strings
 * Substitui padrões conhecidos por *** para evitar exposição em logs
 * 
 * @param {string} str - String potencialmente sensível
 * @returns {string} String com credenciais mascaradas
 */
function maskCredentials(str) {
  if (!str || typeof str !== 'string') return str;

  let masked = str
    // PostgreSQL: postgresql://user:password@host:port/db ou postgres://...
    .replace(/(postgres(?:ql)?:\/\/)[^\s\/]*@/gi, '$1***:***@')
    // MySQL: mysql://user:password@host:port/db
    .replace(/mysql:\/\/[^:]*:[^@]*@/g, 'mysql://***:***@')
    // MongoDB: mongodb://user:password@host:port/db
    .replace(/mongodb:\/\/[^:]*:[^@]*@/g, 'mongodb://***:***@')
    // Bearer tokens: Bearer token_value
    .replace(/Bearer\s+[a-zA-Z0-9_.\-]+/g, 'Bearer ***')
    // JWT tokens em headers: Authorization: Bearer xxx
    .replace(/Authorization:\s*Bearer\s+[a-zA-Z0-9_.\-]+/gi, 'Authorization: Bearer ***')
    // Chaves API genéricas: key="...", api_key=..., etc
    .replace(/(["\']?)(api_?key|access_?token|secret|password|passwd|pwd)(["\']?\s*[:=]\s*["\']?)([a-zA-Z0-9_.\-]+)/gi, 
      '$1$2$3***')
    // Supabase/Firebase keys
    .replace(/sb_[a-zA-Z0-9_]+/g, 'sb_***')
    // AWS keys: AKIA...
    .replace(/AKIA[0-9A-Z]{16}/g, 'AKIA***')
    // Google OAuth IDs
    .replace(/\d{6,}-[a-z0-9]{32}\.apps\.googleusercontent\.com/g, '***@googleapis.com');

  return masked;
}

/**
 * Sanitiza um objeto removendo propriedades sensíveis
 * Útil para logs de requisições/respostas
 * 
 * @param {object} obj - Objeto a sanitizar
 * @param {array} keysToRedact - Lista de chaves sensíveis (padrão: conhecidas)
 * @returns {object} Cópia do objeto com propriedades sensíveis mascaradas
 */
function sanitizeObject(obj, keysToRedact = null) {
  if (!obj || typeof obj !== 'object') return obj;

  const defaultKeys = [
    'password', 'passwd', 'pwd', 'secret', 'token', 'access_token',
    'refresh_token', 'api_key', 'apiKey', 'authorization', 'Authorization',
    'x-api-key', 'X-API-Key', 'database_url', 'DATABASE_URL', 'connectionString',
    'supabase_key', 'SUPABASE_KEY', 'private_key', 'privateKey', 'jwt_secret',
    'JWT_SECRET', 'google_client_secret', 'GOOGLE_CLIENT_SECRET'
  ];

  const keysToFilter = keysToRedact || defaultKeys;
  const sanitized = { ...obj };

  for (const key of keysToFilter) {
    if (key in sanitized) {
      sanitized[key] = '***';
    }
  }

  return sanitized;
}

/**
 * Cria uma cópia segura de um erro para logging
 * Remove stack traces longos e dados sensíveis
 * 
 * @param {Error} err - Erro a sanitizar
 * @returns {object} Objeto seguro com info essencial do erro
 */
function sanitizeError(err) {
  if (!err) return err;

  const sanitized = {
    name: err.name || 'Error',
    message: maskCredentials(err.message || ''),
    code: err.code || null,
    statusCode: err.statusCode || null,
  };

  // Stack trace apenas em desenvolvimento
  if (process.env.NODE_ENV !== 'production' && err.stack) {
    sanitized.stack = maskCredentials(err.stack);
  }

  return sanitized;
}

module.exports = {
  maskCredentials,
  sanitizeObject,
  sanitizeError,
};
