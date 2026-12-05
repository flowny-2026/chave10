-- Criação de tabelas para Checklists
-- Modelos de checklists reutilizáveis por segmento
CREATE TABLE IF NOT EXISTS checklist_modelos (
  id SERIAL PRIMARY KEY,
  oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
  segmento TEXT NOT NULL CHECK(segmento IN ('carro', 'moto', 'caminhao', 'industrial')),
  nome TEXT NOT NULL,
  categoria TEXT DEFAULT 'manutencao'
    CHECK(categoria IN ('manutencao', 'inspecao', 'limpeza', 'seguranca', 'diagnostico', 'estetica', 'outro')),
  tipo TEXT DEFAULT 'veiculo'
    CHECK(tipo IN ('veiculo', 'servico')),
  status_inicial TEXT DEFAULT 'ativo'
    CHECK(status_inicial IN ('ativo', 'inativo')),
  descricao TEXT,
  itens JSONB DEFAULT '[]'::jsonb,
  ativo INTEGER DEFAULT 1,
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(oficina_id, segmento, nome)
);

-- Checklists vinculados a Ordens de Serviço
CREATE TABLE IF NOT EXISTS checklist_os (
  id SERIAL PRIMARY KEY,
  oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
  os_id INTEGER NOT NULL REFERENCES ordens_servico(id) ON DELETE CASCADE,
  modelo_id INTEGER REFERENCES checklist_modelos(id) ON DELETE SET NULL,
  itens JSONB DEFAULT '[]'::jsonb,
  concluido INTEGER DEFAULT 0,
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_checklist_modelos_oficina ON checklist_modelos(oficina_id);
CREATE INDEX IF NOT EXISTS idx_checklist_modelos_segmento ON checklist_modelos(oficina_id, segmento);
CREATE INDEX IF NOT EXISTS idx_checklist_modelos_ativo ON checklist_modelos(ativo);
CREATE INDEX IF NOT EXISTS idx_checklist_os_oficina ON checklist_os(oficina_id);
CREATE INDEX IF NOT EXISTS idx_checklist_os_os ON checklist_os(os_id);
CREATE INDEX IF NOT EXISTS idx_checklist_os_modelo ON checklist_os(modelo_id);
