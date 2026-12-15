/**
 * useFotoUpload.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Hook para gerenciar estado de upload de fotos por item.
 *
 * Mantém fotos em memória (não persiste se erro), permite retry e remoção.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { useState, useCallback } from 'react';
import { compressImage } from '../utils/imageCompressor.js';
import { uploadFoto, getFotos, deleteFoto } from '../api/fotos.js';

/**
 * @typedef {Object} Foto
 * @property {string} id - ID da foto (UUID)
 * @property {string} item_key - UUID do item
 * @property {string} foto_tipo - tipo ('item' ou 'entrada_*')
 * @property {string} signed_url - URL assinada para download
 * @property {number} visivel_cliente - 0 ou 1
 * @property {number} tamanho_bytes - tamanho em bytes
 * @property {string} criado_em - data/hora
 * @property {string} [localUrl] - URL local temporária durante upload
 * @property {boolean} [uploading] - true se enviando
 * @property {string} [uploadError] - mensagem de erro se falhou
 */

export function useFotoUpload(checklistId, itemKey) {
  const [fotos, setFotos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  /**
   * Carrega fotos do servidor para este item.
   */
  const loadFotos = useCallback(async () => {
    if (!checklistId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getFotos(checklistId);
      const itemFotos = (data.fotos || []).filter(f => f.item_key === itemKey);
      setFotos(itemFotos);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [checklistId, itemKey]);

  /**
   * Faz upload de uma foto após comprimir.
   * Adiciona à lista com localUrl enquanto envia.
   * Se falhar, mantém em memória com erro para retry.
   */
  const uploadFotoHandler = useCallback(async (file) => {
    if (!checklistId || !itemKey) {
      setError('ID do checklist ou item ausente');
      return null;
    }

    try {
      setError(null);

      // 1. Comprimir
      const compressed = await compressImage(file, {
        maxDimension: 1280,
        quality: 0.70,
      });

      // 2. Criar preview local temporário
      const tempId = `temp_${Date.now()}_${Math.random()}`;
      const tempFoto = {
        id: tempId,
        item_key: itemKey,
        foto_tipo: 'item',
        localUrl: compressed.dataUrl,
        uploading: true,
        uploadError: null,
        tamanho_bytes: compressed.sizeBytes,
      };

      setFotos(prev => [...prev, tempFoto]);

      // 3. Enviar para servidor
      const blob = new Blob([atob(compressed.dataUrl.split(',')[1])], { type: 'image/jpeg' });
      const result = await uploadFoto(checklistId, blob, 'item', itemKey, 0);

      // 4. Atualizar com resposta do servidor
      setFotos(prev =>
        prev.map(f =>
          f.id === tempId
            ? {
                ...f,
                id: result.id,
                signed_url: result.signed_url,
                uploading: false,
                localUrl: null, // Remove preview local
              }
            : f
        )
      );

      return result;
    } catch (err) {
      const errorMsg = err.message || 'Erro ao enviar foto';
      setError(errorMsg);

      // Mantém foto em estado de erro para retry
      setFotos(prev =>
        prev.map(f =>
          f.uploading
            ? {
                ...f,
                uploading: false,
                uploadError: errorMsg,
              }
            : f
        )
      );

      return null;
    }
  }, [checklistId, itemKey]);

  /**
   * Tenta novamente enviar uma foto que falhou.
   */
  const retryUpload = useCallback(async (fotoTemporaria) => {
    if (!fotoTemporaria.localUrl) {
      setError('Foto temporária perdida, tente novamente');
      return null;
    }

    try {
      setError(null);

      // Marcar como enviando
      setFotos(prev =>
        prev.map(f =>
          f.id === fotoTemporaria.id
            ? { ...f, uploading: true, uploadError: null }
            : f
        )
      );

      // Converter dataURL volta para Blob
      const blob = new Blob([atob(fotoTemporaria.localUrl.split(',')[1])], { type: 'image/jpeg' });

      // Enviar
      const result = await uploadFoto(checklistId, blob, 'item', itemKey, 0);

      // Atualizar
      setFotos(prev =>
        prev.map(f =>
          f.id === fotoTemporaria.id
            ? {
                ...f,
                id: result.id,
                signed_url: result.signed_url,
                uploading: false,
                localUrl: null,
              }
            : f
        )
      );

      return result;
    } catch (err) {
      const errorMsg = err.message || 'Erro ao enviar foto';
      setError(errorMsg);
      setFotos(prev =>
        prev.map(f =>
          f.id === fotoTemporaria.id
            ? { ...f, uploading: false, uploadError: errorMsg }
            : f
        )
      );
      return null;
    }
  }, [checklistId, itemKey]);

  /**
   * Remove uma foto (do servidor se tem ID, ou apenas da UI se temporária).
   */
  const removeFoto = useCallback(async (fotoId) => {
    try {
      setError(null);

      // Se tem ID do servidor, deletar lá
      if (!fotoId.startsWith('temp_')) {
        await deleteFoto(checklistId, fotoId);
      }

      // Remover da UI
      setFotos(prev => prev.filter(f => f.id !== fotoId));
    } catch (err) {
      setError(err.message || 'Erro ao remover foto');
    }
  }, [checklistId]);

  /**
   * Amplia uma foto (abre modal/lightbox).
   * Retorna URL (signed_url ou localUrl).
   */
  const getPhotoUrl = useCallback((foto) => {
    return foto.signed_url || foto.localUrl;
  }, []);

  /**
   * Atualiza a descrição de uma foto.
   */
  const updateFotoDescricao = useCallback(async (fotoId, descricao) => {
    try {
      setError(null);
      
      // Se for ID temporário, apenas atualiza local
      if (fotoId.startsWith('temp_')) {
        setFotos(prev =>
          prev.map(f =>
            f.id === fotoId
              ? { ...f, descricao: descricao.trim() || null }
              : f
          )
        );
        return;
      }

      // Faz requisição para o servidor
      const response = await fetch(
        `/api/app/checklists/${checklistId}/fotos/${fotoId}/descricao`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('c10_token')}`,
          },
          body: JSON.stringify({ descricao: descricao.trim() || null }),
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      // Atualiza localmente
      setFotos(prev =>
        prev.map(f =>
          f.id === fotoId
            ? { ...f, descricao: descricao.trim() || null }
            : f
        )
      );
    } catch (err) {
      setError(err.message || 'Erro ao atualizar descrição');
      // Mesmo com erro, atualiza localmente para não perder dados
      setFotos(prev =>
        prev.map(f =>
          f.id === fotoId
            ? { ...f, descricao: descricao.trim() || null }
            : f
        )
      );
    }
  }, [checklistId]);

  return {
    fotos,
    loading,
    error,
    loadFotos,
    uploadFoto: uploadFotoHandler,
    retryUpload,
    removeFoto,
    getPhotoUrl,
    updateFotoDescricao,
  };
}
