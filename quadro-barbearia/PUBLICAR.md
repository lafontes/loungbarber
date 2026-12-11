# Publicar a Quadro Barbearia na Vercel

Abra esta pasta no VS Code. Esta distribuição mantém a vitrine, o painel e as regras da versão 6. A Vercel hospeda as páginas e a API. O Turso, disponível no Marketplace da Vercel, fornece o banco SQLite remoto. As fotos enviadas pelo painel continuam persistidas no banco. A instalação dispensa Worker, D1 e Wrangler.

## 1. Crie o projeto e conecte o banco

1. Envie esta pasta ao seu repositório Git. Use esta pasta como Root Directory na Vercel.
2. Importe o repositório na Vercel. O arquivo vercel.json configura a vitrine, o painel e as rotas da API. Use Node.js 24 no projeto.
3. No Marketplace da Vercel, instale Turso e conecte um banco novo ao projeto. Confirme que o ambiente Production recebeu TURSO_DATABASE_URL e TURSO_AUTH_TOKEN. Caso a integração use outros nomes, cadastre estas duas variáveis com a URL e o token do banco. O token deve ter permissão de escrita. Preserve os valores no servidor.

## 2. Crie as tabelas e o primeiro acesso

No PowerShell integrado ao VS Code, execute npm ci. Depois, preencha a URL do Turso e use as entradas protegidas do PowerShell para informar token e senha. Troque o e-mail pelo do dono da barbearia.

```powershell
npm ci
$env:TURSO_DATABASE_URL = Read-Host "URL do banco Turso"
$token = Read-Host "Token de escrita do banco" -AsSecureString
$senha = Read-Host "Senha nova do administrador (12 ou mais caracteres)" -AsSecureString
$env:TURSO_AUTH_TOKEN = [System.Net.NetworkCredential]::new('', $token).Password
$env:QUADRO_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $senha).Password
try {
    node scripts/init-vercel.mjs dono@exemplo.com
} finally {
    Remove-Item Env:TURSO_DATABASE_URL, Env:TURSO_AUTH_TOKEN, Env:QUADRO_ADMIN_PASSWORD
}
```

O script informa as migrações aplicadas e confirma a criação do administrador. Se rodar de novo com o mesmo banco e e-mail, ele preserva a senha que já existe. A URL e o token devem apontar para o mesmo banco que a Vercel usa em Production.

## 3. Publique e confira

Na Vercel, publique ou faça Redeploy depois de configurar as variáveis. Abra a URL do projeto e confira a vitrine. Acrescente /admin e entre com o acesso criado. Em Catálogo e estoque, publique um produto e informe o saldo. Configure os barbeiros e seus números de WhatsApp. Faça uma reserva e acompanhe uma venda até a atualização do estoque.

Cada instalação atende uma barbearia. Use um projeto e um banco por cliente. O banco novo começa com as tabelas e o acesso inicial. Os dados de uma instalação anterior no D1 exigem migração à parte.
