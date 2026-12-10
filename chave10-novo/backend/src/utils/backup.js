const { exec, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const { maskCredentials } = require('./sanitizer');

const execFileAsync = promisify(execFile);

// Configurações de backup
const BACKUP_DIR = path.join(__dirname, '../../backups');
const MAX_BACKUPS = 30; // Manter últimos 30 backups

/**
 * Cria o diretório de backups se não existir
 */
function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    console.log(`📁 Diretório de backups criado: ${BACKUP_DIR}`);
  }
}

/**
 * Gera nome do arquivo de backup com timestamp
 */
function getBackupFileName() {
  const now = new Date();
  const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, -5);
  return `backup_${timestamp}.sql`;
}

/**
 * Remove backups antigos mantendo apenas os mais recentes
 */
function cleanOldBackups() {
  try {
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(file => file.startsWith('backup_') && file.endsWith('.sql'))
      .map(file => ({
        name: file,
        path: path.join(BACKUP_DIR, file),
        time: fs.statSync(path.join(BACKUP_DIR, file)).mtime.getTime()
      }))
      .sort((a, b) => b.time - a.time);

    // Remove backups excedentes
    if (files.length > MAX_BACKUPS) {
      const toDelete = files.slice(MAX_BACKUPS);
      toDelete.forEach(file => {
        fs.unlinkSync(file.path);
        console.log(`🗑️  Backup antigo removido: ${file.name}`);
      });
    }
  } catch (error) {
    console.error('❌ Erro ao limpar backups antigos:', error.message);
  }
}

/**
 * Realiza backup do banco PostgreSQL
 * ⚠️  DESABILITADO EM PRODUÇÃO: o disco do Render é efêmero e apagado a cada deploy.
 * Usar apenas em desenvolvimento ou com backup manual via pg_dump.
 * Para produção, use: pg_dump postgresql://... | gzip > backup.sql.gz
 */
async function backupDatabase() {
  // Em produção, backup automático não funciona (disco efêmero)
  if (process.env.NODE_ENV === 'production') {
    console.log('⏭️  Backup automático desabilitado em produção (disco efêmero).');
    console.log('   Para backup, execute manualmente:');
    console.log('   pg_dump $DATABASE_URL | gzip > backup_$(date +%s).sql.gz');
    return { success: false, reason: 'Desabilitado em produção' };
  }

  try {
    ensureBackupDir();

    const backupFile = path.join(BACKUP_DIR, getBackupFileName());
    const metaFile   = backupFile + '.json';
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error('DATABASE_URL não configurada');
    }

    console.log('🔄 Iniciando backup do banco de dados...');

    // execFile com array de argumentos — sem interpolação de shell, sem command injection.
    await execFileAsync('pg_dump', [databaseUrl, '-f', backupFile]);

    if (!fs.existsSync(backupFile)) {
      throw new Error('Arquivo de backup não foi criado');
    }

    const stats   = fs.statSync(backupFile);
    const content = fs.readFileSync(backupFile);
    const checksum = require('crypto').createHash('sha256').update(content).digest('hex');
    const sizeMB  = (stats.size / (1024 * 1024)).toFixed(2);

    // Salva metadata para verificação de integridade na restauração
    const meta = {
      arquivo:    path.basename(backupFile),
      criado_em:  new Date().toISOString(),
      tamanho_bytes: stats.size,
      tamanho_mb:    parseFloat(sizeMB),
      checksum_sha256: checksum,
      node_env:   process.env.NODE_ENV || 'development',
    };
    fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));

    console.log(`✅ Backup realizado com sucesso: ${path.basename(backupFile)} (${sizeMB} MB)`);
    console.log(`   SHA-256: ${checksum}`);

    cleanOldBackups();

    return { success: true, file: path.basename(backupFile), size: stats.size, checksum };
  } catch (error) {
    // Mascara credenciais na mensagem de erro
    const maskedMessage = maskCredentials(error.message);
    console.error('❌ Erro ao realizar backup:', maskedMessage);
    return { success: false, error: maskedMessage };
  }
}

/**
 * Restaura backup do banco de dados
 * @param {string} backupFileName - Nome do arquivo de backup (sem caminho)
 */
async function restoreDatabase(backupFileName) {
  try {
    const backupFile = path.join(BACKUP_DIR, backupFileName);

    if (!fs.existsSync(backupFile)) {
      throw new Error('Arquivo de backup não encontrado');
    }

    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error('DATABASE_URL não configurada');
    }

    console.log(`🔄 Restaurando backup: ${backupFileName}...`);

    // execFile com array de argumentos — sem interpolação de shell, sem command injection.
    await execFileAsync('psql', [databaseUrl, '-f', backupFile]);

    console.log('✅ Backup restaurado com sucesso');
    
    return {
      success: true,
      file: backupFileName
    };
  } catch (error) {
    // Mascara credenciais na mensagem de erro
    const maskedMessage = maskCredentials(error.message);
    console.error('❌ Erro ao restaurar backup:', maskedMessage);
    return {
      success: false,
      error: maskedMessage
    };
  }
}

/**
 * Verifica integridade de um arquivo de backup comparando o checksum SHA-256
 * com o arquivo de metadata gerado no momento do backup.
 */
function verifyBackup(backupFileName) {
  try {
    const backupFile = path.join(BACKUP_DIR, backupFileName);
    const metaFile   = backupFile + '.json';

    if (!fs.existsSync(backupFile)) {
      return { valid: false, error: 'Arquivo de backup não encontrado' };
    }
    if (!fs.existsSync(metaFile)) {
      return { valid: false, error: 'Arquivo de metadata não encontrado — backup pode ser antigo' };
    }

    const meta    = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    const content = fs.readFileSync(backupFile);
    const atual   = require('crypto').createHash('sha256').update(content).digest('hex');

    if (atual !== meta.checksum_sha256) {
      return { valid: false, error: 'Checksum diverge — arquivo pode estar corrompido', esperado: meta.checksum_sha256, atual };
    }

    return { valid: true, meta };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

/**
 * Lista todos os backups disponíveis
 */
function listBackups() {
  try {
    ensureBackupDir();

    const files = fs.readdirSync(BACKUP_DIR)
      .filter(file => file.startsWith('backup_') && file.endsWith('.sql'))
      .map(file => {
        const filePath = path.join(BACKUP_DIR, file);
        const stats = fs.statSync(filePath);
        return {
          name: file,
          size: stats.size,
          sizeMB: (stats.size / (1024 * 1024)).toFixed(2),
          date: stats.mtime
        };
      })
      .sort((a, b) => b.date - a.date);

    return files;
  } catch (error) {
    console.error('❌ Erro ao listar backups:', error.message);
    return [];
  }
}

/**
 * Agenda backup automático
 * @param {number} intervalHours - Intervalo em horas entre backups
 */
function scheduleBackup(intervalHours = 24) {
  const intervalMs = intervalHours * 60 * 60 * 1000;
  
  console.log(`⏰ Backup automático agendado a cada ${intervalHours} horas`);
  
  // Executa backup imediatamente
  backupDatabase();
  
  // Agenda backups periódicos
  setInterval(() => {
    backupDatabase();
  }, intervalMs);
}

module.exports = {
  backupDatabase,
  restoreDatabase,
  verifyBackup,
  listBackups,
  scheduleBackup,
  BACKUP_DIR
};
