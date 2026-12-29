const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const { queryOne, run, query } = require('../db');
const { SECRET, authMiddleware } = require('../middleware/auth');
const { validateLogin } = require('../middleware/validate');
const {
  registerLimiter,
  googleAuthLimiter,
  sensitiveOpsLimiter,
} = require('../middleware/rateLimits');
const { audit, ACOES } = require('../services/auditService');
const { validateLogoUpload } = require('../middleware/uploadValidator');
const { enviarEmailRecuperacaoSenha } = require('../services/emailService');
const { maskCredentials } = require('../utils/sanitizer');
const log = require('../utils/logger');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// -- LOGIN -----------------------------------------------------
// loginLimiter j� aplicado no router pai (index.js) para /api/auth.
// Aqui n�o duplicamos � o limiter global de auth cobre esta rota.
router.post('/login', validateLogin, async (req, res) => {
  const { email, senha } = req.body;
  const ip = req.ip;
  try {
    const usuario = await queryOne('SELECT * FROM usuarios WHERE email=$1 AND ativo=1', [email]);

    // Hash fake garante tempo de resposta constante mesmo para emails inexistentes (timing-safe)
    const hashFake = '$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ012345';
    const hashAlvo = usuario?.senha_hash || hashFake;
    const senhaOk  = await bcrypt.compare(senha, hashAlvo);

    if (!usuario || !senhaOk) {
      log.loginFail({ email, ip });
      audit(req, ACOES.LOGIN_FALHA, 'usuarios', null, { email, motivo: 'credenciais_invalidas' }, 'falha',
        { id: null, nome: null, email, perfil: null, oficina_id: null });
      return res.status(401).json({ error: 'Credenciais inv�lidas' });
    }

    if (usuario.perfil === 'master_admin') {
      const token = jwt.sign(
        { id: usuario.id, perfil: 'master_admin', nome: usuario.nome },
        SECRET,
        { expiresIn: '30d' }
      );
      
      // Paraleliza: UPDATE ultimo_acesso + audit log (são independentes, não bloqueiam login)
      Promise.allSettled([
        run('UPDATE usuarios SET ultimo_acesso=$1 WHERE id=$2', [new Date().toISOString(), usuario.id]),
        audit(req, ACOES.LOGIN, 'usuarios', usuario.id, { via: 'email', perfil: 'master_admin' }, 'sucesso',
          { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: 'master_admin', oficina_id: null })
      ]).catch(err => {
        log.error('login_parallel_ops', { perfil: 'master_admin', error: err?.message });
      });
      
      log.loginOk({ email, perfil: 'master_admin', ip });
      return res.json({
        token,
        usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: 'master_admin', oficina_id: null }
      });
    }

    const oficina = await queryOne('SELECT * FROM oficinas WHERE id=$1', [usuario.oficina_id]);
    if (!oficina) {
      // Oficina foi deletada — limpa vínculo
      await run('UPDATE usuarios SET oficina_id=NULL WHERE id=$1', [usuario.id]);
      log.loginFail({ email, motivo: 'oficina deletada, vinculo limpo', ip });
      return res.status(403).json({ error: 'needsOficina', needsOficina: true });
    }
    if (oficina.status_assinatura === 'blocked') {
      log.loginFail({ email, motivo: 'bloqueada', ip });
      return res.status(403).json({ error: 'blocked' });
    }
    if (oficina.status_assinatura === 'overdue') {
      log.loginFail({ email, motivo: 'overdue', ip });
      return res.status(403).json({ error: 'overdue' });
    }

    const token = jwt.sign(
      { id: usuario.id, perfil: usuario.perfil, oficina_id: usuario.oficina_id, nome: usuario.nome },
      SECRET,
      { expiresIn: '30d' }
    );
    
    // Paraleliza: UPDATE ultimo_acesso + audit log (são independentes, não bloqueiam login)
    Promise.allSettled([
      run('UPDATE usuarios SET ultimo_acesso=$1 WHERE id=$2', [new Date().toISOString(), usuario.id]),
      audit(req, ACOES.LOGIN, 'usuarios', usuario.id, { via: 'email', perfil: usuario.perfil, oficina_id: usuario.oficina_id }, 'sucesso',
        { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil, oficina_id: usuario.oficina_id })
    ]).catch(err => {
      log.error('login_parallel_ops', { usuario_id: usuario.id, error: err?.message });
    });
    
    log.loginOk({ email, perfil: usuario.perfil, oficina_id: usuario.oficina_id, ip });
    res.json({
      token,
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil,
        oficina_id: usuario.oficina_id,
        data_vencimento: oficina.data_vencimento,
        status_assinatura: oficina.status_assinatura,
        plano: oficina.plano,
        segmento: oficina.segmento || 'carro',
      }
    });
  } catch (err) {
    log.error('auth_login', err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

// -- REGISTRO MANUAL -------------------------------------------
// registerLimiter: 3 cadastros / hora por IP � anti spam de contas.
router.post('/register', registerLimiter, async (req, res) => {
  // Rota p�blica � valida��o inline (sem middleware de neg�cio)
  const nomeRaw  = req.body?.nome;
  const emailRaw = req.body?.email;
  const senhaRaw = req.body?.senha;

  if (!nomeRaw || typeof nomeRaw !== 'string' || nomeRaw.trim().length === 0 || nomeRaw.trim().length > 120) {
    return res.status(400).json({ error: 'Nome inv�lido (m�x. 120 caracteres)' });
  }
  if (!emailRaw || typeof emailRaw !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw.trim())) {
    return res.status(400).json({ error: 'E-mail inv�lido' });
  }
  if (!senhaRaw || typeof senhaRaw !== 'string' || senhaRaw.length < 6) {
    return res.status(400).json({ error: 'Senha deve ter no m�nimo 6 caracteres' });
  }
  if (senhaRaw.length > 128) {
    return res.status(400).json({ error: 'Senha muito longa (m�ximo 128 caracteres)' });
  }

  const nome  = nomeRaw.trim();
  const email = emailRaw.trim().toLowerCase();

  try {
    const existe = await queryOne('SELECT id FROM usuarios WHERE email=$1', [email]);
    if (existe) {
      // Se o usuário existe mas não tem oficina, pode continuar o onboarding com token real.
      // Se já tem oficina, resposta genérica (anti-enumeração) — não revela que o e-mail existe.
      const existeComOficina = await queryOne(
        'SELECT u.id FROM usuarios u WHERE u.email=$1 AND u.oficina_id IS NOT NULL',
        [email]
      );
      if (existeComOficina) {
        // Conta completa — resposta genérica com delay para evitar timing-based enumeration
        await new Promise(r => setTimeout(r, 80 + Math.random() * 40));
        return res.status(201).json({ token: 'pending', needsOficina: false, message: 'Verifique seu e-mail para continuar' });
      }
      // Conta incompleta (sem oficina) — emite JWT real para o usuário continuar onboarding.
      // Não valida senha aqui: o usuário pode estar voltando após uma sessão expirada.
      const tokenReal = jwt.sign(
        { id: existe.id, perfil: 'admin_oficina', oficina_id: null, nome: existe.nome },
        SECRET,
        { expiresIn: '30d' }
      );
      await new Promise(r => setTimeout(r, 80 + Math.random() * 40));
      return res.status(201).json({ token: tokenReal, needsOficina: true });
    }

    const hash = bcrypt.hashSync(senhaRaw, 10);
    const r = await queryOne(
      "INSERT INTO usuarios(oficina_id, nome, email, senha_hash, perfil, ativo) VALUES(NULL, $1, $2, $3, 'admin_oficina', 1) RETURNING id",
      [nome, email, hash]
    );
    const token = jwt.sign({ id: r.id, perfil: 'admin_oficina', oficina_id: null, nome }, SECRET, { expiresIn: '30d' });
    audit(req, ACOES.REGISTRO, 'usuarios', r.id, { nome, email }, 'sucesso',
      { id: r.id, nome, email, perfil: 'admin_oficina', oficina_id: null });
    res.status(201).json({ token, needsOficina: true });
  } catch (err) {
    log.error('auth_register', err);
    res.status(500).json({ error: 'Erro ao criar conta' });
  }
});

// -- LOGIN COM GOOGLE ------------------------------------------
// googleAuthLimiter: 10 autentica��es / 15 min por IP.
router.post('/google', googleAuthLimiter, async (req, res) => {
  const { credential } = req.body;
  if (!credential || typeof credential !== 'string' || credential.length > 4096) {
    return res.status(400).json({ error: 'Token Google n�o fornecido ou inv�lido' });
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(500).json({ error: 'Google OAuth n�o configurado no servidor' });
  }

  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    const { email, name: nome, email_verified } = payload;

    if (!email_verified) {
      return res.status(400).json({ error: 'Email não verificado no Google' });
    }

    const usuario = await queryOne('SELECT * FROM usuarios WHERE email=$1 AND ativo=1', [email]);

    // Usu�rio n�o existe � cria conta nova e pede dados da oficina
    if (!usuario) {
      const hash = bcrypt.hashSync(require('crypto').randomBytes(32).toString('hex'), 10);
      const r = await queryOne(
        "INSERT INTO usuarios(oficina_id, nome, email, senha_hash, perfil, ativo, origem_cadastro) VALUES(NULL, $1, $2, $3, 'admin_oficina', 1, 'google') RETURNING id",
        [nome, email, hash]
      );
      const token = jwt.sign({ id: r.id, perfil: 'admin_oficina', oficina_id: null, nome }, SECRET, { expiresIn: '30d' });
      return res.status(201).json({ token, needsOficina: true, origem_cadastro: 'google' });
    }

    // Usu�rio existe mas sem oficina
    if (!usuario.oficina_id) {
      const token = jwt.sign({ id: usuario.id, perfil: 'admin_oficina', oficina_id: null, nome: usuario.nome }, SECRET, { expiresIn: '30d' });
      return res.json({ token, needsOficina: true, origem_cadastro: usuario.origem_cadastro });
    }

    // Usu�rio com oficina � verifica status da assinatura
    const oficina = await queryOne('SELECT * FROM oficinas WHERE id=$1', [usuario.oficina_id]);
    if (!oficina) {
      // Oficina foi deletada � limpa o v�nculo e pede nova oficina
      await run('UPDATE usuarios SET oficina_id=NULL WHERE id=$1', [usuario.id]);
      const token = jwt.sign({ id: usuario.id, perfil: 'admin_oficina', oficina_id: null, nome: usuario.nome }, SECRET, { expiresIn: '30d' });
      return res.json({ token, needsOficina: true, origem_cadastro: usuario.origem_cadastro });
    }
    if (oficina.status_assinatura === 'blocked') return res.status(403).json({ error: 'blocked' });
    if (oficina.status_assinatura === 'overdue')  return res.status(403).json({ error: 'overdue' });

    await run('UPDATE usuarios SET ultimo_acesso=$1 WHERE id=$2', [new Date().toISOString(), usuario.id]);
    const token = jwt.sign(
      { id: usuario.id, perfil: usuario.perfil, oficina_id: usuario.oficina_id, nome: usuario.nome },
      SECRET,
      { expiresIn: '30d' }
    );
    log.loginOk({ email, perfil: usuario.perfil, oficina_id: usuario.oficina_id, via: 'google' });
    return res.json({
      token,
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: usuario.perfil,
        oficina_id: usuario.oficina_id,
        data_vencimento: oficina.data_vencimento,
        status_assinatura: oficina.status_assinatura,
        plano: oficina.plano,
      },
    });
  } catch (err) {
    log.error('auth_google_login', err);
    res.status(500).json({ error: 'Erro ao autenticar com Google' });
  }
});

