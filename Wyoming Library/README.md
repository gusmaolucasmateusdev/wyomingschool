# Wyoming Library — atualização editorial

Biblioteca estática da Wyoming School. Abra esta pasta no VS Code com Live Server ou execute `python3 -m http.server 8000` e abra http://localhost:8000. Para GitHub Pages, publique os arquivos na raiz do repositório. Não abra apenas o HTML pelo protocolo file://, pois o navegador pode bloquear a leitura dos arquivos JSON.

## Manutenção
- `data/vocabulary.json`: cada entrada precisa de um ID numérico único e estável, tradução, pronúncia aproximada, nível e categoria. Preserve os IDs já existentes para manter favoritos.
- `data/notes.json`: adicione novas notas com título, nível, descrição, corpo e pares de exemplos. O número identifica a série editorial.
- `data/collections.json`: as coleções SEE IT. LEARN IT. usam `kind: "series"`, `wordIds` com IDs do vocabulário e `images` com caminhos relativos. Coleções gerais usam categorias.
- `assets/logo.png`: logo da Wyoming School fornecida anteriormente.
- `assets/images/`: fotos de referência que Lucas enviou para produzir conteúdos da série. Confirme os direitos de reutilização e a atribuição antes de publicar o projeto em um site aberto.
- Navegador: áudio usa SpeechSynthesis com en-US, sem arquivos MP3; as vozes variam de acordo com o sistema.

## Conteúdo desta versão
- 1.000 entradas únicas (183 preservadas da etapa anterior + 817 novas), em 20 categorias. Níveis: A1 308, A2 322, B1 226 e B2 144. Inclui palavras, termos e expressões. As transcrições novas foram compostas em escrita aproximada para brasileiros; recomenda-se auditoria pedagógica contínua e escuta da voz em en-US.
- 8 temas recuperados da série Wyoming Notes 001–008 (explicações e exemplos adaptados para a web, não reprodução literal das artes). A confirmação de postagem foi recuperada para 001, 002, 003, 005 e 006; para os demais temas, a confirmação individual não foi recuperada.
- 7 notas complementares preservadas da primeira versão.
- 5 coleções da série See It. Learn It. com 65 termos/expressões associados (dois já constavam no dicionário). As listas de A Roadside Stop, Into the Wild e Beyond the Golden Gate podem estar incompletas em relação às artes originais; mantivemos os termos recuperados, com traduções e transcrições novas.
- 7 coleções temáticas complementares preservadas (a coleção genérica Into the Wild foi substituída pela versão fotográfica específica; as palavras existentes não foram removidas).
- Os níveis e as transcrições para brasileiros constituem sugestões pedagógicas, não classificação oficial CEFR de cada palavra.

## Wyoming Practice
- Acesse **Wyoming Practice** pelo menu lateral (Flashcards permanece separado).
- Modos: desafio misto, inglês → português, português → inglês, listening e completar expressões.
- Combine nível, categoria, quantidade de 5/10/15/20 questões ou somente palavras salvas. Se o filtro tiver menos itens, a sessão usa as entradas disponíveis. As palavras-alvo respeitam os filtros; as distrações podem ser escolhidas de outras categorias para evitar alternativas repetidas.
- O modo misto alterna as modalidades disponíveis; completar expressões só aparece quando há expressões no conjunto filtrado. A pontuação considera todas as questões, inclusive as puladas.
- O sistema fornece feedback após cada escolha, resultado, sequência de acertos e revisão de erros ou questões puladas. Uma sessão pausada pode ser retomada enquanto a página estiver aberta; as últimas 20 sessões concluídas são salvas localmente no navegador, sem autenticação.
- Para escuta, o áudio usa a mesma síntese de voz do dicionário. A disponibilidade depende do navegador e das vozes instaladas. Se a voz não funcionar, pule a questão ou escolha um modo sem listening.
- O motor e a interface ficam em `practice.js`. Para executar os testes com Node.js: `node --test tests/practice.test.cjs`.

## Wyoming Daily Challenge
- Uma edição diária de 10 questões, renovada à meia-noite de Belém (UTC−3). Todos os dispositivos que usam a mesma versão dos dados recebem as mesmas questões e alternativas, geradas pela data.
- O conjunto original de IDs 1–1000 é usado como base fixa. Para preservar as edições e a revisão, mantenha o conteúdo dessas entradas e o algoritmo de geração estáveis. Novos IDs não alteram esse conjunto.
- O desafio combina traduções e completar expressões, com áudio opcional no feedback. Não exige listening para que a disponibilidade de vozes de cada dispositivo não modifique as questões do dia.
- Cada resposta é salva localmente, permitindo pausar e continuar antes da virada do dia. Há um resultado oficial por dia no navegador, calendário dos últimos sete dias, sequência atual, maior sequência, histórico e revisão.
- O resultado pode ser compartilhado pelo menu nativo do dispositivo ou copiado como texto, sem expor as respostas. Não há cadastro, ranking global, validação antifraude ou sincronização entre aparelhos; limpar os dados do navegador remove o histórico.
- Testes: `node --test tests/*.test.cjs`.
