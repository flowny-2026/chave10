/**
 * checklist-fotos.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Rotas para upload e gerenciamento de fotos em checklists.
 *
 * Fotos podem ser:
 *   - 'item': foto de um item específico (item_key NOT NULL)
 *   - 'entrada_*': foto de entrada/registro geral (item_key NULL)
 *
 * Upload:
 *   - POST /api/app/checklists/:checklistId/fotos
 *   - Multipart/form-data: file (comprimido <2MB)
 *   - Query params: foto_tipo, item_key (opcional)
 *   - Response: { id, signed_url, ... }
 *
 * Download:
 *   - GET /api/app/checklists/:checklistId/fotos
 *   - Retorna lista com signed_urls (15 min)
 *
 * ─────────────────────────────────────────────────────────────────────────────
 */

console.log('📸 [ROUTE] Loading checklist-fotos.js');

const router = require('express').Router();
const multer = require('multer');
const { query, queryOne, run } = require('../db');
const { authMiddleware, oficinaSelf } = require('../middleware/auth');
const { validateId } = require('../middleware/validate');
const { checkOwns } = require('../middleware/authorization');
const supabaseStorage = require('../services/supabaseStorage');
const log = require('../utils/logger');

// Alias para melhor legibilidade
const MulterError = multer.MulterError;

router.use(authMiddleware, oficinaSelf);

// Multer config (memory storage — será comprimido antes de upload)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB POST (será comprimido para <2MB)
  },
  fileFilter: (req, file, cb) => {
    // Validação básica de MIME type
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Apenas JPEG, PNG, WebP são permitidos'), false);
    }
  },
});

const MAX_FOTOS_POR_CHECKLIST = 60;
const MAX_FOTOS_POR_ITEM = 3;
const MAX_FOTOS_POR_ENTRADA = 1;
const FOTO_TIPOS = ['item', 'entrada_frente', 'entrada_traseira', 'entrada_lateral_esq', 'entrada_lateral_dir', 'entrada_painel', 'entrada_avarias', 'entrada_outro_1', 'entrada_outro_2'];

/**
 * GET /api/app/checklists/:id/fotos
 * Lista todas as fotos de um checklist com signed URLs
 */
