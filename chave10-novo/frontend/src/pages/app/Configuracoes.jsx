import { useState, useEffect } from 'react';
import { maskDocumento, maskPhone } from '../../utils/validation';
import ImportarClientes from '../../components/ImportarClientes';
import ExportarDados from '../../components/ExportarDados';
import CepInput from '../../components/CepInput';
import { useOnboarding } from '../../hooks/useOnboarding';
import { api } from '../../api';
import { SEGMENTOS } from '../../config/segmentos';

const EMPTY = { nome: '', responsavel: '', documento: '', email: '', endereco: '', telefone: '', whatsapp: '', logo: null, segmento: 'carro', repassar_taxa_cliente: false, recebimento_cartao: 'proximo_dia' };

function F({ label, type = 'text', placeholder, value, onChange, half }) {
  return (
    <div className={`form-group${half ? '' : ' full'}`}>
      <label>{label}</label>
      <input type={type} value={value || ''} onChange={onChange} placeholder={placeholder} />
    </div>
  );
}

function Toast({ msg, type }) {
  if (!msg) return null;
  return (
    <div className={`toast show ${type}`} style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 300 }}>
      {msg}
    </div>
  );
}

export default function AppConfiguracoes() {
  const [of, setOf]         = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [toast, setToast]     = useState({ msg: '', type: '' });
  const { resetOnboarding }   = useOnboarding();

  // Modal de limpar dados
  const [modalLimpar, setModalLimpar]   = useState(false);
  const [senhaLimpar, setSenhaLimpar]   = useState('');
  const [limpandoDados, setLimpandoDados] = useState(false);
  const [etapaLimpar, setEtapaLimpar]   = useState(1); // 1=aviso, 2=confirma senha

  // Modal de Info de Debug
  const [modalDebug, setModalDebug] = useState(false);

  // Trocar senha (movido de "Meu Perfil")
  const [senhaForm, setSenhaForm] = useState({ senha_atual: '', nova_senha: '', confirmar: '' });
  const [mostrarSenhas, setMostrarSenhas] = useState(false);
  const [salvandoSenha, setSalvandoSenha] = useState(false);

  async function trocarSenha(e) {
    e.preventDefault();
    if (!senhaForm.senha_atual) { showToast('Informe a senha atual', 'error'); return; }
    if (!senhaForm.nova_senha || senhaForm.nova_senha.length < 6) { showToast('Nova senha deve ter no mínimo 6 caracteres', 'error'); return; }
    if (senhaForm.nova_senha !== senhaForm.confirmar) { showToast('As senhas não coincidem', 'error'); return; }
    setSalvandoSenha(true);
    try {
      await api.patch('/app/meu-perfil/senha', {
        senha_atual: senhaForm.senha_atual,
        nova_senha: senhaForm.nova_senha,
      });
      showToast('Senha alterada com sucesso!');
      setSenhaForm({ senha_atual: '', nova_senha: '', confirmar: '' });
    } catch (err) {
      showToast(err?.error || 'Erro ao alterar senha', 'error');
    } finally {
      setSalvandoSenha(false);
    }
  }

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: '' }), 3000);
  }

  async function executarLimpeza() {
    if (!senhaLimpar) return;
    setLimpandoDados(true);
    try {
      await api.post('/app/limpar-dados', { senha_confirmacao: senhaLimpar });
      setModalLimpar(false);
      setSenhaLimpar('');
      showToast('✅ Dados operacionais apagados com sucesso!');
    } catch (err) {
      showToast(err?.error || 'Erro ao limpar dados. Verifique sua senha.', 'error');
    } finally {
      setLimpandoDados(false);
    }
  }

  // Carrega dados do servidor ao montar
  useEffect(() => {
    api.app.config.get()
      .then(data => {
        const merged = { ...EMPTY, ...data };
        // Normaliza segmentos antigos para os novos (evita nenhum botão ativo)
        if (!SEGMENTOS[merged.segmento]) merged.segmento = 'carro';
        setOf(merged);
      })
      .catch(() => showToast('Erro ao carregar configurações', 'error'))
      .finally(() => setLoading(false));
  }, []);

  async function save(e) {
    e.preventDefault();
    if (!of.nome?.trim()) { showToast('Nome da oficina é obrigatório', 'error'); return; }
    setSaving(true);
    try {
      await api.app.config.save(of);
      showToast('✓ Configurações salvas com sucesso!');
      // Atualiza localStorage para uso offline (ex: PDFs) e para o nome no dashboard
      localStorage.setItem('c10_oficina', JSON.stringify(of));
      // Atualiza o nome do usuário no cache local para refletir na saudação imediatamente
      if (of.responsavel?.trim()) {
        try {
          const u = JSON.parse(localStorage.getItem('c10_user') || '{}');
          u.nome = of.responsavel.trim();
          // Sincroniza o segmento para que useSegmento reflita imediatamente
          if (of.segmento) u.segmento = of.segmento;
          localStorage.setItem('c10_user', JSON.stringify(u));
        } catch {}
      }
    } catch (err) {
      showToast(err?.error || 'Erro ao salvar configurações', 'error');
    } finally {
      setSaving(false);
    }
  }

  function uploadLogo(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showToast('Imagem muito grande. Use até 2MB.', 'error'); return; }
    const reader = new FileReader();
    reader.onload = ev => setOf(o => ({ ...o, logo: ev.target.result }));
    reader.readAsDataURL(file);
  }

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '40vh' }}>
      <div className="spinner" />
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Configurações da Oficina</div>
          <div className="page-subtitle">Dados que aparecem nos orçamentos e mensagens</div>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 720 }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 24, paddingBottom: 20, borderBottom: '1px solid var(--gray-100)' }}>
          <div style={{ width: 160, height: 80, border: '2px dashed var(--gray-200)', borderRadius: 'var(--r)', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--gray-50)', overflow: 'hidden', flexShrink: 0 }}>
            {of.logo
              ? <img src={of.logo} alt="Logo" style={{ maxHeight: 76, maxWidth: 156, objectFit: 'contain' }} />
              : <div style={{ textAlign: 'center', color: 'var(--gray-400)', fontSize: 12 }}><div style={{ fontSize: 28, marginBottom: 4 }}>🖼️</div>Sem logo</div>}
          </div>
          <div>
            <label className="btn btn-outline" style={{ cursor: 'pointer', marginBottom: 8, display: 'inline-flex' }}>
              📷 Carregar logo
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={uploadLogo} />
            </label>
            {of.logo && (
              <button className="btn btn-outline btn-sm" style={{ color: 'var(--danger)', marginLeft: 8 }}
                onClick={() => setOf(o => ({ ...o, logo: null }))}>
                🗑️ Remover
              </button>
            )}
            <p style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 6 }}>PNG, JPG ou SVG. Aparece no PDF do orçamento.</p>
          </div>
        </div>

        <form onSubmit={save}>
          <div className="form-grid">
            <div className="form-group full">
              <label>Nome da oficina *</label>
              <input value={of.nome || ''} onChange={e => setOf(o => ({ ...o, nome: e.target.value }))} placeholder="Ex: Oficina do João" required />
            </div>

            <div className="form-group full">
              <label>Nome do responsável</label>
              <input
                value={of.responsavel || ''}
                onChange={e => setOf(o => ({ ...o, responsavel: e.target.value }))}
                placeholder="Nome e sobrenome de quem gerencia"
              />
              <small style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 4 }}>
                Este nome aparece na saudação do dashboard ("Bom dia, João 👋")
              </small>
            </div>

            <div className="form-group">
              <label>CPF / CNPJ</label>
              <input value={of.documento || ''} onChange={e => setOf(o => ({ ...o, documento: maskDocumento(e.target.value) }))} placeholder="00.000.000/0001-00" />
            </div>

            <div className="form-group">
              <label>Email</label>
              <input type="email" value={of.email || ''} onChange={e => setOf(o => ({ ...o, email: e.target.value }))} placeholder="contato@oficina.com" />
            </div>

            <CepInput
              value={of.endereco || ''}
              onChange={v => setOf(o => ({ ...o, endereco: v }))}
            />

            <div className="form-group">
              <label>Telefone fixo</label>
              <input value={of.telefone || ''} onChange={e => setOf(o => ({ ...o, telefone: maskPhone(e.target.value) }))} placeholder="(11) 3333-4444" />
            </div>

            <div className="form-group">
              <label>WhatsApp</label>
              <input value={of.whatsapp || ''} onChange={e => setOf(o => ({ ...o, whatsapp: maskPhone(e.target.value) }))} placeholder="(11) 99999-0000" />
            </div>

            <div className="form-group full">
              <label>Segmento de atuação</label>
              <p style={{ fontSize: 12, color: 'var(--gray-400)', marginBottom: 10, lineHeight: 1.5 }}>
                Define a nomenclatura do sistema (Veículo/Equipamento, Placa/Nº de Série, KM/Horas de Operação, etc.).
              </p>

              {/* Grupo Automotivo */}
              <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gray-400)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 6 }}>
                  Automotivo
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {['carro', 'moto', 'caminhao', 'jetski', 'barco'].map(key => {
                    const seg = SEGMENTOS[key];
                    const ativo = (of.segmento || 'carro') === key;
                    return (
                      <button key={key} type="button"
                        onClick={() => setOf(o => ({ ...o, segmento: key }))}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 6,
                          padding: '8px 14px', borderRadius: 10, cursor: 'pointer',
                          fontSize: 13, fontWeight: 600,
                          border: ativo ? '2px solid #F97316' : '1.5px solid #e5e7eb',
                          background: ativo ? '#fff7ed' : '#fff',
                          color: ativo ? '#c2410c' : '#4b5563',
                          transition: 'all .15s',
                        }}>
                        {seg.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Grupo Industrial */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--gray-400)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 6 }}>
                  Industrial
                </div>
                {['industrial'].map(key => {
                  const seg = SEGMENTOS[key];
                  const ativo = (of.segmento || 'carro') === key;
                  return (
                    <button key={key} type="button"
                      onClick={() => setOf(o => ({ ...o, segmento: key }))}
                      style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3,
                        padding: '10px 16px', borderRadius: 10, cursor: 'pointer',
                        textAlign: 'left', width: '100%', maxWidth: 480,
                        border: ativo ? '2px solid #F97316' : '1.5px solid #e5e7eb',
                        background: ativo ? '#fff7ed' : '#fff',
                        color: ativo ? '#c2410c' : '#4b5563',
                        transition: 'all .15s',
                      }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>{seg.label}</span>
                      <span style={{ fontSize: 12, color: ativo ? '#c2410c' : '#9ca3af', fontWeight: 400 }}>
                        Manutenção de máquinas, compressores, geradores e equipamentos. Usa "Equipamento", "Nº de Série" e "Horas de Operação".
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="form-group full" style={{ borderTop: '1px solid var(--gray-100)', paddingTop: 20, marginTop: 8 }}>
            <label style={{ fontSize: 14, fontWeight: 700, color: 'var(--gray-800)', marginBottom: 12, display: 'block' }}>
              Configurações de pagamento
            </label>

            {/* Toggle: repassar taxa da maquininha */}
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 14, cursor: 'pointer',
              background: 'var(--gray-50)', border: '1px solid var(--gray-200)',
              borderRadius: 'var(--r-sm)', padding: '14px 16px', marginBottom: 12 }}>
              <div onClick={() => setOf(o => ({ ...o, repassar_taxa_cliente: !o.repassar_taxa_cliente }))}
                style={{
                  flexShrink: 0, width: 44, height: 24, borderRadius: 12, marginTop: 2,
                  background: of.repassar_taxa_cliente ? '#F97316' : '#d1d5db',
                  position: 'relative', transition: 'background .2s', cursor: 'pointer',
                }}>
                <div style={{
                  position: 'absolute', top: 3, left: of.repassar_taxa_cliente ? 23 : 3,
                  width: 18, height: 18, borderRadius: '50%', background: '#fff',
                  transition: 'left .2s', boxShadow: '0 1px 3px rgba(0,0,0,.2)',
                }} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937', marginBottom: 4 }}>
                  Repassar taxa da maquininha ao cliente
                </div>
                <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.55 }}>
                  {of.repassar_taxa_cliente
                    ? 'Ativado — o valor cobrado do cliente incluirá a taxa.'
                    : 'Desativado — a taxa é absorvida pela oficina.'}
                </div>
              </div>
            </label>

            {/* Recebimento de cartão */}
            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 'var(--r-sm)', padding: '14px 16px' }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937', marginBottom: 8 }}>
                Recebimento de cartão
              </div>
              <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 12, lineHeight: 1.5 }}>
                Define como os pagamentos por cartão aparecem na aba <strong>A Receber</strong> do Financeiro.
              </div>
              {[
                { value: 'mesmo_dia',       label: 'Mesmo dia (D+0)',       desc: 'Cartão é considerado recebido na data do pagamento.' },
                { value: 'proximo_dia',     label: 'Próximo dia útil (D+1)', desc: 'Cartão cai no dia seguinte. Padrão da maioria das maquininhas.' },
                { value: 'agenda_parcelas', label: 'Agenda de parcelas',    desc: 'Cada parcela do crédito entra no mês correspondente.' },
              ].map(opt => (
                <label key={opt.value} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 14, cursor: 'pointer', paddingTop: 2 }}>
                  <input
                    type="radio"
                    name="recebimento_cartao"
                    value={opt.value}
                    checked={(of.recebimento_cartao || 'proximo_dia') === opt.value}
                    onChange={() => setOf(o => ({ ...o, recebimento_cartao: opt.value }))}
                    style={{ accentColor: '#F97316', flexShrink: 0, margin: 0, marginTop: 1, width: 18, height: 18 }}
                  />
                  <div style={{ flex: 1, paddingTop: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#374151', lineHeight: 1.3 }}>{opt.label}</div>
                    <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 2, lineHeight: 1.4 }}>{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="form-actions" style={{ marginTop: 8 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? '⏳ Salvando...' : '💾 Salvar configurações'}
            </button>
          </div>
        </form>
      </div>

      {/* Trocar senha */}
      <div className="card" style={{ maxWidth: 720, marginTop: 24 }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: 'var(--gray-800)', marginBottom: 16 }}>🔐 Alterar senha</h3>
        <form onSubmit={trocarSenha} className="form-grid">
          <div className="form-group full">
            <label>Senha atual *</label>
            <div style={{ position: 'relative' }}>
              <input
                type={mostrarSenhas ? 'text' : 'password'}
                value={senhaForm.senha_atual}
                onChange={e => setSenhaForm(f => ({ ...f, senha_atual: e.target.value }))}
                placeholder="••••••"
                style={{ paddingRight: 44, width: '100%' }}
              />
              <button type="button" onClick={() => setMostrarSenhas(v => !v)}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: 'var(--gray-400)' }}>
                {mostrarSenhas ? '🙈' : '👁️'}
              </button>
            </div>
          </div>
          <div className="form-group">
            <label>Nova senha *</label>
            <input
              type={mostrarSenhas ? 'text' : 'password'}
              value={senhaForm.nova_senha}
              onChange={e => setSenhaForm(f => ({ ...f, nova_senha: e.target.value }))}
              placeholder="Mínimo 6 caracteres"
            />
          </div>
          <div className="form-group">
            <label>Confirmar nova senha *</label>
            <input
              type={mostrarSenhas ? 'text' : 'password'}
              value={senhaForm.confirmar}
              onChange={e => setSenhaForm(f => ({ ...f, confirmar: e.target.value }))}
              placeholder="Repita a nova senha"
            />
          </div>
          {senhaForm.nova_senha && senhaForm.confirmar && senhaForm.nova_senha !== senhaForm.confirmar && (
            <div className="form-group full" style={{ fontSize: 12, color: 'var(--danger)' }}>⚠️ As senhas não coincidem</div>
          )}
          <div className="form-actions full" style={{ marginTop: 4 }}>
            <button type="submit" className="btn btn-primary" disabled={salvandoSenha}>
              {salvandoSenha ? '⏳ Salvando...' : '🔐 Alterar senha'}
            </button>
          </div>
        </form>
      </div>

      <ImportarClientes onImportado={() => {}} />

      <ExportarDados />

      {/* Ajuda */}
      <div className="card" style={{ maxWidth: 720, marginTop: 24 }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: 'var(--gray-800)', marginBottom: 16 }}>🎓 Ajuda e Tutorial</h3>
        <p style={{ fontSize: 14, color: 'var(--gray-600)', marginBottom: 20, lineHeight: 1.6 }}>
          Quer rever como funciona o sistema? Refaça o tour guiado que mostra as principais funcionalidades.
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={() => { resetOnboarding(); window.location.href = '/app/dashboard'; }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 8 }}>
              <polygon points="5 3 19 12 5 21 5 3"/>
            </svg>
            Refazer Tour Guiado
          </button>
          <button className="btn btn-outline" onClick={() => setModalDebug(true)} style={{ color: 'var(--gray-500)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 8 }}>
              <circle cx="12" cy="12" r="1"/>
              <path d="M12 1v6m0 6v6M4.22 4.22l4.24 4.24m5.08 5.08l4.24 4.24M1 12h6m6 0h6M4.22 19.78l4.24-4.24m5.08-5.08l4.24-4.24"/>
            </svg>
            Info de Debug
          </button>
        </div>
      </div>

      <Toast msg={toast.msg} type={toast.type} />

      {/* ── Zona de perigo ── */}
      <div className="card" style={{ maxWidth: 720, marginTop: 24, border: '1.5px solid #fecaca' }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: '#dc2626', marginBottom: 8 }}>⚠️ Zona de perigo</h3>
        <p style={{ fontSize: 14, color: 'var(--gray-600)', marginBottom: 20, lineHeight: 1.6 }}>
          Apaga todos os dados operacionais da oficina: clientes, veículos, ordens de serviço, orçamentos,
          despesas, estoque, agenda e lembretes. <strong>Esta ação não pode ser desfeita.</strong><br />
          O cadastro da oficina, usuários e configurações são preservados.
        </p>
        <button
          className="btn"
          style={{ background: '#dc2626', color: '#fff', fontWeight: 700 }}
          onClick={() => { setEtapaLimpar(1); setSenhaLimpar(''); setModalLimpar(true); }}
        >
          🗑️ Limpar todos os dados operacionais
        </button>
      </div>

      {/* Modal de Info de Debug */}
      {modalDebug && (
        <div className="modal-overlay open" style={{ zIndex: 500 }}>
          <div className="modal" style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <h2>🔧 Informações de Debug</h2>
              <button className="modal-close" onClick={() => setModalDebug(false)}>✕</button>
            </div>
            <div className="modal-body" style={{ fontFamily: 'monospace', fontSize: 12 }}>
              <div style={{ background: 'var(--gray-50)', border: '1px solid var(--gray-200)', borderRadius: 6, padding: 12, lineHeight: 1.8, color: 'var(--gray-700)', maxHeight: 400, overflowY: 'auto' }}>
                <div style={{ marginBottom: 12 }}>
                  <strong style={{ color: 'var(--gray-800)' }}>Versão:</strong> v{__APP_VERSION__}
                </div>
                <div style={{ marginBottom: 12 }}>
                  <strong style={{ color: 'var(--gray-800)' }}>Commit:</strong> {__COMMIT_SHA__.substring(0, 7)}
                </div>
                <div style={{ marginBottom: 12 }}>
                  <strong style={{ color: 'var(--gray-800)' }}>Build Time:</strong> {new Date(__BUILD_TIME__).toLocaleString('pt-BR')}
                </div>
                <div style={{ marginBottom: 12 }}>
                  <strong style={{ color: 'var(--gray-800)' }}>User Agent:</strong> {navigator.userAgent.substring(0, 60)}...
                </div>
                <div style={{ marginBottom: 12 }}>
                  <strong style={{ color: 'var(--gray-800)' }}>Service Worker:</strong> {navigator.serviceWorker ? 'Suportado' : 'Não suportado'}
                </div>
                {navigator.serviceWorker && (
                  <div style={{ marginBottom: 12 }}>
                    <strong style={{ color: 'var(--gray-800)' }}>SW Status:</strong>
                    <div style={{ marginTop: 4, fontSize: 11, color: 'var(--gray-600)' }}>
                      {typeof navigator.serviceWorker !== 'undefined' ? (
                        navigator.serviceWorker.controller
                          ? '✅ Ativo (v12 cache v64)'
                          : '⏳ Carregando...'
                      ) : (
                        '❌ Não disponível'
                      )}
                    </div>
                  </div>
                )}
                <div style={{ marginBottom: 12 }}>
                  <strong style={{ color: 'var(--gray-800)' }}>Protocolo:</strong> {window.location.protocol}
                </div>
                <div>
                  <strong style={{ color: 'var(--gray-800)' }}>URL:</strong> {window.location.href}
                </div>
              </div>
              <p style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 12, fontStyle: 'italic' }}>
                Estas informações são úteis para suporte técnico ou relatório de bugs.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => setModalDebug(false)}>Fechar</button>
              <button 
                className="btn btn-primary"
                onClick={() => {
                  const info = `v${__APP_VERSION__} · ${__COMMIT_SHA__.substring(0, 7)} · ${new Date(__BUILD_TIME__).toLocaleString('pt-BR')}`;
                  navigator.clipboard.writeText(info);
                  showToast('Copiado para clipboard!');
                }}
              >
                📋 Copiar Info
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmação — 2 etapas */}
      {modalLimpar && (
        <div className="modal-overlay open" style={{ zIndex: 500 }}>
          <div className="modal" style={{ maxWidth: 460 }}>
            <div className="modal-header" style={{ borderBottom: '2px solid #fecaca' }}>
              <h2 style={{ color: '#dc2626' }}>⚠️ Limpar dados operacionais</h2>
              <button className="modal-close" onClick={() => setModalLimpar(false)}>✕</button>
            </div>
            <div className="modal-body">

              {etapaLimpar === 1 && (
                <>
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '14px 16px', marginBottom: 20 }}>
                    <p style={{ fontSize: 14, color: '#7f1d1d', fontWeight: 600, marginBottom: 8 }}>O que será apagado:</p>
                    <ul style={{ fontSize: 13, color: '#991b1b', lineHeight: 2, paddingLeft: 18 }}>
                      <li>Todos os clientes e veículos</li>
                      <li>Todas as ordens de serviço e histórico</li>
                      <li>Todos os orçamentos</li>
                      <li>Todas as despesas lançadas</li>
                      <li>Todo o estoque cadastrado</li>
                      <li>Agenda e lembretes</li>
                      <li>Pagamentos e parcelas registradas</li>
                      <li>Notificações</li>
                    </ul>
                  </div>
                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '12px 16px', marginBottom: 20 }}>
                    <p style={{ fontSize: 13, color: '#166534', fontWeight: 600 }}>✅ O que será preservado:</p>
                    <p style={{ fontSize: 13, color: '#166534' }}>Cadastro da oficina, usuários, configurações, categorias de despesa e fornecedores.</p>
                  </div>
                  <p style={{ fontSize: 14, fontWeight: 700, color: '#dc2626', marginBottom: 20 }}>
                    Esta ação é irreversível. Tem certeza que deseja continuar?
                  </p>
                  <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setModalLimpar(false)}>Cancelar</button>
                    <button
                      className="btn"
                      style={{ background: '#dc2626', color: '#fff', fontWeight: 700 }}
                      onClick={() => setEtapaLimpar(2)}
                    >
                      Sim, quero apagar tudo
                    </button>
                  </div>
                </>
              )}

              {etapaLimpar === 2 && (
                <>
                  <p style={{ fontSize: 14, color: 'var(--gray-700)', marginBottom: 16, lineHeight: 1.6 }}>
                    Para confirmar, digite sua <strong>senha de acesso</strong> ao sistema:
                  </p>
                  <div className="form-group" style={{ marginBottom: 20 }}>
                    <label>Senha *</label>
                    <input
                      type="password"
                      value={senhaLimpar}
                      onChange={e => setSenhaLimpar(e.target.value)}
                      placeholder="Digite sua senha"
                      autoFocus
                      onKeyDown={e => { if (e.key === 'Enter' && senhaLimpar) executarLimpeza(); }}
                    />
                  </div>
                  <div className="form-actions">
                    <button className="btn btn-outline" onClick={() => setEtapaLimpar(1)}>← Voltar</button>
                    <button
                      className="btn"
                      style={{ background: '#dc2626', color: '#fff', fontWeight: 700 }}
                      disabled={!senhaLimpar || limpandoDados}
                      onClick={executarLimpeza}
                    >
                      {limpandoDados ? '⏳ Apagando...' : '🗑️ Confirmar e apagar tudo'}
                    </button>
                  </div>
                </>
              )}

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
