# Arquitetura da jornada da paciente

## Continuidade depois do preço e atalhos de contato · 17/12/2026

A entrada da Bruna e appointment-suggestions reconhecem um pedido afirmativo de horários imediatamente após a tarifa presencial em uma conversa inicial curta. O vínculo exige uma fala anterior da Bruna, intervalo válido, atendimento da Amanda e os vetos habituais. A preferência segue para conferência humana e não autoriza oferta de vaga. O encaminhamento depende de alerta e compromisso registrados. Perguntas delimitadas sobre o valor já informado usam a revisão administrativa.

CentralAtendimento projeta sinais na fila de revisão sem escrever na origem. A indicação de agendamento sem registro exige conciliação humana. Um horário repetido na promessa de conferência não representa oferta. O atalho interno dos artigos leva à área de contato existente, sem criar novos links de WhatsApp ou emitir conversões.

## Textos das retomadas por dúvida · 17/12/2026

Em Retomadas.gs, textoPorDuvidaRetomada_ refina uma sugestão existente após a verificação do modelo automático. Usa a última entrada relevante, sem copiar texto livre. Mantém o original quando a entrada é automática ou não há sinal específico. A nova sugestão passa novamente pelo veto de repetição. Perguntas explícitas como “quanto custa” em conversas autorais encaminham rascunhos existentes à revisão da equipe, como as demais dúvidas de preço. Não altera o número de etapas ou a janela de envio.

## Retomadas comerciais e agenda · 17/12/2026

A regra de impedimento comercial é espelhada em `Retomadas.gs` e `scheduled-followup-context-review.mjs` e comparada por testes. A Central examina o histórico carregado antes de preparar o recorte. O endpoint verifica o histórico recebido antes de limitar os dados da revisão semântica. O veto vale também para aprovação anterior e não substitui a verificação de recibos. A consulta de status e o fluxo de cuidado permanecem separados.

Uma declaração de agendamento suspende a abordagem comercial sem alterar o cadastro. Agradecimentos não reabrem uma pausa. Uma nova solicitação pode mudar o assunto, mas não remove uma recusa de contato. A limitação permanece quando o histórico de origem não contém o aviso.

## Agendamento e valor da consulta · 17/12/2026

A propriedade `visitRequested` identifica o prefixo afirmativo completo em `appointment-suggestions.mjs`. A entrada da Bruna pode associar a pergunta final sobre o valor da consulta à mesma preferência manual. A referência de preço permanece sujeita aos critérios de revisão vigentes. A pergunta de preço não autoriza oferecer nem reservar horários.

## Revisão da referência de preço com oferta de fotos · 17/12/2026

O módulo surgical-price-review usa a explicação aprovada de lifting facial para o pedido geral de informações e só marca essa parte como coberta quando a inclui. Para uma prévia integral, a revisão semântica confere o conjunto. Para a prévia parcial de preço, a Bruna redige apenas a introdução e o sistema anexa os valores autorizados. Cada caminho exclui a instrução do outro. Permanecem a validação financeira, o veto humano e o controle final de saída. O diagnóstico local detalha a cobertura por indicadores sem armazenar mensagens ou respostas livres.

## Pedidos de primeira consulta com preferência de horário · 17/12/2026

`marketing-prefill.mjs` separa a referência final de área apenas para ler um pedido afirmativo completo. O texto registrado e a atribuição seguem independentes. Em `appointment-suggestions.mjs`, `requestedWindow` devolve campos limitados e só aceita duas alternativas quando o consumidor habilita essa leitura. A marca `reviewOnly` impede converter os novos formatos em ofertas automáticas. As regras de duração, agenda, reserva e confirmação permanecem as mesmas.

Em `ycloud-webhook.mjs`, a resposta sobre o encaminhamento exige registro do compromisso e entrega do alerta. Um pedido novo destinado à equipe sem horário interpretável nem consulta automática da agenda segue para conferência interna. Se faltar recibo, o processamento permanece incompleto. Sem fila persistente, a entrada devolve HTTP 503. Na recuperação em segundo plano, o mesmo evento com compromisso de agenda pendente pode consultar o recibo persistente. Uma entrega incerta não autoriza reenvio. Um compromisso de outra oportunidade não serve como prova para esse evento.

## Forma de tratamento no histórico integral · 17/12/2026

O módulo profile-name resolve a preferência apenas para a resposta. O adaptador openai-shadow lê o contexto da oportunidade e do profissional atuais, sem ampliar as janelas operacionais de agendamento, consentimento ou entrega. A recuperação de uma preferência antiga exige histórico íntegro, um pedido atual e evidência da própria pessoa. Uma correção posterior, dados incompletos ou possível contato compartilhado impedem reutilizar a informação antiga.

A prévia de consulta e a seleção de cópia aprovada em semantic-reply-policy usam o mesmo vocativo. A confirmação da decisão e a proteção de fatos continuam obrigatórias. O diagnóstico local usa indicadores fechados. O ensaio hospedado mantém a interrupção na primeira reprovação.

## Conferência do histórico do WhatsApp · 17/12/2026

ConversationArchive registra apenas a referência e o resumo criptográfico de cada entrada de texto depois da releitura do arquivo privado. ArchiveReconciliation confere o histórico em separado. A rotina começa desligada. Uma publicação isolada não instala o acionador nem inicia reparos.

- Após autorização própria, configurar a propriedade LIV_ARCHIVE_CHECK_MODE em `audit` e executar instalarConferenciaArquivo_ no editor. Confirmar um único acionador de conferirHistoricoArquivado a cada 15 minutos. A auditoria atualiza a sinalização e seus controles internos. O histórico permanece intacto.
- A fila de recibos aguarda 30 minutos. A leitura complementar da pasta cobre inicialmente os sete dias anteriores à margem de espera e depois avança por data de modificação, com páginas de 20 arquivos. Uma lacuna antiga sem recibo autenticado exige conferência humana. Identificar o arquivo pelo prefixo da revisão no cabeçalho Fila. O horário usa São Paulo. O aviso vermelho inclui até 30 detalhes, saldo adicional e atraso superior a 45 minutos. Conferir permissões do Drive, horários, falhas, volume e tempo sob trava antes de qualquer liberação.
- Somente com autorização adicional, usar `repair`. A rotina relê arquivo, hash, IDs, rotas, oportunidade aberta preexistente e linha visível. Conflitos e dados insuficientes impedem inclusão. A única gravação de conversa permitida usa recordLeadMessageOnly_ para entradas de texto verificadas e ausentes, sob trava comum e com releitura. A rotina não dispara resposta, classificação, agenda, conversão ou alteração cadastral. Leitores posteriores passam a considerar o histórico corrigido pelo horário original.
- O ciclo verifica até 20 itens vencidos, priorizando novidades. Pendências voltam após uma hora e, se persistirem, após 24 horas. A fila tem limite de 400 referências. Se encher, a leitura complementar conserva a posição e requer revisão. Uma falha de gravação ou confirmação exige nova leitura antes de outra tentativa.
- Para interromper, remover a propriedade de modo e desinstalar o acionador dedicado. Preservar a fila, os recibos e os registros já verificados. Interromper diante de duplicidade, vínculo indevido ou alteração dos controles da equipe.

## Preferência, desistência e recusa de contato · 17/12/2026

A entrada separa o texto da campanha da decisão pessoal em marketing-prefill.mjs. A retomada verifica as entradas da pessoa antes da aprovação e do envio. Retomadas.gs reproduz as duas regras puras de encerramento e recusa, com teste de paridade. O controlador de conversa mantém a pausa até nova iniciativa. O classificador registra quem deve agir, sem poder autorizar envio.

Uma restrição de formato preserva a pergunta pendente. A resposta de preço consulta o catálogo do site e só considera entregue a galeria pedida junto da oferta de foto se o endereço aprovado estiver na resposta. A preferência por opção não invasiva conflita com o procedimento cirúrgico do anúncio e segue para revisão humana.

## Evidência por mensagem · 17/12/2026

O classificador só deve propor um novo marco de orçamento ou aceite com base no último turno atribuído a quem pode comprová-lo. O Apps Script relê a mensagem vinculada antes da gravação. O histórico pode explicar o contexto, mas citar um envio anterior não comprova nova proposta.

BusinessMilestones oferece uma conferência restrita aos registros do classificador. O procedimento reconstrói a chave do evento com os mesmos três componentes da gravação e testa a identidade no CRM. Falta de vínculo, duplicidade ou divergência de telefone ou profissional impedem a atribuição. A análise não usa proximidade de horário nem altera registros. Uma coincidência de texto não atesta entrega pelo provedor, contrato assinado ou recebimento de dinheiro.

## Integridade da jornada · revisão local de 17/12/2026

O classificador e a gravação no Apps Script aplicam a mesma regra de evidência comercial. O teste de paridade cobre os dois ambientes. A gravação relê a última mensagem pelo vínculo e pelo identificador. BusinessMilestones impede que uma reclassificação crie outro marco já registrado. Revisões explícitas de proposta continuam no fluxo de orçamentos.

A Central e a conclusão da classificação usam a mesma função para pendências da equipe. O evento de bloqueio por valor exige mensagem de entrada na mesma oportunidade e profissional. A Central consulta até mil eventos recentes. Uma saída posterior encerra esse sinal específico. As obrigações de cuidado e as confirmações prometidas têm identidade própria.

Retomadas confere a intervenção humana, o estado da oportunidade e a mensagem tanto no cálculo como antes do envio. A autorização final relê o CRM. O piloto antigo destinado a quem está com a vez de responder fica bloqueado. A liberação individual da equipe mantém seus controles próprios. A rotina de agenda só acrescenta avisos internos. A conciliação do funil preserva dados manuais e confirma reparos por nova leitura.

## Propostas cirúrgicas · Google v192 · 14/12/2026

O preço para a equipe pertence a `OrcamentoCalculo.gs`. A mesma função alimenta a interface e a conferência no servidor. `Orcamentos.gs` valida a consulta e a oportunidade, controla a emissão manual, o link individual, decisões e versões, separando os dados privados da data na LEADS. `ReferenciasBruna.gs` só prepara rascunhos para a equipe. `AgendaCuidados.gs` e `CuidadosProgramados.gs` preservam o planejamento das revisões internas e os bloqueios. Sem programação adicional e sem conversão pelo aceite.

## Abertura sem profissional identificado — publicada em 13/11/2026

A entrada foi persistida sem profissional e a avaliação semântica terminou, mas a abertura não foi enviada e seguiu para revisão humana. O recibo operacional confirma esse caminho; a decisão bruta original não está disponível. A reprodução sintética demonstra que uma saudação segura aprovada sem o código exato de esclarecimento ficava bloqueada.

`semantic-reply-policy.mjs` normaliza somente a primeira abertura genérica aprovada semanticamente, com alta confiança, sem histórico, profissional ou procedimento. Usa a pergunta neutra já aprovada, preserva o profissional desconhecido e não cria oportunidade por suposição. `ycloud-webhook.mjs` consome a decisão e registra metadados seguros da avaliação. Revisão humana, urgência, ignore, confiança baixa, posse humana, pendências, duplicidade e gate final continuam obrigatórios. O prompt explicita que saudação genérica sem profissional pede esclarecimento, não transferência por esse motivo isolado.

