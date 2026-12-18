import React, { useRef, useState } from 'react';
import { CameraIcon, DeleteIcon, FileIcon } from './Icons';

export function SimpleFotoUploader({ fotos = [], onAddFoto, onRemoveFoto }) {
  const [previewFotos, setPreviewFotos] = useState(fotos || []);
  const inputCameraRef = useRef(null);
  const inputGaleriaRef = useRef(null);

  const handleCapture = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const novaFoto = {
          id: Date.now(),
          base64: event.target.result,
          descricao: ''
        };
        const novasFormas = [...previewFotos, novaFoto];
        setPreviewFotos(novasFormas);
        onAddFoto(novaFoto);
      };
      reader.readAsDataURL(file);
      if (inputCameraRef.current) inputCameraRef.current.value = '';
    }
  };

  const handleGaleria = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const novaFoto = {
          id: Date.now(),
          base64: event.target.result,
          descricao: ''
        };
        const novasFormas = [...previewFotos, novaFoto];
        setPreviewFotos(novasFormas);
        onAddFoto(novaFoto);
      };
      reader.readAsDataURL(file);
      if (inputGaleriaRef.current) inputGaleriaRef.current.value = '';
    }
  };

  const removerFoto = (id) => {
    const novasFormas = previewFotos.filter(f => f.id !== id);
    setPreviewFotos(novasFormas);
    onRemoveFoto(id);
  };

  return (
    <div style={{ padding: '12px 0' }}>
      {/* Botões de Upload */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          onClick={() => inputCameraRef.current?.click()}
          style={{
            flex: 1,
            padding: '10px 12px',
            background: '#fef3c7',
            color: '#d97706',
            border: '1px solid #fcd34d',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            transition: 'all 0.2s'
          }}
          onMouseEnter={e => {
            e.target.style.background = '#fde047';
            e.target.style.borderColor = '#fbbf24';
          }}
          onMouseLeave={e => {
            e.target.style.background = '#fef3c7';
            e.target.style.borderColor = '#fcd34d';
          }}
        >
          <CameraIcon size={16} />
          Câmera
        </button>
        <button
          type="button"
          onClick={() => inputGaleriaRef.current?.click()}
          style={{
            flex: 1,
            padding: '10px 12px',
            background: '#dbeafe',
            color: '#1e40af',
            border: '1px solid #93c5fd',
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            transition: 'all 0.2s'
          }}
          onMouseEnter={e => {
            e.target.style.background = '#bfdbfe';
            e.target.style.borderColor = '#60a5fa';
          }}
          onMouseLeave={e => {
            e.target.style.background = '#dbeafe';
            e.target.style.borderColor = '#93c5fd';
          }}
        >
          <FileIcon size={16} />
          Galeria
        </button>
      </div>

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

      {/* Grid de Fotos */}
      {previewFotos.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))',
          gap: 12,
          marginTop: 12
        }}>
          {previewFotos.map((foto) => (
            <div
              key={foto.id}
              style={{
                position: 'relative',
                borderRadius: 8,
                overflow: 'hidden',
                background: '#f3f4f6',
                aspectRatio: '1',
                border: '1px solid #e5e7eb'
              }}
            >
              <img
                src={foto.base64}
                alt="Foto"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  cursor: 'pointer'
                }}
                onClick={() => window.open(foto.base64, '_blank')}
              />
              <button
                type="button"
                onClick={() => removerFoto(foto.id)}
                style={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  width: 28,
                  height: 28,
                  background: '#dc2626',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 14,
                  transition: 'all 0.2s'
                }}
                onMouseEnter={e => e.target.style.background = '#b91c1c'}
                onMouseLeave={e => e.target.style.background = '#dc2626'}
              >
                <DeleteIcon size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {previewFotos.length > 0 && (
        <div style={{
          marginTop: 12,
          fontSize: 12,
          color: '#6b7280',
          fontWeight: 500
        }}>
          {previewFotos.length} foto{previewFotos.length !== 1 ? 's' : ''} adicionada{previewFotos.length !== 1 ? 's' : ''}
        </div>
      )}
    </div>
  );
}
