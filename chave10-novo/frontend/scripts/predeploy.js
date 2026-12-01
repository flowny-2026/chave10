#!/usr/bin/env node

/**
 * Verifica se está tudo pronto antes de fazer deploy
 */

const { execSync } = require('child_process');
const path = require('path');

console.log('🔍 Verificando pré-requisitos de deploy...\n');

// 1. Verificar se há alterações não commitadas
try {
  const status = execSync('git status --porcelain', { 
    encoding: 'utf8',
    cwd: path.join(__dirname, '..', '..', '..')
  });

  if (status.trim()) {
    console.error('❌ Há alterações não commitadas:\n');
    console.error(status);
    console.error('\n👉 Faça commit antes de fazer deploy:');
    console.error('   git add .');
    console.error('   git commit -m "sua mensagem"');
    console.error('   git push origin main\n');
    process.exit(1);
  }
} catch (error) {
  console.error('⚠️  Não consegui verificar o status do Git');
  console.error('   Certifique-se de que está em um repositório Git\n');
}

// 2. Verificar branch
try {
  const branch = execSync('git branch --show-current', { 
    encoding: 'utf8',
    cwd: path.join(__dirname, '..', '..', '..')
  }).trim();

  if (branch !== 'main') {
    console.error(`⚠️  Você está na branch "${branch}"`);
    console.error('   Deploy automático só funciona na branch "main"\n');
  }
} catch (error) {
  console.error('⚠️  Não consegui verificar a branch atual\n');
}

console.log('✅ Git limpo, pronto para deploy!\n');
console.log('📋 Para fazer deploy:');
console.log('   git push origin main\n');
