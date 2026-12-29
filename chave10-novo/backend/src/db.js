const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const { maskCredentials, sanitizeError } = require('./utils/sanitizer');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // SSL em produção: aceita certificados auto-assinados por padrão.
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: process.env.DATABASE_SSL_STRICT === 'true' }
    : false,
  // Otimização: limita conexões para não estourar o plano free
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 20000, // timeout aumentado para 20s
  family: 4,
});

// Retry automático na falha de conexão
pool.on('error', (err) => {
  const safeMesg = maskCredentials(err.message);
  console.error('❌ Pool de conexões erro:', safeMesg);
});

// Helper: executa query e retorna rows
async function query(text, params) {
  const res = await pool.query(text, params);
  return res.rows;
}

// Helper: executa query e retorna primeira row
async function queryOne(text, params) {
  const res = await pool.query(text, params);
  return res.rows[0] || null;
}

// Helper: executa query sem retorno (INSERT/UPDATE/DELETE)
async function run(text, params) {
  const res = await pool.query(text, params);
  return res;
}

// Cria tabelas se não existirem (com retry automático)
async function initDB(retries = 3, delayMs = 5000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`📡 Tentativa ${attempt}/${retries} de conectar ao banco...`);
      await pool.query(`SELECT 1`); // Test connection
      console.log('✅ Conexão ao banco estabelecida!');
      break; // Conexão ok, sair do loop
    } catch (err) {
      const safeMesg = maskCredentials(err.message);
      console.error(`❌ Tentativa ${attempt} falhou:`, safeMesg);
      if (attempt < retries) {
        console.log(`⏳ Aguardando ${delayMs/1000}s antes de tentar novamente...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      } else {
        throw new Error('Banco indisponível após ' + retries + ' tentativas');
      }
    }
  }

  // Se chegou aqui, está conectado — rodar as queries de criação
  try {
    await pool.query(`
    CREATE TABLE IF NOT EXISTS oficinas (
      id SERIAL PRIMARY KEY,
      nome TEXT NOT NULL,
      responsavel TEXT,
      telefone TEXT,
      email TEXT UNIQUE NOT NULL,
      plano TEXT DEFAULT 'mensal',
      status_assinatura TEXT DEFAULT 'pending' CHECK(status_assinatura IN ('active','pending','overdue','blocked')),
      data_vencimento TEXT,
      data_criacao TEXT DEFAULT CURRENT_DATE,
      observacoes TEXT
    );

    CREATE TABLE IF NOT EXISTS usuarios (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER REFERENCES oficinas(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      senha_hash TEXT NOT NULL,
      perfil TEXT DEFAULT 'funcionario' CHECK(perfil IN ('master_admin','admin_oficina','funcionario','mecanico')),
      telefone TEXT,
      ativo INTEGER DEFAULT 1,
      ultimo_acesso TEXT
    );

    CREATE TABLE IF NOT EXISTS pagamentos (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      valor REAL NOT NULL,
      data_pagamento TEXT NOT NULL,
      novo_vencimento TEXT NOT NULL,
      forma_pagamento TEXT DEFAULT 'pix' CHECK(forma_pagamento IN ('pix','dinheiro','transferencia')),
      observacao TEXT,
      confirmado_por TEXT
    );

    CREATE TABLE IF NOT EXISTS clientes (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      telefone TEXT,
      email TEXT,
      obs TEXT,
      endereco TEXT,
      data_criacao TEXT DEFAULT CURRENT_DATE
    );

    CREATE TABLE IF NOT EXISTS veiculos (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
      placa TEXT,
      modelo TEXT,
      marca TEXT,
      ano TEXT,
      km TEXT
    );

    CREATE TABLE IF NOT EXISTS ordens_servico (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
      veiculo_id INTEGER REFERENCES veiculos(id) ON DELETE SET NULL,
      descricao TEXT NOT NULL,
      servicos TEXT,
      pecas TEXT,
      pecas_itens TEXT,
      valor_mo REAL DEFAULT 0,
      valor_pecas REAL DEFAULT 0,
      valor REAL DEFAULT 0,
      status TEXT DEFAULT 'em_andamento' CHECK(status IN ('em_andamento','finalizado')),
      data TEXT DEFAULT CURRENT_DATE,
      observacao TEXT,
      numero TEXT
    );

    CREATE TABLE IF NOT EXISTS lembretes (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      veiculo_id INTEGER REFERENCES veiculos(id) ON DELETE CASCADE,
      tipo TEXT DEFAULT 'outro',
      descricao TEXT NOT NULL,
      data_previsao TEXT,
      km_previsao TEXT,
      visto INTEGER DEFAULT 0,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS estoque (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      categoria TEXT DEFAULT 'peca',
      tipo TEXT,
      marca TEXT,
      aplicacao TEXT,
      quantidade INTEGER DEFAULT 0,
      estoque_min INTEGER DEFAULT 0,
      preco REAL DEFAULT 0,
      data_compra TEXT,
      obs TEXT,
      codigo_barras TEXT,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS despesas (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      descricao TEXT NOT NULL,
      categoria TEXT DEFAULT 'Outros',
      valor REAL NOT NULL,
      data TEXT NOT NULL,
      vencimento TEXT,
      pago INTEGER DEFAULT 0,
      obs TEXT,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orcamentos (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
      veiculo_id INTEGER REFERENCES veiculos(id) ON DELETE SET NULL,
      numero TEXT,
      descricao TEXT,
      servicos TEXT,
      pecas TEXT,
      valor_mo REAL DEFAULT 0,
      valor_pecas REAL DEFAULT 0,
      desconto REAL DEFAULT 0,
      status TEXT DEFAULT 'pendente',
      validade TEXT,
      obs TEXT,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS agenda (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
      veiculo_id INTEGER REFERENCES veiculos(id) ON DELETE SET NULL,
      titulo TEXT NOT NULL,
      data TEXT NOT NULL,
      hora TEXT,
      descricao TEXT,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS servicos (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      valor REAL NOT NULL,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pagamentos_os (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      os_id INTEGER NOT NULL REFERENCES ordens_servico(id) ON DELETE CASCADE,
      cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
      forma TEXT NOT NULL CHECK(forma IN ('pix','dinheiro','debito','credito')),
      valor_total REAL NOT NULL,
      parcelas INTEGER DEFAULT 1,
      bandeira TEXT,
      taxa_maquininha REAL DEFAULT 0,
      valor_liquido REAL NOT NULL,
      valor_parcela REAL,
      data_pagamento TEXT NOT NULL,
      observacao TEXT,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS parcelas_receber (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      pagamento_os_id INTEGER NOT NULL REFERENCES pagamentos_os(id) ON DELETE CASCADE,
      os_id INTEGER NOT NULL REFERENCES ordens_servico(id) ON DELETE CASCADE,
      cliente_id INTEGER REFERENCES clientes(id) ON DELETE SET NULL,
      numero_parcela INTEGER NOT NULL,
      valor REAL NOT NULL,
      data_recebimento TEXT NOT NULL,
      recebido INTEGER DEFAULT 0,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // ── Tabelas de Checklist ────────────────────────────────────
  await pool.query(`
    CREATE TABLE IF NOT EXISTS checklist_modelos (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      segmento TEXT NOT NULL,
      nome TEXT NOT NULL,
      categoria TEXT DEFAULT 'Outro',
      tipo TEXT DEFAULT 'veiculo',
      status_inicial TEXT DEFAULT 'ativo',
      descricao TEXT,
      itens JSONB DEFAULT '[]'::jsonb,
      ativo INTEGER DEFAULT 1,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(oficina_id, segmento, nome)
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS checklist_os (
      id SERIAL PRIMARY KEY,
      os_id INTEGER NOT NULL REFERENCES ordens_servico(id) ON DELETE CASCADE,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      modelo_id INTEGER REFERENCES checklist_modelos(id) ON DELETE SET NULL,
      itens JSONB DEFAULT '[]'::jsonb,
      concluido INTEGER DEFAULT 0,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // ── Tabela de auditoria ─────────────────────────────────────
  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id           BIGSERIAL PRIMARY KEY,
      oficina_id   INTEGER REFERENCES oficinas(id) ON DELETE SET NULL,
      usuario_id   INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      usuario_nome TEXT,
      usuario_email TEXT,
      perfil       TEXT,
      acao         TEXT NOT NULL,
      entidade     TEXT,
      entidade_id  INTEGER,
      detalhes     JSONB,
      resultado    TEXT NOT NULL DEFAULT 'sucesso' CHECK(resultado IN ('sucesso','falha')),
      severidade   TEXT NOT NULL DEFAULT 'info'
                     CHECK(severidade IN ('info','aviso','alto','critico')),
      ip           TEXT,
      user_agent   TEXT,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `).catch(() => {});

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_oficina    ON audit_logs(oficina_id, created_at DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_usuario    ON audit_logs(usuario_id, created_at DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_acao       ON audit_logs(acao, created_at DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_created    ON audit_logs(created_at DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_resultado  ON audit_logs(resultado)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_severidade ON audit_logs(severidade, created_at DESC)`).catch(() => {});

  // Migração: adiciona coluna severidade caso a tabela já exista sem ela
  await pool.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS severidade TEXT NOT NULL DEFAULT 'info' CHECK(severidade IN ('info','aviso','alto','critico'))`).catch(() => {});

  // Tabela de alertas automáticos de segurança
  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_alerts (
      id           BIGSERIAL PRIMARY KEY,
      tipo         TEXT NOT NULL,
      severidade   TEXT NOT NULL DEFAULT 'alto'
                     CHECK(severidade IN ('info','aviso','alto','critico')),
      ip           TEXT,
      usuario_id   INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      oficina_id   INTEGER REFERENCES oficinas(id) ON DELETE SET NULL,
      detalhes     JSONB,
      resolvido    BOOLEAN NOT NULL DEFAULT false,
      resolvido_em TIMESTAMPTZ,
      resolvido_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `).catch(() => {});

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_alerts_tipo       ON audit_alerts(tipo, created_at DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_alerts_severidade ON audit_alerts(severidade, created_at DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_alerts_resolvido  ON audit_alerts(resolvido, created_at DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_alerts_created    ON audit_alerts(created_at DESC)`).catch(() => {});

  // ── Migrations de features adicionais ───────────────────────
  // Tabelas do módulo de aprovação de orçamentos via link
  // Incluídas aqui para garantir que o banco esteja completo sem migration manual obrigatória.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS approval_links (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      orcamento_id INTEGER NOT NULL REFERENCES orcamentos(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      sent_at TIMESTAMPTZ,
      invalidated_at TIMESTAMPTZ,
      access_count INTEGER DEFAULT 0,
      first_accessed_at TIMESTAMPTZ,
      last_accessed_at TIMESTAMPTZ
    );
  `).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS approval_link_accesses (
      id SERIAL PRIMARY KEY,
      link_id INTEGER NOT NULL REFERENCES approval_links(id) ON DELETE CASCADE,
      accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ip_address INET,
      user_agent TEXT
    );
  `).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS approval_actions (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      orcamento_id INTEGER NOT NULL REFERENCES orcamentos(id) ON DELETE CASCADE,
      link_id INTEGER REFERENCES approval_links(id) ON DELETE SET NULL,
      action_type TEXT NOT NULL CHECK(action_type IN (
        'link_generated','link_sent','link_accessed','approved','rejected','expired','regenerated'
      )),
      performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      performed_by_user_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      client_ip_address INET,
      metadata JSONB,
      link_token TEXT
    );
  `).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS budget_signatures (
      id SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      orcamento_id INTEGER NOT NULL REFERENCES orcamentos(id) ON DELETE CASCADE,
      signature_data TEXT NOT NULL,
      signed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      client_ip_address INET
    );
  `).catch(() => {});

  // Colunas de aprovação em orcamentos e config em oficinas
  await pool.query(`
    ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'pending'
      CHECK(approval_status IN ('pending','approved','rejected','expired'));
    ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
    ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;
    ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
    ALTER TABLE oficinas   ADD COLUMN IF NOT EXISTS require_signature BOOLEAN DEFAULT false;
  `).catch(() => {});

  // Índices das tabelas de aprovação
  const approvalIndices = [
    'CREATE INDEX IF NOT EXISTS idx_approval_links_token     ON approval_links(token)',
    'CREATE INDEX IF NOT EXISTS idx_approval_links_orcamento ON approval_links(orcamento_id)',
    'CREATE INDEX IF NOT EXISTS idx_approval_links_expires   ON approval_links(expires_at)',
    'CREATE INDEX IF NOT EXISTS idx_approval_links_oficina   ON approval_links(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_link_accesses_link       ON approval_link_accesses(link_id)',
    'CREATE INDEX IF NOT EXISTS idx_approval_actions_orcamento ON approval_actions(orcamento_id)',
    'CREATE INDEX IF NOT EXISTS idx_approval_actions_type    ON approval_actions(action_type)',
    'CREATE INDEX IF NOT EXISTS idx_approval_actions_time    ON approval_actions(performed_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_budget_sigs_orcamento    ON budget_signatures(orcamento_id)',
    'CREATE INDEX IF NOT EXISTS idx_orcamentos_approval      ON orcamentos(oficina_id, approval_status)',
  ];
  for (const idx of approvalIndices) { await pool.query(idx).catch(() => {}); }

  // Migration: adiciona pecas_itens em orcamentos se não existir
  await pool.query(`
    ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS pecas_itens TEXT;
  `).catch(() => {});

  // ── Fotos de OS e Orçamento Interativo ────────────────────
  await pool.query(`
    CREATE TABLE IF NOT EXISTS os_fotos (
      id           SERIAL PRIMARY KEY,
      oficina_id   INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      os_id        INTEGER NOT NULL REFERENCES ordens_servico(id) ON DELETE CASCADE,
      veiculo_id   INTEGER REFERENCES veiculos(id) ON DELETE SET NULL,
      titulo       TEXT,
      descricao    TEXT,
      categoria    TEXT DEFAULT 'problema',
      posicao      INTEGER DEFAULT 0,
      imagem_base64 TEXT,
      storage_url   TEXT,
      mime_type     TEXT DEFAULT 'image/jpeg',
      tamanho_bytes INTEGER,
      criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      criado_por   INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
    )
  `).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_os_fotos_os ON os_fotos(os_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_os_fotos_oficina ON os_fotos(oficina_id)`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orcamento_itens (
      id           SERIAL PRIMARY KEY,
      oficina_id   INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      orcamento_id INTEGER NOT NULL REFERENCES orcamentos(id) ON DELETE CASCADE,
      tipo         TEXT DEFAULT 'peca' CHECK(tipo IN ('peca','servico','outro')),
      nome         TEXT NOT NULL,
      descricao    TEXT,
      quantidade   REAL DEFAULT 1,
      valor_unit   REAL DEFAULT 0,
      foto_ids     JSONB DEFAULT '[]',
      posicao      INTEGER DEFAULT 0,
      criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_orc_itens_orcamento ON orcamento_itens(orcamento_id)`).catch(() => {});

  await pool.query(`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS interativo BOOLEAN DEFAULT false`).catch(() => {});
  await pool.query(`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS observacao_problema TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS os_id INTEGER REFERENCES ordens_servico(id) ON DELETE SET NULL`).catch(() => {});

  // ── Notificações in-app ─────────────────────────────────────
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notificacoes (
      id         SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      tipo       TEXT NOT NULL,
      titulo     TEXT NOT NULL,
      mensagem   TEXT,
      link       TEXT,
      lido       BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `).catch(() => {});
  
  // ── Coluna de origem do cadastro (email vs Google) ────────
  await pool.query(`
    ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS origem_cadastro TEXT;
  `).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_notif_oficina ON notificacoes(oficina_id, lido, created_at DESC)`).catch(() => {});
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS logo TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS endereco TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS whatsapp TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS segmento TEXT DEFAULT 'oficina_mecanica';`).catch(() => {});
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS meta_mensal REAL DEFAULT 0;`).catch(() => {});
  await pool.query(`ALTER TABLE clientes ADD COLUMN IF NOT EXISTS data_nascimento TEXT;`).catch(() => {});
  // Lembretes: data do último contato (WhatsApp) e OS que originou o lembrete (automático)
  await pool.query(`ALTER TABLE lembretes ADD COLUMN IF NOT EXISTS ultimo_contato TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE lembretes ADD COLUMN IF NOT EXISTS origem_os_id INTEGER;`).catch(() => {});

  // ── Comprovante de OS: garantia e data de conclusão ──────
  // garantia_prazo_dias: prazo padrão em dias (0 = sem garantia explícita)
  // garantia_condicoes: texto livre com condições da garantia
  // garantia_data_inicio: data de início da garantia (= data_conclusao por padrão)
  // data_conclusao: timestamp exato da finalização da OS
  await pool.query(`ALTER TABLE ordens_servico ADD COLUMN IF NOT EXISTS garantia_prazo_dias INTEGER DEFAULT 0;`).catch(() => {});
  await pool.query(`ALTER TABLE ordens_servico ADD COLUMN IF NOT EXISTS garantia_condicoes TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE ordens_servico ADD COLUMN IF NOT EXISTS garantia_data_inicio TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE ordens_servico ADD COLUMN IF NOT EXISTS data_conclusao TIMESTAMPTZ;`).catch(() => {});
  // Configuração padrão de garantia da oficina (dias)
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS garantia_padrao_dias INTEGER DEFAULT 90;`).catch(() => {});
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS garantia_padrao_condicoes TEXT;`).catch(() => {});

  // ── Status 'cancelada' em ordens_servico ──────────────────
  // Recria o CHECK para aceitar em_andamento | finalizado | cancelada.
  // Idempotente: dropa o constraint antigo (qualquer nome) e cria o novo.
  await pool.query(`
    DO $$
    DECLARE cname text;
    BEGIN
      SELECT conname INTO cname
      FROM pg_constraint
      WHERE conrelid = 'ordens_servico'::regclass AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%status%';
      IF cname IS NOT NULL THEN
        EXECUTE 'ALTER TABLE ordens_servico DROP CONSTRAINT ' || quote_ident(cname);
      END IF;
      ALTER TABLE ordens_servico
        ADD CONSTRAINT ordens_servico_status_check
        CHECK (status IN ('em_andamento','finalizado','cancelada'));
    END $$;
  `).catch(() => {});

  // ── ÍNDICES para performance ──────────────────────────────
  const indices = [
    'CREATE INDEX IF NOT EXISTS idx_usuarios_email ON usuarios(email)',
    'CREATE INDEX IF NOT EXISTS idx_usuarios_oficina ON usuarios(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_clientes_oficina ON clientes(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_clientes_nome ON clientes(oficina_id, nome)',
    'CREATE INDEX IF NOT EXISTS idx_veiculos_oficina ON veiculos(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_veiculos_cliente ON veiculos(cliente_id)',
    'CREATE INDEX IF NOT EXISTS idx_os_oficina ON ordens_servico(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_os_status ON ordens_servico(oficina_id, status)',
    'CREATE INDEX IF NOT EXISTS idx_os_data ON ordens_servico(oficina_id, data)',
    'CREATE INDEX IF NOT EXISTS idx_os_cliente ON ordens_servico(cliente_id)',
    'CREATE INDEX IF NOT EXISTS idx_lembretes_oficina ON lembretes(oficina_id, data_previsao)',
    'CREATE INDEX IF NOT EXISTS idx_estoque_oficina ON estoque(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_despesas_oficina ON despesas(oficina_id, data)',
    'CREATE INDEX IF NOT EXISTS idx_orcamentos_oficina ON orcamentos(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_agenda_oficina ON agenda(oficina_id, data)',
    'CREATE INDEX IF NOT EXISTS idx_pagos_oficina ON pagamentos_os(oficina_id, data_pagamento)',
    'CREATE INDEX IF NOT EXISTS idx_parcelas_oficina ON parcelas_receber(oficina_id, data_recebimento)',
    'CREATE INDEX IF NOT EXISTS idx_oficinas_status ON oficinas(status_assinatura)',
  ];
  for (const idx of indices) { await pool.query(idx).catch(() => {}); }

  // ── PROGRAMA DE INDICAÇÕES ────────────────────────────────
  // Todas as operações são idempotentes (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
  // Dados existentes não são alterados.

  // Colunas adicionadas a tabelas existentes
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS indicado_por_codigo TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS indicacao_id INTEGER REFERENCES referral_indicacoes(id) ON DELETE SET NULL;`).catch(() => {});

  // Tabela de indicadores (quem pode indicar)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS referral_indicadores (
      id           SERIAL PRIMARY KEY,
      oficina_id   INTEGER UNIQUE REFERENCES oficinas(id) ON DELETE CASCADE,
      tipo         TEXT NOT NULL DEFAULT 'cliente'
                   CHECK(tipo IN ('influenciador','cliente','parceiro','outro')),
      status       TEXT NOT NULL DEFAULT 'pendente'
                   CHECK(status IN ('pendente','ativo','suspenso')),
      nome_contato TEXT,
      email        TEXT,
      telefone     TEXT,
      observacoes  TEXT,
      aprovado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      aprovado_em  TIMESTAMPTZ,
      criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch(() => {});

  // Tabela de códigos de indicação (um por indicador, permanente)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS referral_codigos (
      id              SERIAL PRIMARY KEY,
      indicador_id    INTEGER NOT NULL UNIQUE REFERENCES referral_indicadores(id) ON DELETE CASCADE,
      codigo          TEXT NOT NULL UNIQUE,
      ativo           BOOLEAN NOT NULL DEFAULT true,
      total_cliques   INTEGER NOT NULL DEFAULT 0,
      criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch(() => {});

  // Tabela de cliques/visitas rastreados
  await pool.query(`
    CREATE TABLE IF NOT EXISTS referral_cliques (
      id           BIGSERIAL PRIMARY KEY,
      codigo       TEXT NOT NULL,
      ip_hash      TEXT,
      user_agent   TEXT,
      convertido   BOOLEAN NOT NULL DEFAULT false,
      criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch(() => {});

  // Tabela de indicações confirmadas (vínculo indicador ↔ oficina indicada)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS referral_indicacoes (
      id              SERIAL PRIMARY KEY,
      indicador_id    INTEGER NOT NULL REFERENCES referral_indicadores(id) ON DELETE RESTRICT,
      oficina_id      INTEGER NOT NULL UNIQUE REFERENCES oficinas(id) ON DELETE RESTRICT,
      codigo_usado    TEXT NOT NULL,
      status          TEXT NOT NULL DEFAULT 'cadastro'
                      CHECK(status IN ('cadastro','trial','pagante','cancelado')),
      convertido_em   TIMESTAMPTZ,
      criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch(() => {});

  // Tabela de comissões calculadas
  await pool.query(`
    CREATE TABLE IF NOT EXISTS referral_comissoes (
      id              SERIAL PRIMARY KEY,
      indicacao_id    INTEGER NOT NULL REFERENCES referral_indicacoes(id) ON DELETE RESTRICT,
      indicador_id    INTEGER NOT NULL REFERENCES referral_indicadores(id) ON DELETE RESTRICT,
      pagamento_id    INTEGER NOT NULL UNIQUE REFERENCES pagamentos(id) ON DELETE RESTRICT,
      valor           NUMERIC(10,2) NOT NULL,
      status          TEXT NOT NULL DEFAULT 'aguardando_validacao'
                      CHECK(status IN ('aguardando_validacao','aprovada','cancelada','paga')),
      aprovado_por    INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      aprovado_em     TIMESTAMPTZ,
      obs             TEXT,
      criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch(() => {});

  // Tabela de repasses (pagamento da comissão ao indicador)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS referral_repasses (
      id              SERIAL PRIMARY KEY,
      indicador_id    INTEGER NOT NULL REFERENCES referral_indicadores(id) ON DELETE RESTRICT,
      comissao_id     INTEGER NOT NULL UNIQUE REFERENCES referral_comissoes(id) ON DELETE RESTRICT,
      valor           NUMERIC(10,2) NOT NULL,
      metodo          TEXT NOT NULL DEFAULT 'pix'
                      CHECK(metodo IN ('pix','transferencia','credito','outro')),
      referencia      TEXT,
      realizado_por   INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
      realizado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      obs             TEXT
    );
  `).catch(() => {});

  // Índices do programa de indicações
  const referralIndices = [
    'CREATE INDEX IF NOT EXISTS idx_ref_indicadores_oficina  ON referral_indicadores(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_ref_indicadores_status   ON referral_indicadores(status)',
    'CREATE INDEX IF NOT EXISTS idx_ref_codigos_codigo       ON referral_codigos(codigo)',
    'CREATE INDEX IF NOT EXISTS idx_ref_cliques_codigo       ON referral_cliques(codigo, criado_em DESC)',
    'CREATE INDEX IF NOT EXISTS idx_ref_indicacoes_indicador ON referral_indicacoes(indicador_id)',
    'CREATE INDEX IF NOT EXISTS idx_ref_indicacoes_oficina   ON referral_indicacoes(oficina_id)',
    'CREATE INDEX IF NOT EXISTS idx_ref_comissoes_indicacao  ON referral_comissoes(indicacao_id)',
    'CREATE INDEX IF NOT EXISTS idx_ref_comissoes_indicador  ON referral_comissoes(indicador_id)',
    'CREATE INDEX IF NOT EXISTS idx_ref_comissoes_status     ON referral_comissoes(status)',
    'CREATE INDEX IF NOT EXISTS idx_ref_repasses_indicador   ON referral_repasses(indicador_id)',
    'CREATE INDEX IF NOT EXISTS idx_oficinas_indicado_por    ON oficinas(indicado_por_codigo)',
  ];
  for (const idx of referralIndices) { await pool.query(idx).catch(() => {}); }

  // Agora que referral_indicacoes existe, podemos adicionar a FK em pagamentos
  // (a coluna pode já ter sido criada antes da tabela existir — o ADD COLUMN acima
  //  pode falhar silenciosamente se a tabela não existia ainda na mesma rodada;
  //  repetimos aqui para garantir após a criação da tabela referenciada)
  await pool.query(`ALTER TABLE pagamentos ADD COLUMN IF NOT EXISTS indicacao_id INTEGER REFERENCES referral_indicacoes(id) ON DELETE SET NULL;`).catch(() => {});

  console.log('✅ Tabelas do programa de indicações prontas');

  // ── Indicadores independentes (sem oficina) ─────────────────
  // Permite que qualquer pessoa se cadastre como indicador,
  // sem precisar ter uma oficina no Chave 10.
  await pool.query(`ALTER TABLE referral_indicadores ALTER COLUMN oficina_id DROP NOT NULL;`).catch(() => {});
  await pool.query(`ALTER TABLE referral_indicadores ADD COLUMN IF NOT EXISTS usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL;`).catch(() => {});
  await pool.query(`ALTER TABLE referral_indicadores ADD COLUMN IF NOT EXISTS nome TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE referral_indicadores ADD COLUMN IF NOT EXISTS whatsapp TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE referral_indicadores ADD COLUMN IF NOT EXISTS aceite_termos BOOLEAN NOT NULL DEFAULT false;`).catch(() => {});
  await pool.query(`ALTER TABLE referral_indicadores ADD COLUMN IF NOT EXISTS aceite_em TIMESTAMPTZ;`).catch(() => {});
  // Índice para busca por usuario_id
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_ref_indicadores_usuario ON referral_indicadores(usuario_id)`).catch(() => {});
  // Novos usuários indicadores usam perfil 'indicador' — adicionamos ao CHECK se ainda não existir
  await pool.query(`
    DO $$
    BEGIN
      ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_perfil_check;
      ALTER TABLE usuarios ADD CONSTRAINT usuarios_perfil_check
        CHECK(perfil IN ('master_admin','admin_oficina','funcionario','mecanico','indicador'));
    END $$;
  `).catch(() => {});
  const admin = await queryOne("SELECT id FROM usuarios WHERE perfil = 'master_admin'");
  if (!admin) {
    // ⚠️  IMPORTANTE: defina MASTER_ADMIN_PASSWORD no .env antes do primeiro deploy.
    // Se não estiver definido, um aviso é emitido e a senha padrão INSEGURA é usada
    // apenas para ambiente de desenvolvimento. Em produção, troque via /api/admin/trocar-senha.
    const defaultPassword = process.env.MASTER_ADMIN_PASSWORD || 'admin123';
    if (process.env.NODE_ENV === 'production' && !process.env.MASTER_ADMIN_PASSWORD) {
      throw new Error(
        'FATAL: NODE_ENV=production but MASTER_ADMIN_PASSWORD not set. ' +
        'Admin user cannot be created with default password in production. ' +
        'Please set MASTER_ADMIN_PASSWORD environment variable and try again.'
      );
    }
    const hash = bcrypt.hashSync(defaultPassword, 10);
    await run(
      "INSERT INTO usuarios (oficina_id, nome, email, senha_hash, perfil) VALUES (NULL, 'Administrador', 'admin@chave10.com', $1, 'master_admin')",
      [hash]
    );
    console.log('✅ master_admin criado: admin@chave10.com');
    if (process.env.NODE_ENV === 'development') {
      console.log('   Senha padrão de desenvolvimento: admin123');
    } else if (process.env.NODE_ENV === 'production') {
      console.log('   ✅ Senha forte configurada via MASTER_ADMIN_PASSWORD');
    }
  }

  console.log('✅ Banco PostgreSQL inicializado');

  // ── MELHORIAS 2026 ────────────────────────────────────────────
  // Todas idempotentes. Dados existentes preservados.

  // 1. Garantia opcional na OS — flag para controlar se foi ativada
  await pool.query(`ALTER TABLE ordens_servico ADD COLUMN IF NOT EXISTS garantia_ativa BOOLEAN NOT NULL DEFAULT false;`).catch(() => {});

  // 2. Taxa da maquininha — configuração por oficina
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS repassar_taxa_cliente BOOLEAN NOT NULL DEFAULT false;`).catch(() => {});

  // 3. Boleto como forma de pagamento
  // Adiciona 'boleto' ao CHECK de pagamentos_os sem recriar a tabela
  await pool.query(`
    DO $$
    DECLARE cname text;
    BEGIN
      SELECT conname INTO cname
      FROM pg_constraint
      WHERE conrelid = 'pagamentos_os'::regclass AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%forma%';
      IF cname IS NOT NULL THEN
        EXECUTE 'ALTER TABLE pagamentos_os DROP CONSTRAINT ' || quote_ident(cname);
      END IF;
      ALTER TABLE pagamentos_os
        ADD CONSTRAINT pagamentos_os_forma_check
        CHECK (forma IN ('pix','dinheiro','debito','credito','boleto'));
    END $$;
  `).catch(() => {});
  // Campos específicos do boleto
  await pool.query(`ALTER TABLE pagamentos_os ADD COLUMN IF NOT EXISTS boleto_vencimento TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE pagamentos_os ADD COLUMN IF NOT EXISTS boleto_recebido_em TEXT;`).catch(() => {});
  await pool.query(`ALTER TABLE pagamentos_os ADD COLUMN IF NOT EXISTS boleto_pendente BOOLEAN NOT NULL DEFAULT false;`).catch(() => {});

  // 4. Fornecedores
  await pool.query(`
    CREATE TABLE IF NOT EXISTS fornecedores (
      id           SERIAL PRIMARY KEY,
      oficina_id   INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      nome         TEXT NOT NULL,
      cnpj_cpf     TEXT,
      telefone     TEXT,
      email        TEXT,
      obs          TEXT,
      ativo        BOOLEAN NOT NULL DEFAULT true,
      criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_fornecedores_oficina ON fornecedores(oficina_id, ativo)`).catch(() => {});
  // Vincula fornecedor à despesa
  await pool.query(`ALTER TABLE despesas ADD COLUMN IF NOT EXISTS fornecedor_id INTEGER REFERENCES fornecedores(id) ON DELETE SET NULL;`).catch(() => {});

  // 5. Categorias de despesas editáveis por oficina
  await pool.query(`
    CREATE TABLE IF NOT EXISTS categorias_despesas (
      id         SERIAL PRIMARY KEY,
      oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
      nome       TEXT NOT NULL,
      icone      TEXT DEFAULT '📦',
      ativo      BOOLEAN NOT NULL DEFAULT true,
      criado_em  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(oficina_id, nome)
    );
  `).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_cat_despesas_oficina ON categorias_despesas(oficina_id, ativo)`).catch(() => {});
  // Vincula despesa à categoria (mantém campo texto para compatibilidade)
  await pool.query(`ALTER TABLE despesas ADD COLUMN IF NOT EXISTS categoria_id INTEGER REFERENCES categorias_despesas(id) ON DELETE SET NULL;`).catch(() => {});

  // 6. Acompanhamento público de OS pelo cliente (token por OS)
  // Token gerado uma vez, imutável, sem expiração — vinculado à OS
  await pool.query(`ALTER TABLE ordens_servico ADD COLUMN IF NOT EXISTS token_publico TEXT UNIQUE;`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_os_token_publico ON ordens_servico(token_publico) WHERE token_publico IS NOT NULL;`).catch(() => {});

  // Preenche token para OSes existentes sem token (uma só vez, em background)
  pool.query(`
    UPDATE ordens_servico
    SET token_publico = encode(gen_random_bytes(24), 'base64url')
    WHERE token_publico IS NULL
  `).catch(() => {});

  // 7. Estoque — custo, margem de lucro e preço de venda
  await pool.query(`ALTER TABLE estoque ADD COLUMN IF NOT EXISTS custo REAL DEFAULT 0;`).catch(() => {});
  await pool.query(`ALTER TABLE estoque ADD COLUMN IF NOT EXISTS margem REAL DEFAULT 0;`).catch(() => {});
  await pool.query(`ALTER TABLE estoque ADD COLUMN IF NOT EXISTS preco_venda REAL DEFAULT 0;`).catch(() => {});

  // 8. OS — flag para evitar baixa dupla de estoque
  await pool.query(`ALTER TABLE ordens_servico ADD COLUMN IF NOT EXISTS estoque_baixado BOOLEAN NOT NULL DEFAULT false;`).catch(() => {});

  // 9. Numeração unificada OS + Orçamento por oficina
  // proximo_numero é incrementado atomicamente a cada nova OS ou orçamento.
  // Garante que cada oficina comece em 1 e nunca haja lacunas por race condition.
  await pool.query(`ALTER TABLE oficinas ADD COLUMN IF NOT EXISTS proximo_numero INTEGER NOT NULL DEFAULT 1;`).catch(() => {});
  // Inicializa o proximo_numero para oficinas existentes com base no maior número já usado
  await pool.query(`
    UPDATE oficinas o SET proximo_numero = GREATEST(
      1,
      COALESCE((SELECT MAX(CAST(NULLIF(REGEXP_REPLACE(os.numero,'[^0-9]','','g'),'') AS INTEGER)) FROM ordens_servico os WHERE os.oficina_id=o.id),0),
      COALESCE((SELECT MAX(CAST(NULLIF(REGEXP_REPLACE(orc.numero,'[^0-9]','','g'),'') AS INTEGER)) FROM orcamentos orc WHERE orc.oficina_id=o.id),0)
    ) + 1
    WHERE proximo_numero = 1
  `).catch(() => {});

  // 10. Configuração de recebimento de cartão por oficina
  // 'mesmo_dia'       → cartão é recebido na data do pagamento (D+0)
  // 'proximo_dia'     → cartão cai em D+1 (padrão da maioria das maquininhas)
  // 'agenda_parcelas' → cada parcela entra no mês seguinte (crédito parcelado)
  await pool.query(`
    DO $$
    BEGIN
      BEGIN
        ALTER TABLE oficinas ADD COLUMN recebimento_cartao TEXT NOT NULL DEFAULT 'proximo_dia';
      EXCEPTION WHEN duplicate_column THEN NULL; END;
      BEGIN
        ALTER TABLE oficinas ADD CONSTRAINT oficinas_recebimento_cartao_check
          CHECK(recebimento_cartao IN ('mesmo_dia','proximo_dia','agenda_parcelas'));
      EXCEPTION WHEN duplicate_object THEN NULL; END;
    END $$;
  `).catch(() => {});

  // ── RECUPERAÇÃO DE SENHA POR E-MAIL ──────────────────────────
  // Tabela para armazenar tokens de redefinição de senha
  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id SERIAL PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expira_em TIMESTAMPTZ NOT NULL,
      usado_em TIMESTAMPTZ,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `).catch((e) => console.error('[initDB] password_resets:', maskCredentials(e.message)));
  
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_password_resets_usuario ON password_resets(usuario_id)
  `).catch((e) => console.error('[initDB] password_resets:', maskCredentials(e.message)));
  
  // Habilita RLS na tabela password_resets (se usar Supabase/PostgreSQL com RLS)
  await pool.query(`ALTER TABLE password_resets ENABLE ROW LEVEL SECURITY`).catch((e) => console.error('[initDB] password_resets:', maskCredentials(e.message)));

  // Adiciona coluna de data de redefinição em usuarios
  await pool.query(`
    ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS senha_alterada_em TIMESTAMPTZ
  `).catch((e) => console.error('[initDB] password_resets:', maskCredentials(e.message)));

  console.log('✅ Melhorias 2026 aplicadas ao banco');
  } catch (err) {
    const safeMesg = maskCredentials(err.message);
    console.error('❌ Erro ao inicializar banco:', safeMesg);
    throw new Error(maskCredentials(err.message));
  }
}

module.exports = { pool, query, queryOne, run, initDB };
