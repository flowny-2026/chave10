/**
 * Script para criar dados de teste no banco DEV
 * Uso: node create-test-data.js
 */

require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

async function createTestData() {
  try {
    console.log('🔄 Iniciando criação de dados de teste...\n');

    // 1. Verificar se test1@oficina1.com existe e seu perfil
    console.log('1️⃣ Verificando test1@oficina1.com...');
    const testUser = await pool.query(
      'SELECT id, email, perfil, nome, oficina_id FROM usuarios WHERE email = $1',
      ['test1@oficina1.com']
    );
    
    if (testUser.rows.length > 0) {
      const user = testUser.rows[0];
      console.log(`   ✅ Encontrado:`);
      console.log(`      Email: ${user.email}`);
      console.log(`      Perfil: ${user.perfil}`);
      console.log(`      Nome: ${user.nome}`);
      console.log(`      Oficina ID: ${user.oficina_id}\n`);
    } else {
      console.log('   ❌ Usuário não encontrado\n');
      return;
    }

    const oficina_id = testUser.rows[0].oficina_id;

    // 2. Criar novo usuário admin de teste
    console.log('2️⃣ Criando usuário admin de teste...');
    const adminEmail = 'admin-teste@oficina1.com';
    const adminPassword = 'Admin123456';
    const adminPasswordHash = await bcrypt.hash(adminPassword, 10);
    
    const adminUser = await pool.query(
      `INSERT INTO usuarios (email, senha, nome, perfil, oficina_id, status, data_criacao)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (email) DO UPDATE SET perfil = $4, status = $6
       RETURNING id, email, perfil`,
      [adminEmail, adminPasswordHash, 'Admin Teste', 'admin', oficina_id, 'ativo']
    );
    
    console.log(`   ✅ Criado/Atualizado:`);
    console.log(`      Email: ${adminEmail}`);
    console.log(`      Senha: ${adminPassword}`);
    console.log(`      Perfil: admin\n`);

    // 3. Criar 2 clientes
    console.log('3️⃣ Criando 2 clientes...');
    const clientes = [];
    for (let i = 1; i <= 2; i++) {
      const result = await pool.query(
        `INSERT INTO clientes (oficina_id, nome, email, telefone, cpf_cnpj, data_criacao)
         VALUES ($1, $2, $3, $4, $5, NOW())
         RETURNING id, nome, email`,
        [
          oficina_id,
          `Cliente Teste ${i}`,
          `cliente${i}@test.com`,
          `(11) 9999-000${i}`,
          `12345678900${i}`,
        ]
      );
      clientes.push(result.rows[0]);
      console.log(`   ✅ ${result.rows[0].nome} (ID: ${result.rows[0].id})`);
    }
    console.log('');

    // 4. Criar 2 veículos
    console.log('4️⃣ Criando 2 veículos...');
    const veiculos = [];
    for (let i = 1; i <= 2; i++) {
      const result = await pool.query(
        `INSERT INTO veiculos (oficina_id, cliente_id, placa, marca, modelo, ano, cor, data_criacao)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         RETURNING id, placa, modelo`,
        [
          oficina_id,
          clientes[i - 1].id,
          `TEST-${i.toString().padStart(4, '0')}`,
          `Marca ${i}`,
          `Modelo ${i}`,
          2023 + i,
          'Branco',
        ]
      );
      veiculos.push(result.rows[0]);
      console.log(`   ✅ ${result.rows[0].placa} - ${result.rows[0].modelo} (ID: ${result.rows[0].id})`);
    }
    console.log('');

    // 5. Criar 2 OS (uma aberta, outra em andamento)
    console.log('5️⃣ Criando 2 Ordens de Serviço...');
    const oses = [];
    const statuses = ['aberta', 'em_andamento'];
    
    for (let i = 0; i < 2; i++) {
      const result = await pool.query(
        `INSERT INTO os (oficina_id, cliente_id, veiculo_id, status, descricao, data_criacao, data_atualizacao)
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
         RETURNING id, status`,
        [
          oficina_id,
          clientes[i].id,
          veiculos[i].id,
          statuses[i],
          `Ordem de Serviço ${i + 1} - ${statuses[i]}`,
        ]
      );
      oses.push(result.rows[0]);
      console.log(`   ✅ OS ID ${result.rows[0].id} - Status: ${result.rows[0].status}`);
    }
    console.log('');

    // 6. Criar 1 checklist em cada OS com 6 itens variados
    console.log('6️⃣ Criando checklists com itens...');
    
    const itemTypes = ['Verificação Visual', 'Teste Funcional', 'Limpeza', 'Lubrificação', 'Ajuste', 'Substituição'];
    
    for (let osIndex = 0; osIndex < oses.length; osIndex++) {
      const os_id = oses[osIndex].id;
      
      // Criar checklist
      const checklistResult = await pool.query(
        `INSERT INTO checklists (os_id, titulo, descricao, data_criacao, data_atualizacao)
         VALUES ($1, $2, $3, NOW(), NOW())
         RETURNING id`,
        [os_id, `Checklist OS ${os_id}`, `Checklist com 6 itens para OS ${os_id}`]
      );
      
      const checklist_id = checklistResult.rows[0].id;
      console.log(`   ✅ Checklist ${checklist_id} criado para OS ${os_id}`);
      
      // Criar 6 itens com item_key UUID
      for (let j = 1; j <= 6; j++) {
        const item_key = crypto.randomUUID();
        await pool.query(
          `INSERT INTO checklist_itens (checklist_id, item_key, titulo, descricao, tipo, ordem, status, data_criacao)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
          [
            checklist_id,
            item_key,
            `${itemTypes[j - 1]} ${j}`,
            `Item de tipo ${itemTypes[j - 1]} para verificação`,
            itemTypes[j - 1],
            j,
            'pendente',
          ]
        );
        console.log(`      └─ Item ${j}: ${itemTypes[j - 1]} (item_key: ${item_key.substring(0, 8)}...)`);
      }
    }
    console.log('');

    console.log('════════════════════════════════════════════════════════════════');
    console.log('✅ DADOS DE TESTE CRIADOS COM SUCESSO!');
    console.log('════════════════════════════════════════════════════════════════\n');

    console.log('📋 RESUMO:');
    console.log(`   • Usuário admin criado: ${adminEmail} / ${adminPassword}`);
    console.log(`   • Usuário original: test1@oficina1.com (perfil: ${testUser.rows[0].perfil})`);
    console.log(`   • Clientes criados: 2`);
    console.log(`   • Veículos criados: 2`);
    console.log(`   • Ordens de Serviço: 2 (1 aberta, 1 em andamento)`);
    console.log(`   • Checklists: 2 (1 por OS)`);
    console.log(`   • Itens de checklist: 6 por checklist (com item_key UUID)\n`);

    console.log('🔗 COMO ACESSAR:');
    console.log(`   1. Login: ${adminEmail} / ${adminPassword}`);
    console.log(`   2. Ir para: /app/os`);
    console.log(`   3. Clicar em uma OS → aba Checklists`);
    console.log(`   4. Testar status e fotos\n`);

    process.exit(0);

  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  }
}

createTestData();
