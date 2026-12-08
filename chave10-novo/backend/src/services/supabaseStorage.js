/**
 * supabaseStorage.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Serviço para gerenciar upload e download de fotos em Supabase Storage.
 *
 * Responsabilidades:
 *   - Upload de arquivo comprimido para bucket privado
 *   - Geração de URLs assinadas (15 min de expiração)
 *   - Limpeza automática em caso de falha no DB
 *   - Validação de magic bytes (segurança)
 *
 * Storage Path: {oficina_id}/{os_id}/{uuid}.{ext}
 * Bucket: checklist-fotos (privado)
 *
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');
const log = require('../utils/logger');

// WebSocket transport para Supabase Realtime no Node.js < 22
let ws = null;
try {
  ws = require('ws');
} catch (e) {
  log.warn('supabaseStorage', 'ws package not available — Realtime disabled');
}

// Supabase client (lazy - criado apenas quando necessário)
let supabase = null;

function getSupabaseClient() {
  if (!supabase) {
    const clientOptions = {};
    // Se ws está disponível, fornece como transporte (evita erro no Node.js 20)
    if (ws) {
      clientOptions.realtime = { transport: 'ws' };
    }
    supabase = createClient(
      process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '',
      process.env.SUPABASE_SERVICE_ROLE_KEY || '',
      clientOptions
    );
  }
  return supabase;
}

const BUCKET_NAME = 'chave10-checklist-fotos';
const SIGNED_URL_EXPIRY = 60 * 15; // 15 minutos em segundos
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2MB
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const EXT_BY_MIME = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

/**
 * Valida magic bytes do arquivo (segurança contra upload malicioso)
 * @param {Buffer} buffer - Conteúdo do arquivo
 * @returns {Object} { valid: bool, mime: string, error?: string }
 */
function validateMagicBytes(buffer) {
  if (!buffer || buffer.length < 8) {
    return { valid: false, error: 'Arquivo vazio ou muito pequeno' };
  }

  // Magic bytes (hex signature no início do arquivo)
  const magicBytes = buffer.slice(0, 8);

  // JPEG: FF D8 FF
  if (magicBytes[0] === 0xFF && magicBytes[1] === 0xD8 && magicBytes[2] === 0xFF) {
    return { valid: true, mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 08 0A 1A 0A
  if (
    magicBytes[0] === 0x89 &&
    magicBytes[1] === 0x50 &&
    magicBytes[2] === 0x4E &&
    magicBytes[3] === 0x47
  ) {
    return { valid: true, mime: 'image/png' };
  }

  // WebP: 52 49 46 46 ... 57 45 42 50
  if (
    magicBytes[0] === 0x52 &&
    magicBytes[1] === 0x49 &&
    magicBytes[2] === 0x46 &&
    magicBytes[3] === 0x46 &&
    buffer.length >= 12 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { valid: true, mime: 'image/webp' };
  }

  return { valid: false, error: 'Formato de arquivo não permitido (apenas JPEG, PNG, WebP)' };
}

/**
 * Faz upload de arquivo para Supabase Storage
 * @param {Buffer} fileBuffer - Conteúdo do arquivo comprimido
 * {number} oficinaId - ID da oficina (isolação)
 * @param {number} osId - ID da OS
 * @param {string} filename - Nome original (sanitizado)
 * @returns {Promise<Object>} { storagePath, mimeType, sizeBytes }
 */
async function uploadFile(fileBuffer, oficinaId, osId, filename) {
  try {
    // Validar magic bytes
    const magic = validateMagicBytes(fileBuffer);
    if (!magic.valid) {
      throw new Error(magic.error);
    }

    if (fileBuffer.length > MAX_FILE_SIZE) {
      throw new Error(
        `Arquivo muito grande: ${Math.round(fileBuffer.length / 1024)}KB. Máximo: ${MAX_FILE_SIZE / 1024}KB`
      );
    }

    // Gerar UUID e path
    const fileId = crypto.randomUUID();
    const storagePath = `${oficinaId}/${osId}/${fileId}${EXT_BY_MIME[magic.mime]}`;

    // Upload para Supabase Storage
    const { error } = await getSupabaseClient().storage
      .from(BUCKET_NAME)
      .upload(storagePath, fileBuffer, {
        contentType: magic.mime,
        upsert: false, // Não sobrescrever se existir (raro)
      });

    if (error) {
      log.error('supabase_storage_upload', error);
      throw new Error(`Erro ao fazer upload: ${error.message}`);
    }

    log.info('supabase_storage_upload', {
      storagePath,
      size: fileBuffer.length,
      mime: magic.mime,
    });

    return {
      storagePath,
      mimeType: magic.mime,
      sizeBytes: fileBuffer.length,
    };
  } catch (err) {
    log.error('uploadFile', err);
    throw err;
  }
}

/**
 * Gera URL assinada para download (15 min de expiração)
 * @param {string} storagePath - Path do arquivo em Storage
 * @returns {Promise<string>} URL assinada
 */
async function getSignedUrl(storagePath) {
  try {
    const { data, error } = await getSupabaseClient().storage
      .from(BUCKET_NAME)
      .createSignedUrl(storagePath, SIGNED_URL_EXPIRY);

    if (error) {
      log.error('supabase_storage_signed_url', error);
      throw new Error(`Erro ao gerar URL: ${error.message}`);
    }

    return data.signedUrl;
  } catch (err) {
    log.error('getSignedUrl', err);
    throw err;
  }
}

/**
 * Remove arquivo do Storage (rollback em caso de erro no DB)
 * @param {string} storagePath - Path do arquivo
 */
async function deleteFile(storagePath) {
  try {
    const { error } = await getSupabaseClient().storage
      .from(BUCKET_NAME)
      .remove([storagePath]);

    if (error) {
      log.error('supabase_storage_delete', error);
      // Não lança erro — apenas loga (cleanup melhor-esforço)
    }
  } catch (err) {
    log.error('deleteFile', err);
    // Não lança erro — cleanup melhor-esforço
  }
}

/**
 * Faz batch de URLs assinadas (otimizado para listar fotos)
 * @param {Array<string>} storagePaths - Lista de paths
 * @returns {Promise<Object>} { [storagePath]: signedUrl }
 */
async function getSignedUrlsBatch(storagePaths) {
  if (!storagePaths.length) return {};

  const { data, error } = await getSupabaseClient().storage
    .from(BUCKET_NAME)
    .createSignedUrls(storagePaths, SIGNED_URL_EXPIRY);

  if (error) {
    log.error('supabase_storage_signed_urls_batch', error);
    throw new Error(`Erro ao gerar URLs: ${error.message}`);
  }

  const urls = {};
  for (const item of data) {
    urls[item.path] = item.error ? null : item.signedUrl;
  }
  return urls;
}

module.exports = {
  uploadFile,
  getSignedUrl,
  deleteFile,
  getSignedUrlsBatch,
  validateMagicBytes,
};
