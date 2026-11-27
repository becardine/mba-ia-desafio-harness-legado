# Validação da entrega

Execução em 27/11/2026, Ubuntu no WSL, Node.js 22.12 e Docker Compose. Três agentes implementaram ambiente, gates e refatoração em worktrees separadas; revisores independentes conferiram cada escopo e o conjunto integrado.

## Resultados

| Verificação | Resultado |
| --- | --- |
| Subida a partir de clone limpo | API, worker, front e Postgres operacionais, migrations e seed aplicadas |
| Segunda subida sem desligar | Sucesso; portas e registros da seed preservados |
| Duas worktrees simultâneas | Quatro portas, dois bancos/volumes, dois workers e duas pastas de anexos distintos |
| Contas da seed | Três papéis autenticados nas duas cópias |
| Triagem independente | Financeiro/Urgente na A em 2,1 s; Técnico/Média na B em 0,8 s |
| Isolamento de chamados/anexos | Chamado da A ausente da B; arquivo presente somente na pasta da A |
| Blackbox oficial na A | 51/51 testes, oito arquivos, 28,14 s |
| Blackbox oficial na B | 51/51 testes, oito arquivos, 34,48 s |
| Desligar B e manter A | A respondeu com banco saudável; B voltou com portas e dados preservados |
| Gates G1–G13 | Passaram na árvore integrada |
| Testes do harness | 13/13 passaram |
| Kit original | 19/19 violações barradas, sem casos pulados, linha de base verde |
| Exemplos G11/G12/G13 | Violação identificada com ID e arquivo; exemplos removidos ao terminar |
| Hook Git | Bloqueou commits reais por TS2322 e variável sem uso |
| Documentação | AGENTS com 51 linhas; comandos/caminhos conferidos; três incidentes com commits existentes |
| Coautoria | Todos os commits deste trabalho contêm o trailer solicitado |
| Encerramento | Ambas as cópias sem containers ou redes; volumes preservados |

## Contrato e navegador

A suíte foi obtida do repositório oficial no commit `e515681c6173ac8e22b46f5ca3cadf052adc2c71`. As pastas `blackbox/` e `kit-gates/` permanecem idênticas à base.

A coordenação verificou o login de cliente no navegador nas duas cópias, abriu chamados e observou a triagem em cada uma. O chamado criado na A não apareceu na lista da B. O arquivo enviado pelo front da A e baixado pelo botão da tela teve SHA-256 idêntico ao original; seu conteúdo foi localizado apenas na pasta da A.

O ambiente e o contrato foram exercitados no commit `8aa4ca5`. A verificação final de gates e os 13 testes do harness foram executados no commit `a298973`, que acrescenta apenas correções de ferramentas. A API, o front e o worker não tiveram alterações de comportamento nesse intervalo.

## Revisões e limitações

As revisões corrigiram a divergência entre localhost e a publicação IPv4, restauraram a asserção da classe dos erros de autenticação e ampliaram os gates para declarações próprias, imports JSDoc, JSON importado, membros de namespace/enum, formas alternativas de acesso ao ambiente e assets órfãos.

Ficou registrado um achado menor, sem impacto no front atual: `?inline` explícito em recursos de CSS ou HTML pode gerar um falso positivo de arquivo órfão em G10. Imports JS com `?inline` e o inlining automático por tamanho estão cobertos. Essa limitação também consta no README.

## Reproduzir

Os comandos de operação e os exemplos próprios estão no [README](../README.md). O [enunciado](../ENUNCIADO.md) contém o fluxo integral do avaliador.

Logs locais preservados da sessão: `/tmp/balcao-harness-acceptance.7bByBU` para ambiente/blackbox/hook/navegador e `/tmp/kit-gates.sqF3U7` para o kit definitivo. Esses arquivos temporários não são dependências da entrega.