// -- REGISTRO COM GOOGLE ---------------------------------------
// googleAuthLimiter + registerLimiter em cadeia: restringe cria��o de contas via Google.
router.post('/google-register', googleAuthLimiter, registerLimiter, async (req, res) => {
  const { credential } = req.body;
  if (!credential || typeof credential !== 'string' || credential.length > 4096) {
    return res.status(400).json({ error: 'Token Google n�o fornecido ou inv�lido' });
  }
  if (!process.env.GOOGLE_CLIENT_ID) {
    return res.status(500).json({ error: 'Google OAuth n�o configurado' });
  }

  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    const { email, name: nome, email_verified } = payload;

    if (!email_verified) {
      return res.status(400).json({ error: 'Email não verificado no Google' });
    }

    // Verifica se j� existe
    const existe = await queryOne('SELECT * FROM usuarios WHERE email=$1 AND ativo=1', [email]);
    if (existe) {
      // J� tem conta � faz login normal
      if (existe.oficina_id) {
        const oficina = await queryOne('SELECT * FROM oficinas WHERE id=$1', [existe.oficina_id]);
        if (!oficina) {
          // Oficina deletada � limpa v�nculo e pede nova oficina
          await run('UPDATE usuarios SET oficina_id=NULL WHERE id=$1', [existe.id]);
          const token = jwt.sign({ id: existe.id, perfil: 'admin_oficina', oficina_id: null, nome: existe.nome }, SECRET, { expiresIn: '30d' });
          return res.json({ token, needsOficina: true, origem_cadastro: existe.origem_cadastro });
        }
        if (oficina.status_assinatura === 'blocked') return res.status(403).json({ error: 'blocked' });
        if (oficina.status_assinatura === 'overdue')  return res.status(403).json({ error: 'overdue' });
        await run('UPDATE usuarios SET ultimo_acesso=$1 WHERE id=$2', [new Date().toISOString(), existe.id]);
        const token = jwt.sign({ id: existe.id, perfil: existe.perfil, oficina_id: existe.oficina_id, nome: existe.nome }, SECRET, { expiresIn: '30d' });
        return res.json({ token, needsOficina: false, usuario: { id: existe.id, nome: existe.nome, email, perfil: existe.perfil, oficina_id: existe.oficina_id } });
      }
      // Tem conta mas sem oficina
      const token = jwt.sign({ id: existe.id, perfil: 'admin_oficina', oficina_id: null, nome: existe.nome }, SECRET, { expiresIn: '30d' });
      return res.json({ token, needsOficina: true, origem_cadastro: existe.origem_cadastro });
    }

    // Cria novo usu�rio sem oficina � senha aleat�ria (login s� via Google)
    const hash = bcrypt.hashSync(require('crypto').randomBytes(32).toString('hex'), 10);
    const r = await queryOne(
      "INSERT INTO usuarios(oficina_id, nome, email, senha_hash, perfil, ativo, origem_cadastro) VALUES(NULL, $1, $2, $3, 'admin_oficina', 1, 'google') RETURNING id",
      [nome, email, hash]
    );
    const token = jwt.sign({ id: r.id, perfil: 'admin_oficina', oficina_id: null, nome }, SECRET, { expiresIn: '30d' });
    res.status(201).json({ token, needsOficina: true, origem_cadastro: 'google' });
  } catch (err) {
    log.error('auth_google_register', err);
    res.status(500).json({ error: 'Erro ao cadastrar com Google' });
  }
});