Publicado e verificado: pacote 2026-11-13.1, commit funcional 8132af4d6d52d932988c25d5936af4593b44a333, Netlify 6af71c6d3423efc08b1cfc0b, publicado em 2026-11-13T14:23:28.158Z (11h23 BRT). 2.379/2.379 testes locais; log real observado confirma 29/29 cenários, incluindo a primeira abertura sem rota, dois históricos completos e 3/3 áudios sintéticos. Site e saúde 200 e POST sem assinatura 401 no domínio e URL imutável; automação active, quinze funções e seis programações preservadas. Apps Script v168 permanece por recibo, sem republicação. Atendimento manual superveniente foi constatado no caso original: nenhuma segunda saudação, replay ou escrita de dados operacionais foi realizada. A continuidade após novo pedido segue o proprietário de retomada humana já existente; não se removeu controle humano nem se comprovou uma resposta automática natural. Monitorar primeiro caso elegível e 48h pela supervisão existente. Rollback por novo commit/build restrito ao comportamento 793a73e5c0031b61a2029fce6a9848ee53bb9a67, deploy 6af3a78c941d4b4d83a68b42, preservando dados e filas. Recibo e igualdade das mesmas projeções Drive: auditorias/bruna-abertura-sem-rota-2026-11-13/PUBLICACAO.json.

## Silêncio comercial e logística direta — publicado em 16/10/2026

Ofertas de marketing, vendas e fornecedores conhecidos permanecem ignoradas, inclusive após conteúdo indisponível; uma nova procura pessoal explícita é reavaliada. Estacionamento pago no local e proximidade da estação Pinheiros do metrô foram confirmados por Daniel em 16/10/2026. Perguntas administrativas independentes com fatos aprovados recebem resposta direta, sem confirmação intermediária de recebimento ou promessa de retorno. Não inventar tarifa, gratuidade, reserva, distância, horário ou acessibilidade. Posse humana, espera vigente, urgência, veto semântico, preços e confirmação de agenda permanecem. Registro técnico de publicação abaixo e no recibo do pacote.

Commit funcional f8753f985a5b3eca15c521e311e1eee56c9046d8; Netlify de produção 6ad253ae7b4cafb02a15a633, READY e publicado em 2026-10-16T16:45:22.642Z (13h45 BRT). Validação local: 2318/2318 testes, arquitetura, escopo e artefato aprovados. O sucesso do build de produção no SHA exato confirma o gate obrigatório definido no commit: 27 cenários, dois históricos completos e três áudios sintéticos. Essa contagem é inferida do contrato executado; as linhas do log hospedado não foram recuperadas, e não houve repetição paga para obtê-las. Domínio e URL imutável responderam página/saúde 200 e rejeitaram POST sem assinatura com 401 em 2026-10-16T17:24:01.328949Z. Quinze funções e seis programações preservadas. Apps Script v165 permanece por recibo, sem republicação ou inspeção do editor nesta tarefa.

Rollback somente por novo commit/build restrito para o comportamento a11d020856622a24e114de8968e409a6230ccf71 / deploy6ad231358102a7e6a3f30726, preservando dados, filas, recibos e trabalho paralelo, sem replay. Nenhuma mensagem a paciente, escrita operacional ou nova automação foi executada neste pacote. O primeiro caso natural após a publicação e o impacto em conversão ainda são N/D. Monitorar o primeiro caso elegível, integridade em 48h e maturação em 23/10 pela supervisão existente. Igualdade das mesmas projeções Drive e fechamento documental ficam no recibo auditorias/bruna-admin-silencio-2026-10-16/PUBLICACAO.json.


## Distinção entre proveniência e pedido explícito — 16/10/2026, publicado e verificado

Commit funcional aprovado 478a8d4a28ae097157a310cdb166b1f69f865055; Netlify de produção 6ad1ec48cbd7eeb7c47f6351, READY e publicado em 2026-10-16T09:24:24.822Z (06h24 BRT). O log real confirmou25/25 cenários, dois históricos completos e3/3 áudios em 2026-10-16T09:24:08.686Z; primeiro pedido de faixa sem nome/histórico respondeu com uma chamada e gate aprovado. 2303/2303 testes locais. Quinze funções e seis programações preservadas. Domínio e URL imutável tiveram página/saúde200 e rejeição de POST sem assinatura401 em 2026-10-16T09:24:50.627Z. Apps Script v165 preservado, sem republicação. Rollback restrito por novo commit/build para4a21792bc311c8220eb9908204e6fa80d6098847 /6ad15ebcc63792b19f648797, mantendo dados, filas e recibos; sem replay. Igualdade das mesmas projeções Drive e fechamento final são registrados em auditorias/bruna-prefill-preco-2026-10-16/PUBLICACAO.json. Publicação técnica não comprova resposta entregue ao contato original nem nova conversa natural.

**Falha reproduzida no adaptador:** no primeiro contato sem nome pessoal utilizável, o guard de apresentação acrescentava “Como posso te chamar?” mesmo com maxQuestions=0. Essa pergunta criada pelo próprio código provocava revisão de estilo e podia impedir a resposta aprovada. O guard passa a respeitar o contrato ao acrescentar perguntas, mantendo saudação e apresentação. A regressão usa a prévia integral, sem ajustar o mock para esconder a falha. O motivo bruto do evento natural não foi recuperado; essa reprodução prova o defeito, sem atribuir ao modelo bruto uma decisão não observada.

'whatsapp-automation.mjs' continua proprietário da decisão entre abertura genérica e resposta de preço autorizada. 'openai-shadow.mjs' preserva 'currentTemplateId' e transmite 'policyHints.marketingPrefill' como booleano do plano; o prompt não infere abertura obrigatória somente pela proveniência. A confirmação semântica, 'semantic-reply-policy.mjs' e o gate final continuam capazes de vetar a prévia. Não há alteração de preço, classificação, identidade, transporte, recovery, horário ou Apps Script. A resposta informativa não é evidência comercial para qualificação.

O gate hospedado cobre primeiro contato com pedido de faixa, marcador estruturado, histórico vazio e relação desconhecida, além de entradas genéricas e urgência. O histórico real que levou ao incidente fica fora do repositório. Recibos do pacote: 'auditorias/bruna-prefill-preco-2026-10-16/'.


## Publicação coordenada 2026-10-15.5 — classificação e reconciliação administrativa auditada

Commit aprovado `4a21792bc311c8220eb9908204e6fa80d6098847`: Apps Script v165 publicado em 15/10/2026 às 20:15 BRT no deployment canônico preservado; os quatro arquivos alterados foram recarregados e comparados ao commit com normalização LF. Saúde e rejeição segura de token inválido verificadas em `2026-10-15T23:16:04.1644112Z`. Netlify de produção `6ad15ebcc63792b19f648797`, READY no mesmo SHA, publicado em `2026-10-15T23:19:41.688Z`. O log real confirmou 21/21 cenários de modelo, dois históricos completos e 3/3 áudios; API com 15 funções e seis programações. Página/saúde 200 e rejeição de POST sem assinatura 401 conferidas no domínio e URL imutável em `2026-10-15T23:23:36.9828665Z`. A igualdade das mesmas projeções no Drive e o estado final seguem `auditorias/bruna-revisao-conversas-2026-10-15/PUBLICACAO.json`; publicação técnica não substitui o readback autenticado.

`lead-classifier.mjs` preserva qualificação por interesse pessoal compatível sob o Norte, com vetos próprios para pesquisa financeira e negação de tratamento. Qualificação não cria agenda, aceite, pagamento ou permissão de contato.

O mesmo proprietário importa `isAppointmentOfferAcceptance` de `appointment-suggestions.mjs` para interpretar a resposta curta à oferta imediatamente anterior. Esse sinal apenas impede rebaixamento indevido do resultado semântico; não promove fase nem agenda por si só. `LeadClassification.gs` interrompe conclusão com profissional explicitamente divergente entre Amanda e Daniel antes de sincronizar fase, marcos, consultas ou conversões: registra revisão humana, preserva a oportunidade e encerra o lease. Falha ao persistir a revisão não é tratada como conclusão bem-sucedida.

O proprietário do aceite usa o objeto da última pergunta e recusa alternativas compostas, inclusive objetos não reconhecidos. A classificação conservadora de CTA no gate não muda. Descrição e oferta ligadas somente por vírgula podem exigir esclarecimento; descrição encerrada por ponto seguida de oferta única e prefixo condicional simples têm regressão positiva. Nenhum reconhecimento lexical isolado substitui a decisão semântica ou os gates operacionais.

A supervisão periódica pelo plugin lê fontes privadas, aplica o Norte e reconcilia evidência com os proprietários publicados. Não chama IA paga para revisão, não substitui o classificador em tempo real e não escreve diretamente campos geridos. O arquivo automático é fonte textual de evidência, não prova isolada de cobertura completa ou backup binário de mídia. Rotina cloud e publicação de runtime têm recibos separados no relatório desta revisão.

`DataQualityRepair.gs` é proprietário da entrada administrativa autenticada por operador ativo e propriedade permitida, do limite rígido de duas ações, do preflight integral e dos recibos sem conteúdo de paciente. A entrada não é ação HTTP. O adaptador `Code.gs` aceita somente uma capacidade por identidade de objeto interno e o ScriptLock já adquirido pelo proprietário; não adquire nem libera a trava emprestada. Recupera apenas o par exato de evento/mensagem `route_pending`, com oportunidade ausente, e importa metadados humanos auditados para Amanda. `LeadClassification.gs` continua proprietário de `recordLeadMessageOnly_` e da classificação; a ponte usa somente o registro original sem fila paga. A correção de fase e metadados delega ao proprietário existente, com `human_team` obrigatório. Não há replay, envio, novos gatilhos, retomada ou vínculo de outras mensagens por proximidade.

`BusinessMilestones.gs` é proprietário da invalidação estrita de `accepted`: exige evento, oportunidade, tipo, estado anterior e hash exatos; conserva todas as colunas, exceto Estado→`voided`, e registra a transição pelo ledger administrativo. Google/Meta já excluem `voided` ao contar fechamento; a fase atual e a qualificação permanecem dimensões separadas. Os consumidores não ganham novas regras concorrentes.

A trava protege o lote de código, não cria transação entre abas nem bloqueia edição manual. O recibo `prepared` é persistido antes dos efeitos; `applied` torna a repetição do mesmo pedido/hash idempotente. Interrupção com `prepared`/`needs_review` bloqueia e exige conferência manual, sem recomposição automática de estado parcial ou exclusão da trilha. O contato sem evento original não é admitido pela capacidade. A versão publicada é v165; a propriedade `ADMIN_RECONCILIATION_OPERATOR_EMAIL`, os dados de entrada e os efeitos administrativos exigem preflight e recibo próprios antes da execução. A publicação da capacidade não comprova sua configuração nem aplicação. Apps Script foi publicado antes do Netlify; a igualdade documental e o estado final seguem o recibo de publicação citado acima.

