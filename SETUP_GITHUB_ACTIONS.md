# Setup GitHub Actions - Deploy Automático

## ✅ O que foi feito:

- ✅ Arquivo `.github/workflows/deploy.yml` já criado e pushed
- ✅ Vercel.json configurado no raiz
- ✅ Commits prontos para deploy

## 🔧 O que você precisa fazer:

### Passo 1: Pegar Vercel Token

1. Acesse: https://vercel.com/account/tokens
2. Clique "Create Token"
3. Nome: `GITHUB_ACTIONS`
4. Expiração: 90 dias (ou máximo)
5. Clique "Create"
6. **Copie o token** (mostrado uma única vez)

**Nota:** Pode fazer sem 2FA, login pode ser via GitHub

---

### Passo 2: Pegar Vercel IDs

Acesse: https://vercel.com/dashboard/chave10

1. **VERCEL_PROJECT_ID**: URL mostra algo como:
   ```
   https://vercel.com/seu-username/chave10
   ```
   Clique no projeto, vai para Settings → General
   "Project ID" está lá (copie)

2. **VERCEL_ORG_ID**: 
   ```
   https://vercel.com/account/settings/teams
   ```
   "Team ID" ou "Organization ID" (copie)

**Exemplo de valores:**
```
VERCEL_TOKEN=      xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
VERCEL_ORG_ID=     team_xxxxxxxx
VERCEL_PROJECT_ID: prj_xxxxxxxx
```

---

### Passo 3: Adicionar Secrets no GitHub

1. Ir para: https://github.com/flowny-2026/chave10/settings/secrets/actions

2. Clique "New repository secret" (3 vezes)

3. **Secret 1:**
   - Name: `VERCEL_TOKEN`
   - Value: (colar token do Passo 1)
   - Clique "Add secret"

4. **Secret 2:**
   - Name: `VERCEL_ORG_ID`
   - Value: (colar org ID do Passo 2)
   - Clique "Add secret"

5. **Secret 3:**
   - Name: `VERCEL_PROJECT_ID`
   - Value: (colar project ID do Passo 2)
   - Clique "Add secret"

**Depois de adicionar:** devem aparecer 3 secrets verdes ✅

---

### Passo 4: Testar

1. Vá para: https://github.com/flowny-2026/chave10/actions

2. Vá até "Actions" no menu
   - Deve aparecer workflow "Deploy Frontend to Vercel"

3. Se não tiver rodado ainda, force manualmente:
   - Clique em "Deploy Frontend to Vercel"
   - Clique "Run workflow"
   - Aguarde 2-5 minutos

4. Se ficar verde ✅ → Deploy funcionou!

---

## ✅ Pronto!

A partir de agora:
- **Toda vez que você faz push** para `main` ou `master`
- **GitHub Actions automaticamente faz deploy** para Vercel
- **Sem precisar fazer nada**

---

## Se der erro:

### Erro: "Invalid token"
→ Token do Passo 1 está errado ou expirado
→ Criar novo token

### Erro: "Project not found"
→ VERCEL_PROJECT_ID está errado
→ Verificar em https://vercel.com/dashboard

### Erro: "Cannot access org"
→ VERCEL_ORG_ID está errado
→ Verificar em https://vercel.com/account/settings/teams

### Workflow não rodou
→ Pode levar até 1 minuto para aparecer em Actions
→ Ou fazer push de novo commit

---

## Depois que tudo funcionar:

Você pode:
- Remover o webhook antigo do Vercel (se tiver)
- Nunca mais se preocupar com deploy manual
- Cada push = deploy automático ✅

---

## Próximo passo:

1. Faça os passos 1-3 acima
2. Teste no Passo 4
3. Se der verde → **PRONTO!** 🎉
4. Volta aqui e me avisa quando funcionar

---

## Links Rápidos

- Vercel Tokens: https://vercel.com/account/tokens
- Vercel Dashboard: https://vercel.com/dashboard
- GitHub Secrets: https://github.com/flowny-2026/chave10/settings/secrets/actions
- GitHub Actions: https://github.com/flowny-2026/chave10/actions
