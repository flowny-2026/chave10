/**
 * envValidator.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Valida variáveis de ambiente críticas antes de qualquer operação.
 *
 * Em desenvolvimento (NODE_ENV=development):
 *   - Força DATABASE_URL apontar para projeto DEV
 *   - Lista hosts permitidos de DEV
 *   - Recusa iniciar se apontar para PRODUÇÃO
 *
 * ─────────────────────────────────────────────────────────────────────────────
 */

const log = require('./logger');

// Hosts de PRODUÇÃO a evitar (completar com base no seu Supabase)
const PROD_DB_HOSTS = [
  'aws-0-sa-east-1.pooler.supabase.com', // Seu PROD atual
  'db.supabase.co',
  'prod',
];

// Hosts de DESENVOLVIMENTO permitidos
const DEV_DB_HOSTS = [
  'localhost',
  '127.0.0.1',
  'dev-db',
  'chave10-dev', // Adicione o host exato do seu projeto DEV aqui
  'db.qezkkkzmswkdcdftiuuh.supabase.co', // DEV Supabase (qezkkkzmswkdcdftiuuh)
];

function extractHostFromDatabaseUrl(url) {
  if (!url) return null;
  try {
    // postgresql://user:pass@host:port/db
    const match = url.match(/@([^:/]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function validateEnv() {
  const env = process.env.NODE_ENV || 'development';
  const dbUrl = process.env.DATABASE_URL;
  const dbHost = extractHostFromDatabaseUrl(dbUrl);

  // Log inicial para auditoria
  console.log(`🔧 [ENV] NODE_ENV=${env}`);
  console.log(`🔧 [ENV] DATABASE_HOST=${dbHost || 'DESCONHECIDO'}`);

  // Validações críticas
  if (!dbUrl) {
    console.error('❌ FATAL: DATABASE_URL não definido');
    process.exit(1);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // EM DESENVOLVIMENTO: força ser DEV, recusa PRODUÇÃO
  // ─────────────────────────────────────────────────────────────────────────
  if (env === 'development') {
    // Verifica se apontando para PRODUÇÃO (SEM permissão)
    const pointingToProd = PROD_DB_HOSTS.some(host =>
      dbUrl.includes(host) || (dbHost && dbHost.includes(host))
    );

    if (pointingToProd) {
      console.error('❌ FATAL: DATABASE_URL aponta para PRODUÇÃO em modo DEVELOPMENT');
      console.error(`    Detectado host: ${dbHost}`);
      console.error('    Hosts de PRODUÇÃO bloqueados:');
      PROD_DB_HOSTS.forEach(h => console.error(`      - ${h}`));
      console.error('');
      console.error('    Para trabalhar em DEV:');
      console.error('    1. Edite .env e coloque DATABASE_URL do projeto DEV');
      console.error('    2. Restart o servidor');
      process.exit(1);
    }

    // Aviso se não conseguir determinar se é DEV (host desconhecido)
    const isKnownDev = DEV_DB_HOSTS.some(host =>
      dbUrl.includes(host) || (dbHost && dbHost.includes(host))
    );

    if (!isKnownDev) {
      console.warn('⚠️  AVISO: DATABASE_URL não reconhecido como DEV ou PROD');
      console.warn(`    Host: ${dbHost}`);
      console.warn('    Hosts DEV conhecidos:');
      DEV_DB_HOSTS.forEach(h => console.warn(`      - ${h}`));
      console.warn('    Se este é um projeto DEV válido, atualize DEV_DB_HOSTS neste arquivo');
    }

    console.log('✅ [ENV] Validação DEV OK — pode executar');
  }

  // ─────────────────────────────────────────────────────────────────────────
  // EM PRODUÇÃO: permite todos os hosts (Render gerencia DATABASE_URL)
  // ─────────────────────────────────────────────────────────────────────────
  if (env === 'production') {
    console.log('✅ [ENV] Produção — DATABASE_URL gerenciado por Render');
  }

  // Validações gerais
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'default') {
    console.error('❌ FATAL: JWT_SECRET não definido ou é valor padrão');
    process.exit(1);
  }

  if (env === 'production') {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
      console.error('❌ FATAL: NEXT_PUBLIC_SUPABASE_URL não definido em PRODUÇÃO');
      process.exit(1);
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error('❌ FATAL: SUPABASE_SERVICE_ROLE_KEY não definido em PRODUÇÃO');
      process.exit(1);
    }
  }

  console.log('✅ [ENV] Todas as validações passaram');
}

module.exports = { validateEnv, extractHostFromDatabaseUrl };
