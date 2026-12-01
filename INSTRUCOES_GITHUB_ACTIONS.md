# ⚠️ INSTRUÇÕES: Desativar GitHub Actions

## **ANTES DE EXECUTAR:**

Você precisa confirmar que a Vercel está conectada ao repositório GitHub.

### **Como verificar:**

1. Acesse: https://vercel.com/flowny-2026s-projects/chave10
2. Vá em **Settings** → **Git**
3. Veja se aparece:
   - ✅ **Connected to GitHub:** `flowny-2026/chave10`
   - ✅ **Production Branch:** `main`

### **Se estiver conectado:**

Execute este comando para desativar o GitHub Actions:

```bash
cd "C:\Users\wall_\Desktop\Projetos\CHAVE 10"
git mv .github/workflows/vercel-deploy.yml .github/workflows/vercel-deploy.yml.disabled
git commit -m "chore: Disable GitHub Actions (using Vercel Git Integration)"
git push origin main
```

### **Se NÃO estiver conectado:**

**NÃO DESATIVE O GITHUB ACTIONS!**

Ele é a única forma de deploy automático funcionando.

Nesse caso, você precisa:
1. Conectar repositório na Vercel (Settings → Git → Connect Git Repository)
2. Depois desativar o GitHub Actions

---

## **Por que desativar?**

Atualmente você pode ter **2 deploys** acontecendo ao mesmo tempo:
1. Vercel Git Integration (automático ao push)
2. GitHub Actions (workflow manual)

Isso causa:
- Deploy duplicado (gasta recursos)
- Pode causar race condition (qual deploy "vence"?)
- Logs confusos

**Solução:** Manter apenas **Vercel Git Integration** (mais simples e confiável).

---

## **Como saber se há deploy duplicado?**

Faça um push e veja:
1. https://vercel.com/flowny-2026s-projects/chave10/deployments
2. https://github.com/flowny-2026/chave10/actions

Se aparecer deploy nos dois lugares = há duplicação.