Contrato e regressão: `patient-journey-funnel-followups` em `ops/IMPACT-REGISTRY.json`, com testes do adaptador, do proprietário administrativo, do marco e dos consumidores Google/Meta. Procedimento operacional: README canônico do Apps Script.

## Publicado 2026-10-15.4 — referência global e composição transparente

Publicado em `2fae17f1e0c0903a7d282d93ac7467a786a1fb58`, Netlify `6ad140400f41025d3ef0a3f7`, 2026-10-15T21:09:42.941Z. `surgical-price-policy.mjs` é o único proprietário da ressalva de valor global; `surgical-price-review.mjs` a compõe e `conversation-guidelines.mjs` a importa literalmente. `semantic-reply-policy.mjs` impede que uma redação contextual troque a ressalva atual pela histórica sem composição. `outbound-reply-gate.mjs` exige a composição atual também fora desse seletor, inclusive em perguntas conjuntas. A versão antiga continua reconhecida para históricos/revisões atrasadas, sem autorizar omissão no novo envio. Os dois cenários de preço do gate hospedado exigem a ressalva global, sem novas chamadas. Valores e permissão por procedimento, uso único, negociação, revisão humana, agenda, efeitos e Apps Script não mudam.

Baseline vivo observado em 15/10: produção `6c9cb7ee0129260dd0f9394b1d74c0bd49a05228`, deploy `6ad120701654730b8c969605`, pacote `.2`. O candidato de consumo `.3` permanece bloqueado e não integra esta branch isolada. Referência executiva: Plano Executivo; evidência deste candidato em `auditorias/bruna-referencia-global-2026-10-15/RELATORIO.md`.

## Publicado em 15/10/2026 — continuidade sem vetos de estilo redundantes

BRUNA-COERENCIA-CONTEXTO-CONTA-2026-10-15 publicado no commit/deploy `.2` acima. Reconhecimento de repetição solicitada pertence a reply-continuity e é consumido pelo gate, sem retirar a proteção de uso único de faixa cirúrgica. Clarificação específica não equivale a recomeçar a conversa. Classificação de convite e negação permanecem integralmente no baseline: a tentativa de relaxar o veto lexical de CTA foi descartada após revisão adversarial. Evoluir para atos conversacionais exige desenho próprio, não multiplicar exceções por frases.

Conta e API são executores distintos, não autoridades distintas. Uma futura proposta pelo plugin precisa de identidade opaca do trabalho, versão da conversa/oportunidade, expiração, idempotência e evidência de processamento. O servidor canônico relê o estado antes de aceitar qualquer efeito. Nenhuma ponte foi implementada neste candidato; envio, agenda, fatos e persistência continuam com seus proprietários atuais. Ver relatório em auditorias/bruna-coerencia-conta-2026-10-15/RELATORIO.md e ordem no Plano Executivo.

<!-- BRUNA-AUTONOMIA-CONTEXTUAL-2026-10-15 -->
## Autonomia contextual publicada — 15/10/2026

semantic-reply-policy.mjs é o proprietário da seleção entre cópia aprovada e redação contextual; human-resume.mjs consome o mesmo seletor. openai-shadow.mjs aplica o contrato semântico antes do estilo; ycloud-webhook.mjs transmite as pendências e conserva as rotas de agenda protegidas. outbound-reply-gate.mjs valida o contrato final, e bruna-conversion-experience.mjs prioriza o convite explícito para agendar. conversation-guidelines.mjs descreve os limites efetivos. Política pura, efeitos, posse humana e confirmação de agenda mantêm suas fronteiras.

A redação contextual deixa de depender de uma lista de reply codes: um preview semanticamente confirmado pode usar o rascunho quando a escolha é contextual, o candidato operacional não exige approved_exact e preservesProtectedFacts passa. Escolha semântica ou operacional approved_exact conserva a cópia. O comparador protege números, URLs e afirmações explícitas, com equivalência BRL conservadora; não é um verificador semântico geral. O prompt exige o trecho financeiro aprovado e o seletor conserva a ressalva aplicável.

Entrada e retomada usam a mesma seleção. O contrato semântico precede a revisão de estilo; clarificação e continuação admitem no máximo uma pergunta específica útil. Continuação informativa exige resposta direta autorizada, posse da Bruna, risco verde ou amarelo e ausência de pendência ou posse humana. Links, CTA comercial e agenda seguem bloqueados. Convite explícito para agendar prevalece sobre oferta informativa na classificação de CTA, inclusive em texto misto; explicações descritivas continuam permitidas.

Commit autorizado 74c53a17555e95cb81915c33eea8a6053a23a8b4; deploy 6ad0f6c1fd759be7d5f15b0f; publicado em 2026-10-15T15:55:58.973Z e verificado em 2026-10-15T15:56:44Z. Passaram 2251/2251 testes integrais e as suítes focadas ownerAndConsumers: 200/200; styleAndSafety: 211/211; hostedGateHarness: 19/19, com sobreposição; 74 arquivos de contratos estão cobertos. O build autorizado passou em 21/21 cenários hospedados, incluindo dois históricos completos, e 3/3 áudios. Saúde, proteção de assinatura, 15 funções e seis programações foram conferidas. O caso de papada para terceira pessoa usa o construtor semântico real e reforça um cenário existente, sem chamada adicional. Nenhuma mensagem real foi enviada como teste.

Pacote, prompt e identificador do snapshot avançam juntos para 2026-10-15.1; o snapshot representa o mesmo conhecimento aprovado, sem preço ou fato novo. Modelo, esforço, história completa, limites de geração, áudio e Apps Script v164 permanecem. Identidade, destinatário, procedimento, urgência, cuidado ativo, takeover, pendências, revisão da conversa e idempotência continuam protegidos. Não há prova de conversa natural posterior, ganho de conversão ou economia financeira. Os três componentes Ads e seus recibos são preservados. Recibo: auditorias/bruna-autonomia-contextual-2026-10-15/PUBLICACAO.json.

<!-- BRUNA-PROCEDIMENTO-CONTEXTUAL-2026-10-15 -->
## Procedimento contextual publicado — 15/10/2026

procedure-context.mjs é o proprietário puro da precedência entre turno atual, último pedido explícito e origem, preservando ambiguidade. whatsapp-automation.mjs transporta o texto atual em todas as rotas e recalcula o plano sem alterar decisões protegidas. human-resume.mjs usa a mesma resolução antes dos fatos, sugestões, recibos e gate final. Webhook e retomada compartilham os proprietários existentes; atribuição, posse humana, revisão semântica, idempotência e rejeição de revisão desatualizada permanecem.

Commit autorizado b7bad3c4e93f313993f8c9cb6b08b1a6ba7506f1; deploy 6ad0ca6cd91f0138092c5d88; publicado em 2026-10-15T12:46:37.032Z e verificado em 2026-10-15T12:47:27Z. Passaram 2232/2232 testes integrais, 187/187 focados, 88/88 de retomada e 19/19 do harness simulado, com sobreposição; 59 arquivos de contratos estão cobertos. O build autorizado passou em 21/21 cenários hospedados, incluindo dois históricos completos, e 3/3 áudios. Saúde, proteção de assinatura, 15 funções e seis programações foram conferidas. O cenário contextual reforça um caso existente, sem aumentar chamadas. Nenhuma mensagem real foi enviada como teste.

Pacote 2026-10-14.5, prompt, conhecimento, preços, fatos e fontes permanecem; Apps Script v164 não mudou. Não há prova de conversa natural posterior, ganho de conversão ou economia financeira. Os três componentes Ads e seus recibos são preservados. Recibo: auditorias/bruna-procedimento-contextual-2026-10-15/PUBLICACAO.json.

**Pacote 2026-10-14.5 publicado e verificado — resposta completa e preço específico:** patient-turn-context.mjs reconhece formulações equivalentes de pedido de explicação; lifting-information.mjs mantém fatos gerais aprovados; surgical-price-policy.mjs decide permissão e escopo da faixa de lipo de papada isolada autorizada em 14/10; surgical-price-review.mjs compõe explicação, recuperação e preço ou somente a pendência remanescente. Webhook e human-resume compartilham esses proprietários, com confirmação semântica, recibo de handoff e gate final. Nenhuma mudança de Apps Script, schema, cadência, preferência ou agenda. A seleção humana de 15/10 prioriza obrigação da clínica nas fontes canônicas; não constitui nova fila.


**Continuidade do site, 14/10/2026:** `campanhas/conversion-tracking.js` continua proprietário da mensagem inicial preparada no navegador, do template `procedure_evaluation_v1` e da preservação da referência de origem. Os HTMLs mantêm fallback equivalente e convites coerentes. A mensagem genérica reconhecida pelas retomadas permanece literal; pedidos de referência de preço continuam separados da conversa sobre consulta e não afirmam leitura. Navegação e abertura do guia são apresentação. Nenhuma mudança de classificador, agenda, qualificação, disparo ou política de preço. Regressões de entrada cruzam os proprietários puros e os testes de atribuição existentes.

**Pacote 2026-10-14.4, publicado em 14/10/2026:** appointment-confirmation.mjs permanece proprietário da interpretação de reserva e agora veta modalidade presencial implícita diante de contexto remoto. O veto não é prova de aceite; áudio não pode autorizar reserva. ycloud-webhook.mjs consulta o histórico devolvido pela memória antes da sincronização rápida de comprovante estruturado, preservando a ordem em relação à escrita secundária de tomada humana. Consumidores de seleção e confirmação manual compartilham a regra. ConsultasSync/RoomBooking, schema, identidade, preços, agendas e Apps Script v164 não mudam.

**Pacote 2026-10-14.3, candidato:** patient-replies.mjs é proprietário dos fatos administrativos de teleconsulta da Amanda/R$500/exterior. conversation-guidelines.mjs, consultation-question-bundle.mjs e extreme-night-policy.mjs os consomem. patient-turn-context.mjs identifica a modalidade da continuação imediata; whatsapp-automation.mjs usa esse sinal apenas para evitar prévia conflitante e preserva o profissional antes do bundle. A decisão semântica e o gate final continuam obrigatórios. Nenhuma migração de KnowledgeBase, LEADS, CRM ou Ads.

**Correção publicada 2026-10-14.2 — contexto após áudio:** whatsapp-automation mantém perguntas sobre modalidade remota na decisão semântica, sem autorizar teleconsulta ou reserva. patient-turn-context continua dono dos tópicos linguísticos; knowledge-learning compõe o reconhecimento do assunto pendente. surgical-price-review não herda preço de plano anterior quando o assunto semântico UNKNOWN é outro. ycloud-webhook conserva essa precedência também no alerta e exige recibo antes da promessa de retorno. Falha de alerta preserva recuperação. Consumidores webhook e human-resume; schema, aprendizado, atribuição e filas não mudam. Regressões sintéticas cobrem texto/áudio, retorno após faixa anterior, veto, falha de IA e de alerta.

