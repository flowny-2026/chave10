import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

export default function EsqueciSenha() {
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setErro('');
    setLoading(true);
    
    try {
      await api.post('/auth/forgot-password', { email: email.trim() });
      setEnviado(true);
    } catch (err) {
      if (err?.status === 429) {
        setErro('Muitas tentativas. Tente novamente mais tarde.');
      } else {
        setErro('Não foi possível enviar agora. Tente novamente em instantes.');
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

        {!enviado ? (
          <>
            {/* Ícone */}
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
              🔑
            </div>

            <h1 style={{ 
              fontSize: 24, 
              fontWeight: 700, 
              color: 'var(--gray-900)', 
              marginBottom: 8,
              textAlign: 'center'
            }}>
              Esqueceu sua senha?
            </h1>
            
            <p style={{ 
              fontSize: 14, 
              color: 'var(--gray-500)', 
              marginBottom: 32,
              textAlign: 'center',
              lineHeight: 1.6
            }}>
              Sem problemas! Enviaremos um link de redefinição para seu e-mail.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="form-group" style={{ marginBottom: 24 }}>
                <label>Seu e-mail cadastrado</label>
                <input 
                  type="email" 
                  value={email} 
                  onChange={e => setEmail(e.target.value)} 
                  placeholder="seu@email.com" 
                  required 
                  autoFocus
                />
                <small style={{ 
                  display: 'block', 
                  marginTop: 6, 
                  fontSize: 12, 
                  color: 'var(--gray-400)' 
                }}>
                  Digite o e-mail que você usa para acessar o sistema
                </small>
              </div>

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

              <button 
                className="btn btn-primary" 
                type="submit" 
                disabled={loading || !email}
                style={{ width: '100%', marginBottom: 16 }}
              >
                {loading ? 'Processando...' : 'Solicitar recuperação'}
              </button>

              <button 
                type="button"
                className="btn btn-outline" 
                onClick={() => navigate('/login')}
                style={{ width: '100%' }}
              >
                ← Voltar para o login
              </button>
            </form>
          </>
        ) : (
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
              Verifique seu e-mail!
            </h1>
            
            <p style={{ 
              fontSize: 14, 
              color: 'var(--gray-600)', 
              marginBottom: 32,
              textAlign: 'center',
              lineHeight: 1.7
            }}>
              Enviamos um link de redefinição para <strong>{email}</strong>.
              <br/><br/>
              O link expira em 60 minutos. Se não recebeu, verifique a pasta de spam.
            </p>

            <div style={{
              padding: '16px 20px',
              background: 'var(--gray-50)',
              borderRadius: 12,
              border: '1px solid var(--gray-100)',
              marginBottom: 24,
              fontSize: 13,
              color: 'var(--gray-700)',
              lineHeight: 1.6
            }}>
              <strong>Dica:</strong> Nunca compartilhe o link de redefinição com terceiros.
            </div>

            <button 
              className="btn btn-primary" 
              onClick={() => navigate('/login')}
              style={{ width: '100%' }}
            >
              Voltar para o login
            </button>
          </>
        )}
      </div>
    </div>
  );
}
