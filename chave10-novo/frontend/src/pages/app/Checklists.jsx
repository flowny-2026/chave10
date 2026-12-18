import { useState, useEffect } from 'react';
import { api } from '../../api';
import { SimpleFotoUploader } from '../../components/SimpleFotoUploader';
import { CarIcon, BikeIcon, TruckIcon, ToolIcon, SearchIcon, CleanIcon, ShieldIcon, DiagnosticIcon, GlossIcon, FileIcon, EditIcon, DeleteIcon, CameraIcon, NotesIcon, SaveIcon, MenuIcon, DragIcon, CheckIcon, SettingsIcon } from '../../components/Icons';

const SEGMENTOS = ['carro', 'moto', 'caminhao'];
const SEGMENTO_LABELS = { 
  carro: 'Carros', 
  moto: 'Motos', 
  caminhao: 'Caminhões' 
};
const SEGMENTO_ICONS = {
  carro: <CarIcon size={16} />,
  moto: <BikeIcon size={16} />,
  caminhao: <TruckIcon size={16} />
};

const CATEGORIAS = [
  { value: 'manutencao', label: 'Manutenção', icon: <ToolIcon size={16} /> },
  { value: 'inspecao', label: 'Inspeção', icon: <SearchIcon size={16} /> },
  { value: 'limpeza', label: 'Limpeza', icon: <CleanIcon size={16} /> },
  { value: 'seguranca', label: 'Segurança', icon: <ShieldIcon size={16} /> },
  { value: 'diagnostico', label: 'Diagnóstico', icon: <DiagnosticIcon size={16} /> },
  { value: 'estetica', label: 'Acabamento', icon: <GlossIcon size={16} /> },
  { value: 'outro', label: 'Outro', icon: <FileIcon size={16} /> }
];

function Toast({ msg, type }) {
  if (!msg) return null;
  return (
    <div className={`toast show ${type}`} style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 9999 }}>
      {msg}
    </div>
  );
}

