import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';

export default function RedefinirSenha() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState(false);
  const [mostrarSenhas, setMostrarSenhas] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const tokenUrl = searchParams.get('token');
    if (tokenUrl) {
      setToken(tokenUrl);
      // Remove token da URL (por segurança)
      window.history.replaceState(window.history.state, '', window.location.pathname);
    } else {
      setErro('Token não fornecido. Link inválido.');
    }
  }, [searchParams]);

  async function handleSubmit(e) {
    e.preventDefault();
    setErro('');

    // Validações
    if (!novaSenha || novaSenha.length < 6) {
      setErro('Senha deve ter no mínimo 6 caracteres');
      return;
    }
    if (novaSenha.length > 128) {
      setErro('Senha muito longa (máximo 128 caracteres)');
      return;
    }
    if (novaSenha !== confirmarSenha) {
      setErro('As senhas não coincidem');
      return;
    }

    setLoading(true);
    
    try {
      await api.post('/auth/reset-password', { token, senha: novaSenha });
      setSucesso(true);
      // Redireciona para login em 3 segundos
      setTimeout(() => {
        navigate('/login');
      }, 3000);
    } catch (err) {
      if (err?.status === 429) {
        setErro('Muitas tentativas. Tente novamente mais tarde.');
      } else if (err?.status === 400) {
        setErro(err?.error || 'Link inválido ou expirado.');
      } else {
        setErro('Erro ao redefinir senha. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ 
      minHeight: '100vh', 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center', 
      background: 'linear-gradient(135deg, #0d1b2e 0%, #1a2942 100%)',
      padding: 20
    }}>
      <div style={{ 
        width: '100%', 
        maxWidth: 480, 
        background: '#fff', 
        borderRadius: 16, 
        padding: '48px 40px', 
        boxShadow: '0 24px 64px rgba(0,0,0,0.35)' 
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <img src="/teste sem fundo 1.png" alt="Chave 10" style={{ height: 58, objectFit: 'contain' }} />
        </div>

        {sucesso ? (
          <>
            {/* Sucesso */}
            <div style={{ 
              width: 80, 
              height: 80, 
              margin: '0 auto 24px', 
              background: 'var(--success-bg)', 
              borderRadius: '50%', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              fontSize: 48
            }}>
              ✅
            </div>

            <h1 style={{ 
              fontSize: 24, 
              fontWeight: 700, 
              color: 'var(--gray-900)', 
              marginBottom: 12,
              textAlign: 'center'
            }}>
              Senha redefinida!
            </h1>
            
            <p style={{ 
              fontSize: 14, 
              color: 'var(--gray-600)', 
              marginBottom: 32,
              textAlign: 'center',
              lineHeight: 1.7
            }}>
              Sua senha foi alterada com sucesso.
              <br/><br/>
              Você será redirecionado para o login em alguns segundos...
            </p>

            <button 
              className="btn btn-primary" 
              onClick={() => navigate('/login')}
              style={{ width: '100%' }}
            >
              Ir para o login agora
            </button>
          </>
        ) : (
          <>
            {/* Formulário */}
            <div style={{ 
              width: 64, 
              height: 64, 
              margin: '0 auto 24px', 
              background: 'var(--accent-light)', 
              borderRadius: '50%', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              fontSize: 32
            }}>
              🔐
            </div>

            <h1 style={{ 
              fontSize: 24, 
              fontWeight: 700, 
              color: 'var(--gray-900)', 
              marginBottom: 8,
              textAlign: 'center'
            }}>
              Redefinir senha
            </h1>
            
            <p style={{ 
              fontSize: 14, 
              color: 'var(--gray-500)', 
              marginBottom: 32,
              textAlign: 'center',
              lineHeight: 1.6
            }}>
              Digite sua nova senha abaixo.
            </p>

            <form onSubmit={handleSubmit}>
              {/* Nova Senha */}
              <div className="form-group" style={{ marginBottom: 20 }}>
                <label>Nova senha</label>
                <div style={{ position: 'relative' }}>
                  <input 
                    type={mostrarSenhas ? 'text' : 'password'} 
                    value={novaSenha} 
                    onChange={e => setNovaSenha(e.target.value)} 
                    placeholder="Mínimo 6 caracteres" 
                    required
                    style={{ paddingRight: 44 }}
                  />
                  <button 
                    type="button" 
                    onClick={() => setMostrarSenhas(v => !v)}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 16,
                      color: 'var(--gray-400)'
                    }}
                  >
                    {mostrarSenhas ? '🙈' : '👁️'}
                  </button>
                </div>
                <small style={{ 
                  display: 'block', 
                  marginTop: 6, 
                  fontSize: 12, 
                  color: 'var(--gray-400)' 
                }}>
                  Escolha uma senha forte com números e caracteres especiais
                </small>
              </div>

              {/* Confirmar Senha */}
              <div className="form-group" style={{ marginBottom: 24 }}>
                <label>Confirmar senha</label>
                <input 
                  type={mostrarSenhas ? 'text' : 'password'} 
                  value={confirmarSenha} 
                  onChange={e => setConfirmarSenha(e.target.value)} 
                  placeholder="Repita a nova senha" 
                  required
                />
              </div>

              {/* Avisos */}
              {novaSenha && confirmarSenha && novaSenha !== confirmarSenha && (
                <div style={{
                  padding: '12px',
                  background: '#FEE2E2',
                  borderRadius: 8,
                  border: '1px solid #FCA5A5',
                  color: '#991B1B',
                  fontSize: 13,
                  marginBottom: 16
                }}>
                  ⚠️ As senhas não coincidem
                </div>
              )}

              {erro && (
                <div style={{
                  padding: '12px',
                  background: '#FEE2E2',
                  borderRadius: 8,
                  border: '1px solid #FCA5A5',
                  color: '#991B1B',
                  fontSize: 13,
                  marginBottom: 16
                }}>
                  {erro}
                </div>
              )}

              {!token && (
                <div style={{
                  padding: '12px',
                  background: '#FEE2E2',
                  borderRadius: 8,
                  border: '1px solid #FCA5A5',
                  color: '#991B1B',
                  fontSize: 13,
                  marginBottom: 16
                }}>
                  Link inválido. Solicite um novo link de redefinição.
                </div>
              )}

              <button 
                className="btn btn-primary" 
                type="submit" 
                disabled={loading || !token || novaSenha !== confirmarSenha || novaSenha.length < 6}
                style={{ width: '100%', marginBottom: 16 }}
              >
                {loading ? 'Redefinindo...' : 'Redefinir senha'}
              </button>

              <button 
                type="button"
                className="btn btn-outline" 
                onClick={() => navigate('/esqueci-senha')}
                style={{ width: '100%' }}
              >
                Solicitar novo link
              </button>
            </form>

            {/* Info */}
            <div style={{
              marginTop: 32,
              padding: '16px 20px',
              background: 'var(--gray-50)',
              borderRadius: 12,
              border: '1px solid var(--gray-100)'
            }}>
              <div style={{ 
                display: 'flex', 
                alignItems: 'flex-start', 
                gap: 12 
              }}>
                <span style={{ fontSize: 20, flexShrink: 0 }}>💡</span>
                <div style={{ fontSize: 13, color: 'var(--gray-600)', lineHeight: 1.6 }}>
                  <strong>Dica:</strong> Use uma senha forte com maiúsculas, minúsculas, números e símbolos.
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
