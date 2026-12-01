# 🚀 Deploy - Chave 10

## **ÚNICA FORMA DE DEPLOY**

```bash
git add .
git commit -m "descrição das alterações"
git push origin main
```

A Vercel detecta automaticamente e publica em ~2 minutos.

---

## ❌ **NÃO USE:**

- `vercel deploy` ou `vercel --prod` (CLI local)
- Scripts `.bat` ou automações locais
- Deploy manual pelo painel da Vercel
- Os scripts em `_old/` estão desativados

---

## ✅ **Verificar antes de fazer push:**

```bash
# 1. Verificar se tudo está pronto
npm run predeploy

# 2. Build local para testar
npm run build

# 3. Se tudo OK, fazer push
git push origin main
```

---

## 🔍 **Verificar se deploy funcionou:**

```bash
# Aguarde ~2 minutos após o push, depois:
npm run verify-deploy
```

Ou acesse:
- https://vercel.com/flowny-2026s-projects/chave10/deployments
- https://www.chave10.tech

---

## 📋 **Checklist de Deploy**

Antes de `git push origin main`:

- [ ] Código compila? `npm run build`
- [ ] Alterações commitadas? `git status`
- [ ] Branch main? `git branch`
- [ ] Versão atualizada em `package.json`? (se nova feature)

Após push:

- [ ] Aguardar ~2 minutos
- [ ] Verificar deploy: https://vercel.com/flowny-2026s-projects/chave10/deployments
- [ ] Testar em produção: https://www.chave10.tech
- [ ] Verificar versão no rodapé (canto inferior direito)
- [ ] Testar em aba incógnita (Ctrl+Shift+N)

---

## 🐛 **Se o sistema não atualizar:**

1. **Limpar cache do browser:**
   - `Ctrl + Shift + R` (ou `Cmd + Shift + R` no Mac)
   - Ou DevTools → Network → "Disable cache" → Reload

2. **Limpar Service Worker:**
   - F12 → Application → Service Workers → Unregister
   - Storage → Clear site data

3. **Verificar se bundle mudou:**
   ```bash
   npm run verify-deploy
   ```

4. **Conferir versão:**
   - Olhe o canto inferior direito da tela
   - Deve mostrar: `v2.3.0 · abc1234 · 25/01/2026 15:30`

---

## 🔐 **Integração Git**

A Vercel está conectada diretamente ao repositório GitHub.

**Não use GitHub Actions** - há um workflow desativado em `.github/workflows/vercel-deploy.yml.disabled`

Se precisar reativar GitHub Actions, renomeie para `.yml` e desative a Git Integration na Vercel.

---

## 📞 **Problemas?**

1. Verificar logs na Vercel: https://vercel.com/flowny-2026s-projects/chave10/deployments
2. Ver commits: `git log --oneline -5`
3. Ver diferenças: `git diff origin/main`