**Publicado 2026-10-14.1 — integridade contextual:** o gate de saída continua dono das afirmações proibidas, distinguindo negação explícita de promessa positiva. protected-facts.mjs é o comparador puro compartilhado pelos adaptadores de redação: equivalência monetária BRL conservadora, números, unidades e URLs; não é verificador semântico nem autoriza envio. ai-usage.mjs normaliza apenas metadados numéricos de cada tentativa; openai-shadow emite uma vez por execução real, sem somar logs de decisões que reutilizam a mesma inferência. KnowledgeBase.gs continua proprietário da pergunta, revisão, vínculo canônico, captura, proposta e aprovação; sem pergunta inequívoca e revisão atual, nenhuma captura fecha a pendência. Os adaptadores apenas transportam identidade existente. Nenhuma mudança de schema, qualificação, fase, agenda ou conversão. Histórico completo e controles do pacote anterior permanecem.

**Extensão candidata 2026-10-13 — histórico ampliado:** `LeadClassification.gs` é dono da leitura canônica completa por oportunidade/profissional e da exclusão de tomadas humanas sem vínculo. `conversation-ledger.mjs` exige identidade e versão do protocolo. `conversation-history.mjs` é o adaptador puro do histórico ampliado: concilia evidência recente, mantém autoria/tipos/citações, retira conteúdo de áudio incerto e declara omissões pelo orçamento serializado de 120 mil caracteres. `openai-shadow.mjs` consulta esse histórico com flag default-off, no mesmo prazo total de 20 segundos, e o envia em `fullConversation`. Webhook e human-resume passam a identidade canônica; `recentConversation` e as regras de agenda, envio, preço e consentimento mantêm a janela operacional. Testes cruzados: ConversationHistory, conversation-history, openai-shadow, human-resume e gate real de 15 cenários.

**Autonomia publicada em 13/10/2026, Apps Script v162 e Netlify 13bbc6f:** `KnowledgeBase.gs` continua proprietário de status, validade, snapshot, aprovação e consolidação. `knowledge-candidate.mjs` apenas propõe conteúdo geral; nunca aprova nem envia. `knowledge-learning.mjs` seleciona redação com literais protegidos e resolve fatos parciais sem retirar a revisão humana. `patient-replies.mjs` é proprietário dos fatos da ajuda administrativa isolada; `human-resume.mjs` exige confirmação semântica e repete o estado imediatamente antes do envio, preservando waiting_human. `openai-shadow.mjs` compartilha o único prazo de revisão entre continuidade e estilo, consultando o validador canônico de saída. A biblioteca envia até 40 fatos vigentes ao modelo; truncamento é explícito. Evidência: `auditorias/bruna-autonomia-2026-10-11/RELATORIO.md`.

**Publicado 2026-10-11.3 em 11/10/2026 (590121d):** `knowledge-learning.mjs` preserva veto semântico antes de resolver KB/esclarecimento; nenhuma fonte aprovada altera posse humana, silêncio, urgência ou agenda. `openai-shadow.mjs` transmite currentTemplateId separadamente da proveniência histórica. O prompt usa CONTEXT-CONTINUE apenas com a elegibilidade humana já existente; fatos e permissões continuam nos proprietários atuais. Consumidores: webhook, retomada humana e encaminhamento imediato de desconhecidos. Gate de inferência hospedada ampliado com quatro cenários de contexto; sem novos efeitos externos. Evidência: `auditorias/bruna-contexto-2026-10-11/RELATORIO.md`.

**Correção de perguntas simples — 27/09/2026, publicado 2026-09-27.2:** `lifting-information.mjs` continua proprietário dos fatos educativos com fonte na página canônica; `openai-shadow.mjs` os compartilha com webhook e retomada humana. Após reunir o bloco pendente, `ycloud-webhook.mjs` sincroniza `input.procedure` com o plano recalculado, inclusive contexto vazio/ambíguo, antes da seleção de fatos. O veto semântico e os gates de envio permanecem obrigatórios. Para UNKNOWN-REVIEW, o adapter exige recibo de `ycloud-review-alert.mjs` (WhatsApp aceito ou e-mail concluído), idempotente pelo evento, e registra `human_handoff_queued`. Falha retorna `failed`, mantendo o job recuperável. A fila de aprendizado e o risco Médio não equivalem a encaminhamento entregue; nenhum texto de espera sem assunto específico é inventado.

**Pacote 2026-09-26.4 — mensagens fragmentadas, PUBLICADO E VERIFICADO em 26/09/2026, 10:40 BRT:** Cada fragmento autenticado passa a entrar na memória compartilhada antes do despacho para processamento, mantendo a fila assinada e LEADS canônicos. inbound-reply-context.mjs relê o cache por meio de conversation-memory.mjs e delega a composição a inbound-burst-context.mjs. Depois da pausa existente, o controlador relê e reúne as entradas pendentes antes da decisão semântica. O marcador usa escrita condicional para impedir que processamento antigo substitua mensagem nova; reprocessamento do mesmo evento não reinicia a pausa, e empate no segundo do provedor não devolve a vez ao evento antigo. Leitura ou gravação indisponível permanece recuperável. Sem nova cadência, alteração de preço, agenda, takeover, opt-out, Apps Script ou envio de testes a pacientes. Evidência: `auditorias/bruna-mensagens-fragmentadas-2026-09-26/RELATORIO.md`. Commit funcional 324584eda7233ef523fc78716de439ce76bcdd86; Netlify 6ab7cb3dd904e20008eabd38; Apps Script v161 preservado. Validação: 1.778 testes (15 novos), 30 comandos, build de 193 arquivos/54 URLs sem erro. Publicação conferida no domínio e URL imutável: automação ativa, assinatura protegida, chamadas sem assinatura rejeitadas com 401. Treze funções e cinco programações preservadas; três funções atualizadas, zero arquivos estáticos novos. Sem conversa real de teste; primeira interação natural ainda não observada. Rollback: Netlify 6ab7c11ced13e90009556ee4 / d3df40c136c51c0c83bc2a07e3145f99c1032f09. Daniel/equipe: conferir primeiras conversas, 28/09 e 03/10/2026; nenhuma automação nova criada.

**Extensão publicada 2026-09-26.3 (d3df40c):** patient-turn-context.mjs enumera perguntas independentes; surgical-price-policy.mjs autoriza a faixa pelo procedimento explícito e histórico, e valida a exceção de consulta R$500 somente quando pedida junto. consultation-question-bundle.mjs compõe os fatos canônicos de patient-replies.mjs e surgical-price-review.mjs sem efeitos externos. Webhook e human-resume usam essa mesma prévia completa, sob confirmação semântica, estado atual e gate final. O alerta existente é entregue antes de prometer confirmação de consulta online ou relatório; retomada preserva waiting_human. O conjunto pendente é relido no processador usando inbound-burst-context.mjs, sem alterar janelas, transporte, filas ou Apps Script. Regressões em bruna-perguntas-conjuntas.integration.test.mjs, price-holding-webhook.test.mjs e human-resume-processor.test.mjs.

**Extensão publicada 2026-09-25.2 — aceites de cortesia (commit 1358a1d):** patient-turn-context.mjs reconhece a forma linguística estrita; whatsapp-automation.mjs continua responsável por vinculá-la à última oferta, ao procedimento confirmado e ao envio único. O mesmo proprietário exclui a cláusula de recusa explícita de preço antes de classificar uma nova pergunta de valor, preservando outra pergunta real no turno. O webhook recebe a prévia de faixa aprovada e mantém avaliação semântica e gate final. Sem nova permissão de agenda, fila ou canal. Regressão de transporte em price-holding-webhook.test.mjs e cenários bloqueados em conversation-evals.jsonl.

**Extensão publicada 2026-09-25.1 — respostas pessoais (commit 38f4a0d):** patient-turn-context.mjs é o proprietário do sinal linguístico de relato pessoal, sem inferir diagnóstico ou intenção cirúrgica. site-content.mjs consome esse sinal para não oferecer recurso espontâneo; conversation-action-controller.mjs define maxLinks=0 e outbound-reply-gate.mjs aplica o limite existente antes do envio. Recursos/localização pedidos e guias autorizados mantêm seus contratos. lifting-information.mjs fornece fatos educativos sobre contorno cervical, com fonte e limites; openai-shadow.mjs apenas os transporta. Histórico humano não cria fonte clínica. Nenhuma nova fila, classificação, cadência ou permissão de envio. Evidência: auditorias/bruna-respostas-contextuais-2026-09-25/RELATORIO.md.

**Contexto indisponível — publicado em 25/09/2026, commit 31105d3:** `patient-turn-context.mjs` define o marcador de texto indisponível e reconhece a falha ainda sem resposta no histórico. `conversation-ledger.mjs` normaliza entradas vazias de texto/unsupported; o webhook conserva esse fato na memória sem inventar o texto original. `inbound-burst-context.mjs` não conta esse marcador como pergunta substantiva. `surgical-price-review.mjs` pede somente o procedimento ausente, explica a falha quando observada e não presume região facial. Procedimento explícito mantém o contrato de preço existente. Texto vazio e unsupported passam pela mesma entrada durável somente com a flag já ativa; mídia, pausas, assinatura, reserva e gate final permanecem sob seus proprietários atuais. Evidência: `auditorias/bruna-contexto-indisponivel-2026-09-25/RELATORIO.md`.

**Publicada e ativada — 24/09/2026, entrada assíncrona:** o webhook autenticado passa a persistir texto integral e marcador antes do aceite, somente com `WHATSAPP_INBOUND_BACKGROUND_ENABLED=true` e modo `active`. `inbound-recovery-dispatch.mjs` é o proprietário único do despacho autenticado, compartilhado pela entrada e pelo agendador existente. O mesmo worker de recuperação executa o controlador com contexto interno, sem recursão HTTP, e recebe orçamento maior apenas para confirmar `append_lead`. Uma entrada primária superada por mensagem mais nova ainda deve registrar seu histórico; o gate de resposta continua responsável por silenciar a resposta antiga. A fila mantém recibos, reserva condicional, limites de idade/tentativas e prioridade humana. Nenhuma função ou programação adicional. Estado e autorização: `ops/CHANGE-CANDIDATE.json`; evidência em `auditorias/bruna-entrada-assincrona-2026-09-24/RELATORIO.md`.

**Extensão candidata 2026-09-18.1:** `LeadClassification.gs` continua dono da reserva, do contexto operacional e da gravação canônica. A reserva idempotente usa request ID temporário sob a mesma trava; o cliente `classify-leads.mjs` repete somente esse identificador. Pendências são relidas na hidratação e na conclusão. `KnowledgeBase.gs` fornece o catálogo administrativo aprovado e o reconhecimento estrito de pergunta isolada; `LeadClassification.gs` consulta esse proprietário para elegibilidade por assunto, sem liberar cuidado, compromisso ou humano recente. `CentralAtendimento.gs` projeta elegibilidade separadamente da revisão técnica e conserva a solicitação concreta da paciente. `Retomadas.gs` mantém compromissos por Event ID / Request ID e vínculo explícito de oportunidade/profissional, conferido no CRM; desconhecidos legados continuam protegidos. O webhook fornece somente a identidade retornada pelo registro canônico. A pausa é preservada após agradecimento; `patient-turn-context.mjs` permanece o proprietário dos aceites informativos. Regressão cruzada nos contratos de segurança da conversa e jornada/funil/retomadas.