export default function Checklists() {
  const [config, setConfig] = useState({ segmento: 'carro' });
  const [modelos, setModelos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null); // null | 'criar' | 'editar'
  const [editando, setEditando] = useState(null);
  const [toast, setToast] = useState({ msg: '', type: '' });
  
  // Form principal
  const [form, setForm] = useState({
    nome: '',
    categoria: 'manutencao',
    tipo: 'veiculo', // 'veiculo' | 'servico'
    status_inicial: 'ativo', // 'ativo' | 'inativo'
    descricao: '',
    itens: []
  });

  // Para drag and drop
  const [dragSource, setDragSource] = useState(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  // Carrega configurações da oficina ao montar
  useEffect(() => {
    api.app.config.get()
      .then(data => {
        setConfig({ segmento: data.segmento || 'carro' });
      })
      .catch(err => {
        console.error('Erro ao carregar config:', err);
        setConfig({ segmento: 'carro' });
      });
  }, []);

  // Carrega modelos quando o componente monta ou config muda
  useEffect(() => {
    if (config.segmento) {
      carregar();
    }
  }, [config.segmento]);



  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: '' }), 3000);
  };

  async function carregar() {
    setLoading(true);
    try {
      const data = await api.app.checklists.modelos(config.segmento);
      setModelos(data || []);
    } catch (err) {
      showToast(err?.error || 'Erro ao carregar', 'error');
    } finally {
      setLoading(false);
    }
  }

  function abrirCriar() {
    setForm({
      nome: '',
      categoria: 'manutencao',
      tipo: 'veiculo',
      status_inicial: 'ativo',
      descricao: '',
      itens: []
    });
    setEditando(null);
    setModal('form');
  }

  function abrirEditar(modelo) {
    setForm({
      nome: modelo.nome || '',
      categoria: modelo.categoria || 'manutencao',
      tipo: modelo.tipo || 'veiculo',
      status_inicial: modelo.status_inicial || 'ativo',
      descricao: modelo.descricao || '',
      itens: Array.isArray(modelo.itens) ? JSON.parse(JSON.stringify(modelo.itens)) : []
    });
    setEditando(modelo);
    setModal('form');
  }

  function fecharModal() {
    setModal(null);
    setForm({ nome: '', categoria: 'manutencao', tipo: 'veiculo', status_inicial: 'ativo', descricao: '', itens: [] });
    setEditando(null);
  }

  function adicionarItem() {
    setForm(f => ({
      ...f,
      itens: [...f.itens, { 
        id: Date.now(), 
        nome: '', 
        obrigatorio: true,
        ordem: (f.itens.length || 0) + 1,
        status: '',
        observacao: '',
        fotos: [],
        _expandido: false,
        _fotoExpandido: false
      }]
    }));
  }

  function removerItem(id) {
    setForm(f => ({
      ...f,
      itens: f.itens.filter(i => i.id !== id)
    }));
  }

  function atualizarItem(id, campo, valor) {
    setForm(f => ({
      ...f,
      itens: f.itens.map(i => i.id === id ? { ...i, [campo]: valor } : i)
    }));
  }

  function handleDragStart(id) {
    setDragSource(id);
  }

  function handleDragOver(e) {
    e.preventDefault();
  }

  function handleDrop(targetId) {
    if (!dragSource || dragSource === targetId) return;
    
    const sourceIdx = form.itens.findIndex(i => i.id === dragSource);
    const targetIdx = form.itens.findIndex(i => i.id === targetId);
    
    if (sourceIdx === -1 || targetIdx === -1) return;

    const novoItens = [...form.itens];
    [novoItens[sourceIdx], novoItens[targetIdx]] = [novoItens[targetIdx], novoItens[sourceIdx]];
    
    setForm(f => ({ ...f, itens: novoItens }));
    setDragSource(null);
  }

  async function salvar(e) {
    e.preventDefault();
    if (!form.nome.trim()) return showToast('Nome é obrigatório', 'error');
    if (!form.itens.length) return showToast('Adicione pelo menos um item', 'error');
    if (form.itens.some(i => !i.nome.trim())) return showToast('Todos os itens devem ter nome', 'error');

    try {
      const payload = {
        segmento: config.segmento,
        nome: form.nome,
        categoria: form.categoria,
        tipo: form.tipo,
        status_inicial: form.status_inicial,
        descricao: form.descricao,
        itens: form.itens
      };

      if (editando) {
        await api.app.checklists.update(editando.id, payload);
        showToast('Checklist atualizado!');
      } else {
        await api.app.checklists.create(payload);
        showToast('Checklist criado!');
      }
      fecharModal();
      carregar();
    } catch (err) {
      showToast(err?.error || 'Erro ao salvar', 'error');
    }
  }

  async function deletar(modelo) {
    if (!window.confirm(`Deletar "${modelo.nome}"?`)) return;
    try {
      await api.app.checklists.remove(modelo.id);
      showToast('Checklist deletado!');
      carregar();
    } catch (err) {
      showToast(err?.error || 'Erro ao deletar', 'error');
    }
  }

  return (
    <div className="page-container">
      <Toast msg={toast.msg} type={toast.type} />

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: 'var(--gray-900)' }}>
          <FileIcon size={28} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Checklists
        </h1>
        <button className="btn btn-primary" onClick={abrirCriar}>
          + Novo Checklist
        </button>
      </div>

      {/* Lista de Modelos */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#9ca3af' }}>Carregando...</div>
      ) : modelos.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#9ca3af' }}>
          Nenhum checklist disponível
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {modelos.map(modelo => (
            <div key={modelo.id} className="card" style={{ padding: '16px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4, color: '#1f2937' }}>
                    {modelo.nome}
                  </h3>
                  <div style={{ display: 'flex', gap: 12, marginBottom: 8, fontSize: 12, color: '#6b7280' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <FileIcon size={14} />
                      {modelo.categoria || 'Sem categoria'}
                    </span>
                    <span>•</span>
                    <span>{Array.isArray(modelo.itens) ? modelo.itens.length : 0} itens</span>
                  </div>
                  {modelo.descricao && (
                    <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 8 }}>{modelo.descricao}</p>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => abrirEditar(modelo)}
                    style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  >
                    <EditIcon size={14} />
                    Editar
                  </button>
                  <button
                    className="btn btn-outline btn-sm"
                    style={{ color: '#dc2626', borderColor: '#fecaca', display: 'flex', alignItems: 'center', gap: 6 }}
                    onClick={() => deletar(modelo)}
                  >
                    <DeleteIcon size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Criar/Editar - Design Reformulado */}
      {modal === 'form' && (
        <div className="modal-overlay open" onClick={fecharModal}>
          <div 
            className="modal" 
            style={{ 
              maxWidth: '960px', 
              width: '100%', 
              maxHeight: '92vh', 
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column'
            }} 
            onClick={e => e.stopPropagation()}
          >
            {/* Header com ícone e título */}
            <div className="modal-header" style={{ 
              padding: '20px 24px',
              borderBottom: '1px solid var(--gray-200)',
              display: 'flex', 
              alignItems: 'center',
              gap: 14,
              flexShrink: 0
            }}>
              <div style={{
                width: 48,
                height: 48,
                background: 'linear-gradient(135deg, #F97316 0%, #ea580c 100%)',
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 24,
                flexShrink: 0
              }}>
                <CheckIcon size={28} color="white" />
              </div>
              <div style={{ flex: 1 }}>
                <h2 style={{ 
                  fontSize: 20, 
                  fontWeight: 700, 
                  color: 'var(--gray-900)', 
                  margin: 0,
                  marginBottom: 2 
                }}>
                  {editando ? 'Editar Checklist' : 'Criar Checklist'}
                </h2>
                <p style={{
                  fontSize: 13,
                  color: 'var(--gray-500)',
                  margin: 0
                }}>
                  Organize suas verificações e agilize o atendimento
                </p>
              </div>
              <button className="modal-close" onClick={fecharModal} style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>✕</button>
            </div>

            {/* Body com 2 colunas */}
            <div style={{ 
              flex: 1,
              overflow: 'auto',
              padding: '24px',
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : '1fr 340px',
              gap: 24
            }}>
              
              {/* COLUNA ESQUERDA: Nome + Itens */}
              <div style={{ 
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
                minWidth: 0
              }}>
                {/* Nome do Checklist */}
                <div>
                  <label style={{ 
                    display: 'block',
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--gray-700)',
                    marginBottom: 8
                  }}>
                    Nome do Checklist *
                  </label>
                  <input
                    type="text"
                    value={form.nome}
                    onChange={e => setForm(f => ({ ...f, nome: e.target.value }))}
                    placeholder="Ex: Checklist de Revisão Preventiva"
                    maxLength={100}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      border: '1.5px solid var(--gray-200)',
                      borderRadius: 8,
                      fontSize: 14,
                      transition: 'all 0.2s'
                    }}
                    onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                    onBlur={e => e.target.style.borderColor = 'var(--gray-200)'}
                  />
                  <div style={{ 
                    fontSize: 11, 
                    color: 'var(--gray-400)', 
                    textAlign: 'right', 
                    marginTop: 4 
                  }}>
                    {form.nome.length}/100
                  </div>
                </div>

                {/* Seção Itens */}
                <div style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  minHeight: 0
                }}>
                  {/* Header Itens */}
                  <div style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    marginBottom: 12
                  }}>
                    <div style={{ 
                      fontSize: 14, 
                      fontWeight: 700, 
                      color: 'var(--gray-900)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8
                    }}>
                      <span style={{ fontSize: 18, color: '#6b7280' }}>
                        <MenuIcon size={18} />
                      </span> 
                      Itens do Checklist
                    </div>
                    <button 
                      type="button" 
                      onClick={adicionarItem}
                      style={{
                        padding: '7px 14px',
                        background: 'var(--accent-light)',
                        color: 'var(--accent)',
                        border: '1px solid rgba(249, 115, 22, 0.2)',
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        transition: 'all 0.2s'
                      }}
                      onMouseEnter={e => {
                        e.target.style.background = 'var(--accent)';
                        e.target.style.color = '#fff';
                      }}
                      onMouseLeave={e => {
                        e.target.style.background = 'var(--accent-light)';
                        e.target.style.color = 'var(--accent)';
                      }}
                    >
                      + Adicionar Item
                    </button>
                  </div>

                  {/* Lista de Itens */}
                  <div style={{
                    flex: 1,
                    background: 'var(--gray-50)',
                    borderRadius: 10,
                    border: '1px solid var(--gray-200)',
                    overflow: 'auto',
                    minHeight: 200
                  }}>
                    {form.itens.length === 0 ? (
                      <div style={{ 
                        padding: '40px 20px', 
                        textAlign: 'center',
                        color: 'var(--gray-400)'
                      }}>
                        <div style={{ fontSize: 32, marginBottom: 8 }}>+</div>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>
                          Nenhum item adicionado
                        </div>
                        <div style={{ fontSize: 12, marginTop: 4 }}>
                          Clique em "Adicionar Item" para começar
                        </div>
                      </div>
                    ) : (
                      <div>
                        {form.itens.map((item, idx) => (
                          <div key={item.id}>
                            {/* LINHA 1: Drag + Checkbox + Nome */}
                            <div
                              draggable
                              onDragStart={() => handleDragStart(item.id)}
                              onDragOver={handleDragOver}
                              onDrop={() => handleDrop(item.id)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                padding: '12px 16px',
                                borderBottom: item._expandido ? 'none' : (idx < form.itens.length - 1 ? '1px solid var(--gray-200)' : 'none'),
                                background: dragSource === item.id ? '#ecfdf5' : '#fff',
                                cursor: 'grab',
                                transition: 'all 0.2s'
                              }}
                              onMouseEnter={e => {
                                if (dragSource !== item.id) {
                                  e.currentTarget.style.background = '#fafafa';
                                }
                              }}
                              onMouseLeave={e => {
                                if (dragSource !== item.id) {
                                  e.currentTarget.style.background = '#fff';
                                }
                              }}
                            >
                              {/* Drag Handle */}
                              <span style={{ 
                                color: 'var(--gray-300)', 
                                fontSize: 16, 
                                cursor: 'grab',
                                flexShrink: 0,
                                userSelect: 'none',
                                display: 'flex',
                                alignItems: 'center'
                              }}>
                                <DragIcon size={16} color="#9ca3af" />
                              </span>

                              {/* Checkbox visual */}
                              <div style={{
                                width: 18,
                                height: 18,
                                border: '2px solid var(--gray-300)',
                                borderRadius: 4,
                                flexShrink: 0
                              }} />

                              {/* Nome Item - GRANDE */}
                              <input
                                type="text"
                                value={item.nome}
                                onChange={e => atualizarItem(item.id, 'nome', e.target.value)}
                                placeholder="Nome do item"
                                style={{
                                  flex: 1,
                                  padding: '8px 12px',
                                  border: '1px solid var(--gray-200)',
                                  borderRadius: 6,
                                  fontSize: 14,
                                  fontWeight: 500,
                                  minWidth: 150
                                }}
                              />
                            </div>

                            {/* LINHA 2: Status + Obrig + Botões */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '0 16px 10px 44px',
                              borderBottom: item._expandido ? 'none' : (idx < form.itens.length - 1 ? '1px solid var(--gray-200)' : 'none')
                            }}>
                              {/* Dropdown Status */}
                              <select
                                value={item.status || ''}
                                onChange={e => atualizarItem(item.id, 'status', e.target.value)}
                                style={{
                                  padding: '6px 10px',
                                  border: '1px solid var(--gray-200)',
                                  borderRadius: 4,
                                  fontSize: 12,
                                  fontWeight: 500,
                                  cursor: 'pointer',
                                  background: '#fff',
                                  color: '#1f2937',
                                  minWidth: 100
                                }}
                                title="Status esperado do item"
                              >
                                <option value="">-</option>
                                <option value="OK">✅ OK</option>
                                <option value="DEFEITO">❌ Defeito</option>
                                <option value="MAL_ESTADO">⚠️ Mal Estado</option>
                              </select>

                              {/* Badge Obrigatório/Opcional */}
                              <button
                                type="button"
                                onClick={() => atualizarItem(item.id, 'obrigatorio', !item.obrigatorio)}
                                style={{
                                  padding: '6px 12px',
                                  border: 'none',
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  background: item.obrigatorio ? '#dbeafe' : 'var(--gray-100)',
                                  color: item.obrigatorio ? '#1e40af' : 'var(--gray-600)',
                                  transition: 'all 0.2s',
                                  minWidth: 85
                                }}
                              >
                                {item.obrigatorio ? 'Obrigatório' : 'Opcional'}
                              </button>

                              <div style={{ flex: 1 }} />

                              {/* Botões Ação */}
                              <button
                                type="button"
                                onClick={() => atualizarItem(item.id, '_fotoExpandido', !item._fotoExpandido)}
                                style={{
                                  width: 32,
                                  height: 32,
                                  border: 'none',
                                  background: '#fef3c7',
                                  color: '#d97706',
                                  borderRadius: 5,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'all 0.2s',
                                  position: 'relative'
                                }}
                                onMouseEnter={e => e.target.style.background = '#fde047'}
                                onMouseLeave={e => e.target.style.background = '#fef3c7'}
                                title="Anexar fotos"
                              >
                                <CameraIcon size={18} />
                                {item.fotos && item.fotos.length > 0 && (
                                  <span style={{
                                    position: 'absolute',
                                    top: -5,
                                    right: -5,
                                    background: '#dc2626',
                                    color: '#fff',
                                    borderRadius: '50%',
                                    width: 18,
                                    height: 18,
                                    fontSize: 10,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontWeight: 700
                                  }}>
                                    {item.fotos.length}
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => atualizarItem(item.id, '_expandido', !item._expandido)}
                                style={{
                                  width: 32,
                                  height: 32,
                                  border: 'none',
                                  background: '#eff6ff',
                                  color: '#1e40af',
                                  borderRadius: 5,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'all 0.2s'
                                }}
                                onMouseEnter={e => e.target.style.background = '#dbeafe'}
                                onMouseLeave={e => e.target.style.background = '#eff6ff'}
                                title="Adicionar observação"
                              >
                                <NotesIcon size={18} />
                              </button>
                              <button
                                type="button"
                                onClick={() => removerItem(item.id)}
                                style={{
                                  width: 32,
                                  height: 32,
                                  border: 'none',
                                  background: '#fee2e2',
                                  color: '#dc2626',
                                  borderRadius: 5,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  transition: 'all 0.2s'
                                }}
                                onMouseEnter={e => e.target.style.background = '#fecaca'}
                                onMouseLeave={e => e.target.style.background = '#fee2e2'}
                              >
                                <DeleteIcon size={18} />
                              </button>
                            </div>

                            {/* Expandido: Observação */}
                            {item._expandido && (
                              <div style={{
                                padding: '12px 16px',
                                background: '#f9fafb',
                                borderBottom: item._fotoExpandido || idx < form.itens.length - 1 ? '1px solid var(--gray-200)' : 'none'
                              }}>
                                <label style={{ fontSize: 12, color: '#6b7280', display: 'block', marginBottom: 6, fontWeight: 500 }}>
                                  Observação:
                                </label>
                                <textarea
                                  value={item.observacao || ''}
                                  onChange={e => atualizarItem(item.id, 'observacao', e.target.value)}
                                  placeholder="Adicione uma observação para este item..."
                                  style={{
                                    width: '100%',
                                    minHeight: 60,
                                    padding: '8px 10px',
                                    border: '1px solid var(--gray-200)',
                                    borderRadius: 6,
                                    fontSize: 12,
                                    fontFamily: 'inherit',
                                    resize: 'vertical'
                                  }}
                                />
                              </div>
                            )}

                            {/* Expandido: Fotos */}
                            {item._fotoExpandido && (
                              <div style={{
                                padding: '12px 16px',
                                background: '#fffbeb',
                                borderBottom: idx < form.itens.length - 1 ? '1px solid var(--gray-200)' : 'none'
                              }}>
                                <label style={{ fontSize: 12, color: '#92400e', display: 'block', marginBottom: 8, fontWeight: 500 }}>
                                  <CameraIcon size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                                  Fotos do Item:
                                </label>
                                <SimpleFotoUploader
                                  fotos={item.fotos || []}
                                  onAddFoto={(foto) => {
                                    const novasFotos = [...(item.fotos || []), foto];
                                    atualizarItem(item.id, 'fotos', novasFotos);
                                  }}
                                  onRemoveFoto={(fotoId) => {
                                    const novasFotos = (item.fotos || []).filter(f => f.id !== fotoId);
                                    atualizarItem(item.id, 'fotos', novasFotos);
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>


                </div>
              </div>

              {/* COLUNA DIREITA: Configurações */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 20
              }}>
                {/* Header Configurações */}
                <div style={{ 
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  paddingBottom: 12,
                  borderBottom: '2px solid var(--gray-100)'
                }}>
                  <span style={{ fontSize: 18 }}>
                    <SettingsIcon size={20} />
                  </span>
                  <h3 style={{
                    fontSize: 14,
                    fontWeight: 700,
                    color: 'var(--gray-900)',
                    margin: 0
                  }}>
                    Configurações
                  </h3>
                </div>

                {/* Segmento - Leitura apenas */}
                <div>
                  <label style={{ 
                    display: 'block',
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--gray-700)',
                    marginBottom: 8
                  }}>
                    Segmento *
                  </label>
                  <div style={{
                    padding: '10px 14px',
                    border: '1.5px solid var(--gray-300)',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 500,
                    background: '#f3f4f6',
                    color: '#6b7280',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8
                  }}>
                    <span style={{ fontSize: 16, color: '#6b7280' }}>
                      {SEGMENTO_ICONS[config.segmento] || SEGMENTO_ICONS['carro']}
                    </span>
                    {SEGMENTO_LABELS[config.segmento] || 'Carros'}
                  </div>
                  <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 6 }}>
                    Definido em Configurações
                  </p>
                </div>

                {/* Categoria */}
                <div>
                  <label style={{ 
                    display: 'block',
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--gray-700)',
                    marginBottom: 8
                  }}>
                    Categoria
                  </label>
                  <div style={{ position: 'relative' }}>
                    <select
                      value={form.categoria}
                      onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))}
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        paddingLeft: '40px',
                        border: '1.5px solid var(--gray-200)',
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 500,
                        cursor: 'pointer',
                        appearance: 'none',
                        background: '#fff url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'12\' viewBox=\'0 0 12 12\'%3E%3Cpath fill=\'%239ca3af\' d=\'M10.293 3.293L6 7.586 1.707 3.293A1 1 0 00.293 4.707l5 5a1 1 0 001.414 0l5-5a1 1 0 10-1.414-1.414z\'/%3E%3C/svg%3E") no-repeat right 14px center'
                      }}
                    >
                      {CATEGORIAS.map(cat => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                    <span style={{
                      position: 'absolute',
                      left: 14,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: 16,
                      pointerEvents: 'none'
                    }}>
                      {CATEGORIAS.find(c => c.value === form.categoria)?.icon || <FileIcon size={14} />}
                    </span>
                  </div>
                </div>

                {/* Status Inicial */}
                <div>
                  <label style={{ 
                    display: 'block',
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--gray-700)',
                    marginBottom: 8
                  }}>
                    Status Inicial
                  </label>
                  <select
                    value={form.status_inicial}
                    onChange={e => setForm(f => ({ ...f, status_inicial: e.target.value }))}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      border: '1.5px solid var(--gray-200)',
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: 500,
                      cursor: 'pointer',
                      appearance: 'none',
                      background: '#fff url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'12\' viewBox=\'0 0 12 12\'%3E%3Cpath fill=\'%239ca3af\' d=\'M10.293 3.293L6 7.586 1.707 3.293A1 1 0 00.293 4.707l5 5a1 1 0 001.414 0l5-5a1 1 0 10-1.414-1.414z\'/%3E%3C/svg%3E") no-repeat right 14px center'
                    }}
                  >
                    <option value="ativo">🟢 Ativo</option>
                    <option value="inativo">⚪ Inativo</option>
                  </select>
                </div>

                {/* Descrição */}
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <label style={{ 
                    display: 'block',
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--gray-700)',
                    marginBottom: 8
                  }}>
                    Descrição (opcional)
                  </label>
                  <textarea
                    value={form.descricao}
                    onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
                    placeholder="Adicione uma descrição para este checklist..."
                    maxLength={500}
                    style={{
                      flex: 1,
                      minHeight: 100,
                      padding: '10px 14px',
                      border: '1.5px solid var(--gray-200)',
                      borderRadius: 8,
                      fontSize: 13,
                      fontFamily: 'inherit',
                      resize: 'vertical',
                      lineHeight: 1.5
                    }}
                  />
                  <div style={{ 
                    fontSize: 11, 
                    color: 'var(--gray-400)', 
                    textAlign: 'right', 
                    marginTop: 6 
                  }}>
                    {form.descricao.length}/500
                  </div>
                </div>
              </div>
            </div>

            {/* Footer com botões */}
            <div style={{ 
              padding: '16px 24px',
              borderTop: '1px solid var(--gray-200)',
              display: 'flex',
              gap: 10,
              justifyContent: 'flex-end',
              flexShrink: 0,
              background: 'var(--gray-50)'
            }}>
              <button 
                type="button" 
                className="btn btn-outline" 
                onClick={fecharModal}
                style={{
                  padding: '10px 20px',
                  fontSize: 13,
                  fontWeight: 600
                }}
              >
                Cancelar
              </button>
              <button 
                type="button" 
                className="btn btn-primary" 
                onClick={salvar}
                style={{
                  padding: '10px 24px',
                  fontSize: 13,
                  fontWeight: 600,
                  background: 'var(--accent)',
                  borderColor: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <SaveIcon size={16} color="white" />
                Salvar Checklist
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
