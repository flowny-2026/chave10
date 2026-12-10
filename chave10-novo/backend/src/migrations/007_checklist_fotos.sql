-- Migration 007: Fotos de Checklist
-- Tabela para armazenar fotos de itens do checklist com referência a Supabase Storage

CREATE TABLE IF NOT EXISTS checklist_fotos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  oficina_id INTEGER NOT NULL REFERENCES oficinas(id) ON DELETE CASCADE,
  checklist_os_id INTEGER NOT NULL REFERENCES checklist_os(id) ON DELETE CASCADE,
  
  -- Qual tipo de foto: 'item' (de item específico) ou 'entrada_*' (foto de entrada/registro)
  foto_tipo TEXT NOT NULL DEFAULT 'item'
    CHECK(foto_tipo IN ('item', 'entrada_frente', 'entrada_traseira', 'entrada_lateral_esq', 'entrada_lateral_dir', 'entrada_painel', 'entrada_avarias', 'entrada_outro_1', 'entrada_outro_2')),
  
  -- UUID do item do checklist (NULL se for foto de entrada geral)
  item_key UUID REFERENCES NULL,
  
  -- Caminho no Supabase Storage: {oficina_id}/{os_id}/{uuid}.{ext}
  storage_path TEXT NOT NULL UNIQUE,
  
  -- Metadados
  mime_type TEXT DEFAULT 'image/jpeg',
  tamanho_bytes INTEGER,
  visivel_cliente INTEGER DEFAULT 0,
  
  -- Auditoria
  criado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT valid_item_key_or_foto_tipo CHECK (
    (foto_tipo = 'item' AND item_key IS NOT NULL) OR
    (foto_tipo NOT LIKE 'item%')
  )
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_checklist_fotos_checklist ON checklist_fotos(checklist_os_id);
CREATE INDEX IF NOT EXISTS idx_checklist_fotos_oficina ON checklist_fotos(oficina_id);
CREATE INDEX IF NOT EXISTS idx_checklist_fotos_item_key ON checklist_fotos(item_key);
CREATE INDEX IF NOT EXISTS idx_checklist_fotos_foto_tipo ON checklist_fotos(foto_tipo);
CREATE INDEX IF NOT EXISTS idx_checklist_fotos_criado ON checklist_fotos(criado_em DESC);

