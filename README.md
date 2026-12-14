# Painel GEC

Aplicação de análise de custos por unidade de saúde da SES Goiás. O front-end usa React e Vite. As funções do Netlify controlam os acessos e a importação do Excel para o Netlify Blobs.

## Publicar pelo GitHub

1. No Netlify, escolha **Add new project → Import an existing project → GitHub** e selecione **RafaelHirt/painel_gec**. Autorize o aplicativo do Netlify para esse repositório se necessário.
2. Selecione `main`. Deixe a base na raiz. O arquivo `netlify.toml` define Node 24, comando `npm run build`, publicação de `dist` e funções em `netlify/functions`.
3. Configure as variáveis abaixo no projeto do Netlify, no contexto de produção, disponíveis para **Functions**. Marque senha e link como secretos. Faça o deploy após salvar. Evite expor segredos e dados de produção a deploys de branches e contribuições externas.
4. Entre com a conta administrativa inicial. Confira a última importação em **Configurações → Atualizar agora** e abra o histórico da função `atualizar` no Netlify para verificar as execuções agendadas. Use **Novo usuário** para criar acessos.

| Variável | Valor |
| --- | --- |
| `GEC_SHAREPOINT_URL` | Link original de compartilhamento de leitura de Dados GEC.xlsx no SharePoint de Goiás, acessível pelo servidor sem login interativo. |
| `GEC_ADMIN_EMAIL` | E-mail do primeiro administrador. |
| `GEC_ADMIN_PASSWORD` | Senha inicial exclusiva de pelo menos 12 caracteres. |

Não use o prefixo `VITE_` nessas variáveis. Não inclua a planilha, o link ou as senhas no Git. Quem recebe um link de compartilhamento anônimo pode acessar o arquivo diretamente, independentemente do login do painel. Restrinja sua circulação e siga as regras de acesso da organização.

Após a criação da primeira conta, o cadastro persistido passa a definir os acessos. Troque a senha pelo menu de perfil e remova as duas variáveis de inicialização após confirmar o novo login. Mudar as variáveis não redefine a senha de uma conta existente. Mantenha pelo menos um administrador com acesso.

- **Leitor** consulta todas as unidades, abre competências no gráfico e exporta os dados filtrados.
- **Administrador** também cadastra, desativa e reativa contas e atualiza a planilha. Desativar uma conta revoga suas sessões.
- Contas criadas em **Configurações** recebem uma senha temporária. No primeiro acesso, leitores e administradores precisam definir uma senha diferente com pelo menos 12 caracteres. Até lá, a API bloqueia os dados e as funções administrativas. Sair ou recarregar a página mantém a exigência. O administrador inicial do Netlify e as contas anteriores à implantação dessa regra mantêm seus acessos.
- Senhas são armazenadas como hashes scrypt com sal aleatório. Os cookies de produção são seguros e HttpOnly. As sessões duram oito horas. Cinco erros consecutivos bloqueiam a conta por 15 minutos.

## Dados e atualização

O comparativo **Receita total x custo realizado** subtrai o custo da receita em cada mês e no período filtrado. A diferença positiva indica superávit, a negativa indica déficit e a diferença zero indica equilíbrio. O saldo financeiro inclui também as glosas e os outros descontos da planilha.

A função agendada roda no deploy de produção diariamente às 09:00 UTC (06:00 em Brasília). O primeiro acesso autenticado importa a planilha se não houver cópia. Após a importação, o navegador consulta a cópia do servidor a cada 15 minutos. Falhas de download ou validação preservam a última cópia válida. Mais de 36 horas sem atualização geram aviso.

A importação lê a aba `Planilha1` e os cabeçalhos definidos em `server/sheet.ts`. A competência vem de **Mês/Ano** e usa **Ano** e **Mês** quando a data não está disponível. Espaços são removidos nas extremidades e as duas grafias de P. Goianésia são unificadas. Aditivo e vigência no topo são os últimos informados para a unidade. O detalhe de cada mês mostra o termo histórico.

O painel soma em centavos os valores salvos no Excel, inclusive os resultados das fórmulas de **Total Custeio** e **Saldo**. Salve o arquivo após recalcular as fórmulas. A receita inclui custeio, piso de enfermagem, rendimentos, doação e ressarcimento. O saldo desconta custo realizado, glosas e demais descontos conforme a planilha. A linha tracejada usa os valores numéricos de **Termo Aditivo em andamento**. Os relatórios podem diferir de versões anteriores do Power BI.

## Desenvolvimento

Use Node 24 e execute na raiz do repositório.

```sh
npm ci
npm test
npm run build
npm run dev
```

O servidor de desenvolvimento escuta em 127.0.0.1 na porta 3000. Sem credenciais administrativas, o Vite oferece um administrador local. Não exponha o servidor de desenvolvimento à internet. Para reproduzir o login de produção, configure as duas variáveis administrativas antes de iniciar uma base local nova. As contas e os dados locais ficam em `.gec/`, fora do Git e do diretório publicado.

O Vite aceita variáveis de ambiente ou `.env.local`. Sem URL e sem cópia local, o desenvolvimento com administrador local mostra uma demonstração identificada com números fictícios. Para importar a planilha, forneça `GEC_SHAREPOINT_URL` no ambiente e rode `npm run sync` ou use a atualização manual em Configurações. Os testes usam dados sintéticos e o emulador local do Netlify Blobs.
