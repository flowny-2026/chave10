/**
 * ChecklistFotoUploader.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Componente para upload de fotos por item do checklist.
 *
 * Funcionalidades:
 * - Botão "Tirar foto" (capture="environment")
 * - Botão "Galeria" (file input)
 * - Miniaturas com lazy load
 * - Toque para ampliar
 * - Remover foto
 * - Retry se envio falhar
 * - Loading indicator
 *
 * Mobile first (375px): botões com 48px min touch area
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useEffect, useRef, useState } from 'react';
import { useFotoUpload } from '../hooks/useFotoUpload.js';
import '../styles/ChecklistFotoUploader.css';

export function ChecklistFotoUploader({ checklistId, itemKey, itemId }) {
  const {
    fotos,
    loading,
    error,
    loadFotos,
    uploadFoto,
    retryUpload,
    removeFoto,
    getPhotoUrl,
  } = useFotoUpload(checklistId, itemKey);

  const [expandedFoto, setExpandedFoto] = useState(null);
  const inputCameraRef = useRef(null);
  const inputGaleriaRef = useRef(null);

  // Carrega fotos ao montar
  useEffect(() => {
    if (checklistId && itemKey) {
      loadFotos();
    }
  }, [checklistId, itemKey, loadFotos]);

  const handleCapture = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadFoto(file);
      if (inputCameraRef.current) {
        inputCameraRef.current.value = '';
      }
    }
  };

  const handleGaleria = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadFoto(file);
      if (inputGaleriaRef.current) {
        inputGaleriaRef.current.value = '';
      }
    }
  };

  const handleRemover = async (fotoId, e) => {
    e.stopPropagation();
    if (confirm('Remover esta foto?')) {
      await removeFoto(fotoId);
    }
  };

  const handleRetry = async (foto, e) => {
    e.stopPropagation();
    await retryUpload(foto);
  };

  return (
    <div className="checklist-foto-uploader">
      {/* Erro global */}
      {error && (
        <div className="checklist-foto-error">
          <span>{error}</span>
        </div>
      )}

      {/* Botões de upload */}
      <div className="checklist-foto-buttons">
        <button
          type="button"
          className="checklist-foto-btn checklist-foto-btn-camera"
          onClick={() => inputCameraRef.current?.click()}
          disabled={loading}
        >
          📷 Tirar Foto
        </button>
        <button
          type="button"
          className="checklist-foto-btn checklist-foto-btn-galeria"
          onClick={() => inputGaleriaRef.current?.click()}
          disabled={loading}
        >
          🖼️ Galeria
        </button>

        <input
          ref={inputCameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleCapture}
          style={{ display: 'none' }}
        />
        <input
          ref={inputGaleriaRef}
          type="file"
          accept="image/*"
          onChange={handleGaleria}
          style={{ display: 'none' }}
        />
      </div>

      {/* Contador de fotos */}
      {fotos.length > 0 && (
        <div className="checklist-foto-contador">
          {fotos.length} foto{fotos.length !== 1 ? 's' : ''} (máx 3)
        </div>
      )}

      {/* Grid de miniaturas */}
      {fotos.length > 0 && (
        <div className="checklist-foto-grid">
          {fotos.map((foto) => (
            <div
              key={foto.id}
              className="checklist-foto-item"
              onClick={() => setExpandedFoto(foto)}
            >
              {/* Miniatura */}
              <div className="checklist-foto-thumbnail">
                {foto.localUrl ? (
                  <img src={foto.localUrl} alt="Preview" loading="lazy" />
                ) : foto.signed_url ? (
                  <img src={foto.signed_url} alt="Foto" loading="lazy" />
                ) : (
                  <div className="checklist-foto-placeholder">?</div>
                )}

                {/* Loading ou erro */}
                {foto.uploading && (
                  <div className="checklist-foto-loading">
                    <div className="spinner"></div>
                  </div>
                )}
                {foto.uploadError && (
                  <div className="checklist-foto-error-badge">❌</div>
                )}
              </div>

              {/* Botões de ação */}
              <div className="checklist-foto-actions">
                {foto.uploadError && (
                  <button
                    type="button"
                    className="checklist-foto-action-btn checklist-foto-retry"
                    onClick={(e) => handleRetry(foto, e)}
                    title="Tentar novamente"
                  >
                    🔄
                  </button>
                )}
                <button
                  type="button"
                  className="checklist-foto-action-btn checklist-foto-remove"
                  onClick={(e) => handleRemover(foto.id, e)}
                  title="Remover"
                >
                  🗑️
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal de ampliação */}
      {expandedFoto && (
        <div className="checklist-foto-modal" onClick={() => setExpandedFoto(null)}>
          <div className="checklist-foto-modal-content" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="checklist-foto-modal-close"
              onClick={() => setExpandedFoto(null)}
            >
              ✕
            </button>
            <img
              src={getPhotoUrl(expandedFoto)}
              alt="Ampliado"
              className="checklist-foto-modal-img"
            />
          </div>
        </div>
      )}
    </div>
  );
}
