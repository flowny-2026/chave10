-- Migration 008: Adiciona campo de descrição às fotos do checklist
-- Permite que o mecânico adicione texto descritivo para cada foto

ALTER TABLE checklist_fotos
ADD COLUMN IF NOT EXISTS descricao TEXT DEFAULT NULL;

-- Indexar para buscas rápidas se necessário
CREATE INDEX IF NOT EXISTS idx_checklist_fotos_descricao 
  ON checklist_fotos USING GIN(to_tsvector('portuguese', descricao))
  WHERE descricao IS NOT NULL;
