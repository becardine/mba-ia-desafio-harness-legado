# Balcão

Central de chamados com Express, Prisma, Postgres, React e Vite. O harness prepara o ambiente de cada agente e verifica as regras do projeto sem alterar o contrato HTTP.

## Como rodar

Pré-requisitos: Git, Docker com Docker Compose e Node.js LTS >=22.12. No Windows, use WSL e crie o clone e as worktrees com o Git do WSL; misturar worktrees criadas pelo Git Windows com o Git Linux produz caminhos de metadados incompatíveis.

Na raiz de um clone limpo:

```bash
npm run up
```

A subida instala as dependências pelos lockfiles, ativa o hook, inicia Postgres, aplica migrations e seed e inicia API, worker e front. A saída informa os endereços da API e do front, o banco e a pasta de anexos daquela cópia. Abra o endereço do front informado. Não é preciso copiar `.env` nem informar chave de IA.

```bash
npm run status
npm run up
npm run gates
npm run down
```

A segunda subida é idempotente. O encerramento preserva os dados e afeta somente os recursos iniciados para aquela cópia. A IA usa modo fake por padrão; o worker roda em processo separado.

Para desenvolver em paralelo, partindo da primeira cópia já ligada:

```bash
git worktree add -b codex/segunda-copia ../copia-b
cd ../copia-b
npm run up
```

Cada cópia informa suas próprias URLs. Use sempre as URLs da saída da cópia em que está trabalhando, inclusive ao testar a API. Derrube cada uma executando `npm run down` na respectiva raiz.

## Contas da seed

| Papel | E-mail | Senha |
| --- | --- | --- |
| admin | admin@balcao.dev | Admin@123 |
| atendente | agente@balcao.dev | Agente@123 |
| cliente | cliente@balcao.dev | Cliente@123 |

## Gates

`npm run gates` executa todas as verificações mesmo se alguma falhar. Ao final, lista uma linha por violação com a regra e o arquivo; dependência sem uso inclui também o nome do pacote. Qualquer falha resulta em código de saída diferente de zero.

| ID | Regra | Ferramenta |
| --- | --- | --- |
| G1 | Zero erros de tipo em API e web | TypeScript |
| G2 | Lint sem erros/warnings; variáveis/imports sem uso e any explícito proibidos | ESLint e typescript-eslint |
| G3 | Testes unitários `api/src/**/*.test.ts` passando | Vitest |
| G4 | HTTP não importa Prisma nem repositórios | Análise AST com TypeScript e resolução de módulos |
| G5 | Variáveis de ambiente só nas pastas config de API e web | Análise AST com TypeScript |
| G6 | Serviços não importam HTTP, Express ou Multer, nem tipos | Análise AST com TypeScript e resolução de módulos |
| G7 | OpenAI só é importado nas integrações da API | Análise AST com TypeScript |
| G8 | Web não importa arquivos da API, nem tipos | Análise AST com TypeScript e resolução de módulos |
| G9 | Nenhum ciclo de imports, inclusive de tipos | Grafo de dependências resolvidas |
| G10 | Nenhum arquivo, export, tipo ou dependência sem uso | Knip e grafo de assets do Vite |
| G11 | Nenhum comentário que suprima análise | Análise dos comentários com TypeScript |
| G12 | Domínio depende somente de domínio | Análise AST com TypeScript e resolução de módulos |
| G13 | Sem endereços locais fixos ou pasta temporária fixa de anexos fora da configuração | Análise de literais com TypeScript |

G11 protege os próprios gates e reforça a proibição de supressões do enunciado. As duas regras próprias são G12 e G13: G12 preserva a independência das regras e tipos do negócio; mover um erro HTTP para o domínio sem remover suas dependências apenas deslocaria o problema de camada. G13 protege o isolamento entre worktrees: uma chamada, upload ou download com URL local fixa pode atingir a cópia errada, mesmo com as portas dos servidores configuradas corretamente.

Os exemplos próprios ficam fora de `src`, são aplicados temporariamente e removidos ao terminar. Os comandos abaixo conferem que a regra esperada falhou e que o arquivo foi citado:

```bash
npm run gates:exemplo -- G11
npm run gates:exemplo -- G12
npm run gates:exemplo -- G13
```

O comando de exemplo retorna zero quando confirma que o gate falhou pela regra esperada e removeu a violação.

A análise de assets usa um build virtual do Vite, sem gravar a saída. Uma limitação conhecida é o possível falso positivo de arquivo órfão para recursos com `?inline` explícito em CSS ou HTML; imports JS com `?inline` e o inlining automático por tamanho estão cobertos. O front atual não usa o caso limitado.

Para testar os gates com as violações do kit original, use uma árvore Git limpa:

```bash
bash kit-gates/verificar.sh . "npm run gates"
```

O hook versionado em `.githooks/pre-commit` executa `npm run gates` antes de cada commit, incluindo tipos e lint. A subida ativa o hook automaticamente. Todos os commits deste trabalho incluem o trailer `Co-authored-by: Codex <noreply@openai.com>`.

## Verificação do contrato

Com a API e o worker ligados, use a suíte original sem modificá-la. Substitua `URL_DA_API` pela URL exibida por `npm run status` da cópia desejada:

```bash
npm --prefix blackbox ci
API_URL=URL_DA_API npm --prefix blackbox test
```

Repita contra a outra cópia. Os testes de integração continuam em `api/test/integration/` e exigem banco dedicado; não fazem parte dos gates obrigatórios. Os testes unitários não precisam de banco.

## Decisões

- Cada worktree tem identidade própria, derivada do caminho real, para seus recursos Compose. O script escolhe portas locais livres e registra o estado em `.balcao/state.json`; o banco fica na rede privada do Compose, os anexos em `.balcao/uploads/` e cada cópia tem seu worker. Nenhuma porta de outro projeto precisa ser liberada.
- A configuração da API concentra ambiente, CORS e armazenamento. A configuração do front concentra a URL usada nas chamadas, uploads e downloads.
- HTTP traduz requisições e respostas. Serviços recebem dados do negócio sem conhecer Express/Multer. Repositórios acessam Prisma; a composição injeta as dependências fora de HTTP.
- A integração de IA concentra o cliente OpenAI; o modo fake e os textos de resposta do contrato são preservados.
- Tipos substituem any; ciclos são quebrados; arquivos, exports e dependências realmente sem uso são removidos. Não há supressões nem exclusões de fontes para fazer os gates passarem.
- Seed idempotente preserva contas e não duplica os dados iniciais a cada subida.
- `AGENTS.md` é um índice curto; `CLAUDE.md` aponta para ele. Detalhes operacionais ficam aqui e os critérios completos em `ENUNCIADO.md`.
- Agentes trabalharam em worktrees separadas, com propriedade de arquivos delimitada e integração de commits revisada pelo coordenador.

## Registro de incidentes

Veja [docs/incidentes.md](docs/incidentes.md) para erros reais dos agentes, prevenção incorporada ao harness e commits correspondentes.

## Validação da entrega

Veja [docs/validacao.md](docs/validacao.md) para os resultados das duas worktrees, do blackbox oficial, do kit de gates, do hook e da revisão final.
