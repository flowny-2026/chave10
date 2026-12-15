const express = require('express');
const router = express.Router();
const { query, queryOne, run } = require('../db');
const { authMiddleware, naoFuncionario } = require('../middleware/auth');
const { ensureItemKeys } = require('../utils/itemKeys');

function oid(req) {
  return req.user?.oficina_id;
}

router.use(authMiddleware);

// GET /checklists/modelos/:segmento — lista templates de um segmento
router.get('/modelos/:segmento', async (req, res) => {
  try {
    const oficina_id = oid(req);
    const { segmento } = req.params;
    
    console.log('[CHECKLIST] Buscando modelos:', { oficina_id, segmento });
    
    const rows = await query(
      `SELECT id, nome, itens FROM checklist_modelos 
       WHERE oficina_id=$1 AND segmento=$2 AND ativo=1 
       ORDER BY nome ASC`,
      [oficina_id, segmento]
    );
    
    console.log('[CHECKLIST] Modelos encontrados:', rows?.length || 0);
    res.json(rows || []);
  } catch (err) {
    console.error('[CHECKLIST] Erro ao listar:', err.message);
    res.status(500).json({ error: 'Erro ao listar checklists' });
  }
});

// POST /checklists/modelos — cria novo template
router.post('/modelos', naoFuncionario, async (req, res) => {
  try {
    const oficina_id = oid(req);
    const { segmento, nome, categoria, tipo, status_inicial, descricao, itens } = req.body;
    
    if (!segmento || !nome || !Array.isArray(itens)) {
      return res.status(400).json({ error: 'Segmento, nome e itens são obrigatórios' });
    }

    // Garante que todos os itens tenham item_key válido
    const itensComChave = ensureItemKeys(itens);

    console.log('[CHECKLIST] Salvando modelo:', { oficina_id, segmento, nome, itensCount: itensComChave.length });

    const result = await queryOne(
      `INSERT INTO checklist_modelos (oficina_id, segmento, nome, categoria, tipo, status_inicial, descricao, itens) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [oficina_id, segmento, nome, categoria || 'Outro', tipo || 'veiculo', status_inicial || 'ativo', descricao || '', JSON.stringify(itensComChave)]
    );
    
    console.log('[CHECKLIST] Modelo salvo:', { id: result?.id, nome: result?.nome });
    res.status(201).json(result);
  } catch (err) {
    console.error('[CHECKLIST] Erro ao salvar:', err.message, err.code);
    if (err.message?.includes('duplicate')) {
      return res.status(409).json({ error: 'Já existe um checklist com esse nome neste segmento' });
    }
    res.status(500).json({ error: 'Erro ao criar checklist' });
  }
});

// PUT /checklists/modelos/:id — atualiza template
router.put('/modelos/:id', naoFuncionario, async (req, res) => {
  try {
    const oficina_id = oid(req);
    const { id } = req.params;
    const { nome, categoria, tipo, status_inicial, descricao, itens } = req.body;
    
    if (!nome || !Array.isArray(itens)) {
      return res.status(400).json({ error: 'Nome e itens são obrigatórios' });
    }

    // Garante que todos os itens tenham item_key válido
    const itensComChave = ensureItemKeys(itens);

    const result = await queryOne(
      `UPDATE checklist_modelos SET nome=$1, categoria=$2, tipo=$3, status_inicial=$4, descricao=$5, itens=$6, atualizado_em=CURRENT_TIMESTAMP
       WHERE id=$7 AND oficina_id=$8 RETURNING *`,
      [nome, categoria || 'Outro', tipo || 'veiculo', status_inicial || 'ativo', descricao || '', JSON.stringify(itensComChave), id, oficina_id]
    );

    if (!result) {
      return res.status(404).json({ error: 'Checklist não encontrado' });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar checklist' });
  }
});

// DELETE /checklists/modelos/:id — deleta template
router.delete('/modelos/:id', naoFuncionario, async (req, res) => {
  try {
    const oficina_id = oid(req);
    const { id } = req.params;
    
    await run(
      `UPDATE checklist_modelos SET ativo=0 WHERE id=$1 AND oficina_id=$2`,
      [id, oficina_id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao deletar checklist' });
  }
});

// GET /checklists/os/:os_id — carrega checklist da OS
router.get('/os/:os_id', async (req, res) => {
  try {
    const oficina_id = oid(req);
    const { os_id } = req.params;
    
    let result = await queryOne(
      `SELECT id, itens, concluido FROM checklist_os 
       WHERE os_id=$1 AND oficina_id=$2`,
      [os_id, oficina_id]
    );
    
    // Se não encontrou, retorna vazio
    if (!result) {
      return res.json({ itens: [], concluido: 0 });
    }

    // Parse itens
    let itens = [];
    try {
      itens = Array.isArray(result.itens) ? result.itens : JSON.parse(result.itens || '[]');
    } catch {
      itens = [];
    }

    // Verifica se faltam item_keys (checklists antigos)
    const itensComChave = ensureItemKeys(itens);
    const faltavaChave = itens.some((item, idx) => itensComChave[idx].item_key !== item.item_key);

    // Se faltava chave, grava de volta no banco
    if (faltavaChave && result.id) {
      await run(
        `UPDATE checklist_os SET itens=$1, atualizado_em=CURRENT_TIMESTAMP WHERE id=$2 AND oficina_id=$3`,
        [JSON.stringify(itensComChave), result.id, oficina_id]
      );
    }

    res.json({ ...result, itens: itensComChave });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao carregar checklist' });
  }
});

// POST /checklists/os — cria checklist para OS
router.post('/os', async (req, res) => {
  try {
    const oficina_id = oid(req);
    const { os_id, modelo_id } = req.body;
    
    if (!os_id) {
      return res.status(400).json({ error: 'OS ID é obrigatório' });
    }

    // Se há modelo_id, copia os itens dele
    let itens = [];
    if (modelo_id) {
      const modelo = await queryOne(
        `SELECT itens FROM checklist_modelos WHERE id=$1 AND oficina_id=$2`,
        [modelo_id, oficina_id]
      );
      try {
        itens = modelo?.itens ? (Array.isArray(modelo.itens) ? modelo.itens : JSON.parse(modelo.itens)) : [];
      } catch {
        itens = [];
      }
      // Reseta status de conclusão
      itens = itens.map(i => ({ ...i, concluido: false, foto: null, observacao: '' }));
    }

    // Garante que todos os itens tenham item_key válido (gera NOVO para cada item ao copiar modelo)
    itens = ensureItemKeys(itens, true);

    const result = await queryOne(
      `INSERT INTO checklist_os (os_id, oficina_id, modelo_id, itens) 
       VALUES ($1, $2, $3, $4) RETURNING id, itens, concluido`,
      [os_id, oficina_id, modelo_id || null, JSON.stringify(itens)]
    );
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao criar checklist da OS' });
  }
});

// PATCH /checklists/os/:id — atualiza item do checklist
router.patch('/os/:id', async (req, res) => {
  try {
    const oficina_id = oid(req);
    const { id } = req.params;
    let { itens, concluido } = req.body;
    
    // Validar se itens é array
    if (!Array.isArray(itens)) {
      return res.status(400).json({ error: 'itens deve ser um array' });
    }
    
    // Garante que todos os itens tenham item_key válido
    itens = ensureItemKeys(itens);

    const result = await queryOne(
      `UPDATE checklist_os SET itens=$1, concluido=$2, atualizado_em=CURRENT_TIMESTAMP
       WHERE id=$3 AND oficina_id=$4 RETURNING id, itens, concluido`,
      [
        JSON.stringify(itens),
        concluido ? 1 : 0,
        id,
        oficina_id
      ]
    );

    if (!result) {
      return res.status(404).json({ error: 'Checklist não encontrado' });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao atualizar checklist' });
  }
});

module.exports = router;
