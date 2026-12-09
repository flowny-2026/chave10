/**
 * fotos.js
 * ─────────────────────────────────────────────────────────────────────────────
 * API client para gerenciamento de fotos de checklist.
 *
 * Reutiliza BASE URL e token do api.js
 *
 * Endpoints:
 *   POST   /api/app/checklists/:id/fotos (upload)
 *   GET    /api/app/checklists/:id/fotos (listar)
 *   DELETE /api/app/checklists/:id/fotos/:fotoId (remover)
 *   PATCH  /api/app/checklists/:id/fotos/:fotoId/visibilidade (atualizar visibilidade)
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { getToken } from '../api.js';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

/**
 * Faz upload de uma foto comprimida.
 *
 * @param {number} checklistId - ID do checklist
 * @param {Blob|File} compressedFile - arquivo JPEG comprimido (ou Blob)
 * @param {string} fotoTipo - tipo: 'item' ou 'entrada_*'
 * @param {string} itemKey - UUID do item (obrigatório se fotoTipo='item')
 * @param {number} visivelCliente - 0 ou 1 (padrão 0)
 * @returns {Promise<{ id, signed_url, mime_type, tamanho_bytes, visivel_cliente, criado_em }>}
 */
export async function uploadFoto(checklistId, compressedFile, fotoTipo, itemKey, visivelCliente = 0) {
  const token = getToken();
  if (!token) {
    throw new Error('Não autenticado');
  }

  const formData = new FormData();
  formData.append('file', compressedFile, 'foto.jpg');
  formData.append('foto_tipo', fotoTipo);
  if (itemKey) {
    formData.append('item_key', itemKey);
  }
  formData.append('visivel_cliente', String(visivelCliente));

  const response = await fetch(`${API_BASE}/api/app/checklists/${checklistId}/fotos`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Erro desconhecido' }));
    throw new Error(errorData.error || `Erro ${response.status} ao enviar foto`);
  }

  return response.json();
}

/**
 * Lista todas as fotos de um checklist.
 *
 * @param {number} checklistId - ID do checklist
 * @param {number} limit - limite de fotos (padrão 100)
 * @returns {Promise<{ fotos: Array<{ id, item_key, foto_tipo, signed_url, visivel_cliente, ... }> }>}
 */
export async function getFotos(checklistId, limit = 100) {
  const token = getToken();
  if (!token) {
    throw new Error('Não autenticado');
  }

  const response = await fetch(`${API_BASE}/api/app/checklists/${checklistId}/fotos?limit=${limit}`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Erro ao carregar fotos: ${response.status}`);
  }

  return response.json();
}

/**
 * Remove uma foto.
 *
 * @param {number} checklistId - ID do checklist
 * @param {string} fotoId - ID da foto a remover
 * @returns {Promise<{ ok: true }>}
 */
export async function deleteFoto(checklistId, fotoId) {
  const token = getToken();
  if (!token) {
    throw new Error('Não autenticado');
  }

  const response = await fetch(`${API_BASE}/api/app/checklists/${checklistId}/fotos/${fotoId}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Erro desconhecido' }));
    throw new Error(errorData.error || `Erro ${response.status} ao remover foto`);
  }

  return response.json();
}

/**
 * Atualiza visibilidade de uma foto para o cliente.
 *
 * @param {number} checklistId - ID do checklist
 * @param {string} fotoId - ID da foto
 * @param {number} visivelCliente - 0 ou 1
 * @returns {Promise<{ ok: true }>}
 */
export async function updateVisibilidade(checklistId, fotoId, visivelCliente) {
  const token = getToken();
  if (!token) {
    throw new Error('Não autenticado');
  }

  const response = await fetch(`${API_BASE}/api/app/checklists/${checklistId}/fotos/${fotoId}/visibilidade`, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ visivel_cliente: visivelCliente }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Erro desconhecido' }));
    throw new Error(errorData.error || `Erro ${response.status} ao atualizar visibilidade`);
  }

  return response.json();
}