**Recuperação durável — publicada em 14/09/2026, commit 9c44c93:** `ycloud-recovery.mjs` agenda somente o despacho autenticado, com timeout de 5 segundos; `ycloud-recovery-background.mjs` valida segredo e modo ativo antes de executar. O batch reserva um job por vez e interrompe novas reservas depois de dez minutos. `inbound-recovery.mjs` mantém lease de 16 minutos, superior à vida máxima de 15 minutos do background. A política de replay em `ycloud-recovery.mjs` limita tentativas e idade da mensagem original; evento antigo, sem horário confiável ou acima do limite segue apenas para conferência humana. HTTP 202 confirma o despacho, não a conclusão do trabalho. Contrato: `durable-storage-conditional-writes`.

**Extensão publicada — 14/09/2026, Apps Script v153 e commit bef9c1e:** profile-name.mjs decide nome de tratamento e interlocutor distinto da pessoa atendida; Code.gs só propaga identificação própria explícita sobre cadastro de aquisição, preservando nome clínico. lead-classifier.mjs limita inferências por evidência; LeadClassification.gs é proprietário da revisão do histórico, tipos de mensagem e vínculo de saída ao evento original. conversation-ledger.mjs mantém recibo durável anterior ao envio e recupera apenas persistência após aceite; outbound-reply-gate.mjs impede segunda tentativa quando a entrega é incerta. O job existente classify-leads.mjs recupera até três recibos aceitos por ciclo sem chamar o provedor de WhatsApp. Retomadas.gs registra retorno humano explicitamente combinado e permite conclusão identificada; CentralAtendimento.gs projeta responsável/pendência do CRM, preserva cuidado e deixa revisão manual quando o estado está antigo ou o vínculo é ambíguo. E-mail e painel continuam consumidores dessa Central. Fronteiras e regressão cruzada: contratos bruna-conversation-safety e patient-journey-funnel-followups do registro de impacto.

**Status:** contrato canônico de modularidade e responsabilidade

**Objetivo:** permitir ajuste fino do bot, funil, retomadas, agenda e atribuição sem ampliar silenciosamente o efeito de uma mudança local.

Este documento complementa a governança operacional. Ele não substitui o norte estratégico, os contratos clínicos, o manual da Bruna nem os registros canônicos do Apps Script.

**Extensão candidata Bruna/equipe — 12/09/2026:** `human-resume-policy.mjs` decide elegibilidade e texto determinístico de recebimento; `human-resume-queue.mjs` mantém geração, entrada atual, entrega de alerta e reserva única de aviso com escrita condicional. O processador relê histórico durável e preferências e conserva compromissos. `outbound-reply-gate.mjs` relê a autorização imediatamente depois de reservar o envio; não assume que a ausência de erro de IA permite responder. `LeadClassification.gs` mantém a confirmação de recebimento como pendência da clínica. Consumidores e regressão cruzada estão no contrato `bruna-conversation-safety`; filas e gatilhos existentes são reutilizados.

## Candidato de continuidade e classificação — 12/09/2026

Implementação testada localmente, pendente de publicação; evidência em `auditorias/bruna-conversao-leads-2026-09-12/RELATORIO.md`.

- `lead-classifier.mjs` preserva autoria e conteúdo indisponível, prioriza o contexto mais recente e impede qualificação por prefill/mídia sem evidência pessoal.
- `LeadClassification.gs` ordena antes de limitar, confere telefone/profissional mesmo com oportunidade vinculada e relê a autoria no momento de concluir a gravação. O worker não devolve a transcrição na conclusão. Baixa confiança não avança fase nem escreve marco administrativo; versão de conversa divergente volta à fila antes de qualquer sincronização.
- `Relacionamento`, `Responsável atual` e `Aguardando ação de` são dimensões distintas. Intervenção humana não libera takeover; cuidado ativo e responsável humano são preservados. Origem e colunas manuais não são inferidas novamente.
- `human-review-envelope.mjs` fornece ação necessária, responsável, rascunho seguro e contexto; `ycloud-review-alert.mjs` transporta o e-mail até 10 mil caracteres independentemente da disponibilidade/cooldown do alerta WhatsApp. Rascunho ausente ou excessivo não vira texto incompleto pronto para copiar. `Code.gs` mantém deduplicação por evento.
- A regressão cruzada `bruna-marketing-care.integration.test.mjs` cobre os consumidores de conversa, classificador, CRM, marcos e e-mail sem efetuar rede ou escrita reais.

## 1. Princípio central

Cada decisão deve ter um único dono. Módulos de política interpretam dados e devolvem decisões puras; módulos de efeito executam rede, persistência, agenda ou envio somente depois dos gates aplicáveis.

Uma alteração pequena não pode mudar ao mesmo tempo:

- o que a paciente quis dizer;
- qual oportunidade representa essa conversa;
- se o bot pode responder;
- o texto final enviado;
- a fase comercial;
- a agenda;
- e a conversão atribuída ao marketing.

Quando mais de uma dessas dimensões precisar mudar, cada contrato deve ser alterado e testado explicitamente.

## 2. Fluxo e proprietários

| Camada | Responsabilidade | Proprietário principal | Não deve decidir |
|---|---|---|---|
| Entrada | validar, normalizar e deduplicar o evento recebido | `ycloud-webhook.mjs` | conteúdo clínico, envio final ou fase comercial por suposição |
| Texto do evento recebido | ler os envelopes já suportados sem inventar texto de anúncio, erro ou citação | `extract-inbound-text.mjs` | consultar plataformas, alterar assinatura, identidade, fila ou enviar |
| Tipo do evento recebido | distinguir reação de mídia real pelo tipo informado, sem inferir pelo texto | `inbound-message-kind.mjs` | ler estado, enviar, alertar ou alterar prioridade |
| Contexto de automação | normalizar `off`, `shadow` e `active` | `automation-mode.mjs` | enviar mensagens ou acessar ambiente/rede |
| Contexto de marketing | reconhecer template, prioridade de prefill e códigos Google/Meta | `marketing-prefill.mjs` | qualificar lead ou agendar consulta |
| Contexto de procedimento | resolver procedimento falado, campanha e histórico recente | `procedure-context.mjs` | prometer indicação, preço ou resultado |
| Permissão de faixa cirúrgica | lista autorizada, variante facial e validação exata de valores | `surgical-price-policy.mjs` | inferir autorização a partir da tabela interna ou de aprovação de cuidados |
| Rascunho de preço e fonte | gerar texto com ressalva e referência histórica compatível para revisão | `surgical-price-review.mjs` | enviar valores não autorizados ou transformar fonte histórica em orçamento atual |
| Identidade profissional | resolver menções de Amanda, Daniel e profissionais eventuais e declarar elegibilidade de automação | `professional-registry.mjs` | transformar profissional ausente ou eventual em Amanda |
| Planejamento de conversa | definir rota, motivo, profissional, procedimento e elegibilidade | `whatsapp-automation.mjs` | contornar takeover, opt-out ou gate de saída |
| Continuidade com o site | distinguir origem, pedido explícito e página já conhecida | `site-content.mjs` | reclassificar atribuição, presumir leitura completa ou substituir resposta por link |
| Continuidade da resposta | reconhecer explicação, pergunta e convite já usados; preservar conteúdo novo; impedir redescoberta após descrição e acolhimento que presume sofrimento | `reply-continuity.mjs` | inventar fatos, enviar mensagem, escolher tratamento ou ampliar timeout |
| Política semântica | revisar significado e contexto de respostas elegíveis | `semantic-reply-policy.mjs` e módulos especialistas | executar efeito diretamente |
| Ação conversacional | coordenar a ação permitida para o turno atual | `conversation-action-controller.mjs` | reaproveitar decisão de outro turno sem revalidação |
| Saída | impor o contrato final de segurança e conteúdo | `outbound-reply-gate.mjs` | inventar fatos para completar uma resposta |
| Revisão humana | padronizar motivo, responsável, relação, risco, contexto e existência de rascunho seguro | `human-review-envelope.mjs` | fabricar uma resposta apenas para preencher o alerta |
| Memória | guardar turnos e estado durável da conversa | módulos `conversation-*` | substituir a origem comercial canônica |
| Jornada comercial | manter oportunidade canônica e projetar o funil | `OpportunityStore.gs` | inferir qualificação apenas por campanha ou prefill |
| Reconciliação | conferir e reparar projeções por `Opportunity ID` e fase | `FunnelReconciliation.gs` | reescrever colunas manuais protegidas |
| Ledger de decisões | registrar códigos de decisão, rota, motivo, versões, gate e vínculo da oportunidade sem texto livre | `OperationalEvents.gs` | guardar nome, telefone, mensagem ou dado clínico |
| Ledger de entrega e custos | consolidar o estado final e o preço informado pela YCloud por chave opaca idempotente | `ycloud-message-observability.mjs` e `WhatsAppCosts.gs` | tratar aceite HTTP como entrega, persistir identificador bruto/telefone/conteúdo ou bloquear cuidado por custo |
| Retomadas | planejar cadência, elegibilidade, silêncio e limites | `Retomadas.gs` | enviar sem rechecagem do estado mais recente |
| Caixa diária de decisões | projetar a Central sem escrita, coletar escolhas explícitas e delegar cada efeito ao proprietário | `PainelDecisoesDiarias.gs` | preselecionar ação, redefinir elegibilidade ou criar um caminho próprio de envio/cancelamento |
| Execução de retomadas | revalidar e executar somente a ação ainda válida | `scheduled-followup.mjs` | criar um novo plano ou ignorar takeover/opt-out |
| Agenda | sugerir, reservar e sincronizar consultas com idempotência | módulos `appointment-*` e `ConsultasSync.gs` | confirmar horário sem prova da reserva |
| Lembretes de consulta | definir cadência, elegibilidade, identidade e reserva de tentativa | `LembretesConsultas.gs` | inventar nome/telefone ou criar uma cadência paralela no e-mail diário |
| Marcos de relacionamento | projetar aniversário, pós-consulta, ausência, jornada cirúrgica e cliente antigo para o responsável correto | `AgendaCuidados.gs` | automatizar um marco não aprovado ou atribuir atendimento eventual à Amanda |
| Atribuição | preservar origem, campanha e eventos da jornada | `attribution-journey-store.mjs` e agregações canônicas | usar clique ou prefill como consulta qualificada |

## 3. Regras de dependência

Os módulos `automation-mode.mjs`, `marketing-prefill.mjs` e `procedure-context.mjs` são política pura. Eles não podem usar `process.env`, rede, Netlify Blobs, memória de conversa, YCloud, OpenAI ou qualquer outro adaptador de efeito.

Os endpoints de webhook, retomada, lembrete e pós-consulta importam o modo de automação diretamente de `automation-mode.mjs`. Isso impede que uma mudança no planejador principal seja carregada por rotinas que só precisam saber se efeitos estão autorizados.