router.get('/:id/fotos', validateId, checkOwns('checklist_os'), async (req, res) => {
  try {
    const checklistId = req.params.id;
    const oficinaId = req.user.oficina_id;

    // Verifica propriedade do checklist
    const checklist = await queryOne(
      'SELECT id, os_id, oficina_id FROM checklist_os WHERE id=$1 AND oficina_id=$2',
      [checklistId, oficinaId]
    );
    if (!checklist) {
      return res.status(404).json({ error: 'Checklist não encontrado' });
    }

    // Lista fotos
    const fotos = await query(
      `SELECT id, item_key, foto_tipo, storage_path, mime_type, tamanho_bytes, visivel_cliente, criado_por, criado_em
       FROM checklist_fotos
       WHERE checklist_os_id=$1 AND oficina_id=$2
       ORDER BY criado_em DESC`,
      [checklistId, oficinaId]
    );

    // Gera signed URLs em batch
    const storagePaths = fotos.map(f => f.storage_path);
    const signedUrls = storagePaths.length > 0
      ? await supabaseStorage.getSignedUrlsBatch(storagePaths)
      : {};

    // Monta response (sem expor storage_path)
    const fotosComUrls = fotos.map(f => ({
      id: f.id,
      item_key: f.item_key,
      foto_tipo: f.foto_tipo,
      signed_url: signedUrls[f.storage_path] || null,
      mime_type: f.mime_type,
      tamanho_bytes: f.tamanho_bytes,
      visivel_cliente: f.visivel_cliente,
      criado_por: f.criado_por,
      criado_em: f.criado_em,
    }));

    res.json({ fotos: fotosComUrls, total: fotosComUrls.length });
  } catch (err) {
    log.error('checklist_fotos_list', err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

/**
 * GET /api/app/checklists/:id/fotos/:itemKey
 * Lista fotos de um item específico
 */
router.get('/:id/fotos/:itemKey', validateId, checkOwns('checklist_os'), async (req, res) => {
  try {
    const checklistId = req.params.id;
    const itemKey = req.params.itemKey;
    const oficinaId = req.user.oficina_id;

    // Valida UUID
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemKey)) {
      return res.status(400).json({ error: 'item_key inválido' });
    }

    const fotos = await query(
      `SELECT id, item_key, foto_tipo, storage_path, mime_type, tamanho_bytes, visivel_cliente, criado_em
       FROM checklist_fotos
       WHERE checklist_os_id=$1 AND item_key=$2 AND oficina_id=$3
       ORDER BY criado_em DESC`,
      [checklistId, itemKey, oficinaId]
    );

    // Gera signed URLs
    const signedUrls = fotos.length > 0
      ? await supabaseStorage.getSignedUrlsBatch(fotos.map(f => f.storage_path))
      : {};

    const fotosComUrls = fotos.map(f => ({
      id: f.id,
      item_key: f.item_key,
      foto_tipo: f.foto_tipo,
      signed_url: signedUrls[f.storage_path] || null,
      mime_type: f.mime_type,
      tamanho_bytes: f.tamanho_bytes,
      visivel_cliente: f.visivel_cliente,
      criado_em: f.criado_em,
    }));

    res.json({ fotos: fotosComUrls, total: fotosComUrls.length });
  } catch (err) {
    log.error('checklist_fotos_list_by_item', err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

/**
 * POST /api/app/checklists/:checklistId/fotos
 * Upload de foto (single file)
 *
 * Form data:
 *   - file: arquivo (JPEG, PNG, WebP)
 *   - foto_tipo: 'item', 'entrada_frente', etc.
 *   - item_key: UUID (obrigatório se foto_tipo='item')
 *   - visivel_cliente: 0|1 (opcional, padrão 0)
 */
router.post(
  '/:id/fotos',
  validateId,
  checkOwns('checklist_os'),
  (req, res, next) => {
    // Wrapper para capturar erros do multer
    upload.single('file')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Arquivo muito grande' });
        }
        return res.status(400).json({ error: err.message });
      } else if (err) {
        return res.status(400).json({ error: err.message });
      }
      next();
    });
  },
  async (req, res) => {
    let uploadResult = null;
    try {
      const checklistId = req.params.id;
      const oficinaId = req.user.oficina_id;
      const userId = req.user.id;

      // Validar file
      if (!req.file) {
        return res.status(400).json({ error: 'Arquivo obrigatório' });
      }

      // Validar tamanho
      if (req.file.size > 2 * 1024 * 1024) {
        return res.status(400).json({ error: 'Arquivo acima de 2MB. Comprima a imagem antes de enviar.' });
      }

      // Validar magic bytes
      const magic = supabaseStorage.validateMagicBytes(req.file.buffer);
      if (!magic.valid) {
        return res.status(400).json({ error: magic.error });
      }

      const { foto_tipo, item_key, visivel_cliente } = req.body;

      // Validar e normalizar visível_cliente
      const visivel = (visivel_cliente === undefined || visivel_cliente === '') ? 0 : Number(visivel_cliente);
      if (![0, 1].includes(visivel)) {
        return res.status(400).json({ error: 'visivel_cliente deve ser 0 ou 1' });
      }

      // Validar foto_tipo
      if (!FOTO_TIPOS.includes(foto_tipo)) {
        return res.status(400).json({ error: `foto_tipo inválido: ${foto_tipo}` });
      }

      // Validar item_key se necessário
      if (foto_tipo === 'item') {
        if (!item_key || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item_key)) {
          return res.status(400).json({ error: 'item_key obrigatório e deve ser UUID válido para foto_tipo=item' });
        }
      } else if (item_key) {
        return res.status(400).json({ error: 'item_key só é permitido para foto_tipo=item' });
      }

      // Buscar checklist e validar propriedade
      const checklist = await queryOne(
        'SELECT id, os_id, oficina_id FROM checklist_os WHERE id=$1 AND oficina_id=$2',
        [checklistId, oficinaId]
      );
      if (!checklist) {
        return res.status(404).json({ error: 'Checklist não encontrado' });
      }

      // Validar limite de fotos por checklist
      const countChecklist = await queryOne(
        'SELECT COUNT(*) n FROM checklist_fotos WHERE checklist_os_id=$1 AND oficina_id=$2',
        [checklistId, oficinaId]
      );
      if (parseInt(countChecklist.n) >= MAX_FOTOS_POR_CHECKLIST) {
        return res.status(400).json({
          error: `Limite de ${MAX_FOTOS_POR_CHECKLIST} fotos por checklist atingido`,
        });
      }

      // Validar limite de fotos por item (se aplicável)
      if (foto_tipo === 'item' && item_key) {
        const countItem = await queryOne(
          'SELECT COUNT(*) n FROM checklist_fotos WHERE checklist_os_id=$1 AND item_key=$2 AND oficina_id=$3',
          [checklistId, item_key, oficinaId]
        );
        if (parseInt(countItem.n) >= MAX_FOTOS_POR_ITEM) {
          return res.status(400).json({
            error: `Limite de ${MAX_FOTOS_POR_ITEM} fotos por item atingido`,
          });
        }
      }

      // Validar limite de fotos por tipo de entrada (máx 1 por checklist)
      if (foto_tipo.startsWith('entrada_')) {
        const countEntrada = await queryOne(
          'SELECT COUNT(*) n FROM checklist_fotos WHERE checklist_os_id=$1 AND foto_tipo=$2 AND oficina_id=$3',
          [checklistId, foto_tipo, oficinaId]
        );
        if (parseInt(countEntrada.n) >= MAX_FOTOS_POR_ENTRADA) {
          return res.status(400).json({
            error: `Limite de 1 foto de ${foto_tipo} por checklist atingido`,
          });
        }
      }

      // Upload para Supabase Storage
      uploadResult = await supabaseStorage.uploadFile(
        req.file.buffer,
        oficinaId,
        checklist.os_id,
        req.file.originalname
      );

      // Inserir registro no DB
      const novaFoto = await queryOne(
        `INSERT INTO checklist_fotos
         (checklist_os_id, os_id, oficina_id, item_key, foto_tipo, storage_path, mime_type, tamanho_bytes, visivel_cliente, criado_por)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, item_key, foto_tipo, storage_path, mime_type, tamanho_bytes, visivel_cliente, criado_em`,
        [
          checklistId,
          checklist.os_id,
          oficinaId,
          item_key || null,
          foto_tipo,
          uploadResult.storagePath,
          uploadResult.mimeType,
          uploadResult.sizeBytes,
          visivel,
          userId,
        ]
      );

      // Gerar signed URL
      const signedUrl = await supabaseStorage.getSignedUrl(uploadResult.storagePath);

      log.info('checklist_fotos_upload', {
        checklistId,
        fotoId: novaFoto.id,
        foto_tipo,
        item_key,
        size: uploadResult.sizeBytes,
      });

      res.status(201).json({
        id: novaFoto.id,
        item_key: novaFoto.item_key,
        foto_tipo: novaFoto.foto_tipo,
        signed_url: signedUrl,
        mime_type: novaFoto.mime_type,
        tamanho_bytes: novaFoto.tamanho_bytes,
        visivel_cliente: novaFoto.visivel_cliente,
        criado_em: novaFoto.criado_em,
      });
    } catch (err) {
      // Rollback: se erro no DB, deletar arquivo do Storage
      if (req.file && uploadResult && uploadResult.storagePath) {
        try {
          await supabaseStorage.deleteFile(uploadResult.storagePath);
          log.info('checklist_fotos_upload_rollback', { 
            storagePath: uploadResult.storagePath,
            reason: err.message 
          });
        } catch (deleteErr) {
          log.error('checklist_fotos_upload_rollback_failed', deleteErr);
        }
      }

      log.error('checklist_fotos_upload', err);
      res.status(500).json({ error: 'Erro ao fazer upload de foto' });
    }
  }
);

/**
 * DELETE /api/app/checklists/:checklistId/fotos/:fotoId
 * Remove uma foto (e arquivo do Storage)
 */
router.delete('/:id/fotos/:fotoId', validateId, checkOwns('checklist_os'), async (req, res) => {
  try {
    const checklistId = req.params.id;
    const fotoId = parseInt(req.params.fotoId);
    const oficinaId = req.user.oficina_id;

    if (!Number.isInteger(fotoId) || fotoId <= 0) {
      return res.status(400).json({ error: 'ID de foto inválido' });
    }

    // Buscar foto para validar propriedade e obter storage_path
    const foto = await queryOne(
      'SELECT id, storage_path FROM checklist_fotos WHERE id=$1 AND checklist_os_id=$2 AND oficina_id=$3',
      [fotoId, checklistId, oficinaId]
    );
    if (!foto) {
      return res.status(404).json({ error: 'Foto não encontrada' });
    }

    // Deletar do DB
    await run(
      'DELETE FROM checklist_fotos WHERE id=$1 AND checklist_os_id=$2 AND oficina_id=$3',
      [fotoId, checklistId, oficinaId]
    );

    // Deletar do Storage (melhor-esforço)
    await supabaseStorage.deleteFile(foto.storage_path);

    log.info('checklist_fotos_delete', { fotoId, checklistId });

    res.json({ ok: true });
  } catch (err) {
    log.error('checklist_fotos_delete', err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

/**
 * PATCH /api/app/checklists/:id/fotos/:fotoId/visibilidade
 * Alterna visibilidade ao cliente
 */
router.patch('/:id/fotos/:fotoId/visibilidade', validateId, checkOwns('checklist_os'), async (req, res) => {
  try {
    const checklistId = req.params.id;
    const fotoId = parseInt(req.params.fotoId);
    const oficinaId = req.user.oficina_id;
    const { visivel_cliente } = req.body;

    if (!Number.isInteger(fotoId) || fotoId <= 0) {
      return res.status(400).json({ error: 'ID de foto inválido' });
    }

    const v = Number(visivel_cliente);
    if (![0, 1].includes(v)) {
      return res.status(400).json({ error: 'visivel_cliente deve ser 0 ou 1' });
    }

    const updated = await queryOne(
      'UPDATE checklist_fotos SET visivel_cliente=$1 WHERE id=$2 AND checklist_os_id=$3 AND oficina_id=$4 RETURNING id, visivel_cliente',
      [v, fotoId, checklistId, oficinaId]
    );

    if (!updated) {
      return res.status(404).json({ error: 'Foto não encontrada' });
    }

    res.json({ id: updated.id, visivel_cliente: updated.visivel_cliente });
  } catch (err) {
    log.error('checklist_fotos_visibilidade', err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

/**
 * PATCH /api/app/checklists/:id/fotos/:fotoId/descricao
 * Atualiza a descrição de uma foto
 */
router.patch('/:id/fotos/:fotoId/descricao', validateId, checkOwns('checklist_os'), async (req, res) => {
  try {
    const checklistId = req.params.id;
    const fotoId = parseInt(req.params.fotoId);
    const { descricao } = req.body;
    const oficinaId = req.user.oficina_id;

    if (!Number.isInteger(fotoId) || fotoId <= 0) {
      return res.status(400).json({ error: 'ID de foto inválido' });
    }

    if (descricao !== undefined && descricao !== null && typeof descricao !== 'string') {
      return res.status(400).json({ error: 'descricao deve ser string' });
    }

    // Limpa descricao vazia e limita a 500 caracteres
    const descricaoLimpa = descricao ? descricao.trim().substring(0, 500) : null;

    const updated = await queryOne(
      'UPDATE checklist_fotos SET descricao=$1 WHERE id=$2 AND checklist_os_id=$3 AND oficina_id=$4 RETURNING id, descricao',
      [descricaoLimpa, fotoId, checklistId, oficinaId]
    );

    if (!updated) {
      return res.status(404).json({ error: 'Foto não encontrada' });
    }

    res.json({ id: updated.id, descricao: updated.descricao });
  } catch (err) {
    log.error('checklist_fotos_descricao', err);
    res.status(500).json({ error: 'Erro ao atualizar descrição' });
  }
});

module.exports = router;
      return res.status(400).json({ error: 'ID de foto inválido' });
    }

    const v = Number(visivel_cliente);
    if (![0, 1].includes(v)) {
      return res.status(400).json({ error: 'visivel_cliente deve ser 0 ou 1' });
    }

    const updated = await queryOne(
      'UPDATE checklist_fotos SET visivel_cliente=$1, atualizado_em=CURRENT_TIMESTAMP WHERE id=$2 AND checklist_os_id=$3 AND oficina_id=$4 RETURNING id, visivel_cliente',
      [v, fotoId, checklistId, oficinaId]
    );

    if (!updated) {
      return res.status(404).json({ error: 'Foto não encontrada' });
    }

    res.json({ id: updated.id, visivel_cliente: updated.visivel_cliente });
  } catch (err) {
    log.error('checklist_fotos_toggle_visibility', err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

module.exports = router;
