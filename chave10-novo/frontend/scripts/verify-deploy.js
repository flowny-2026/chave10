#!/usr/bin/env node

/**
 * Verifica se o deploy foi aplicado corretamente
 * Compara o bundle local com os remotos em produção
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const DIST_PATH = path.join(__dirname, '..', 'dist');
const DOMAINS = [
  'chave10.vercel.app',
  'www.chave10.tech'
];

console.log('🔍 Verificando deploy...\n');

// 1. Buscar o nome do bundle principal no index.html local
function getLocalBundleName() {
  const indexPath = path.join(DIST_PATH, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.error('❌ Arquivo dist/index.html não encontrado.');
    console.error('   Execute: npm run build');
    process.exit(1);
  }

  const html = fs.readFileSync(indexPath, 'utf8');
  const match = html.match(/src="\/assets\/(index-[^"]+\.js)"/);
  
  if (!match) {
    console.error('❌ Não consegui encontrar o bundle principal no index.html');
    process.exit(1);
  }

  return match[1];
}

// 2. Buscar o nome do bundle remoto
function fetchRemoteBundleName(domain) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: domain,
      path: '/index.html',
      method: 'GET',
      headers: {
        'Cache-Control': 'no-cache'
      }
    };

    https.get(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        const match = data.match(/src="\/assets\/(index-[^"]+\.js)"/);
        if (match) {
          resolve(match[1]);
        } else {
          reject(new Error('Bundle não encontrado no HTML remoto'));
        }
      });
    }).on('error', reject);
  });
}

// 3. Executar verificação
async function verify() {
  const localBundle = getLocalBundleName();
  console.log(`📦 Bundle local: ${localBundle}\n`);

  for (const domain of DOMAINS) {
    try {
      const remoteBundle = await fetchRemoteBundleName(domain);
      
      if (localBundle === remoteBundle) {
        console.log(`✅ ${domain}: ATUALIZADO`);
        console.log(`   ${remoteBundle}\n`);
      } else {
        console.log(`❌ ${domain}: DESATUALIZADO`);
        console.log(`   Local:  ${localBundle}`);
        console.log(`   Remoto: ${remoteBundle}\n`);
      }
    } catch (error) {
      console.log(`⚠️  ${domain}: ERRO`);
      console.log(`   ${error.message}\n`);
    }
  }
}

verify().catch(err => {
  console.error('❌ Erro:', err.message);
  process.exit(1);
});
