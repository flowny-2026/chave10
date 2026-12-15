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
    updateFotoDescricao,
  } = useFotoUpload(checklistId, itemKey);

  const [expandedFoto, setExpandedFoto] = useState(null);
  const [descricaoEditando, setDescricaoEditando] = useState(null); // ID da foto em edição
  const [descricaoTemporaria, setDescricaoTemporaria] = useState('');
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

  const abrirEdicaoDescricao = (foto) => {
    setDescricaoEditando(foto.id);
    setDescricaoTemporaria(foto.descricao || '');
  };

  const salvarDescricao = async (fotoId) => {
    if (updateFotoDescricao) {
      await updateFotoDescricao(fotoId, descricaoTemporaria);
    }
    setDescricaoEditando(null);
    setDescricaoTemporaria('');
  };

  const cancelarEdicao = () => {
    setDescricaoEditando(null);
    setDescricaoTemporaria('');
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
            <div key={foto.id} style={{ marginBottom: 16 }}>
              <div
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

              {/* Campo de descrição */}
              <div style={{ marginTop: 8, paddingRight: 4 }}>
                {descricaoEditando === foto.id ? (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                    <textarea
                      value={descricaoTemporaria}
                      onChange={(e) => setDescricaoTemporaria(e.target.value)}
                      placeholder="Descrever a foto..."
                      autoFocus
                      style={{
                        flex: 1,
                        minHeight: 60,
                        padding: '8px 10px',
                        border: '1px solid #f97316',
                        borderRadius: 4,
                        fontSize: 12,
                        fontFamily: 'inherit',
                        resize: 'vertical',
                      }}
                    />
                    <div style={{ display: 'flex', gap: 4, flexDirection: 'column' }}>
                      <button
                        type="button"
                        onClick={() => salvarDescricao(foto.id)}
                        style={{
                          padding: '6px 10px',
                          background: '#16a34a',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 4,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        ✓
                      </button>
                      <button
                        type="button"
                        onClick={cancelarEdicao}
                        style={{
                          padding: '6px 10px',
                          background: '#ef4444',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 4,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => abrirEdicaoDescricao(foto)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      background: '#f9fafb',
                      border: '1px solid #e5e7eb',
                      borderRadius: 4,
                      fontSize: 12,
                      cursor: 'pointer',
                      textAlign: 'left',
                      minHeight: 32,
                      transition: 'all 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      e.target.style.background = '#f3f4f6';
                      e.target.style.borderColor = '#d1d5db';
                    }}
                    onMouseLeave={(e) => {
                      e.target.style.background = '#f9fafb';
                      e.target.style.borderColor = '#e5e7eb';
                    }}
                  >
                    {foto.descricao ? (
                      <>
                        <span style={{ color: '#1f2937', fontSize: 12 }}>✏️ </span>
                        <span style={{ color: '#4b5563' }}>{foto.descricao}</span>
                      </>
                    ) : (
                      <span style={{ color: '#9ca3af' }}>📝 Adicionar descrição...</span>
                    )}
                  </button>
                )}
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
