/**
 * emailService.js — Serviço centralizado de envio de e-mail com Resend
 * 
 * Features:
 *   - Envia e-mails via Resend API
 *   - Função genérica enviarEmail() para qualquer e-mail
 *   - Função especial enviarEmailRecuperacaoSenha() com template português
 *   - Sanitização de credenciais nos logs
 *   - Validação de config em startup
 *   - Timeout de 10s para não travar requisições
 */

const axios = require('axios');
const { maskCredentials } = require('../utils/sanitizer');
const log = require('../utils/logger');

const RESEND_API_URL = 'https://api.resend.com/emails';
const EMAIL_TIMEOUT = 10000; // 10 segundos

/**
 * Valida configuração obrigatória em startup
 * @returns {boolean} true se configurado, false caso contrário
 */
function validateConfig() {
  const resendKey = process.env.RESEND_API_KEY;
  const emailFrom = process.env.EMAIL_FROM;

  if (!resendKey || !emailFrom) {
    const missing = [];
    if (!resendKey) missing.push('RESEND_API_KEY');
    if (!emailFrom) missing.push('EMAIL_FROM');
    
    // Log sem expor valores
    log.warn('email_service_config_incompleto', {
      variaveisAusentes: missing,
      descricao: 'Envio de e-mail está desabilitado. Configure as variáveis de ambiente.'
    });
    
    return false;
  }

  return true;
}

/**
 * Envia um e-mail genérico via Resend
 * 
 * @param {Object} params
 * @param {string} params.para - E-mail do destinatário
 * @param {string} params.assunto - Assunto do e-mail
 * @param {string} params.html - Conteúdo HTML
 * @param {string} [params.texto] - Conteúdo em texto puro (fallback)
 * @returns {Promise<boolean>} true se enviado, false em caso de erro
 */
async function enviarEmail({ para, assunto, html, texto }) {
  if (!para || !assunto || !html) {
    log.warn('email_parametros_invalidos', {
      faltam: { para: !para, assunto: !assunto, html: !html }
    });
    return false;
  }

  if (!validateConfig()) {
    return false;
  }

  try {
    const paraEscondido = para.includes('@') 
      ? para.split('@')[0].substring(0, 1) + '***@' + para.split('@')[1]
      : '***@***';

    const payload = {
      from: process.env.EMAIL_FROM,
      to: para,
      subject: assunto,
      html,
      text: texto || html.replace(/<[^>]*>/g, '')
    };

    const response = await axios.post(RESEND_API_URL, payload, {
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: EMAIL_TIMEOUT
    });

    if (response.status >= 200 && response.status < 300) {
      log.info('email_enviado', { para: paraEscondido, assunto, resendId: response.data?.id });
      return true;
    }

    const errorMsg = `status=${response.status}`;
    log.error('email_resposta_invalida', new Error(`${errorMsg} ${maskCredentials(response.statusText)}`));
    return false;
  } catch (err) {
    const sanitized = maskCredentials(err?.message || String(err));
    const paraEscondido = para.includes('@') 
      ? para.split('@')[0].substring(0, 1) + '***@' + para.split('@')[1]
      : '***@***';
    
    const errorDetails = [];
    if (err?.response?.status) errorDetails.push(`status=${err.response.status}`);
    if (err?.response?.data?.message) errorDetails.push(maskCredentials(err.response.data.message));
    const fullMsg = errorDetails.length ? `${errorDetails.join(' ')} ${sanitized}` : sanitized;
    
    log.error('email_envio_falhou', new Error(fullMsg));
    return false;
  }
}

/**
 * Envia e-mail de recuperação de senha em português
 * 
 * @param {Object} params
 * @param {string} params.para - E-mail do destinatário
 * @param {string} params.nome - Nome do usuário (será escapado)
 * @param {string} params.link - Link completo para redefinir senha
 * @returns {Promise<boolean>} true se enviado, false em caso de erro
 */
async function enviarEmailRecuperacaoSenha({ para, nome, link }) {
  if (!para || !nome || !link) {
    log.warn('email_recuperacao_parametros_invalidos', {
      faltam: { para: !para, nome: !nome, link: !link }
    });
    return false;
  }

  // Escape HTML para o nome do usuário
  const nomeEscapado = String(nome)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');

  const assunto = 'Redefinir sua senha — Chave 10';

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #1f2937; line-height: 1.6; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { text-align: center; margin-bottom: 30px; }
    .logo { font-size: 24px; font-weight: 700; color: #F97316; }
    .content { background: #f9fafb; padding: 24px; border-radius: 8px; margin-bottom: 24px; }
    .button { display: inline-block; background: #F97316; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600; margin: 20px 0; }
    .footer { font-size: 12px; color: #6b7280; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 16px; }
    .warning { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px; border-radius: 4px; margin: 16px 0; font-size: 13px; color: #92400e; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">🔑 Chave 10</div>
    </div>

    <div class="content">
      <p>Olá <strong>${nomeEscapado}</strong>,</p>
      
      <p>Você solicitou a redefinição de sua senha no Chave 10. Clique no botão abaixo para criar uma nova senha:</p>

      <div style="text-align: center;">
        <a href="${link}" class="button">Redefinir Senha</a>
      </div>

      <p style="font-size: 12px; color: #6b7280;">Ou copie este link no seu navegador:<br><code style="background: white; padding: 8px; border-radius: 4px; display: inline-block; word-break: break-all;">${link}</code></p>

      <div class="warning">
        <strong>⏱️ Este link expira em 60 minutos.</strong>
      </div>

      <p style="color: #6b7280; font-size: 13px;">Se você não solicitou esta redefinição de senha, ignore este e-mail. Sua conta permanece segura.</p>
    </div>

    <div class="footer">
      <p>© ${new Date().getFullYear()} Chave 10. Todos os direitos reservados.</p>
      <p>Este é um e-mail automático. Por favor, não responda.</p>
    </div>
  </div>
</body>
</html>
`;

  const texto = `
Olá ${nome},

Você solicitou a redefinição de sua senha no Chave 10.

Acesse este link para criar uma nova senha:
${link}

Este link expira em 60 minutos.

Se você não solicitou esta redefinição, ignore este e-mail. Sua conta permanece segura.

© ${new Date().getFullYear()} Chave 10
Este é um e-mail automático. Por favor, não responda.
`;

  return enviarEmail({ para, assunto, html, texto });
}

module.exports = {
  validateConfig,
  enviarEmail,
  enviarEmailRecuperacaoSenha
};