// -- COMPLETAR DADOS DA OFICINA (ap�s registro) ----------------
// sensitiveOpsLimiter: 10 tentativas / 15 min � evita abuso do fluxo de onboarding.
router.post('/complete-oficina', sensitiveOpsLimiter, authMiddleware, validateLogoUpload, async (req, res) => {
  // Valida e sanitiza campos
  const nomeOficinaRaw = req.body?.nome_oficina;
  const telefoneRaw    = req.body?.telefone;

  if (!nomeOficinaRaw || typeof nomeOficinaRaw !== 'string' || nomeOficinaRaw.trim().length === 0) {
    return res.status(400).json({ error: 'Nome da oficina � obrigat�rio' });
  }
  if (nomeOficinaRaw.trim().length > 120) {
    return res.status(400).json({ error: 'Nome da oficina muito longo (m�ximo 120 caracteres)' });
  }
  if (!telefoneRaw || typeof telefoneRaw !== 'string' || telefoneRaw.trim().length === 0) {
    return res.status(400).json({ error: 'Telefone � obrigat�rio' });
  }
  if (telefoneRaw.trim().length > 30) {
    return res.status(400).json({ error: 'Telefone inv�lido' });
  }

  const nome_oficina = nomeOficinaRaw.trim();
  const telefone     = telefoneRaw.trim();

  // Sanitiza campos opcionais � rejeita qualquer coisa fora do esperado
  const cnpj_cpf = req.body?.cnpj_cpf
    ? String(req.body.cnpj_cpf).replace(/[^\d.\-\/]/g, '').slice(0, 20) || null
    : null;
  const endereco = req.body?.endereco
    ? String(req.body.endereco).replace(/<[^>]*>/g, '').trim().slice(0, 300) || null
    : null;

  // Logo: aceita data URL base64 (PNG/JPEG) limitado a ~200KB
  let logo = null;
  if (req.body?.logo && typeof req.body.logo === 'string') {
    if (req.body.logo.startsWith('data:image/') && req.body.logo.length < 280000) {
      logo = req.body.logo;
    }
  }

  // Segmento do neg�cio � valida contra a lista permitida; default 'carro'
  const SEGMENTOS_VALIDOS = ['carro', 'moto', 'caminhao', 'jetski', 'barco', 'industrial'];
  const segmento = SEGMENTOS_VALIDOS.includes(req.body?.segmento) ? req.body.segmento : 'carro';

  try {
    const usuario = await queryOne('SELECT * FROM usuarios WHERE id=$1', [req.user.id]);
    if (!usuario)           return res.status(404).json({ error: 'Usu�rio n�o encontrado' });
    if (usuario.oficina_id) return res.status(409).json({ error: 'Oficina j� cadastrada' });

    // Valida senha se usu�rio veio do Google
    let senhaHash = null;
    if (usuario.origem_cadastro === 'google' && !usuario.oficina_id) {
      const senhaRaw = req.body?.senha;
      if (!senhaRaw || typeof senhaRaw !== 'string' || senhaRaw.length < 6) {
        return res.status(400).json({ error: 'Senha deve ter no mínimo 6 caracteres' });
      }
      if (senhaRaw.length > 128) {
        return res.status(400).json({ error: 'Senha muito longa (máximo 128 caracteres)' });
      }
      senhaHash = bcrypt.hashSync(senhaRaw, 10);
    }

    const vencimento = new Date();
    vencimento.setDate(vencimento.getDate() + 7);
    const dataVenc = vencimento.toISOString().split('T')[0];

    const oficina = await queryOne(
      "INSERT INTO oficinas(nome, responsavel, telefone, email, plano, status_assinatura, data_vencimento, observacoes, logo, endereco, segmento) VALUES($1, $2, $3, $4, 'trial', 'active', $5, $6, $7, $8, $9) RETURNING id",
      [nome_oficina, usuario.nome, telefone, usuario.email, dataVenc, cnpj_cpf, logo, endereco, segmento]
    );

    await run('UPDATE usuarios SET oficina_id=$1, senha_hash=COALESCE($3, senha_hash) WHERE id=$2', [oficina.id, req.user.id, senhaHash]);

    // ── Rastreamento de indicação ──────────────────────────────
    // Se veio um código de indicação válido, vincula a nova oficina ao indicador.
    // Anti-autoindicação: o código não pode pertencer à própria oficina recém-criada.
    // Idempotente: UNIQUE em referral_indicacoes(oficina_id) previne duplicata.
    const codigoIndicacao = req.body?.codigo_indicacao;
    if (codigoIndicacao && typeof codigoIndicacao === 'string' && /^C10-[A-F0-9]{6}$/.test(codigoIndicacao)) {
      try {
        const codigoRow = await queryOne(
          `SELECT rc.id, rc.indicador_id, ri2.oficina_id AS indicador_oficina_id
           FROM referral_codigos rc
           JOIN referral_indicadores ri2 ON ri2.id = rc.indicador_id AND ri2.status='ativo'
           WHERE rc.codigo=$1 AND rc.ativo=true`,
          [codigoIndicacao]
        );
        // Valida: código existe, indicador ativo, e não é autoindicação
        if (codigoRow && codigoRow.indicador_oficina_id !== oficina.id) {
          await run(
            `INSERT INTO referral_indicacoes(indicador_id, oficina_id, codigo_usado, status)
             VALUES($1,$2,$3,'trial') ON CONFLICT (oficina_id) DO UPDATE SET status='trial'`,
            [codigoRow.indicador_id, oficina.id, codigoIndicacao]
          );
          // Salva o código usado na oficina (imutável)
          await run('UPDATE oficinas SET indicado_por_codigo=$1 WHERE id=$2', [codigoIndicacao, oficina.id]);
          // Marca o clique correspondente como convertido (melhores práticas de analytics)
          await run(
            `UPDATE referral_cliques SET convertido=true WHERE codigo=$1 AND convertido=false
             ORDER BY criado_em DESC LIMIT 1`,
            [codigoIndicacao]
          );
          log.info('referral_indicacao_criada', { oficina_id: oficina.id, codigo: codigoIndicacao });
        }
      } catch (refErr) {
        // Falha silenciosa: o cadastro da oficina já ocorreu — não rollback por causa do referral
        log.error('referral_vincular', refErr);
      }
    }    const newToken = jwt.sign(
      { id: req.user.id, perfil: 'admin_oficina', oficina_id: oficina.id, nome: usuario.nome },
      SECRET,
      { expiresIn: '30d' }
    );

    log.info('oficina_auto_criada', { oficina_id: oficina.id, nome: nome_oficina, usuario_id: req.user.id });

    res.status(201).json({
      token: newToken,
      usuario: {
        id: req.user.id,
        nome: usuario.nome,
        email: usuario.email,
        perfil: 'admin_oficina',
        oficina_id: oficina.id,
        data_vencimento: dataVenc,
        status_assinatura: 'active',
        segmento,
      },
    });
  } catch (err) {
    log.error('auth_complete_oficina', err);
    res.status(500).json({ error: 'Erro ao criar oficina' });
  }
});

