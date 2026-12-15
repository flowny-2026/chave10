require('dotenv').config();

const { run } = require('./src/db');
const fs = require('fs');
const path = require('path');

async function applyMigration() {
  try {
    console.log('🔗 Conectando ao banco de dados...');
    
    const sql = fs.readFileSync(
      path.join(__dirname, 'src/migrations/008_checklist_fotos_descricao.sql'),
      'utf8'
    );

    // Split into statements and execute each
    const statements = sql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    for (const stmt of statements) {
      console.log(`✓ Executando: ${stmt.substring(0, 60)}...`);
      await run(stmt);
    }

    console.log('✅ Migration 008 aplicada com sucesso!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Erro ao aplicar migration:', err.message);
    console.error(err);
    process.exit(1);
  }
}

applyMigration();
