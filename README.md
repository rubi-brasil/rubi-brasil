# LP Rubi

Reprodução de https://plataforma.rubibrasil.com.br/ e `/obrigado`, usando a
organização estática da `lp-incricao-oberdan`: HTML, CSS, JavaScript, servidor
Node e build para Vercel, sem dependências de runtime.

## Executar

```sh
npm start
```

Abra http://localhost:4174. A confirmação fica em http://localhost:4174/obrigado.
Use `PORT=4180 npm start` para trocar a porta.

```sh
npm run build
```

O build publica as duas páginas, CSS, JavaScript e assets em `public/`.
No Vercel, importe o repositório `webinar-unlimited/lp-rubi` e mantenha o
diretório raiz como `.`. `vercel.json` configura o build e a rota `/obrigado`.

## Fluxo de inscrição

`POST /api/inscricao` valida o formulário e encaminha a inscrição ao webinário
Studio Seller configurado por variável de ambiente. O servidor local
(`server.mjs`) e a função Vercel (`api/inscricao.js`) compartilham a integração
em `lib/registration.js`. A resposta de sucesso exige os identificadores de
inscrição retornados pelo serviço; não há fallback para inscrição simulada.
Confirmada a inscrição, o navegador segue para `/obrigado`; em erro, o formulário
mostra uma mensagem amigável e permite nova tentativa.

### Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `STUDIO_SELLER_API_KEY` | sim | Chave da Conexão externa do webinário. Somente servidor, nunca nos arquivos públicos. |
| `STUDIO_SELLER_WEBINAR_ID` | não | `webinarPublicId`. Padrão: `ca9b2d0f-d522-4d9c-a3de-0d7771673354`, o webinário da Rubi em produção. |
| `STUDIO_SELLER_API_URL` | não | Base da API. Padrão: `https://api.studioseller.com.br`. |

Em produção basta `STUDIO_SELLER_API_KEY`, como variável **Sensitive** em
**Production** no projeto Vercel. Sem ela a rota responde 503 e nenhuma chamada
externa acontece. As outras duas só servem para apontar a LP para outro
webinário ou ambiente (ex.: dev). Para desenvolvimento, use um `.env.local` ignorado pelo Git
(permissões 600) e `node --env-file=.env.local server.mjs`. Veja `.env.example`.

### Dados enviados

O backend recebe `POST {API}/public/webinars/{STUDIO_SELLER_WEBINAR_ID}/register`
com `Authorization: Bearer <chave>` e corpo:

```json
{
  "email": "voce@email.com",
  "name": "Nome Completo",
  "phone": "+5511999999999",
  "whatsappOptIn": true,
  "utmSource": "ig",
  "fields": {},
  "landingUrl": "https://plataforma.rubibrasil.com.br/?affiliate=5567983&utm_source=ig"
}
```

O telefone brasileiro vai com prefixo `+55`. O `whatsappOptIn` é definido pelo
servidor e enviado sempre como `true`. O `landingUrl` é a URL completa da página
em que o lead está (`window.location.href`), com **todos** os parâmetros de query
— nenhum é filtrado, e é o servidor do Studio que extrai e guarda a query. O
servidor aceita apenas URLs http/https de até 4096 caracteres; um valor inválido
é descartado em silêncio e nunca bloqueia a inscrição. O `utmSource` vem do
`utm_source` da própria URL, com `landing-page` como padrão.

Erros externos são tratados sem repassar dados sensíveis. Há timeout de oito
segundos e não há repetição automática de pedidos de inscrição.

### Verificação

`npm test` executa `node --test tests/registration.test.mjs`. Os testes usam
respostas simuladas e não criam inscrições no Studio Seller.

## Assets e visual

- Imagens originais baixadas em `assets/`: logo, arte mobile e linha de produtos.
- Sora e Inter servidas localmente em WOFF2, com os caracteres de português.
- `assets/sources.json` registra as URLs de origem.
- Desktop: hero em duas colunas. Abaixo de 1024px: arte mobile e formulário.
- FAQ com abertura exclusiva e navegação por teclado.
- Fundo, bordas douradas, degradês e animações seguem a referência; a preferência
  de movimento reduzido desativa animações e rolagem suave.

Os arquivos-fonte são `index.html`, `obrigado.html`, `styles.css` e `app.js`.
Edite esses arquivos e execute o build novamente; `public/` é gerado.
