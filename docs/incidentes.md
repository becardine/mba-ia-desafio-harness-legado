# Incidentes e evolução do harness

Durante o trabalho, agentes atuaram em worktrees separadas para ambiente, gates e refatoração. As entradas abaixo registram erros observados e as mudanças que ajudam o próximo agente a evitá-los. Os hashes pertencem ao histórico integrado deste fork.

## 1. Presença do pacote confundida com Prisma Client gerado

**O que aconteceu:** o agente de gates tratou a existência de `node_modules/.prisma/client/index.d.ts` como evidência suficiente de geração do cliente. A primeira checagem de tipos encontrou um stub e erros TS2305 para modelos como `User` e `Attachment`, apesar de as dependências estarem instaladas. Gerar o cliente explicitamente eliminou esses erros de infraestrutura.

**Mudança no harness:** a subida executa `prisma generate` com o diretório de trabalho em `api/` após instalar as dependências do host. O Prisma usado pelos gates passa a estar preparado, além do cliente gerado na imagem Docker. G1 continua verificando os tipos em todas as execuções.

**Commit:** `93060d4` — `fix: generate Prisma Client for local gates`.

## 2. Código gerado tratado como código morto

**O que aconteceu:** após um build válido do front, o agente de refatoração encontrou G10 apontando `web/dist/assets/index-*.js` como arquivo sem uso. A configuração inicial do Knip varria a saída de build por usar análise sem gitignore. Uma conferência adicional do agente de gates revelou que uma folha CSS órfã também não era detectada. A suspeita inicial de que G2 analisava o bundle foi descartada: no comando oficial, a lista de fontes do lint já estava correta.

**Mudança no harness:** o Knip exclui apenas as pastas de saída `dist/` na raiz das aplicações e analisa CSS com o preprocessador do Vite. Os testes confirmaram que um arquivo em `web/src/dist/` continua analisado, CSS órfã falha e uma folha usada por `@import url(...)` não é acusada. Nenhum arquivo de `src` foi excluído.

**Commit:** `4718d8b` — `Verifica folhas de estilo sem acusar bundles gerados`.

## 3. URLs localhost com publicação somente IPv4

**O que aconteceu:** o agente de ambiente reservou e publicou portas em `127.0.0.1`, mas anunciou URLs com `localhost`. A revisão independente mostrou que um processo ouvindo apenas em `::1`, na mesma porta, poderia receber a requisição de um cliente que resolvesse localhost para IPv6. O teste focal reproduziu a diferença entre o endereço anunciado e o bind real.

**Mudança no harness:** os endereços exibidos, `WEB_ORIGIN` e `VITE_API_URL` usam `127.0.0.1`, em coerência com a reserva e a publicação de portas. O teste focal com servidores IPv4 e IPv6 na mesma porta confirmou o destino correto, e a configuração renderizada do Compose confirmou as duas origens.

**Commit:** `58cb3e5` — `fix: advertise the IPv4 addresses used by the harness`.

## Aprendizados da primeira subida

A execução original também encontrou a porta 5432 ocupada por outro projeto e a segunda seed falhou com Prisma P2002 por e-mail duplicado. O ambiente isolado e a seed idempotente tratam essas condições. O script verifica Node >=22.12 antes da instalação, pois a versão 22.6 do WSL produziu avisos de engine incompatível para as versões do Vite e Vitest do projeto.