`whatsapp-automation.mjs` mantém reexportações de compatibilidade durante a transição. Assim, consumidores antigos continuam funcionando, enquanto novos consumidores devem importar do módulo proprietário.

O gate `npm run architecture:check` bloqueia regressões dessas fronteiras. Ele faz parte da suíte integral e deve passar antes de qualquer publicação.

## 4. Invariantes de comportamento

### Bot e segurança

- `off` não autoriza avaliação semântica, envio, agenda nem disparos programados.
- `shadow` pode avaliar, mas não pode produzir efeito para a paciente.
- somente `active`, junto dos demais gates, pode autorizar efeito para a paciente.
- urgência, risco clínico, takeover, opt-out, mensagem humana mais recente, evento desatualizado ou contexto insuficiente continuam falhando fechados.
- toda resposta final continua passando pelo contrato de saída; a extração de contexto não libera uma rota por conta própria.
- Bruna se apresenta somente como assistente ou concierge da Clínica LIV. A identidade pública não exige explicação tecnológica e nunca pode afirmar que Bruna é a médica.
- toda revisão humana informa responsável, motivo e contexto suficiente. Quando não houver texto seguro, o contrato declara `SEM SUGESTÃO PRONTA`; um holding genérico não substitui análise.

### Funil e rastreio

- `_CRM_OPORTUNIDADES` permanece a origem canônica da oportunidade.
- as abas visíveis permanecem projeções reparáveis, nunca uma segunda origem concorrente.
- `Opportunity ID` e fase governam a projeção; nome, telefone parcial ou posição da linha não substituem identidade.
- código de campanha ou template de marketing fornece contexto, mas não prova qualificação, agendamento, comparecimento ou receita.
- colunas manuais protegidas não podem ser modificadas pela reconciliação periódica.
- cada decisão operacional recebe identificador próprio e, quando disponível, `Opportunity ID`, profissional, relação, etapa, rota, motivo, versão de política/prompt/conhecimento/modelo, resultado do gate, latência e responsável pela revisão. Os campos aceitam somente códigos delimitados e nunca armazenam conteúdo da conversa ou identificadores pessoais.
- aceite HTTP do provedor significa apenas `accepted_not_delivered`. Entrega e custo só se tornam finais em `whatsapp.message.updated` com estado `delivered` ou `read` e preço numérico fornecido pela YCloud.
- eventos repetidos de `sent`, `delivered` e `read` atualizam uma única linha por hash do identificador do provedor. `_WHATSAPP_CUSTOS` nunca recebe `wamid`, telefone, nome, conteúdo, ID de conversa ou dado clínico; o vínculo com campanha, profissional e oportunidade é apenas uma resolução best-effort de chaves técnicas já canônicas, sem inferência.
- `_WHATSAPP_TEMPLATE_EVENTOS` registra apenas categoria, status e qualidade técnica dos modelos. Texto livre de motivo do provedor não é persistido. Falha na gravação devolve erro transitório ao webhook para permitir repetição segura.
- custo permanece em observação: não pode impedir resposta segura, handoff, lembrete de consulta ou cuidado pós-procedimento. Qualquer limite futuro de retomada comercial exige amostra real, decisão explícita e alteração separada do contrato proprietário.
- `Agregados` e `Google_Rotas` são duas projeções anônimas da mesma coorte Google e nunca devem ser somadas. A segunda só cruza `_FUNIL_CANONICO` e `_CRM_OPORTUNIDADES` por `Opportunity ID` exato, mas não publica esse identificador.
- grupo, landing e CTA só podem sair para o agregado por listas canônicas fechadas. Schema ausente, valor livre, lacuna ou conflito permanecem N/D; página, procedimento, pessoa e texto não autorizam backfill por inferência.

### Retomadas

- Aniversários são somente sugestões internas para envio manual, uma por telefone/ano e apenas no próprio dia. Não entram em aprovação, adiamento ou transporte da Bruna; nenhum modelo ou flag antiga pode reativar o automático. A dispensa persiste para aquele aniversário. Demais marcos mantêm seus proprietários e aprovações.

- o planejamento e o envio são etapas distintas.
- abrir o e-mail diário, a Central ou o painel móvel é somente leitura e não equivale a aprovar, cancelar, adiar ou enviar.
- nenhuma decisão do painel móvel pode vir preselecionada; uma confirmação em lote só alcança os itens escolhidos e cada item deve ser relido pelo `sourceKey` opaco imediatamente antes do efeito.
- o painel móvel não possui regras concorrentes: aprovação e cancelamento pontual reutilizam as funções proprietárias de `Retomadas.gs`/`CentralAtendimento.gs`; copiar lê exatamente o texto renderizado; adiamento altera apenas os controles humanos persistentes da Central e nunca envia mensagem.
- `Nunca retomar` aparece somente em cartões de contato proativo com telefone válido, nunca em lembrete de consulta. A ação exige seleção e confirmação explícitas, relê o item, grava a preferência canônica pelo telefone e só então cancela os planos pendentes daquele contato. `Nunca responder com robô` permanece fora do painel e separado.
- o e-mail deve declarar itens encontrados, representados e omitidos. Não pode limitar silenciosamente a lista; falha de projeção deve aparecer como `ATENÇÃO` e manter acesso à Central completa.
- cada envio revalida opt-out, takeover, janela, atividade mais recente, identidade do plano, número máximo de tentativas e contrato semântico.
- uma nova fala da paciente ou da equipe invalida qualquer decisão reaproveitada que não continue comprovadamente atual.
- cancelamento de um plano não cria automaticamente proibição permanente de contato.
- a primeira retomada de um interesse genérico em procedimento pode usar o corredor determinístico de baixo risco somente quando a conversa contém exatamente o prefill inicial e uma pergunta da Bruna ainda sem resposta, o procedimento coincide nos três textos e não há preço, agenda, sintoma, exame, imagem, risco, urgência ou orientação clínica. Dentro da janela atual, o caminho legado continua em texto; fora dela, um modelo aprovado só pode ser usado automaticamente pelo contrato adicional descrito abaixo. Qualquer turno adicional ou sinal protegido devolve o caso à revisão humana ou semântica fail-closed.
- o contrato adicional por modelo é independente e desligado por padrão nos dois lados do efeito: `RETOMADAS_AUTOMATICAS_MODELO_ATIVAS` no Apps Script e `WHATSAPP_AUTOMATIC_FOLLOWUP_TEMPLATES_ENABLED` no Netlify. A publicação de código não pode ligar nenhuma dessas travas.
- a ativação por modelo reinstala o planejador diário e o processador de cinco minutos somente depois do preflight verde, registra `RETOMADAS_AUTOMATICAS_MODELO_ATIVADAS_EM` e então liga as flags; somente conversas cuja última saída e cujo plano sejam posteriores a esse instante podem usar a nova rota. Fila antiga, inclusive uma fila criada numa ativação anterior, não pode ser retomada retroativamente.
- o planejamento por modelo usa 24 horas corridas desde a última saída da clínica, arredonda para o próximo intervalo seguro de 15 minutos entre 09:00 e 19:00 e expira em 48 horas. A segunda retomada, preço, agenda, pós-consulta e demais contextos continuam manuais.
- Apps Script e `scheduled-followup.mjs` repetem o mesmo corredor determinístico estrito e o endpoint ainda exige modo global ativo, flag própria, modelo configurado, segredo válido, horário operacional e intervalo de 24 a 48 horas. A divergência entre os dois gates deve bloquear, nunca ampliar, o envio.
- `diagnosticarRetomadasAutomaticas` é somente leitura: agrega flags, triggers, fila, última tentativa, último envio e prontidão não sensível do endpoint, sem expor paciente nem alterar Central, LEADS, fila ou propriedades.

### Agenda

- sugestão não equivale a reserva; reserva não equivale a confirmação enviada.
- repetição do mesmo evento deve ser idempotente.
- timeout ou resposta ambígua exige releitura antes de declarar falha ou criar outra reserva.
- conflito real deve virar alerta ou revisão, não sobrescrita silenciosa.
- confirmação humana pode registrar horário fora de `Datas Consulta`, mas não pode contornar a ocupação real da sala; para a Dra. Amanda, qualquer outro evento na `Sala 1` durante o mesmo intervalo bloqueia o novo agendamento e mantém o caso em revisão.
- alertas e telas de revisão reutilizam, nesta ordem, o nome explícito do comprovante, o nome canônico já conhecido por telefone em Consultas/LEADS e um nome de perfil utilizável; revisões antigas sem nome repetem essa consulta antes de exibir ou confirmar, e `Não informado` só é permitido quando nenhuma dessas fontes é válida.
- `LembretesConsultas.gs` é o proprietário da cadência de lembrete. `AgendaCuidados.gs` apenas projeta esse mesmo alvo; não pode calcular D-2, confirmação adicional ou horário concorrente.
- nome confiável e telefone brasileiro E.164 são pré-condições do envio automático. Ausência de qualquer um bloqueia antes de reservar a tentativa e vira revisão humana; o endpoint e o adaptador do provedor repetem o mesmo bloqueio.
- para atendimento presencial, a linha de `Consultas` só autoriza lembrete quando o evento vivo vinculado no Google Agenda existe e começa exatamente na mesma data e hora. Vínculo ausente, sincronização não confirmada, evento apagado, erro de leitura ou horário divergente bloqueiam antes de qualquer escrita e viram reconciliação humana. Atendimento remoto só dispensa Calendar quando modalidade e estado canônico `Não se aplica — atendimento remoto` são simultaneamente explícitos e não há vínculo residual.
- confirmação e lembrete automáticos exigem profissional explicitamente reconhecido. Amanda e Daniel mantêm fluxos separados; profissional eventual ou ausente falha fechado e segue para a equipe correspondente, sem herdar Amanda como padrão.
- `diagnosticarReconciliacaoConsultasAgenda` lê os próximos 30 dias de `Consultas` e confere o vínculo vivo no Calendar sem escrever, corrigir ou enviar. O resultado agrega alinhamentos e motivos de bloqueio sem nome, telefone ou conteúdo clínico.
- `Última tentativa de lembrete` impede novo envio automático mesmo quando o provedor falhou ou a resposta foi ambígua. O e-mail diário deve exibir revisão humana, não um novo envio previsto.
- o e-mail diário projeta, na seção de envios automáticos do próprio dia, o mesmo lembrete único autorizado por `LembretesConsultas.gs`. Cada lembrete elegível oferece cancelamento HMAC com confirmação; a ação grava o horário exato cancelado e nunca cancela a consulta, bloqueia outro cuidado ou mantém a supressão depois de um reagendamento.

### Evolução e regressão

- `bruna-policy/regression-baseline.json` é o inventário mínimo dos cenários que não podem desaparecer durante uma mudança de modelo, prompt, regra ou implementação.
- todo incidente novo vira cenário sintético falhando antes da correção; a solução deve passar pelo teste novo, pela baseline bloqueada e pela suíte integral.
- uma atualização nunca pode fazer testes passarem removendo uma proteção anterior. Deprecação exige motivo, substituto equivalente ou superior e registro explícito no candidato de mudança.
- dados identificáveis de conversas reais permanecem fora de código, prompt, teste e telemetria; somente o padrão desidentificado pode alimentar aprendizado supervisionado.

