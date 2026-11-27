# Balcão — entrada para agentes

Leia este índice antes de editar. Responda em português.

## Ambiente local

- Pré-requisitos: Node.js LTS >=22.12, Docker com Compose e Git.
- No Windows, execute os comandos no WSL, em clone criado pelo Git do WSL.
- `npm run up`: instala dependências, ativa o hook e sobe banco, seed, API, worker e front.
- `npm run up` pode ser repetido; mostra URLs, banco e pasta de anexos da cópia.
- `npm run status`: consulta os recursos desta cópia.
- `npm run down`: encerra apenas os recursos desta cópia, preservando os dados.
- `npm run gates`: executa G1–G13 e lista todas as violações antes de sair.
- Não encerre processos de terceiros para liberar portas.

## Contrato e camadas

- Preserve rotas, corpos, status, códigos de erro e comportamento do front.
- HTTP depende de serviços; não importa Prisma nem repositórios.
- Serviços não dependem de HTTP, Express ou Multer, nem por imports de tipo.
- Domínio depende apenas de domínio; composição das dependências fica fora de HTTP.
- `api/src/repositories/`: persistência; `api/src/integrations/`: cliente de IA.
- Configuração fica em `api/src/config/` e `web/src/config/`.
- Não fixe URLs locais ou pasta temporária de anexos fora da configuração.
- O front não importa arquivos da API, nem tipos. Não crie ciclos.
- IA fake é o padrão. Worker permanece separado da API.
- Sem supressões, arquivos excluídos para ocultar erros ou consumo artificial de código morto.
- Preserve pastas e entradas fixas especificadas em `ENUNCIADO.md`.

## Contas da seed

| Papel | E-mail | Senha |
| --- | --- | --- |
| admin | admin@balcao.dev | Admin@123 |
| atendente | agente@balcao.dev | Agente@123 |
| cliente | cliente@balcao.dev | Cliente@123 |

## Trabalho com agentes

- Use uma worktree por agente e delimite a propriedade dos arquivos antes de delegar.
- Não reverta alterações de outro agente. Integre e revise os commits antes de concluir.
- Rode os gates e o blackbox original; consulte o procedimento no `README.md`.
- Todos os commits deste trabalho devem conter `Co-authored-by: Codex <noreply@openai.com>`.
- Registre erros reais e a prevenção no harness em `docs/incidentes.md`, com hash existente.

## Detalhes

- `README.md`: operação, regras, exemplos de violações e decisões.
- `ENUNCIADO.md`: contrato e fluxo completo do avaliador.
- `kit-gates/README.md`: como testar se os gates detectam desvios.
- `docs/superpowers/plans/2026-11-27-harness.md`: divisão de tarefas e verificações.
