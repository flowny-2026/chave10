/**
 * Quick test data creation
 */
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function run() {
  try {
    // 1. Listar usuarios
    console.log('Verificando usuários...');
    const { data: users, error: usersErr } = await supabase
      .from('usuarios')
      .select('id, email, perfil, nome, oficina_id')
      .limit(5);
    
    if (usersErr) throw usersErr;
    
    console.log('Usuários encontrados:');
    users.forEach(u => {
      console.log(`  - ${u.email} (perfil: ${u.perfil}, oficina: ${u.oficina_id})`);
    });

    if (users.length === 0) {
      console.log('Nenhum usuário encontrado!');
      process.exit(1);
    }

    const oficina_id = users[0].oficina_id;
    console.log(`\nUsando oficina_id: ${oficina_id}\n`);

    // 2. Listar clientes
    const { data: clientes, error: clientesErr } = await supabase
      .from('clientes')
      .select('id, nome')
      .eq('oficina_id', oficina_id)
      .limit(5);
    
    if (clientesErr) throw clientesErr;
    console.log(`Clientes: ${clientes.length}`);

    // 3. Listar veículos
    const { data: veiculos, error: veiculosErr } = await supabase
      .from('veiculos')
      .select('id, placa')
      .eq('oficina_id', oficina_id)
      .limit(5);
    
    if (veiculosErr) throw veiculosErr;
    console.log(`Veículos: ${veiculos.length}`);

    // 4. Listar OS
    const { data: oses, error: osesErr } = await supabase
      .from('os')
      .select('id, status')
      .eq('oficina_id', oficina_id)
      .limit(5);
    
    if (osesErr) throw osesErr;
    console.log(`Ordens de Serviço: ${oses.length}`);

    // 5. Listar checklists
    const { data: checklists, error: checklistsErr } = await supabase
      .from('checklists')
      .select('id, titulo, os_id')
      .limit(5);
    
    if (checklistsErr) throw checklistsErr;
    console.log(`Checklists: ${checklists.length}`);

    console.log('\n✅ Conexão ao banco OK!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Erro:', error.message);
    process.exit(1);
  }
}

run();