### Google e Meta

- parâmetros e códigos de campanha são preservados como evidência de origem.
- otimização deve usar eventos qualificados da jornada, não clique, LPV ou abertura do WhatsApp isoladamente.
- mudanças no mapeamento de campanha exigem casos de regressão para Google, Meta e precedência da fala explícita da paciente.

## 5. Como fazer uma alteração futura pequena

1. Identificar o proprietário único da decisão nesta matriz.
2. Alterar primeiro o teste de contrato do comportamento desejado.
3. Modificar somente o módulo proprietário e, se necessário, seu adaptador direto.
4. Confirmar que nenhuma nova dependência de efeito entrou em módulo puro.
5. Executar testes focados, `npm run change:check`, `npm run architecture:check`, suíte integral, build e `npm run ops:check`.
6. Comparar o diff com o escopo aprovado e registrar qualquer alteração de contrato.
7. Commitar o candidato antes de escrever em plataforma externa.
8. Publicar somente com autorização explícita e verificar o estado vivo.

Mudança de cópia, regra clínica, preço, cadência, fase, agenda ou atribuição nunca deve ser tratada como simples reorganização de código.

## 6. Estratégia de evolução

As próximas separações devem ocorrer em pacotes independentes e testáveis:

1. reduzir o webhook a orquestração de entrada, delegando políticas puras já estabilizadas;
2. separar classificação de oportunidade, projeção do funil e efeitos externos no Apps Script sem alterar a origem canônica;
3. ampliar os testes sintéticos do contrato já consolidado entre sugestão, reserva, confirmação e lembrete;
4. criar testes ponta a ponta sintéticos para a mesma jornada atravessando anúncio, WhatsApp, oportunidade, funil, consulta e retomada;
5. aumentar a baseline bloqueada sempre que um erro real desidentificado revelar uma classe ainda não coberta;
6. retirar reexportações de compatibilidade somente depois que nenhum consumidor depender delas.

Não mover grandes blocos do Apps Script apenas para reduzir tamanho de arquivo. Como o runtime é global e a ordem/publicação de arquivos pode ampliar o risco, cada extração deve provar equivalência em um pacote próprio antes de chegar ao deployment canônico.

## 7. Rollback

Para a candidata integrada `EVOLUCAO-BRUNA-JORNADA-YCLOUD-2026-09-12`, o baseline vivo é a v143, com retomadas por modelo já ativas e em monitoramento. Antes da publicação, o rollback é abandonar ou reverter apenas os commits desta branch. Depois da publicação autorizada, conter primeiro apenas o efeito novo que apresentar divergência; preservar fila, histórico e eventos legitimamente criados e retornar os deployments aos recibos imediatamente anteriores se a contenção não bastar.

O baseline anterior a esta modularização é o commit `2862a6ddb61302430b40bb3b8e5702d310ef2dae`. O candidato foi desenvolvido na branch `codex/modularizacao-segura-jornada-20260823`.

- antes de publicação: abandonar a branch candidata restaura integralmente o baseline sem tocar produção;
- depois de publicação do Netlify: restaurar o deploy anterior e reverter o commit da modularização, preservando os registros operacionais gerados depois dela;
- Apps Script: esta primeira modularização não altera arquivos `.gs`, versão, deployment nem triggers; nenhuma reversão do Apps Script deve ser feita por causa dela;
- contenção imediata do bot: o modo `off` continua sendo a trava operacional fail-closed, mas sua alteração é uma ação externa separada e deve ser registrada;
- dados de pacientes, oportunidades, agenda e histórico não devem ser revertidos automaticamente junto com código.

O rollback precisa ser seguido de smoke tests, conferência do modo de automação, webhook, filas programadas, funil e agenda. A causa deve ser registrada antes de uma nova tentativa.

## Cuidados programados — candidato local 12/09/2026

CuidadosProgramados.gs é o proprietário de identidade de marco, decisão persistente, consentimento, planejamento de horário, validação do Calendar e recibo operacional dos cuidados. AgendaCuidados.gs gera as propostas; CentralAtendimento.gs e PainelDecisoesDiarias.gs projetam e recebem decisões explícitas; Retomadas.gs reutiliza o gatilho existente e o transporte autenticado, sem ampliar a regra de retomada automática de marketing. scheduled-care.mjs recebe apenas a identidade do plano e relê validate_care_send em Code.gs antes e depois da reserva. Seu recibo de reserva não expira em um novo disparo. Reconciliar recibo é somente leitura no provedor e escrita do registro local da operação.

Invariantes: GET do painel não escreve; dispensar não altera preferência permanente; dias decorridos no Calendar não significam atendimento realizado; nascimento/consentimento não são inferidos; aprovação liga texto, horário e contexto; cadastro/profissional/evento alterados invalidam o envio; falha ambígua nunca autoriza nova tentativa automática. A integração é coberta por CuidadosProgramados.test.mjs e scheduled-care.test.mjs, além dos consumidores existentes. O histórico usa o escritor canônico registrarTurnoConversa_, com Opportunity ID e profissional. A migração aditiva ocorre somente após publicação autorizada, sem deslocar índices existentes.


### Integridade contextual, revisão de 12/09/2026

conversation-memory é o proprietário da adaptação de histórico para IA e da gravação condicional por versão, incluindo recuperação e resumo semântico. openai-shadow reutiliza essa adaptação e preserva a cauda da mensagem atual quando há limite de tamanho. O webhook vincula o resumo ao evento de entrada: atividade posterior humana ou do paciente invalida o resultado antigo. procedure-context resolve correções e ambiguidades de nomes; whatsapp-automation importa a regra para não restaurar um procedimento recusado/comparado ao enriquecer pelo histórico. Essas regras não modificam atribuição, identidade, preços aprovados ou fatos clínicos.

### Cópia contextual das retomadas — 14/09/2026

Retomadas.gs mantém a autoria da sugestão e consulta a última pergunta da clínica para evitar reapresentação, nova coleta de nome ou a mesma descoberta aberta. scheduled-followup.mjs espelha apenas o texto exato permitido no corredor automático existente, preservando o veto semântico para os demais casos. A mudança não replaneja fila nem altera cadência, janela, cuidado, preferências, aprovação ou gatilhos. Contrato: followup-message-copy.

## Integridade de continuidade — 17/09/2026

`patient-turn-context.mjs` é proprietário puro dos sinais de aceite informativo, resposta automática comercial e recuperação do assunto da última oferta; não autoriza preço, agenda ou envio. `whatsapp-automation`, `conversation-action-controller`, `lead-classifier` e `lifting-information` consomem esses sinais nos próprios contratos.

`outbound-reply-gate` registra em `conversation-memory` somente o corpo efetivo confirmado pelo provedor, antes de aguardar o ledger externo. `conversation-ledger` recompõe esse mesmo turno a partir de recibo aceito, sem reenvio. `conversation-memory` mantém merge condicional, autoria, cronologia e limite existente; cache preenchido não dispensa conferência durável em uma continuação. Falha nessa leitura preserva o contexto disponível, sem fabricar turnos.

`lifting-information` mantém os fatos educativos por procedimento; o aceite pode selecionar o tema da última oferta informativa, nunca outro procedimento. Novos fatos de recuperação derivam das páginas canônicas cervical/otoplastia; cuidado individual segue humano. `Retomadas.gs` continua proprietário do texto, com equivalência no gate Netlify e compatibilidade de cópias legadas.

## Convite Google — 20/09/2026

`CuidadosProgramados.gs` é o proprietário do propósito `google_review`, texto, janela e identidade durável por telefone. `AgendaCuidados.gs` apenas inclui o marco; Central/painel/e-mail apresentam a sugestão para aprovação individual. `scheduled-care.mjs` transporta somente recibo canônico atual e recusa outros profissionais. `outbound-reply-gate.mjs` impede que texto livre da IA substitua essa decisão. O convite não muda relacionamento, fase, qualificação, nota do Google ou dados clínicos.

`Retomadas.gs` consulta o reconhecedor do convite em `CuidadosProgramados.gs` para que silêncio após avaliação pública nunca inicie retomada de vendas, mesmo com fase comercial antiga.

### Recuperacao de conteudo indisponivel

`inbound-recovery.mjs` preserva os corpos assinados por disponibilidade e separa seus recibos de trabalho dos efeitos de resposta. Uma versao textual posterior so supera recibo indisponivel com a mesma identidade opaca de telefone de origem/destino, mensagem e horario. `LeadClassification.gs` preenche apenas corpo IN vazio com identidade e horario coincidentes, preservando o event ID canonico. `Code.gs` permite esse enriquecimento em duplicatas sem nova insercao de lead. `conversation-memory.mjs` prefere o texto recuperado ao marcador indisponivel. `ycloud-webhook.mjs` conserva o evento original na memoria e consulta o recibo de envio original antes de qualquer resposta; recuperar historico nao remove pausa humana nem permite novo envio. Recibos legados sem disponibilidade continuam terminais.

### Acolhimento e intenção de preço — 26/09/2026

`bruna-conversion-experience.mjs` decide se há interação anterior da clínica; entradas da pessoa não suprimem a primeira apresentação. O indício legado de cadastro atualizado só se aplica sem histórico e fora da repetição da mesma mensagem/recuperação de gravação. `patient-turn-context.mjs` é o proprietário linguístico comum de pergunta de custo, consumido por `whatsapp-automation.mjs` e `conversation-action-controller.mjs`; reconhecer pergunta não autoriza faixa, agenda ou qualificação. As políticas próprias de preço, CTA, repetição e transporte permanecem obrigatórias. Nenhuma mudança na recuperação assíncrona.

### Preço direto — 26/09/2026

`surgical-price-policy.mjs` é proprietário da liberação numérica, envio único e distinção de escopo de redução de orelha. O planejador e o enriquecimento por relacionamento importam a mesma resolução; reconhecimento de pergunta não define indicação ou orçamento. O contrato de saída valida o motivo, procedimento e ressalvas antes de admitir a faixa. `surgical-price-review.mjs` gera a cópia, artigo solicitado e próximo passo opcional; `conversation-action-controller.mjs` conserva autoridade sobre CTA, recusa e quantidade de links. Sem mudança de transporte, Apps Script ou filas.

### Execução da retomada prometida — 26/09/2026

O horário e a elegibilidade continuam pertencendo à política de retomada. O agendador `human-resume.mjs` despacha `human-resume-background.mjs` somente com a flag de produção `WHATSAPP_HUMAN_RESUME_BACKGROUND_ENABLED=true`; sem ativação, preserva o agendador anterior. O worker autentica o segredo existente e respeita o modo global. Cada reserva é adquirida apenas quando o atendimento vai começar; a fila original permanece canônica e seu estado de revisão humana não é reaberto por publicação.

