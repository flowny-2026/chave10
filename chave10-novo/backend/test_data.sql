-- Cria uma OS de teste
INSERT INTO ordens_servico(oficina_id, descricao, servicos, status, data) 
VALUES(1, 'Teste Checklist Foto', 'Teste', 'em_andamento', CURRENT_DATE);

-- Cria um checklist com itens que têm item_key
INSERT INTO checklist_os(oficina_id, os_id, itens) 
SELECT 1, id, '[]'::jsonb 
FROM ordens_servico 
WHERE descricao='Teste Checklist Foto' 
LIMIT 1;