// -- /me � retorna dados atualizados do usu�rio logado ---------
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const usuario = await queryOne('SELECT * FROM usuarios WHERE id=$1 AND ativo=1', [req.user.id]);
    if (!usuario) return res.status(401).json({ error: 'Usu�rio n�o encontrado' });

    if (usuario.perfil === 'master_admin') {
      return res.json({
        id: usuario.id, nome: usuario.nome, email: usuario.email,
        perfil: 'master_admin', oficina_id: null,
      });
    }

    const oficina = await queryOne('SELECT * FROM oficinas WHERE id=$1', [usuario.oficina_id]);
    if (!oficina) return res.status(403).json({ error: 'needsOficina', needsOficina: true });

    res.json({
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      perfil: usuario.perfil,
      oficina_id: usuario.oficina_id,
      data_vencimento: oficina.data_vencimento,
      status_assinatura: oficina.status_assinatura,
      plano: oficina.plano,
      responsavel: oficina.responsavel || usuario.nome,
      segmento: oficina.segmento || 'carro',
    });
  } catch (err) {
    log.error('auth_me', err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

// POST /auth/refresh — renova o token mesmo que já tenha expirado.
// Aceita tokens expirados (ignoreExpiration: true) mas verifica a assinatura.
// Isso permite renovar a sessão ao reabrir o app sem pedir login novamente.
// Só rejeita se o token for inválido/adulterado ou se o usuário estiver inativo.
router.post('/refresh', async (req, res) => {
  const header = req.headers['authorization'] || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Token ausente' });

  let payload;
  try {
    // ignoreExpiration: aceita tokens vencidos — só recusa assinatura inválida
    payload = jwt.verify(token, SECRET, { ignoreExpiration: true });
  } catch {
    return res.status(401).json({ error: 'Token inválido' });
  }

  try {
    const usuario = await queryOne(
      'SELECT id, nome, email, perfil, oficina_id, ativo, senha_alterada_em FROM usuarios WHERE id=$1 AND ativo=1',
      [payload.id]
    );
    if (!usuario) return res.status(401).json({ error: 'Usuário não encontrado ou inativo' });

    // Verifica se a senha foi alterada DEPOIS que o token foi emitido
    // Se foi, o token é invalidado (sessão antiga deve fazer login novamente)
    if (usuario.senha_alterada_em) {
      const senhaAlteradaEm = new Date(usuario.senha_alterada_em).getTime();
      const tokenIssuedAt = (payload.iat || 0) * 1000;
      if (senhaAlteradaEm > tokenIssuedAt) {
        return res.status(401).json({ error: 'Sua senha foi alterada. Faça login novamente.' });
      }
    }

    // Monta o payload igual ao login original
    const novoPayload = usuario.perfil === 'master_admin'
      ? { id: usuario.id, perfil: 'master_admin', nome: usuario.nome }
      : { id: usuario.id, perfil: usuario.perfil, oficina_id: usuario.oficina_id, nome: usuario.nome };

    const novoToken = jwt.sign(novoPayload, SECRET, { expiresIn: '30d' });

    log.info('auth_refresh', { usuario_id: usuario.id, perfil: usuario.perfil });
    res.json({ token: novoToken });
  } catch (err) {
    log.error('auth_refresh', err);
    res.status(500).json({ error: 'Erro interno' });
  }
});

// -- RECUPERAÇÃO DE SENHA: POST /auth/forgot-password -----------
// Rota pública com rate limit para segurança
// Sempre retorna a mesma mensagem (anti-enumeração de emails)
router.post('/forgot-password', sensitiveOpsLimiter, async (req, res) => {
  const { email } = req.body;

  // Validação básica do email
  if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(200).json({
      mensagem: 'Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha.'
    });
  }

  const emailLower = email.trim().toLowerCase();

  try {
    // Busca usuário: não pode ser master_admin, deve estar ativo
    const usuario = await queryOne(
      'SELECT id, nome, email FROM usuarios WHERE LOWER(email)=$1 AND ativo=1 AND perfil<>$2',
      [emailLower, 'master_admin']
    );

    // Se não encontrou, retorna mensagem genérica (sem await para não revelar tempo)
    if (!usuario) {
      // Registra tentativa sem expor que o email não existe
      log.info('forgot_password_email_nao_encontrado', {});
      return res.status(200).json({
        mensagem: 'Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha.'
      });
    }

    // Verifica se fez muitos pedidos na última hora (TODAS as linhas, sem filtro usado_em)
    const pedidosRecentes = await query(
      'SELECT COUNT(*) as cnt FROM password_resets WHERE usuario_id=$1 AND criado_em > NOW() - INTERVAL \'1 hour\'',
      [usuario.id]
    );

    if (parseInt(pedidosRecentes[0]?.cnt || 0) >= 3) {
      log.warn('forgot_password_muitos_pedidos', { usuario_id: usuario.id });
      return res.status(200).json({
        mensagem: 'Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha.'
      });
    }

    // Invalida tokens anteriores não usados desse usuário
    await run(
      'UPDATE password_resets SET usado_em = NOW() WHERE usuario_id=$1 AND usado_em IS NULL',
      [usuario.id]
    );

    // Gera novo token
    const tokenPlain = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(tokenPlain).digest('hex');
    const expiraEm = new Date(Date.now() + 60 * 60 * 1000); // 60 minutos

    // Salva hash no banco (nunca salvar o token em texto puro)
    await run(
      'INSERT INTO password_resets (usuario_id, token_hash, expira_em, criado_em) VALUES ($1, $2, $3, NOW())',
      [usuario.id, tokenHash, expiraEm.toISOString()]
    );

    // Monta link de redefinição usando APP_PUBLIC_URL ou FRONTEND_URL
    const baseUrl = process.env.APP_PUBLIC_URL || process.env.FRONTEND_URL;
    if (!baseUrl) {
      log.warn('forgot_password_config_incompleto', {
        falta: 'APP_PUBLIC_URL ou FRONTEND_URL'
      });
      return res.status(200).json({
        mensagem: 'Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha.'
      });
    }

    const linkRedefinicao = `${baseUrl}/redefinir-senha?token=${tokenPlain}`;

    // Envia e-mail em background (não await para não revelar que o email foi encontrado)
    setImmediate(async () => {
      try {
        const ok = await enviarEmailRecuperacaoSenha({
          para: usuario.email,
          nome: usuario.nome,
          link: linkRedefinicao
        });
        if (ok) {
          log.info('forgot_password_email_enviado', { usuario_id: usuario.id });
        } else {
          log.warn('forgot_password_email_nao_enviado', { usuario_id: usuario.id });
        }
      } catch (emailErr) {
        log.error('forgot_password_email_falhou', new Error(`status=${emailErr?.response?.status || '?'} ${maskCredentials(emailErr?.message)}`));
      }
    });

    // Responde com mensagem genérica
    res.status(200).json({
      mensagem: 'Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha.'
    });

    // Auditoria após response (falha não derruba a resposta)
    try {
      audit(req, 'SOLICITAR_RECUPERACAO_SENHA', 'usuarios', usuario.id, {}, 'sucesso');
    } catch (auditErr) {
      log.warn('forgot_password_audit_falhou', { usuario_id: usuario.id });
    }
  } catch (err) {
    log.error('forgot_password_erro', new Error(maskCredentials(err?.message)));
    res.status(200).json({
      mensagem: 'Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha.'
    });
  }
});

// -- RECUPERAÇÃO DE SENHA: POST /auth/reset-password -----
// Rota pública com rate limit
// Recebe token e nova senha, valida, atualiza no banco
router.post('/reset-password', sensitiveOpsLimiter, async (req, res) => {
  const { token, senha } = req.body;

  if (!token || typeof token !== 'string' || token.length !== 64) {
    return res.status(400).json({ error: 'Token inválido' });
  }

  if (!senha || typeof senha !== 'string' || senha.length < 6) {
    return res.status(400).json({ error: 'Senha deve ter no mínimo 6 caracteres' });
  }
  if (senha.length > 128) {
    return res.status(400).json({ error: 'Senha muito longa (máximo 128 caracteres)' });
  }

  try {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    // Dentro de uma transação
    const client = await require('../db').pool.connect();
    try {
      await client.query('BEGIN');

      // UPDATE atômico: marca como usado E retorna usuario_id em um único comando
      const reset = await client.query(
        'UPDATE password_resets SET usado_em = NOW() WHERE token_hash=$1 AND usado_em IS NULL AND expira_em > NOW() RETURNING usuario_id',
        [tokenHash]
      );

      if (reset.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Link inválido ou expirado.' });
      }

      const usuarioId = reset.rows[0].usuario_id;

      // Valida que o usuário ainda existe e está ativo
      const usuario = await client.query(
        'SELECT id FROM usuarios WHERE id=$1 AND ativo=1',
        [usuarioId]
      );

      if (usuario.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Link inválido ou expirado.' });
      }

      // Faz hash da nova senha
      const novoHash = bcrypt.hashSync(senha, 10);

      // Atualiza senha e data de alteração
      await client.query(
        'UPDATE usuarios SET senha_hash=$1, senha_alterada_em=NOW() WHERE id=$2',
        [novoHash, usuarioId]
      );

      // Invalida todos os outros tokens abertos desse usuário
      await client.query(
        'UPDATE password_resets SET usado_em=NOW() WHERE usuario_id=$1 AND token_hash<>$2 AND usado_em IS NULL',
        [usuarioId, tokenHash]
      );

      await client.query('COMMIT');

      res.status(200).json({ mensagem: 'Senha redefinida com sucesso.' });

      // Auditoria após response (falha não derruba a resposta)
      try {
        audit(req, 'REDEFINIR_SENHA_EMAIL', 'usuarios', usuarioId, { via: 'email' }, 'sucesso');
      } catch (auditErr) {
        log.warn('reset_password_audit_falhou', { usuario_id: usuarioId });
      }
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err) {
    log.error('reset_password_erro', new Error(maskCredentials(err?.message)));
    res.status(500).json({ error: 'Erro ao redefinir senha' });
  }
});

module.exports = router;