Falha em uma leitura obrigatória antes da chamada ao provedor é recuperável. Não se chama o provedor sem contexto. `outbound-reply-gate.mjs` mantém a reserva como processamento enquanto relê o contexto e registra a tentativa imediatamente antes da chamada ao provedor. O ledger só substitui recibo preparado se o proprietário de saída confirmar uma reserva atual e ainda não tentada; nunca substitui aceito/persistido. Timeout do provedor e estados antigos incertos continuam em revisão, sem reset automático. O alerta técnico de atraso reutiliza o adaptador de e-mail e sua deduplicação canônica, sem assumir autoria humana ou retirar o atendimento da fila.

### Contrato de ressalva de preço — 27/09/2026

`surgical-price-policy.mjs` possui `SURGICAL_PRICE_DISCLOSURE` e `hasApprovedSurgicalPriceDisclosure`: referência de planejamento, não orçamento fechado, valor individual após avaliação e fatores de composição. `surgical-price-review.mjs` compõe faixa e ressalva; `outbound-reply-gate.mjs` valida o mesmo contrato para webhook, retomada e respostas revisadas. Números, procedimento, envio único, janela e intervenção humana permanecem sob seus proprietários existentes. A validação aceita a ressalva legada para histórico/retomadas já preparadas; novas respostas usam só a curta. A referência SITE não significa pedido de link. Preço não implica agenda; prefill não prova leitura ou decisão pessoal.

### Ponte opcional até a consulta — 2026-09-29.2

O `conversation-action-controller.mjs` continua proprietário da permissão: `replyContract.consultationNextStep` admite `offer_availability` ou `answer_only`, sem mudar estágio para agenda nem confirmar consulta. Usa a continuidade já compartilhada para reconhecer explicação anterior, além de relato pessoal, convite ou recusa. `openai-shadow.mjs` transporta somente a permissão validada; `patient-replies.mjs` e `ycloud-webhook.mjs` consomem o mesmo campo. O classificador de CTA reconhece conferir horários e disponibilidade. `appointment-suggestions.mjs` associa aceite curto à última oferta concreta e invalida recusa posterior. O gate final, revisão humana e o fluxo real da agenda continuam autoritativos. Regressão transversal: `bruna-ponte-consulta.integration.test.mjs`.

### Nome de tratamento conservador — 2026-09-29.3

`profile-name.mjs` mantém a propriedade da validação do nome de perfil e da precedência da identificação pessoal explícita. A leitura comercial usa normalização de acentos sem modificar o nome retornado. `human-resume-policy.mjs` passa a consumir `usableProfileFirstName`, como os compositores de abertura, preço, madrugada e agenda, eliminando sua interpretação paralela. A IA recebe somente o nome validado e não deve recuperar um vocativo comercial de mensagens antigas. Ausência de nome não bloqueia resposta nem altera identidade clínica, destinatário, consentimento ou rota. Regressão transversal: `bruna-nome-pessoal.integration.test.mjs`.

### Aceite de dois assuntos informativos — 2026-10-04.1

`patient-turn-context.mjs` resolve apenas a escolha plural estrita dos dois assuntos da última oferta reconhecida (procedimento e valores); não amplia o aceite genérico usado por agenda. `whatsapp-automation.mjs` passa esse pedido contextual pela política de preço vigente, sem reescrever a mensagem original. `lifting-information.mjs` e o contrato de `conversation-action-controller.mjs` consomem a mesma resolução. `surgical-price-review.mjs` compõe fatos aprovados e faixa já autorizada, declarando exatamente os assuntos cobertos. Webhook e retomada humana compartilham o compositor; `semantic-reply-policy.mjs` exige concordância semântica e cobertura de todos os pedidos, antes do gate final. Campos de cobertura são internos ao candidato, nunca aceitos da IA. Nenhuma alteração de fontes clínicas, valores, efeitos, cadência, fila, preferência humana, agenda ou classificação. Regressão: `bruna-dois-assuntos.integration.test.mjs`, transporte e retomada simulados.

### Reações sem efeitos de atendimento — 2026-10-04.2

`inbound-message-kind.mjs` é proprietário puro da distinção entre reação e mídia real. Webhook o aplica depois da assinatura e identidade obrigatórias, antes de recuperação, memória, CRM, debounce e filas. Planejador e política de retomada importam a mesma regra. `human-resume-queue.mjs` não agenda reações nem substitui perguntas reais. O processador descarta jobs legados pela conclusão condicional existente, com `controlStatus: preserve`: preserva a posse atual, geração, recibos e intervenção concorrente. O recibo só chama de material tipos reais de mídia. Emoji dentro de texto continua sendo texto e passa por triagem normal. Sem alteração de eco humano, Apps Script, cadência, fontes clínicas ou regras comerciais. Regressões: `bruna-reacoes.integration.test.mjs` e `human-resume-queue.test.mjs`.

### Entrada ausente e acolhimento — 2026-10-04.3

`extract-inbound-text.mjs` é o proprietário puro da leitura de texto; webhook e `inbound-recovery.mjs` o importam. O reexport do webhook preserva compatibilidade dos consumidores existentes. A fila só aceita melhoria de indisponível para texto com o mesmo telefone de origem/destino, ID e horário; nenhum anúncio, erro ou citação vira pergunta. Mídia continua com seu tipo próprio. A extração é idêntica à anterior do webhook; a correção é a equivalência dos envelopes na recuperação, comprovada antes/depois com o SDK instalado e payloads sintéticos. Assinatura, bytes, geração, ETag, lease e exclusão condicional não mudam.

`patient-replies.mjs` é proprietário do acolhimento sem conteúdo. O webhook fornece apenas a evidência já existente de interação anterior, relacionamento e profissional. Primeiro contato sem contexto recebe apresentação e uma pergunta; histórico conhecido não reinicia aquisição e profissional diferente não recebe apresentação da Amanda. O dado continua desconhecido no CRM até haver conteúdo confiável, independentemente do texto de boas-vindas. `surgical-price-review.mjs` mantém esclarecimento neutro quando falta procedimento, sem alegação de mensagem incompleta. Assunto conhecido, takeover, opt-out, atendimento ativo, duplicidade, modo off/shadow, fala mais recente e reação mantêm os gates existentes. Não muda estratégia comercial, faixa, agenda, Apps Script nem cadência. Regressões: `bruna-entrada-acolhedora.integration.test.mjs`, `missing-text-webhook.test.mjs` e `netlify-blobs-contract.test.mjs`.

## Sol 6.1 e redação contextual — publicado em 11/10/2026

`bruna-model-config.mjs` é o proprietário único do modelo `gpt-6.1-sol`, esforço `medium` e teto de 4096 tokens de saída, incluindo raciocínio. `openai-shadow`, `lead-classifier` e `scheduled-followup-context-review` importam essa configuração, ignorando overrides legados. O pacote 2026-10-11.2, publicado em 11/10/2026, centraliza os prazos em 20 segundos para conversa/retomada humana, 15 para classificação e 12 para revisão de retomada. A revisão única compartilha os 20 segundos e exige 8 segundos restantes; não há retry em falha nem reinício do prazo. A classificação mantém seu envelope externo de 20 segundos. Os três adaptadores pedem saída concisa e rejeitam respostas explicitamente incompletas. Histórico e prefixo estável do prompt permanecem preservados.

No release de 11/10/2026, a seleção contextual dependia de uma lista de códigos e mantinha os preços fora da redação livre da retomada. Esse é o registro histórico daquele pacote. O pacote 2026-10-15.1 publicado e descrito no início deste documento substitui essa seleção nos dois caminhos: preview semanticamente confirmado pode receber redação contextual se a IA escolher contextual, o candidato operacional não exigir approved_exact e preservesProtectedFacts passar. approved_exact conserva a cópia. A comparação é limitada a literais e classes explícitas, com equivalência BRL conservadora; o prompt exige trecho financeiro aprovado literal e o seletor preserva a ressalva aplicável. Divergência conserva a prévia aprovada; cobertura do pedido, rota, profissional, procedimento e gates materiais continuam exigidos.

Consumo do plano ChatGPT não foi implementado: hospedagem remota requer elegibilidade/autorização específica e transporte SSE/OAuth compatível. Daniel autorizou publicar usando a API paga enquanto a integração da assinatura aguarda aprovação. Não há alternância automática de cobrança. Nenhuma credencial do Codex pode ser reaproveitada por suposição.

O gate `scripts/check-bruna-model-live.mjs` roda somente no build Netlify de produção quando o manifesto marca uma publicação que exige validação real. Usa os três adaptadores, 21 cenários sintéticos (incluindo dois de histórico completo e dois de papada) e três áudios sintéticos, com o segredo já injetado no build; não lê nem envia mensagens reais. A falha interrompe o build antes de publicar. Os diagnósticos usam linhas limitadas por cenário e blocos de falha com segredo redigido, para preservar o recibo no log hospedado. Nenhuma chave ou erro bruto do provedor é registrado. Os marcadores permanecem ativos após o fechamento para manter a validação nos builds futuros de produção.


## Contrato de áudio e arquivo de conversas (candidato 2026-10-13)

O adaptador audio-transcription.mjs é proprietário da validação de mídia e da transcrição. Somente o webhook autenticado o chama; áudio incerto não autoriza resposta, agenda ou aprendizado. patient-turn-context.mjs define o marcador transitório e conversation-memory.mjs controla sua substituição. O refresh do contexto espera áudio pendente antes de montar a resposta. Transcrições não são novo proprietário de regra clínica.

conversation-archive-outbox.mjs é proprietário da captura imutável de texto antes da classificação, com chaves por conteúdo e identidade, independente do ledger. O webhook só captura após autenticação; os transportes YCloud guardam o texto efetivo antes do envio e enriquecem a aceitação sem provocar reenvio por falha secundária. ConversationArchive.gs projeta até três revisões por ciclo em arquivos individuais privados, relidos por hash antes do recibo; a fila só remove a revisão reconhecida. Enriquecimento posterior é nova revisão do mesmo evento. O lease libera o lock do atendimento durante Drive I/O. Não envia WhatsApp, não altera agenda/CRM e não baixa mídia. A cobertura é a dos eventos recebidos e transportes instrumentados. Flags default-off; revisão independente, preflight e recibos de Apps Script/Netlify/Drive são obrigatórios.

## API essencial publicada — 15/10/2026

`scripts/check-bruna-model-live.mjs` conserva cenários, prazos e asserções, mas deixa de repetir a requisição paga após timeout apenas para medir diagnóstico. A falha original permanece reprovada; logs limitados e redigidos e o gate independente de áudio são preservados. `scheduled-followup.mjs` verifica configuração de transporte antes da revisão semântica, depois dos gates determinísticos e da janela; ausência bloqueia, e template só é exigido na modalidade correspondente. A revisão não pode reparar uma configuração ausente. Nenhum consumidor ganha autorização de envio, novo retry ou bypass de contexto. Publicado e verificado em produção pelo commit 3b66195b8b13a896ccdd63740e3f67398f7d7d4c, deploy 6ad0c377e0be1096575458ca, em 2026-10-15T12:18:04.837Z. Gates 21/21, dois históricos e 3/3 áudios preservados; fechamento documental e recibos em `auditorias/bruna-api-essencial-2026-10-15/PUBLICACAO.json`.
