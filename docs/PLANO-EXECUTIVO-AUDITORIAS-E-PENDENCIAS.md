# Plano executivo — auditorias, pendências e prazos

## Site, Bruna e Central em produção · 17/12/2026

A Netlify publicou c3f9c85b no deploy 6b240e330532547e8b6c5f9f. A Central está na v195, conferida nos 37 arquivos, no serviço e na página de orçamento. Esta atualização substitui o estado local das revisões incluídas abaixo. O atendimento mantém as configurações de agenda e as confirmações humanas. Sem mudanças em anúncios.

O primeiro build parou no plugin e o segundo atingiu o limite de tempo na recusa de retomada. Com a regra de pausa direta e o teste adicional de recusa indireta, passaram 32 cenários, incluindo dois históricos completos, três áudios e dois testes de redação com dados fictícios. As 54 páginas e 31 recursos do site responderam corretamente. Em seis páginas o link da marca foi normalizado pela Netlify para a raiz. As três vistas do caso combinado estão fora do acesso estático e a função exige a declaração de idade. Não há envio a pacientes nos testes.

Conferir a primeira entrega natural e rever em 24h, 48h e 7 dias os pedidos de horário, os alertas sem resposta, a entrega da YCloud e as consultas confirmadas por origem. Não contar clique, pedido de horário ou retomada como consulta. Rever o alerta se houver falha de IA ao receber pedido de foto. Para reverter, usar 8c302dac no deploy 6b2071b1fbc43249d57da8af e, se necessário, restaurar a Central v194 na mesma implantação e no editor. Preservar as filas e os recibos, sem reenvio.

## Recusa de novos lembretes comerciais · 17/12/2026

O ensaio de adf384d1 parou em 12 segundos na revisão de uma recusa. Nenhuma autorização de envio foi gerada. A revisão acrescenta um veto antes da IA para quem prefere não receber novos lembretes. O ensaio conserva a frase original, exige zero chamadas para ela e verifica com o modelo uma segunda recusa indireta. Permanecem os limites de tempo, a necessidade de aprovação dos 32 casos e a verificação de áudio. O lembrete administrativo de consulta segue suas regras próprias.

## Central LIV v194 · 17/12/2026

Publicada às 13h10 de Brasília a partir de 19eada45. O editor e a implantação conferem com os 37 arquivos. Serviço e página de orçamento responderam HTTP 200. A Central aceita as duas formas de registrar o pedido de horário. Mantidos o endereço, as permissões e as configurações de agenda. Conferir a conversa antes de agir sobre uma retomada ou um pedido em aberto. Para reverter, restaurar a v193 no editor e na mesma implantação, preservando os registros e sem repetir envios.

## Revisão integrada e liberação · 17/12/2026

Daniel confirmou a revisão clínica e as autorizações de uso das imagens. A versão local passou em 4.096 testes. A Central preserva a ação anterior de agendamento e acrescenta a confirmação do registro da seleção. Conferidos os cabeçalhos da LEADS, a integração ativa, a chave de produção e o manual. A validação de texto, histórico e áudio ocorre na publicação da Netlify. Se a IA falhar diante de um pedido isolado de foto, conferir o alerta e o histórico antes de responder. Um encaminhamento não representa uma consulta marcada.

## Continuidade depois do preço e atalhos de contato · 17/12/2026

**Somente local.** A simulação reproduziu três pedidos de horário após o preço que terminavam sem resposta nem alerta. Agora os três seguem para conferência com compromisso e recibo. Perguntas sobre inclusão ou abatimento do valor da consulta seguem para revisão humana. O pedido de foto sem resposta prevista ficou com alerta e processamento pendente quando o modelo simulado falhou. Verificar essa situação antes de publicar.

A fila de revisão da Amanda diferencia perguntas sem resposta registrada, preço já informado, pausa, retorno da equipe, horários solicitados ou oferecidos e agendamento a conciliar. Conferir o histórico, a agenda e o vínculo antes de agir. Nenhuma nova reserva ou contagem de conversão decorre da fila.

Os 20 artigos educativos receberam um atalho para o contato existente. Chrome local em 54 rotas e três larguras, 60 saltos verificados e 456 posições de WhatsApp em duas larguras com atribuição simulada, 438 respostas e 18 alertas. A página de segurança preserva o botão direto. Não há medida de conversão real. Sem publicação nem sincronização externa.

## Textos das retomadas por dúvida · 17/12/2026

**Somente local.** A primeira sugestão traz uma pergunta curta sobre a dúvida expressa. A segunda deixa a pessoa à vontade, sem insistir. Foram separados consulta, orçamento cirúrgico, pagamento, horários, recuperação, receio de operar e naturalidade. Mantidos os bloqueios e os modelos automáticos elegíveis.

Passaram 1.141 testes locais da Central e rotinas relacionadas, incluindo 12 específicos dos textos. Antes de liberar, conferir uma amostra de rascunhos com histórico real e a revisão humana de preço. Sem publicação ou envio nesta etapa.

## Retomadas comerciais antes da consulta · 17/12/2026

**Somente local.** A Central e a Bruna verificam sinais de consulta já marcada, pausa e conferência de horário pendente antes da retomada comercial. Uma aprovação antiga não elimina esses impedimentos. A revisão local também procura recusa e texto repetido antes do recorte de contexto. Nenhuma alteração na frequência, nos lembretes ou na agenda.

Passaram 1.129 testes locais, incluindo 209 direcionados. Antes de publicar, verificar os dois destinos e comparar os bloqueios com o histórico disponível, as pendências e as consultas reais. O relato da pessoa é motivo para suspender uma abordagem, sem registrar conversão. Sem disparos nem uso de modelo real nesta revisão.

## Agendamento e valor da consulta · 17/12/2026

Um pedido explícito de primeira consulta com horário e pergunta final sobre o valor da consulta gera uma única pendência com os dois assuntos. Sem confirmação do registro e da entrega do alerta, a Bruna não afirma que encaminhou. A pergunta de preço isolada não autoriza iniciar a agenda. Verificado localmente, sem publicação.

## Correção local do pedido de preço com fotos · 17/12/2026

Reproduzidas duas falhas na versão anterior. O pedido também incluía informações sobre lifting e a resposta prevista cobria só três de quatro assuntos. O modelo recebia orientações incompatíveis sobre incluir ou omitir a faixa. O recibo anterior não permite recuperar o texto produzido naquele momento.

Passaram 4.057 testes no conjunto local em revisão, inclusive a simulação integral de WhatsApp. No ensaio sintético da versão 2026-12-17.integrada.14 (493b3a41), passaram 32 conversas com modelo real, incluindo os dois históricos completos, três áudios e dois casos de redação. O pedido de preço com oferta de fotos passou nos 13 critérios, incluindo explicação do lifting, fotos opcionais, queixas e faixa global única. As 39 chamadas retornaram HTTP 200. A redação posterior que convida a enviar fotos se a pessoa se sentir à vontade ainda requer novo ensaio real. Sem autorização de publicação.

## Pedidos de agendamento da Bruna · 17/12/2026

**Somente local.** Na simulação inicial, 12 de 21 pedidos diretos terminavam sem resposta nem alerta. Após a correção, 63 de 63 pedidos geraram uma resposta com a preferência e um alerta, incluindo 21 diretos, 21 complementos ao texto do site e 21 substituições do texto com referência. As 42 entradas do site mantiveram a atribuição simulada. Foram testadas mastopexia, prótese de mama e abdominoplastia.

A equipe confere o horário solicitado. Duas opções, horários exatos e restrições não autorizam reserva. Uma expressão imprecisa como “depois do almoço” pode exigir avaliação humana sem resposta automática. Falhas de alerta ou registro não autorizam anunciar o encaminhamento. Revalidar na versão a publicar a entrega real, as pendências da Central e a ausência de duplicatas. Não houve publicação, sincronização externa nem teste pago nesta correção.

## Ensaio real concluído em 17/12 às 12h20

**Revisão 807890f7, com uma reprovação.** O recibo local 1797520574933 registrou 39 chamadas HTTP 200, sem erro 401, e reserva estimada de US$ 1,21. Passaram 31 das 32 conversas, inclusive os dois históricos completos, com 80 e 81 mensagens. O primeiro respeitou o nome escolhido e respondeu o preço sem perguntar o nome de novo. Os três áudios passaram, inclusive o silêncio sem autorização de resposta. Os dois testes de redação passaram.

O caso de preço com oferta de fotos terminou em 10,7 segundos. O modelo respondeu, a verificação de saída permitiu o texto e não houve confirmação da resposta prevista. O recibo não discrimina qual requisito do caso falhou. Conferir essa composição na versão de publicação antes de liberar. Os ajustes posteriores de guias e anúncio cervical ficaram fora deste ensaio real. Sem Netlify, publicação ou contato com pacientes.

## Site, guias de preço e respostas da Bruna · 17/12/2026

**Somente local.** Os atalhos de face, mamas e corpo ficam na abertura. Botões de horários preservam a intenção. O relatório passou de dois para seis guias de preço. A Bruna reconhece perguntas completas de consulta, acompanhamento e composição do orçamento, sem estimar preço individual. O teste de composição passou a exigir explicação sem números para esse pedido exato e mantém a revisão para outros pedidos de preço.

4.020 testes locais passaram. Chrome em 54 páginas e duas larguras, 456 posições simuladas, 438 respostas preparadas e 18 encaminhamentos de crianças e retornos. Sem falha de cobertura para os textos literais testados. Verificação estática da inicial e redução de mama em quatro larguras, build de 193 arquivos e 54 URLs.

A validação é sintética e não comprova conversão. Próxima etapa com Alto para pedidos de agendamento em texto livre, confirmação de pendência humana e variações de dia e hora. Aguardar autorização para modelo real, áudio, validação clínica e publicação. Não sincronizado com o Drive.

## Histórico longo e forma de tratamento · 17/12/2026

Na versão local 2026-12-17.integrada.13, o pedido explícito de usar a preferência do começo da conversa pode ser atendido mesmo quando estiver fora das 32 mensagens recentes. A prévia original e a seleção de texto literal podiam deixar essa preferência de fora. O recibo anterior não identifica o critério reprovado. A nova bateria distingue os critérios de nome, preço e decisão sem registrar o texto.

Passaram 4.004 testes locais, sem falhas ou omissões. Repetir com a API real depois de 12h03 de Brasília, mantendo os dois históricos e os três áudios obrigatórios. Um caso reprovado por conteúdo continua reprovado mesmo que os demais passem. Preservar o limite estimado de US$ 5 e interromper em erro de autorização. Sem permissão para publicação.

## Oito frentes locais · 17/12/2026

**Bruna.** Ensaios de 80, 81 e 150 mensagens, sobreposição de histórico e mudança de assunto. O pedido de primeira avaliação com um procedimento e uma preferência explícita em duas frases agora segue para conferência humana. A simulação cobriu a falha de alerta, posse humana, recusa e indisponibilidade de IA, além das regressões de transporte e planilha. Com 401 entradas distintas e recibos repetidos, a fila recuperou 400 sem duplicar. A excedente permaneceu visível para revisão. O teste em memória não mede a duração sob carga no Google.

**Site.** A apresentação da médica na inicial oferece Face, Mamas e Corpo juntos. Os três links mediram 44 px de altura em 320, 390 e 1280 px. Corrigido o transbordamento no quarto cartão de prótese de mama. O Chrome local abriu a inicial, mamas, contorno corporal, prótese, mastopexia e abdominoplastia. Em 390 px, cache desligado, 150 ms e 150.000 bytes/s, a soma dos recursos medidos caiu cerca de 13 KiB na inicial, mamas e contorno corporal. Duas fontes Newsreader reduzidas com fontTools 4.69.1, todos os 224 caracteres, métricas horizontais e eixos variáveis preservados. Sem estimativa de conversão real.

Suíte com 4.000 testes aprovados. Após os ajustes finais de navegação e layout, passaram 147 testes do site e seis percursos com mensagens capturadas localmente no Chrome, resolução simulada de origem e resposta simulada. Build de 193 arquivos e 54 URLs. Sem plataforma externa, envio ou IA paga.

O diagnóstico anterior de correção de nome com modelo real e os testes de áudio permanecem pendentes. Na próxima revisão, conferir o recibo da equipe antes de afirmar encaminhamento e validar atribuição com o armazenamento autorizado. Não ativar nem publicar por este registro.

## Resultado da repetição · 17/12/2026 às 11h41

**Validação real incompleta.** No ensaio local 1797518472451 da revisão 5016185d, o modelo respondeu em 10,078 s de 20 s no histórico de 80 mensagens. A verificação de saída permitiu a resposta sintética, mas os critérios conjuntos de comportamento do caso de correção de nome não passaram. O recibo não permite afirmar se houve erro de nome ou outra divergência na decisão. Os outros 31 cenários, inclusive o segundo histórico e a nova prova de fotos, e os dois casos de redação não foram executados.

O primeiro áudio teve HTTP 401 por falta de api.model.audio.request, apesar de Audio estar salvo como Request na chave restrita e de duas execuções anteriores terem transcrito os dois áudios com fala. O erro também atingiu um arquivo com fala, sem evidência de que o silêncio fosse a causa. Rever a permissão efetiva após propagação e, se persistir, conferir a função no projeto e encaminhar o erro ao suporte sem chaves. Não ampliar o acesso geral. Sem publicação, uso da Netlify ou contato com pacientes.

## Autorização de áudio da Bruna · 17/12/2026 às 11h40

O painel da OpenAI confirmou Audio em Request na chave Bruna Testes, preservando os outros acessos, limite mensal e expiração. Às 11h36 e às 11h39 os áudios fictícios de 4 e 72 segundos passaram. O áudio de silêncio recebeu HTTP 401 por permissão insuficiente em ambas as execuções. As conversas não foram iniciadas nessas tentativas. Habilitada a opção local de diagnosticar conversas primeiro, mantendo o silêncio obrigatório e a interrupção no primeiro erro de autenticação. Nenhuma autorização de publicação.

## Histórico do WhatsApp e LEADS · 17/12/2026

**Local, desligado.** Cinco entradas de texto do dia 16 estavam no arquivo e ausentes do histórico. A causa não foi confirmada. O candidato inclui conferência automática do arquivo, recuperação restrita por recibo e aviso consolidado no cabeçalho Fila da Central. O ensaio sintético cobriu os cinco fragmentos, atendimento humano, reexecução, perda de confirmação, divergências de identidade e falhas de leitura.

17/12 · Histórico do WhatsApp. 25 testes novos, 466 testes focados e 3.982 testes integrais aprovados. Ensaio sintético com três tentativas esgotadas, 5/5 entradas recuperadas, zero duplicações e zero respostas. Sem recibos originais, 5/5 pendências sinalizadas sem gravação de histórico. Build local com 193 arquivos e 54 URLs. Sem alterações externas.

Antes de ativar, revalidar IDs, estrutura, acionadores, cotas e permissões, revisar o código de forma independente e obter autorização. Começar por auditoria e verificar as pendências do primeiro ciclo antes de avaliar reparo. Conferir os cinco itens históricos separadamente. Não houve alteração em produção, instalação, envio ou sincronização do Drive. Monitorar o primeiro ciclo, 24 e 48 horas após eventual ativação.

## Ensaio local com API · 17/12/2026 às 11h20

**Validação incompleta.** A versão 6ca02a83 foi testada exclusivamente com dados fictícios. Das 32 conversas, 18 passaram, a 19ª falhou e 13 ficaram sem execução, inclusive os históricos de 80 e 81 mensagens. O modelo concluiu a chamada de orçamento com fotos em 10,4 segundos. O recibo não contém o texto retornado. A prévia parcial desse ensaio divergia da resposta completa preparada pelo WhatsApp.

A primeira requisição de áudio recebeu HTTP 401. Nenhuma das três transcrições foi validada. Os dois testes de redação ficaram pendentes. A reserva estimada de US$ 0,692421 não é uma fatura. Sem Netlify, publicação, contatos ou agenda. Recibo local ensaio-1797517229484.json, SHA-256 8F4EE828BB2D67266983CAEE7CC59371EE39DAF259910C02E3952D3DB45FC6BE.

Ajustado somente o diagnóstico local, com 45 testes offline aprovados. Os históricos e o pedido de fotos passam à frente, usando a resposta completa do WhatsApp e os mesmos critérios de aprovação. O teste hospedado continua exigindo também a capacidade de complementar uma prévia parcial. Antes de repetir, conferir o acesso à transcrição da chave de teste e obter autorização para nova execução paga. A validação clínica e de imagens continua pendente.

## Revisão final local e acompanhamento semanal · 17/12/2026

- A auditoria semanal da Bruna foi reativada para segunda-feira às 15h de Brasília. Primeira execução prevista em 21/12. A rotina diária das 9h e das 17h continua separada.
- Cruzar as conversas disponíveis no WhatsApp, LEADS e CRM dos últimos sete dias com a semana anterior. Registrar cobertura e incerteza. Apresentar até três propostas priorizadas com exemplos fictícios, evidência, risco e indicador. Daniel decide quais testar. A auditoria não envia mensagens nem altera a operação.
- Na versão local 2026-12-17.integrada.12 passaram 3.941 testes, incluindo 30 cenários desta revisão da Bruna sobre recusas, desistências, pedidos sem link e oferta de foto junto de preço e galeria. No celular foram conferidos consulta, perfil, acesso aos casos e espaço para a barra do WhatsApp, inclusive em 320 × 568. Repetir as verificações em 24 e 48 horas depois de uma implantação autorizada.
- Sem autorização de publicação. Continuam em aberto a conferência clínica e das imagens, o teste da versão exata com modelo real, áudio e histórico integral em ambiente controlado, a reconciliação do manual na implantação e a comprovação de entrega pelo YCloud. Cancelamentos corretos não comprovam entrega. Medir conversão só com dados posteriores à implantação.

## Retomadas da manhã · 17/12/2026 às 10h49

A produção cancelou os dois contatos por intervenção prévia da equipe (human_takeover_active). A fila marcou a tentativa de processamento das 10h30 às 10h34min14s e a das 10h45 às 10h49min14s, no horário de Brasília. Nenhuma das duas linhas tem data de envio e não houve nova saída para esses contatos na conferência do histórico. Manter os dois casos encerrados para essa retomada.

O bloqueio na execução já funcionou em produção. Evitar a criação dos planos continua sendo uma mudança da candidata local. A entrega pelo YCloud após a recarga ainda exige um comprovante de envio e entrega de uma mensagem legítima. Não reativar planos cancelados para testar o provedor.

## Evidências de orçamento e aceite · 17/12/2026

**Candidata local 2026-12-17.integrada.11.** Os 3.911 testes locais passaram. A rotina de conferência executada localmente, em memória e sem escrita, reproduziu a distribuição abaixo nas nove oportunidades. Preservada a correção anterior para a oferta de foto na conversa sobre lifting cervical. Sem publicação.

Entre 01/12 e 17/12 às 10h22, os 57 registros comerciais analisados puderam ser relacionados a uma mensagem de origem, à oportunidade, ao telefone e ao profissional. O novo registro de orçamento às 10h16 explica a diferença em relação ao recorte anterior.

| Marco | Registros | Oportunidades | Fala da outra parte | Exigem contexto |
| --- | ---: | ---: | ---: | ---: |
| Aceite do procedimento | 34 | 6 | 17 | 17 |
| Orçamento enviado | 23 | 5 | 2 | 21 |

As categorias se sobrepõem em duas oportunidades. Nenhum dos 57 textos isolados bastou para confirmar o marco pela regra conservadora. Isso não descarta propostas nem cirurgias. Priorizar os 19 vínculos com autoria incompatível e conferir o restante com as mensagens anteriores, o orçamento individual e o registro da equipe. Não pedir ao paciente que reconfirme automaticamente, não apagar eventos e não usar a soma como taxa de conversão.

A linha da cardiologia foi conferida até o identificador da aba de origem. A projeção indevida contém apenas a fórmula padrão de tempo de resposta em P além da parte gerada. O reparo ainda depende de autorização e nova leitura. As duas reservas das 16h na Sala 1 continuam no calendário. A existência do evento não comprova o aceite da pessoa nem autoriza o envio de um lembrete.

## Atendimento, agenda e marcos comerciais · 17/12/2026

**Candidata local 2026-12-17.integrada.10.** Passaram os 3.902 testes locais, incluindo 27 de funil e jornada. Mantida a produção. Não houve envio, alteração de consentimento, edição de agenda, limpeza da fila real ou exclusão do histórico.

- **Retomadas e Central.** Os dois casos da manhã com resposta anterior da equipe serviram de teste. Impedir nova abordagem ao aguardar a pessoa ou após intervenção humana. O piloto antigo fica bloqueado nessas condições. As oito sugestões manuais antigas motivaram o controle por dia e mensagem. Preservar compromissos e cuidados. A resposta de preço bloqueada às 9h37 teve retorno da equipe às 9h46. Não reabrir por causa daquele bloqueio.
- **Orçamentos.** Na amostra de dezembro havia 34 registros de aceite para seis oportunidades e 22 de orçamento para cinco. Houve repetições em cinco das seis oportunidades com aceite e em quatro das cinco com orçamento. Conferir o histórico com as mensagens antes de corrigir indicadores. Os totais de registros não medem cirurgias fechadas. A nova regra exige evidência e impede recontagem pela classificação.
- **Funil.** Nas 627 oportunidades abertas da Amanda comparadas, seis diferenças desapareceram ao uniformizar o preenchimento de dia e mês. A projeção de cardiologia requer conferência dos campos manuais e fórmulas antes de retirar a linha do painel comercial da Amanda. Preservar o dado original do Daniel. Conferir recibos após nova leitura.
- **Equipe.** Conferir internamente o procedimento de 17/12 às 16h na Sala 1. Para a consulta de 18/12 às 16h, verificar se há registro de canal e autorização. Sem comprovação, manter o bloqueio do lembrete. A médica revisa os três documentos pré-operatórios. O financeiro decide sobre desconto e duas datas de Pix.
- **Antes de publicar.** Validar a candidata com modelo real, áudio e histórico, revisão clínica e autorização específica. Confirmar entrega real pelo YCloud com recibo, sem reenviar mensagens antigas. Conferir fila, alertas, funil e consentimento na primeira execução autorizada e em 24 e 48 horas. Medir conversão apenas com dados posteriores à implantação.

## Mensagens em sequência e resposta útil · 17/12/2026

Candidata local da Bruna 2026-12-17.integrada.9. Esta revisão amplia a correção anterior. A publicação permanece bloqueada até autorização específica.

**O que aconteceu.** A automação preparou a faixa do lifting facial, sem tratar a queixa na papada. O provedor recusou aquela tentativa. A saída registrada pelo WhatsApp Web 23 min 38 s após a última mensagem reconheceu a queixa e pediu que a pessoa escolhesse uma cirurgia antes de receber uma referência. Não há confirmação do motivo individual da recusa, da causa de todo o intervalo ou de perda de consulta.

**Frequência.** Entre 01/12 e 17/12 às 8h21 de Brasília, 447 mensagens da Dra. Amanda se vinculavam a 43 oportunidades no CRM. Para esta análise, a resposta da clínica ou um intervalo superior a 30 minutos entre entradas separa os blocos. Dos 142 blocos, 48 tinham mais de uma entrada, distribuídos por 19 das 43 oportunidades. A primeira saída associada a esses 48 veio em 42 pelo canal da equipe e em dois pela Bruna. Quatro ficaram sem saída associada no recorte. Há conversas administrativas e de acompanhamento. Esses números não medem falhas nem oportunidades perdidas. A categoria do canal não identifica quem escreveu. Os registros automáticos do Drive complementaram a conferência do caso. Não havia nova exportação manual do mês na pasta conferida.

**Tempo de resposta.** Entre os blocos com saída observada, a mediana da última entrada até a primeira saída foi de 12 min 34 s nos 44 blocos de várias mensagens e de 3 min 50 s nos 79 blocos de mensagem única. O cálculo usa tempo corrido. Inclui assuntos e horários diferentes, sem ajuste por horário de atendimento ou disponibilidade do provedor. Uma saída pode não resolver a dúvida. Só um bloco de várias mensagens tinha a referência M26 explícita no texto. Não se pode atribuir a diferença ao anúncio ou à escrita em partes.

**Como prevenir.** Ler a pergunta e a queixa juntas. Uma informação adicional pode explicar o pedido, mudar o assunto ou interromper o contato. Se a pessoa restringir a região ou negar a cirurgia, a referência do anúncio deixa de ser uma resposta segura. A equipe recebe o contexto para conferir. Quem assumir no WhatsApp Web verifica o envio e responde ao que falta, sem duplicar a mensagem. Uma resposta preparada ou uma recusa de transporte não contam como atendimento entregue.

**Verificação.** Sete variações de linguagem antes perdiam a queixa. Três pedidos restritos à papada ou ao pescoço herdavam o preço facial. Houve ainda recusa de mensagens no singular não reconhecida na simulação. Passaram os 3.889 testes locais, incluindo 46 cenários dirigidos com entradas sintéticas, provedor e modelo simulados. Em uma checagem adicional, quatro recusas impediram retomadas e três recusas específicas não bloquearam todo o contato. Conferir com modelo real e revisão da Dra. Amanda antes da liberação. Nas primeiras 24 h após eventual implantação, conferir nos dois canais se a primeira resposta útil cobre valor e queixa, se a pergunta precisou ser repetida, o tempo até essa resposta, a entrega dos alertas e qualquer contato após recusa. Revisar imediatamente qualquer faixa atribuída à região errada. Acompanhar agendamentos por oportunidade sem atribuir ganho ao texto antes de medir.

## Preço do lifting e queixa de papada · 17/12/2026

Versão local 2026-12-17.integrada.8. A resposta observada demorou cerca de 24 minutos e pediu que a pessoa escolhesse o procedimento. A reprodução local anterior informava a faixa facial e não tratava a queixa. A revisão separa os dois pontos sem presumir indicação nem agendar. Revisar a redação com a Dra. Amanda. Sem contato retroativo ou publicação.

O intervalo observado foi anterior à recarga. A Central registrou a saída pelo canal da equipe 23 minutos e 38 segundos após a última entrada. A categoria não identifica o redator. A causa exata da demora não foi confirmada. Conferir os recibos da YCloud e os tempos de atendimento nas duas revisões programadas para 18 e 19/12, às 9h10 de Brasília.

## Correções de 17/12/2026 · versão local, sem publicação

Daniel liberou a execução dos cinco blocos da auditoria abaixo. A YCloud continua no plano gratuito, com aviso por e-mail ativo abaixo de US$ 2 e recarga automática desligada. Recarga avulsa de US$ 10 confirmada em 17/12 às 9h09 de Brasília. A carteira indicava US$ 10,001. A última saída era das 8h21, antes da recarga. A entrega automática após o pagamento ainda precisa ser confirmada. Manter a supervisão humana, sem reenviar as seis respostas que já tiveram acompanhamento da equipe.

A candidata da Bruna é a versão 2026-12-17.integrada.7. O site, a Bruna e o ajuste de recibos da Central devem ser conferidos juntos. A configuração de aviso de saldo já está na conta. As mudanças de atendimento, alertas internos e páginas permanecem locais.

### Resultado dos cinco blocos

- Recusas de mensagem e de links são respeitadas. A Bruna separa retorno, pós-operatório, consentimento para fotos e galeria. Pedidos de horários continuam distintos de confirmação.
- Preço, consulta, plano de saúde e galeria podem ser perguntados juntos. As respostas mantêm as restrições de preço e de imagem. O link de injetáveis abre sua própria galeria.
- A Bruna registra a diferença entre recusa, envio sem confirmação e aceite da API. A falha tardia gera conferência interna. A repetição de um evento usa a mesma chave de revisão e não autoriza novo envio ao paciente. E-mail confirmado atende aos alertas de rotina. Urgências preservam e-mail e WhatsApp. A Central informa se já havia entrega ou leitura.
- A mensagem no WhatsApp preserva a pergunta de oito guias e o pedido de horários de seis páginas. Foram testadas as mensagens da versão estática e as montadas no navegador. As escolhas permanecem com a pessoa.
- Passaram 3.843 testes locais e a verificação técnica do site. O recorte de 123 testes do site tem sobreposição com a suíte. Chrome local abriu 54 páginas a 320, 390 e 1.280 pixels, sem rolagem horizontal, e as 54 páginas a 390 pixels com JavaScript desligado. Os oito destinos de galeria abriram na seção esperada. Os testes de conversa, áudio e transporte usaram simulação.

**Próximas conferências.** A equipe confere a próxima resposta legítima, a entrega, os alertas e o consumo. Manter revisão em 24 e 48 horas e conferir a fila de alta prioridade. A Dra. Amanda revisa as respostas clínicas e as galerias. O ensaio com modelo real, áudio e histórico continua preparado para outra ocasião. Antes da publicação, revisar também o saldo Netlify e a compatibilidade com a Central. Autorizar a recarga não autoriza publicar.

## Auditoria do site, Bruna e YCloud · 17/12/2026

**Manter a publicação suspensa.** Revisão da versão local `5bfe0efb`, com a produção observada em `8c302dac` e Bruna `2026-12-07.1`. Corte em 17/12 às 8h14 de Brasília. Esta entrada registra diagnóstico e trabalho futuro. Nenhuma recarga, alteração de atendimento, mensagem de teste real, publicação ou automação de correção foi executada.

### Atendimento e envio agora

- A [carteira da YCloud](https://www.ycloud.com/console/#/app/globalSettings/billing/overview) indicava US$ 0,001. No [relatório da YCloud](https://www.ycloud.com/console/#/app/dashboard/analytics), filtrado de 16 a 17/12, as 23 falhas estavam classificadas como `BALANCE_INSUFFICIENT`. Foram 21 no dia 16 e duas até a leitura do dia 17. O número aparecia conectado, com qualidade alta. Não há evidência de retomada da entrega automática. O saldo depende do responsável financeiro da conta.
- A [função de recuperação da Bruna](https://app.netlify.com/projects/inspiring-sprite-b35ca4/functions/ycloud-recovery-background) registrou seis recusas HTTP 403 de respostas a pacientes em 24 horas, a última às 7h21 de 17/12. Também houve falhas em alertas internos. As seis recusas se referem às respostas da Bruna. O total do painel abrange a conta inteira. Não somar as contagens nem interpretar 23 como pacientes. O registro técnico do HTTP não contém o código detalhado de cada erro. A [documentação da YCloud](https://docs.ycloud.com/reference/errors) distingue várias causas para 403.
- O cruzamento do arquivo automático com a LEADS associou seis pares de preparação e recusa a seis entradas pelo identificador do evento. Houve saída da equipe após cada recusa na mesma oportunidade. Não reenviar as tentativas. Saída humana não comprova que cada dúvida foi resolvida. No recorte de 16 e 17/12, a LEADS registrou 23 entradas e 16 saídas, todas humanas. Dos 57 arquivos automáticos consultados, 39 corresponderam às mensagens da LEADS, 12 aos seis pares de transporte e seis a entradas sem correspondência por ID. Apurar exclusões legítimas antes de considerar perda. A captura do arquivo precede a filtragem de números internos. Não havia nova exportação manual na pasta de referência para o período.
- Na [Central de Atendimento](https://docs.google.com/spreadsheets/d/1rZJbqYcNp8FOmQNfzVed7UQOMoRo-Q818RHRyekMuMU/edit#gid=846013312), a equipe deve revisar a fila de prioridade alta, inclusive a dúvida de exames ainda aberta. Conferir o histórico completo e eventual resolução por outro canal antes de qualquer contato. Sem encerramento automático.
- Depois de regularizar o saldo, acompanhar a próxima resposta legítima. Conferir aceite, recibo de entrega ou leitura, registro único da Bruna e ausência de duplicação no WhatsApp. Checar os alertas da equipe separadamente. Enquanto faltar confirmação, manter supervisão manual. Reavaliar em 24 e 48 horas. Se a falha persistir com saldo, conferir o código do provedor e o identificador técnico da requisição.

### O que funcionou na versão local

A sequência da página inicial faz sentido. A pergunta sobre o que a pessoa quer mudar ou preservar abre a conversa. A apresentação da médica, os exemplos e o acompanhamento precedem a consulta, a clínica e a escolha por área. Preservar os atalhos do menu, a volta ao início, o acesso ao antes e depois e os argumentos únicos. A prioridade editorial é manter a pergunta da pessoa quando ela sai do site.

As 54 páginas abriram no Chrome simulado a 320, 390 e 1.280 pixels, sem rolagem horizontal. Foram verificadas 769 referências com âncora. Em 320 e 1.280 pixels houve 335 links do WhatsApp no documento após a execução do JavaScript, incluindo alternativas ocultas, todos com mensagem preenchida. A suíte de 3.794 testes locais passou. As verificações técnicas do site passaram. As simulações adicionais abaixo revelaram lacunas fora da cobertura existente.

Os commits locais `171018ca` e `5bfe0efb` classificam a recusa 403, evitam nova tentativa ao paciente no caso comum e sinalizam revisão pela equipe. No teste de repetição, foram uma tentativa e zero registros de resposta enviada. Essas alterações ainda aguardam autorização. Elas não recompõem o saldo da conta.

### Escopo original da correção · execução liberada em 17/12

Começar cada bloco reproduzindo a falha com testes que devem falhar antes do ajuste. Depois validar o caso positivo, a recusa e a mensagem seguinte. Os exemplos abaixo são sintéticos. Nas simulações de conversa, o modelo foi substituído por um aprovador da resposta proposta, sem chave real, paciente real ou consumo de minutos de compilação da Netlify.

1. **Bloquear saídas indevidas antes de qualquer outra mudança.** Em `marketing-prefill.mjs`, `whatsapp-automation.mjs`, `site-content.mjs` e `outbound-reply-gate.mjs`, testar “Quanto custa a consulta? Desisti. Não me mandem mais mensagens.” O envio deve ser zero mesmo com aprovação do modelo. Testar também “Parem de me mandar mensagens”, que já bloqueia. Em “Tem antes e depois? Prefiro não receber links”, responder sem URL. Recusar horário não significa recusar contato. Revalidar a preferência antes do transporte.
2. **Separar cuidado clínico, retorno e galeria.** Com vínculo desconhecido e com pós-operatório conhecido, testar “Fiz mastopexia ontem. Posso viajar antes e depois do procedimento?”, “Sou obrigada a mostrar antes e depois?” e “Quanto custa a consulta de retorno? Já fiz a cirurgia com a Dra. Amanda.” Não oferecer fotos, chamar alguém de “Obrigada”, cobrar a primeira consulta ou convidar a agendar. Seguir a rota de cuidado ou a confirmação administrativa apropriada. A Dra. Amanda deve validar a abordagem clínica e os limites de resposta. Preservar o caso positivo de pedido explícito de fotos e o cuidado com a privacidade.
3. **Ter recibos confiáveis para respostas e alertas.** Em `ycloud-patient-message.mjs`, `ycloud-message-observability.mjs`, `outbound-reply-gate.mjs`, `ycloud-webhook.mjs` e `ycloud-recovery.mjs`, reconhecer a falha explícita em HTTP 200, tratar corpo ilegível ou 204 sem comprovante como incerto e reconciliar falhas posteriores. Falha ao salvar a recusa deixou a tentativa em `sending` e a repetição marcou o trabalho como concluído sem alerta. Preservar o bloqueio de reenvio, abrir uma pendência e emitir um único alerta por mensagem original, inclusive com outro ID de evento. Guardar diagnóstico técnico mínimo e seguro. Testar também atendimento humano, timeout e indisponibilidade do e-mail.
4. **Responder ao pedido inteiro.** “Vi um anúncio no Instagram, qual o valor da consulta?” deve receber a informação de consulta. “Aceita plano? Quanto é a consulta?” deve cobrir as duas perguntas. Testar preço de lifting com antes e depois, fotos de blefaroplastia com atendimento aos sábados e “quanto custa?” após o botão de primeira consulta. Distinguir o perfil oficial da origem, aproveitar o contexto, usar uma pergunta curta se ainda houver ambiguidade e preservar apenas links autorizados. Conferir a galeria específica de injetáveis.
5. **Alinhar botão, mensagem e primeira resposta.** Em `campanhas/article-conversion.js`, `campanhas/conversion-tracking.js`, `scripts/face/galeria.mjs` e nas páginas de origem, preservar “Entender preparo” na ninfoplastia e o assunto dos três botões de mastopexia com ou sem prótese, segurança e cicatrização. Nos comparativos de lifting ou injetáveis, lifting labial ou preenchimento e otomodelação ou otoplastia, levar a dúvida sem escolher cirurgia pela pessoa. No guia de custos faciais, oferecer uma pergunta sobre custos. Harmonizar os seis botões de horários de mama e corpo que dependem do JavaScript. Testar com e sem JavaScript, incluindo nome acessível, procedimento, atribuição, retorno e ausência de agendamento presumido.

**Critério de saída.** Validar cada bloco em separado e o conjunto no checkout principal. Repetir os testes locais, os fluxos no celular e as verificações de escopo e arquitetura. Conferir o modelo real com exemplos sintéticos, áudio e histórico completo quando autorizado, sem enviar mensagens a pacientes. Confirmar a revisão clínica, as galerias em conjunto, a entrega pela YCloud e o saldo da Netlify antes de solicitar publicação. A publicação segue sujeita a autorização específica. Medir continuidade em 24 horas e consultas realizadas em 30 dias somente após implantação, com origens e períodos comparáveis.

## Bruna · antes e depois · 17/12/2026

No WhatsApp, quem pedir antes e depois recebe um link do site, a explicação sobre a privacidade de cada paciente e a possibilidade de ver outros casos na consulta com a Dra. Amanda. Vale também para contatos vindos do Instagram e de anúncios da Meta. A Bruna indica a galeria do procedimento quando disponível e a seleção geral nos demais casos. O exemplo de mama e abdômen é apresentado como cirurgia combinada, com acesso para maiores de 18 anos. A equipe tem uma sugestão de resposta para o Direct no manual local.

As 17 verificações específicas passaram, incluindo mensagens em sequência, anúncios de lifting facial e cervical, pergunta sobre o valor da consulta, recusa de link, foto própria, dúvida de cuidados e bloqueio por revisão humana. No Chrome local com largura de 390 pixels, a seleção geral e as sete galerias abriram na seção indicada. A bateria de 3.780 testes locais e as verificações do site, de escopo e de arquitetura passaram.

Aguardam autorização a publicação conjunta do site e da Bruna e a conferência dos links em produção. O site publicado ainda não tem o seletor de casos da versão local. O Direct continua manual. Os testes usaram dados sintéticos e respostas simuladas, sem contato com pacientes. Continuam pendentes o ensaio com o modelo real, áudio e histórico completo e a revisão clínica.

## Leitura no celular · 16/12/2026

Revisão das 54 páginas da Dra. Amanda. O perfil apresenta a consulta, os custos e a clínica antes da escolha por área. As páginas de mama e contorno corporal também explicam a consulta antes dos guias de preço. Em dez cirurgias a apresentação da médica vem antes da consulta. Orientações e dúvidas frequentes precedem as leituras complementares. No guia de custos faciais, três listas deram lugar a uma comparação por cirurgia e seis perguntas podem ser abertas por toque.

Os títulos dos resumos dos artigos passam a ocupar uma linha própria. As orientações da otoplastia em adultos ficam na leitura vertical. Em 12 artigos o celular reúne botões equivalentes com o endereço, mantendo separados o planejamento e o retorno. Nas páginas com botão flutuante, a ação dá espaço ao contato no texto e ao rodapé. A recusa de cookies já não mantém o botão oculto após o fechamento do aviso.

Comparação com b357e242. As 54 páginas preservam os 307 links estáticos do WhatsApp com suas mensagens e parâmetros, as 311 referências de imagens, vídeos e fontes de mídia, os endereços canônicos e as âncoras anteriores. No Chrome local foram avaliadas as larguras de 320, 360, 390, 768 e 1.366 pixels. Não houve rolagem horizontal da página, palavras partidas nos títulos nem erros de execução. A 390 pixels, com as perguntas recolhidas, a altura do guia de custos faciais caiu de 19.779 para 12.410 pixels. A recusa de cookies, o retorno e a apresentação dos contatos foram verificados nas 54 páginas com toque simulado. Passaram 71 testes específicos, 3.763 testes locais e as verificações técnicas do site.

Somente na versão local. O teste em navegador com toque simulado não inclui aparelhos físicos. Após eventual publicação autorizada, comparar leitura, contatos e consultas por origem, página e dispositivo. O efeito sobre conversão ainda não foi medido.

## Escolha por área na página inicial · 16/12/2026

O atalho “Sobre a cirurgiã” leva à apresentação da Dra. Amanda. Os exemplos de face, mamas e corpo e a galeria continuam no percurso. Depois da equipe, avaliações, consulta, custos e clínica, a lista “Cirurgias por área” dá acesso a face e pescoço, mamas, corpo e todos os procedimentos. O convite para tirar uma dúvida encerra a página sem exigir a escolha de uma cirurgia. Os atalhos do menu permanecem disponíveis desde o começo.

Comparação com dc488637 em 54 rotas. A inicial preservou os argumentos e os dez links de WhatsApp. Foi retirado um link repetido de procedimentos. O aviso de privacidade permanece na introdução, após a apresentação da médica. Verificação em nove larguras de 320 a 1440 pixels e dos caminhos com toque simulado. Passaram 65 testes focados e 3.761 testes locais, além da verificação técnica do site.

Hipótese para a página inicial. Quem ainda está pesquisando poderá entender o atendimento antes de escolher uma área. Após eventual publicação autorizada, comparar por origem e dispositivo os acessos aos procedimentos, as conversas e as consultas realizadas. Sem publicação ou evidência de ganho de conversão.

## Avaliações na própria página · 16/12/2026

Na inicial e nas páginas de mama e contorno corporal, um relato já aparece e “Ler mais avaliações” abre outros dois na própria página. O perfil da Dra. Amanda, a avaliação facial, duas páginas de cirurgias e dois guias de preço usam uma seção expansível. São trechos fixos de três avaliações que constavam no site, reproduzidos sem nomes nos novos blocos. Nas seis páginas que já exibiam relatos, eles foram preservados. Os 20 links de saída e a abertura simultânea de abas foram retirados. Como chegar e os contatos foram mantidos.

Conferidas as 54 rotas, com os 307 links de WhatsApp preservados. Em 36 verificações de abertura e fechamento, nenhuma mudança de endereço, abertura de aba ou salto de leitura. A inicial também passou em testes com toque simulado, teclado e sem JavaScript. Passaram os 64 testes focados e os 3.760 testes da suíte local.

Conferir com a Dra. Amanda a autorização de uso dos relatos antes da publicação. A prévia não consulta o Google em tempo real. Publicação não autorizada.

## Acesso ao perfil da Dra. Amanda · 16/12/2026

Na página inicial, “Perfil da Dra. Amanda” e “Ver vídeo” ficam logo após a formação da cirurgiã. A linha separa essa dupla dos atalhos para a consulta e as cirurgias da face. A revisão local preservou os destinos e o conteúdo das demais páginas. Foram conferidas oito larguras de 320 a 1440 pixels e, em celular simulado e computador, a navegação por teclado, a reprodução do vídeo, o perfil, o retorno e os dois atalhos. Os 53 testes do site e a verificação técnica das 54 rotas passaram. Sem publicação.

## Página inicial da Dra. Amanda · 16/12/2026

A apresentação explica quem opera e acompanha a recuperação. “Escolher a área” abre a lista de regiões e “Cirurgias da face” leva à seção seguinte. Depois da galeria vêm a equipe e a explicação sobre a avaliação cardiológica quando indicada. Os registros profissionais e as condições de atendimento ficam visíveis. A formação do Dr. Daniel pode ser consultada ali mesmo. A barra de contato evita a repetição de “Tirar uma dúvida” no celular. Depois das avaliações vêm a consulta, as dúvidas, os quatro guias de orçamento e a clínica.

Na comparação com `f5780225`, os 95 links da página inicial foram preservados, inclusive os dez de WhatsApp, com os mesmos destinos e mensagens. Não houve mudança de conteúdo nas outras 53 páginas. A verificação em 11 larguras, de 320 a 1.440 pixels, incluiu o acesso direto à consulta, navegação por teclado, galeria fechada e abertura do seletor, perguntas e rodapé. Passaram 53 testes específicos e 3.759 no conjunto completo.

Daniel autorizou somente a revisão local. Não houve publicação nem alteração na Bruna. A autorização para publicar, as validações clínicas, das imagens e da Bruna e a conferência do manual operacional permanecem separadas desta revisão. O efeito na conversão ainda não foi medido.

## Leitura e preservação dos argumentos do site · 16/12/2026

Na versão local, as perguntas curtas abrem onde aparecem. Na página inicial, “Ver procedimentos” segue para as áreas logo abaixo da apresentação. A leitura continua pelos casos, equipe, avaliações, comparação de orçamentos, consulta e localização. Quem chega pela consulta vê quem opera e acompanha a recuperação antes de pedir horários. Em 17 páginas, essa informação já está na apresentação e o lembrete só aparece quando o acesso é direto. A página de procedimentos reúne em uma apresentação a formação, os registros, a primeira consulta, a cirurgia e os retornos.

A referência é o trabalho anterior à primeira reorganização, em `fc724878`. Dos 2.924 trechos de conteúdo comparados nas 54 páginas, 2.921 permanecem literalmente iguais. As três diferenças são o título repetido e os dois parágrafos que foram reunidos em Procedimentos. Foram preservados os 307 links do WhatsApp e suas mensagens. A revisão alcança 53 páginas de conteúdo e a navegação da política de privacidade. Os avisos e as proteções das imagens permanecem em vigor.

Passaram 3.758 testes locais, as verificações do pacote, da arquitetura e do escopo. No navegador, foram conferidas 108 voltas, 54 percursos de teclado no menu e 130 aberturas e fechamentos de respostas no celular e no computador. As galerias com confirmação de idade ficaram fechadas nessa conferência. Não foram solicitadas as fotos protegidas.

A prévia permanece local. Seguem pendentes a validação clínica e das imagens, os testes da Bruna com modelo real, áudio e histórico, a reconciliação operacional e a autorização expressa de Daniel. Só depois da implantação será possível avaliar o efeito nas consultas por origem.

## Volta à página inicial e perfil da Dra. Amanda · 16/12/2026

A revisão ficou na pasta principal. Na página inicial, “A cirurgiã” e a foto levam à apresentação breve. O perfil completo organiza a formação e as publicações em duas seções expansíveis. A barra compacta acompanha a leitura. “Página inicial” volta à página principal e “Voltar ao topo” permanece na página atual. Os atalhos para procedimentos e consulta aproveitam os destinos existentes. Os canais de contato e a seleção das fotos foram mantidos.

A prévia passou pelos percursos de retorno em 54 páginas no celular e no computador, com 108 verificações de volta e 54 de teclado no menu móvel. Também foram conferidas 19 larguras na página inicial, no perfil e na abdominoplastia, além da abertura das seções e da volta pelo perfil sem JavaScript. Em 390 × 844, a altura inicial do perfil passou de 9.127 para 6.767 pixels com as seções recolhidas. Os 3.758 testes locais passaram. Nenhum ganho de conversão foi medido.

Daniel autorizou somente a versão local. Continuam pendentes a conferência clínica, as autorizações das imagens e as demais validações já registradas. O site público permanece sem alterações nesta etapa.

## Acesso às fotos de mama e abdômen · 16/12/2026

**Conferir prioritariamente a versão pública com a Dra. Amanda.** Na leitura das 12 rotas, encontrei elementos de imagem desse caso e nenhum aviso de 18 anos no HTML de sete páginas. São abdominoplastia, contorno corporal, mama, mamoplastia redutora, mastopexia, mastopexia com prótese e prótese de mama. Essa leitura não confirma todas as condições de exibição. Conferir proteção dos arquivos, consentimentos e necessidade de retirada do material. O site público não foi alterado.

O [manual do CFM, art. 14 comentado](https://publicidademedica.cfm.org.br/manual/resolucao-comentada/capitulo-9) distingue o uso de tarjas do aviso de maioridade. A prévia mantém o aviso e apresenta o botão “Confirmar idade e ver fotos” ao lado de “Antes e depois”. Na abdominoplastia, a seção esclarece que as duas vistas são da mesma paciente e que houve cirurgia das mamas associada. A confirmação é autodeclarada e não verifica a identidade ou a idade real.

Os três arquivos do caso combinado saíram do pacote estático. Na prévia, os endereços antigos retornam 404. A função só entrega cada vista após a declaração na mesma origem. Fechar a galeria ou sair da página descarta o acesso concedido na tela. O controle não impede que alguém faça uma declaração falsa, salve ou redistribua uma imagem. Verificar com Amanda se o mecanismo é suficiente. Antes de liberar as comparações, concluir a revisão das 29 páginas descrita abaixo. Para as 19 sem comprovação de quatro pacientes por apresentação, obter casos autorizados ou decidir pela retirada da comparação.

Na implantação autorizada, verificar o empacotamento da função na Netlify, a abertura das fotos após confirmação, a indisponibilidade dos links antigos e eventuais cópias em cache. Não houve publicação ou medição de conversão.

As 12 páginas passaram por 108 verificações de interface com a função local e as fotos originais com tarjas. Nenhuma foto foi solicitada antes de abrir o controle. Também foram verificados falha de carregamento, nova tentativa e fechamento. Os 3.758 testes locais passaram. Permanecem as pendências clínicas e operacionais já registradas.

## Página inicial · 16/12/2026 · revisão local

O início agora pergunta o que a pessoa gostaria de mudar e o que faz questão de preservar. A seção da consulta explica quem opera e acompanha a recuperação. A navegação segue a ordem dos assuntos e o “Antes e depois” fica recolhido depois das áreas de cirurgia. O link do menu abre a lista de procedimentos.

Foram preservados os destinos dos 41 links da página inicial, as fotos, as referências de preço e as mensagens de WhatsApp. Passaram 3.757 testes locais, 72 verificações de largura e oito percursos de navegação com e sem JavaScript. O ensaio pago da Bruna foi cancelado antes das chamadas e pode ser retomado pelo atalho local. Permanecem as pendências abaixo. Nenhuma publicação autorizada ou executada.

## Revisão de prontidão de 16/12/2026 · versão local 2026-12-16.integrada.5

**Publicação bloqueada.** Esta revisão substitui o diagnóstico anterior onde houve correção. A Bruna em produção continua na versão 2026-12-07.1 e a Central observada é a v193. Não houve envio de teste a pacientes ou à equipe, mudança de campanha, publicação nem ativação de cadastro. A geração local do site e os ensaios desta etapa não utilizam minutos de compilação da Netlify.

### O que já foi conferido

- **Escolha de horário.** Em 20 simulações de compatibilidade, a nova Central preservou casos resolvidos. A Bruna candidata pede um registro com identificação da oportunidade, evento e horário. Ao falar com a v193, exige revisão pela equipe se o registro não for reconhecido. Não confirma reserva por conta própria. Para a implantação autorizada, atualizar a Central primeiro, validar a compatibilidade da Bruna antiga e só então trocar a Bruna. Reconfirmar o destino e o registro de uma duplicata de teste sem afetar agendamentos reais.
- **Urgências.** Corrigida a baixa sem confirmação quando WhatsApp e e-mail falham. O sistema preserva o alerta para recuperação, sem oferecer preço ou horário. Quando falta a fila persistente, devolve falha para solicitar nova entrega do evento assinado. Os testes cobrem falha simultânea, conteúdo negativo com resposta HTTP de sucesso, mudança de classificação no reprocessamento e último recurso. O [aceite do provedor de WhatsApp](https://nndocs.ycloud.com/reference/whatsapp-message-sending-guide) só comprova entrada na fila. Não comprova leitura, atendimento ou tempo de resposta da clínica.
- **Imagens.** Nas 12 páginas do caso combinado de mama e abdômen, a confirmação de maioridade passou a anteceder o carregamento das fotos. A ressalva sobre abdominoplastia permanece após a abertura e há informações na ampliação. As 25 fotos de resultados receberam instruções locais contra armazenamento em cache e indexação. A confirmação na página não verifica identidade nem restringe os endereços diretos. As instruções novas tampouco removem cópias já distribuídas. Rever acesso direto, cache e retirada antes de liberar.
- **Ensaios.** 3.756 testes passaram, sem falhas ou testes ignorados. Recibo local em `ops/CHANGE-CANDIDATE.json`. Site com 194 arquivos, 54 páginas e 29 apresentações com fotos. Em 27 verificações no Chrome com imagens substituídas por elementos de teste, as páginas restritas não pediram as fotos antes da confirmação. Os 307 links de WhatsApp e as âncoras foram preservados. As duas fichas de conferência funcionam em celular simulado e computador e não enviam dados.

### Decisões de Daniel

1. Usar uma chave exclusiva da API da OpenAI para testes, com acesso aos modelos e transcrição. O atalho local `scripts/Testar-Bruna.cmd` pede confirmação e recebe a chave em campo oculto. Não enviar pelo chat. A estimativa de custo tem trava de US$ 5 por execução e deve ser conciliada com o painel da OpenAI. Sem chave dedicada, o teste pago permanece pendente. O diagnóstico sem cobrança e a matriz com respostas simuladas passaram. O roteiro está em `docs/BRUNA-CUSTO-API.md`.
2. Confirmar com a equipe o responsável e o substituto pelo recebimento das urgências em cada turno, como acompanhar a fila e como agir quando os dois canais falharem. Definir destinatários internos e autorizar um ensaio de ponta a ponta com dados fictícios. Confirmar os valores administrativos e compartilhar a localização dos termos de imagem com a responsável pela conferência, sem copiar documentos de pacientes para o repositório.
3. Somente depois das verificações, decidir sobre o conjunto a publicar. A última leitura de 16/12 indicou nove minutos na Netlify, abaixo da reserva de 15. Revalidar saldo, estado da produção, plano de reversão, recibo oficial de liberação e projeção do manual no Drive. A aprovação para testar não autoriza a publicação.

### Decisões da Dra. Amanda

1. Conferir as 20 informações do catálogo sem registro nominal de aprovação e as 37 respostas educativas já rastreadas à redação de 07/12. Verificar escopo, valores, recuperação, limites do atendimento, sinais que exigem avaliação e fluxo de urgência. Registrar ajustes, aprovação, data e responsável. A ficha local está em `tmp/revisao-clinica-bruna.html`.
2. Rever as 29 páginas na ficha local `tmp/revisao-galerias-amanda.html`. As 19 páginas listadas no levantamento abaixo ainda não comprovam quatro pessoas distintas. Para cada apresentação, completar com casos autorizados ou indicar a retirada da comparação. Nas dez restantes, conferir pessoas, intervenções e legendas, inclusive o caso 05 e o resultado 01. Certificar autorizações, privacidade, acesso, indicações, resultados insatisfatórios e complicações segundo o [manual de publicidade médica do CFM](https://publicidademedica.cfm.org.br/manual/aplicacao-pratica/capitulo-12). Nenhuma das fichas concede autorização ou muda o site.

### O que ainda depende de execução técnica

O ensaio local pago usa 32 conversas sintéticas, incluindo dois históricos longos, três arquivos de áudio e duas verificações da redação em observação. Inspecionar especialmente a recusa no áudio longo, mantendo os limites de confiança. O recibo local não libera o site nem substitui o teste obrigatório na hospedagem. O manual ativo da produção foi preservado. Uma eventual mudança de versão requer nova conferência do conjunto.

Só medir conversão após entrada efetiva no ar, registrando a data, o horário e a versão. Aplicar o protocolo abaixo de acompanhamento em 24 e 48 horas, comparação por origem em janelas de 28 dias e consulta realizada em até 30 dias. Não há ganho medido nesta etapa.

## Registro anterior de 16/12/2026 · versão local 2026-12-16.integrada.4

**Manter a publicação bloqueada.** A revisão local 2026-12-16.integrada.4 parte de 4bc22489 e não altera a produção. A autorização de Daniel para testar não abrange publicar, ligar o cadastro automático, mudar campanhas ou acionar pacientes. O recibo técnico está em `ops/CHANGE-CANDIDATE.json`.

### Atendimento e segurança

- Com a versão inicial, em 27 de 43 exemplos sensíveis, a etapa de regras permitia um rascunho com faixa cirúrgica. Não há evidência de envio real. Agora a revisão prevalece nos 56 exemplos ampliados em ambas as ordens da pergunta. Oito simulações completas acionaram a equipe sem consultar a agenda. Dez controles administrativos preservaram a faixa prevista.
- A equipe deve confirmar quem recebe e acompanha os alertas de urgência, inclusive fora do expediente. A Bruna não dá orientação clínica automática nesses casos. Testar a cobertura com a clínica por um canal interno autorizado antes da liberação.
- Em `bruna-policy/approved-facts.json`, confirmar e registrar com a médica os 20 itens herdados sem data nem responsável de aprovação. Rever também as 37 respostas educativas, os valores, o alcance das estimativas e os limites das respostas sobre recuperação e acompanhamento. Não preencher a aprovação por suposição.

### Modelo, histórico e voz

- As 32 conversas passaram com o provedor simulado, incluindo 80 e 81 mensagens para testar o nome preferido e uma pendência já resolvida pela equipe. Na Netlify, o histórico integral está configurado como ativo.
- No ensaio independente com faster-whisper 1.2.1, modelo medium, os três WAV sintéticos foram processados localmente. A pergunta de endereço foi reconhecida. O silêncio e o áudio de 71,9 segundos foram classificados como incertos. No longo, a maior probabilidade de ausência de fala em um segmento foi 0,859, acima do limite 0,1. A recusa constava da transcrição. Nas duas simulações do mesmo texto, com transcrição aceita e incerta, não houve busca de agenda. Não reduzir o limite para obter aprovação.
- **Teste oficial pendente.** A versão local não tem recibo dos modelos da Bruna, do Whisper hospedado nem da redação em observação. O comando da Netlify testa e pode publicar em sequência. Não iniciá-lo como ensaio. Exigir os 32 resultados, os dois históricos, os três áudios e a revisão da redação no mesmo conjunto autorizado. Um resultado de outra versão não vale para esta.

### Conferência das imagens com a Dra. Amanda

- Em 29 páginas com comparações, 19 não demonstram quatro pacientes diferentes na apresentação principal. São 12 páginas com o mesmo caso de mama e abdômen em vários ângulos, duas de pálpebras, três de orelhas, uma de papada e uma de injetáveis. Nas demais dez, conferir se as pessoas são de fato distintas e os procedimentos correspondem à legenda.
- Confirmar se os dois enquadramentos em `scripts/face/galeria.mjs` correspondem a lifting facial ou a tratamento combinado de rosto e pescoço. Conferir a descrição de riscos na página de abdominoplastia também após o carregamento do JavaScript. As datas e atribuições de revisão anteriores não equivalem à aprovação desta edição.
- Conferir autorizações por pessoa e finalidade, responsável pelos menores, possibilidade de revogação, anonimato inclusive com ampliação, integridade, ausência de contrapartida e metadados. Conferir casos insatisfatórios e possíveis complicações no conjunto educativo. Não há aviso de acesso exclusivo a maiores de 18 anos nas páginas. Verificar a exposição de mamas, região glútea ou íntima e adequar o acesso antes de qualquer divulgação aplicável. Rever o prazo do cache para eventuais retiradas.
- Foram excluídos do pacote público local 12 arquivos sem uso. Os originais, as galerias e os 54 documentos HTML foram preservados. Isso não remove arquivos de versões já publicadas. Usar o [manual de aplicação do CFM](https://publicidademedica.cfm.org.br/manual/aplicacao-pratica/capitulo-12) e o [art. 14 comentado](https://publicidademedica.cfm.org.br/manual/resolucao-comentada/capitulo-9).

**Páginas que exigem conferência do número de pacientes**

- Mama e abdômen — `/abdominoplastia/`, `/conteudos/lipoaspiracao-ou-abdominoplastia/`, `/conteudos/mastopexia-com-ou-sem-protese/`, `/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/`, `/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/`, `/contorno-corporal/`, `/lipoaspiracao/`, `/mama/`, `/mamoplastia-redutora/`, `/mastopexia-com-protese/`, `/mastopexia/`, `/protese-de-mama/`.
- Demais procedimentos — `/blefaroplastia/`, `/conteudos/quanto-custa-blefaroplastia-sao-paulo/`, `/otoplastia/`, `/otoplastia-adulto/`, `/otoplastia-infantil/`, `/lipo-de-papada/`, `/injetaveis/`.

### Resultado técnico local

A suíte completa passou em 3.707 testes. A montagem do site contém 194 arquivos e as 54 páginas. A execução local das duas verificações hospedadas registrou `skipped`. Não houve inferência paga, envio de mensagens ou publicação. A busca por nomes de documentos no Drive não confirmou termos vinculados aos casos. Isso não permite concluir que os termos não existam.

### Operação e próximos passos

- Netlify da LIV em 16/12, plano Free Legacy, 291 minutos consumidos de 300. Nove minutos disponíveis, abaixo da reserva de 15. Conferir novamente após a renovação em 01/01/2027. Domínio da Amanda em 8c302dac, Bruna 2026-12-07.1. A projeção do manual ativo no Drive confere com a última versão registrada para produção. Atualizar a mesma projeção quando houver publicação aprovada.
- A Central em produção é a v193. A escolha de horário exige confirmação humana. O sinalizador de cadastro automático não aparece nas variáveis do projeto e o código exige ativação explícita. Manter desligado. Na simulação com o código registrado da v193, repetir uma escolha já confirmada pôde reabrir a pendência. Antes de liberar, resolver a compatibilidade entre versões e testar duplicidade com a Central de destino. A versão local preservou o encerramento.
- Os 107 botões avaliados nas 12 páginas de campanha foram reconhecidos pelo resolvedor da v193. Um teste histórico previa sete botões em uma página que agora tem oito. A v193 não separa as métricas de preço por assunto.

### Como medir depois da implantação

Registrar o horário real de entrada da versão no ar, o commit e a origem de cada oportunidade. Comparar duas janelas de 28 dias antes e depois, separando Google, Meta e demais origens, sem misturar retornos assistenciais, fornecedores, testes ou duplicatas. Conciliar LEADS, CRM, agenda e exportações do WhatsApp pela oportunidade. Sinalizar vínculos duvidosos e cobertura incompleta.

1. Conferir o primeiro caso espontâneo, os alertas e os encaminhamentos em 24 e 48 horas. Interromper o fluxo afetado se houver preço indevido, pedido de foto íntima, agenda após recusa ou perda de alerta.
2. Contar em 24 horas as oportunidades com continuação útil da conversa, como nova dúvida pertinente ou próximo passo explícito. Separar o caso em que a primeira resposta já resolveu o pedido. Não classificar silêncio isolado como desistência.
3. Usar como indicador principal a fração de oportunidades únicas com consulta de fato realizada em até 30 dias. Contar cada oportunidade uma vez. Apresentar números absolutos, taxas e diferença em pontos percentuais por origem. Mostrar separadamente cada grupo com 30 dias completos de observação. A janela posterior inteira só amadurece 58 dias após a implantação.
4. Registrar mudanças de verba, campanha, sazonalidade, disponibilidade de horários e falhas de cobertura. Com amostras pequenas ou acompanhamento incompleto, não atribuir ganho à mudança.

## Versão única da Bruna e do site da Dra. Amanda · 15/12/2026

A versão de trabalho `2026-12-16.integrada` está em `reestruturacao-site`. Para a revisão de 01/01/2027, usar o HEAD dessa branch e o recibo em `ops/CHANGE-CANDIDATE.json`. Os registros abaixo descrevem etapas anteriores. As ramificações de atendimento, Meta, agradecimentos, fornecedores, prévias e galerias ficam como histórico. Manter as fotos de antes e depois, com o caso 07 na terceira posição dos dois liftings. A revisão também orienta como conferir a especialidade, o acompanhamento e os limites do procedimento.

Conferir a apresentação das fotos com a médica, a Central em uso, o manual e os custos e limites da Netlify. O cadastro automático continua condicionado a uma Central compatível e autorização separada. Preservar a revisão humana. Antes de publicar, validar conversas com o modelo real, histórico completo e áudio, renovar as leituras dos destinos e obter a autorização para o commit exato. Não ativar anúncios, agenda v2 ou cobranças. O pacote de 14/12 anterior à Central v193 permanece como histórico para comparação de funcionalidades. Não restaurar seu código sobre as versões atuais.

### Conferência da Bruna em 16/12/2026

A mesma versão de trabalho inclui a revisão dos pedidos de remarcação, da identificação de menores e da preferência de contato no envio. Antes da liberação, validar com a Central o tempo da nova consulta e o tratamento de recusas e de falhas temporárias. Acompanhar os lembretes de consultas mantidas. Os testes locais usam serviços simulados. Permanecem os limites de publicação acima.

## Histórico da preparação

## Bruna · validação antes de publicar · 15/12/2026

O candidato 2026-12-15.meta2 continua local. Em quatro dos 48 cenários da Meta, a primeira simulação com a idade de 15 anos permitiu preparar uma faixa cirúrgica. A versão corrigida encaminha a mensagem para a equipe. Na continuação, o último bloqueio já impedia o envio, mas a triagem ainda montava o valor ao receber uma pergunta genérica em outra mensagem. A correção antecipou a revisão. As 48 entradas e as dez continuações passaram com os serviços simulados. O lifting cervical também foi testado com a pergunta conjunta sobre consulta e cirurgia. A abertura com o identificador mapeado e sem sufixo permite perguntas administrativas exatas sem ignorar recusas.

Na simulação local, os 32 cenários de validação incluíram os dois históricos de 80 e 81 mensagens. Os três arquivos de áudio foram conferidos com transcrições locais e o tratamento do áudio passou nos seis casos adicionais. Falta o teste oficial com os modelos efetivos, a transcrição e a redação em observação. O projeto exige essas provas no processo de produção. A versão anterior publicada não serve como comprovante desta revisão.

A Central v193 não fornece a verificação necessária ao novo pedido automático de cadastro. Até a atualização compatível da Central e a autorização do recurso, preservar a conferência humana. Os cenários de integração foram executados em memória com duas versões do código, sem alterar a agenda ou a LEADS.

O painel Free Legacy da equipe registrou 291 de 300 minutos consumidos, saldo de nove minutos em 15/12. A reserva operacional é de 15 minutos. A renovação indicada é no primeiro dia do mês. Manter a revisão em 01/01/2027 e conferir o saldo novamente. Nenhum build remoto, publicação, mensagem real ou reativação. Reconciliar o manual e pedir autorização para o pacote exato antes da publicação. A decisão de reativar a mídia continua separada.

## Bruna · preparação para os anúncios da Meta · 15/12/2026

O candidato local BRUNA-META-1512 reúne o lote de 17 pontos, a entrada de lifting e a pergunta de preço inicial da lipo de papada isolada. A Bruna em produção continua na versão anterior. O site, a Central e o atendimento ao vivo permanecem sem publicação desta revisão.

As campanhas originais foram pausadas para edição. O facial foi mantido. A correção cervical direciona ao WhatsApp e foi preparada em rascunho nos 13 posicionamentos, inclusive em vídeo vertical. A data de término de 15/12 era provisória para edição. Conferir período, verba, número, prévias e aprovação das peças antes de qualquer veiculação. Preservar os rascunhos alheios ao teste. O mesmo identificador do anúncio cervical pode representar dois períodos. Só usar H02 se houver um código explícito correspondente. Sem essa evidência, manter H01 e comparar as datas, sem alterar o histórico.

Nas simulações, os dois anúncios conservaram a abertura e a origem quando apenas o código escrito foi apagado e o identificador chegou pela Meta. Texto solto não prova origem. As oito entradas foram conferidas na gravação simulada de LEADS com o código registrado da v193 e o da Central candidata. O contato entrou como novo, sem reserva. Perguntas de disponibilidade após os dois anúncios foram para revisão da equipe. Não houve serviço externo na simulação, mensagem real ou alteração de preço.

Antes de publicar, conferir 32 cenários com o modelo real, histórico completo e áudio, validar a compatibilidade de cadastro e agenda da Central, reconciliar o manual, conferir versões e cota do Netlify e obter autorização para o pacote exato. Manter a revisão do lote em 01/01/2027. A autorização de veiculação é separada. Antes de reativar, validar o percurso publicado em contato controlado autorizado e conferir o destino no WhatsApp. Depois, acompanhar o primeiro contato natural, 24 e 48 horas, qualificação, consultas marcadas e realizadas por oportunidade.

## Meta · WhatsApp da Dra. Amanda · 14/12/2026

Candidato local META-BRUNA-1412. Os dois conjuntos encerrados impedem a edição. Cópia de teste descartada com autorização em 14/12. Confirmados sete rascunhos anteriores intactos. Manter o anúncio facial C06H01 e aproveitar os conjuntos originais quando houver autorização para revisar a programação. No feed cervical C07H01, a legenda aos 43 segundos orienta a clicar no link da bio. A edição C07H02 corrige o destino para o botão do WhatsApp. C06H02 é apenas uma alternativa facial. Cada formato da mesma versão usa o mesmo código. Nenhuma alteração de veiculação, verba, datas, Google Ads, agenda ou retomada automática.

Antes de veicular, revisar as peças com a médica, validar as prévias por posicionamento e conferir o número. Validar os IDs reais mantidos ou novos, testar mensagens com e sem código e conferir origem, CRM e ausência de qualificação automática. Reconciliar o candidato com a Bruna vigente e verificar a cota antes de pedir autorização de publicação. A autorização da mídia é independente. Se houver nova veiculação, conferir as primeiras conversas em 24 e 48 horas, custo por qualificado, agendamentos e consultas realizadas em separado.

## Bruna · novos atendimentos e alertas · 15/12/2026

Incremento local sobre 62b760ad. A pergunta direta de agenda e a primeira preferência elegível usam opções verificadas. O mês ausente é esclarecido antes da transferência. Uma resposta curta só retoma automaticamente a pergunta recente da própria Bruna, sem pendência ou intervenção humana. A equipe confere a reserva, recebe um complemento quando já houve resposta parcial e vê quais informações ainda precisa confirmar. Quando há compromisso ou escolha, não solicitar novamente os dados já recebidos. O leitor recebe a origem aprovada dos dois valores nas perguntas conjuntas de cirurgia isolada e consulta.

No ensaio local dos 48 cenários e das sete aberturas sem vagas verificadas, houve 19 casos com alerta recebido, ante 20 na versão anterior. Sete textos para revisar, oito rascunhos para completar e quatro situações sem sugestão segura. Antes havia três sugestões, duas repetiam a primeira resposta. Em cinco testes adicionais de resposta à pergunta de preferência, três receberam oferta compatível e dois geraram revisão. São testes de comportamento, sem comprovação de entrega ou conversão real.

Para a revisão de 1º/01, conferir com a equipe os textos condicionais e a tarefa de confirmação. Revalidar agenda, duplicidade, acesso humano, modelos reais, áudio, histórico completo e versão do cadastro antes de considerar publicação. Auditar os primeiros casos de cada caminho, o número de intervenções por oportunidade e o vínculo com as primeiras consultas realizadas. Nenhum disparo, alteração na Central ou publicação neste incremento.

## Bruna · revisão das sete aberturas · 15/12/2026

Candidata local sobre 284f6eee. O pedido explícito de agendamento depois do botão pode receber opções verificadas na agenda. Se a leitura não devolver opções compatíveis, colher dias e período. A consulta de outro profissional fica registrada para conferência e resposta da equipe. A primeira resposta noturna preserva as datas, antecipa os pontos confirmados e reúne as pendências. A consulta online recebe confirmação explícita quando perguntada. A redação da faixa de lipo de papada ficou mais direta, com as ressalvas aprovadas.

## Bruna · pergunta direta sobre horários

A rodada com Terra e Sol sobre f9f1078a aprovou 47 dos 48 cenários. O caso restante encaminhava a pergunta por horários sem colher preferência. Se ainda faltar a preferência, colher dias e período. Manter revisão humana, urgência, informações pendentes e confirmação de vaga sob o controle vigente.

## Bruna · aprovação e resposta final · 15/12/2026

A rodada com API sobre 9422d51d aprovou 34 de 48 cenários e produziu texto em quatro das sete aberturas anonimizadas. A revisão local seguinte testa a redação aprovada após falha de correspondência com a fonte, respeita a intenção explícita de marcar após o botão e pede o profissional se ainda estiver indefinido. Verificar novamente com Terra e Sol antes da publicação.

## Bruna · auditoria de acolhimento e conversão · 15/12/2026

Candidata local sobre 94c57a10. Três focos ligados à conversa inicial e à passagem para consulta. Acolher a preocupação e respeitar o pedido de pessoa, responder perguntas conjuntas sem omissões, coletar apenas o dado de agenda que falta. A evidência e seus limites estão em `REFERENCIAS-ABORDAGEM-BRUNA.md`. Sem alteração de preços, anúncios ou cadências.

Rever a primeira transferência, o recibo da equipe e as dúvidas repetidas em 24 e 48 horas após eventual publicação. Medir por oportunidade o agendamento e a primeira consulta realizada com 30 dias completos. Conferir os vínculos de Consultas antes de interpretar a taxa. Repetir o teste integrado com modelos reais no ambiente exclusivo antes de promover o pacote. Manter autorização de publicação e reconciliação documental pendentes.

## Bruna · ajustes após simulação integrada · 15/12/2026

Incremento sobre 3455945b. No ensaio anterior com modelos reais, 32 de 48 cenários atenderam aos critérios e quatro das sete aberturas tiveram resposta automática. Rever as 16 divergências com registro do motivo do bloqueio, especialmente as duas de agenda sem alerta. O ensaio local deste incremento usa aprovação simulada e serviços isolados. Não atribuir conversão a esse resultado.

Antes de publicar, repetir o comparativo com a chave exclusiva de testes, verificar a chegada à equipe nos casos sem resposta e medir custo e latência da segunda leitura. Manter a revisão de janeiro, a conciliação com a Central e a autorização de publicação separadas.

## Bruna · conversão e continuidade · 15/12/2026

Teste híbrido local sobre f0b0d2c1. Terra baixo para aberturas com resposta aprovada e Sol médio nos casos de maior incerteza. Validar o fluxo com inferência real antes de publicar. O teste isolado do Playground não mede a conversão.

BRUNA-CONVERSAO-1512 continua a73ae307. Os 48 casos sintéticos passaram e as sete aberturas anonimizadas foram reproduzidas em simulação. Duas mensagens de madrugada ficaram mais específicas. As cinco demais mantiveram a redação da prévia anterior. Na revisão de janeiro, conferir o modelo real, histórico completo, áudio, preferências, filas, recibos, reconciliação do funil e sincronização do manual. Sem publicação autorizada. O comparador local não muda o modelo ativo.

## Bruna · revisão das aberturas reais · 15/12/2026

O candidato BRUNA-ABERTURAS-1512 continua 8db49c03. Simulação local das sete aberturas desidentificadas com serviços simulados, sem contato externo. Na revisão de janeiro, validar interpretação do modelo real, mensagens consecutivas, aviso noturno, fila matinal, alerta de outro profissional e ausência de duplicidade. Aguardar autorização específica para publicação e sincronização.

## Bruna · perguntas fora do roteiro · 15/12/2026

O candidato local BRUNA-PERGUNTA-1512 continua o lote de 17 pontos de e44331f4. A consulta de 15/12 às 07h14 de São Paulo confirmou o deploy 6b2071b1fbc43249d57da8af da Amanda no commit 8c302dac. O trabalho local prioriza a pergunta escrita desde a primeira mensagem e conserva a origem do contato. Os testes usam dados fictícios. Não houve publicação nem mensagem real.

Na revisão de 1º/01, conferir as perguntas em texto livre, os pedidos após os botões e as mudanças de assunto. Medir quantas perguntas ficaram atendidas na primeira resposta, quantas exigiram esclarecimento ou revisão e o tempo até responder. Revalidar com o modelo real, histórico completo e áudio antes de qualquer publicação autorizada. Uma resposta sem fonte, perda da pergunta ou contato indevido exige revisão e reversão da mudança isolada. Preservar o restante do lote, os recibos e os dados.

## Bruna e site da Amanda · lote de 17 pontos · 14/12/2026

Candidato local BRUNA-AMANDA-17-1412 sobre f4d0895c. A integração mantém a Central v193 e o protocolo de agenda vigente como base. As mudanças de cadastro e de confirmação repetida dependem de uma atualização coordenada da Central. Preservar a conferência humana, o controle de contato e a possibilidade de recusa. Nenhuma campanha, reserva ou rotina foi ativada por esta revisão.

Rever os registros de 31/12 e conferir o conjunto em 01/01/2027. Antes de qualquer implantação, conferir os fatos com a Amanda, a versão ativa por destino, a validação do modelo e a cota. O material privativo e os arquivos da Central devem ficar fora do repositório público. Validar a primeira interação natural e os marcos de 24 e 48 horas. Para os guias, comparar em sete dias cliques, conversas, perguntas sobre avaliação, reservas e comparecimentos sem contar a mesma oportunidade duas vezes.

## Central LIV · agenda, filas e confirmação de contato · 14/12/2026

A versão 193 entrou no ar às 21h33 de Brasília, com o commit 2745717c. A Central mantém o protocolo atual da Bruna (8c302dac). A agenda v2 e a conciliação opcional permanecem desativadas. O módulo de orçamentos da Amanda foi preservado. Não houve publicação no Netlify nesta etapa.

**Para a equipe** — O agendamento por si só não autoriza contato. Registrar **Consentimento para contato** como **Sim** somente com autorização expressa e **Canal preferido** como **WhatsApp** quando escolhido. O lembrete único de 24 horas depende dessas condições. Diante de reserva incerta, recusa, conflito ou mudança de horário, conferir a grade, Consultas e o evento do Calendar antes de qualquer ação. Evitar reenvio e liberação indevida de vaga.

**Conferência** — Os 36 arquivos da versão publicada e do editor coincidem com o pacote aprovado. Oito scripts mudaram. Foram preservados o manifesto, TransferenciaAuditada, o nome Código, o endereço e as permissões da implantação. Os 11 acionadores foram mantidos. O serviço e a página pública de orçamentos responderam HTTP 200. Os testes não criaram consultas nem enviaram mensagens a pacientes.

**Acompanhamento** — Conferir o primeiro caso elegível e rever em 24 e 48 horas a agenda, o CRM, as filas, os lembretes e o pós-consulta. A verificação adicional pelo provedor depende da próxima atualização da Bruna. Em caso de regressão, suspender novos efeitos, conferir as operações pendentes e restaurar a v192 no editor e na mesma implantação. Preservar recibos e bloqueios. Manter o histórico privado fora do GitHub público.

## Publicação da Amanda e da Bruna · 14/12/2026

O Netlify publicou 8c302dac em 6b2071b1fbc43249d57da8af no projeto da Amanda. Foram 5min05s de produção. A equipe tinha 14 minutos livres e a reserva mínima pedida para esta publicação foi de 5 minutos. Consultar o contador atualizado antes de iniciar outro build. O site passou em 54 páginas e 57 regras de redirecionamento locais. As 54 páginas e 41 recursos consultados responderam com sucesso após a publicação. Em seis páginas, o Netlify normalizou o link da marca para a raiz. A Bruna permaneceu ativa. Passaram 32 cenários sintéticos e três áudios no Netlify, sem contato com pacientes.

Os botões agora separam dúvidas, horários e acompanhamento. Retorno pós-operatório, otoplastia infantil e correções de profissional passam por revisão humana. A equipe deve observar os primeiros contatos espontâneos, conferir as recusas e o destino dos pedidos em 24 e 48 horas. Nenhum teste criou consulta ou confirmou pagamento. Para corrigir uma regressão, considerar como referência 715e8cbf, deploy 6b1eeed9e812111e942b88dd, preservando a versão vigente da Central e os recibos. Não repetir mensagens ou agendamentos.

Daniel publicou a LIV às 20h39 pelo Netlify Drop no projeto lustrous-crumble-4ac8d5. O deploy 6b207e3c7e2daba4f1a51520 substituiu 6a4d69717a22372e622a1c09. Os 27 arquivos públicos responderam HTTP 200 e coincidiram byte a byte com o ZIP auditado, inclusive as três páginas, robots.txt e sitemap.xml. Os endereços com www preservaram os caminhos ao redirecionar. Os seis destinos no site da Amanda responderam HTTP 200 após nova tentativa em um deles. Nenhuma mensagem foi enviada nos testes. O painel da equipe registrou 291 de 300 minutos usados, nove restantes e nenhuma execução em andamento. O único build do dia foi o da Amanda e da Bruna. Preservar pelo menos cinco minutos para imprevistos.

A Central v192 e os orçamentos já registrados em 22c833aa foram preservados fora do envio ao GitHub público. Não enviar diretamente o histórico privativo local ao repositório público. A versão combinada 019ad295 não deve substituir a produção sem uma nova integração. Na publicação do site, a Central ainda estava na v192. A atualização posterior para v193 manteve a agenda v2 desativada. Mantidos os modelos da Bruna, lembretes, valor, campanhas, cadastro e pilotos vigentes. A baixa individual continua separada.

## Orçamentos da Amanda e decisões do paciente · Google v192 · 14/12/2026

Publicação no Google e emissão ativas. Na LEADS, **Central LIV → Orçamentos da Amanda e valores para a Bruna**. A equipe confirma o envio manual pelo WhatsApp. O paciente indica preferências e a equipe confere a data e as condições antes de liberar o aceite financeiro no mesmo link. A LEADS e o registro privado estão restritos a Daniel e Amanda. Na aba Consultas fica a data do envio. Valores, versões, motivos de recusa e respostas ficam no registro privado.

A v191 ficou com a emissão desligada após falha de carregamento. A v192 corrigiu a montagem do endereço do WhatsApp. Conferidos os 36 arquivos, o endereço de produção, o painel restrito com consultas, o bloqueio de link fictício e a ativação. Os 3.027 testes locais passaram. O ensaio em planilha isolada registrou as cinco etapas e bloqueou aceite antecipado e repetido. Nenhum envio a paciente ou registro de exemplo na LEADS. Conferir a primeira emissão real, as respostas e a data em Consultas. Em caso de divergência, interromper a emissão em Controle sem apagar o histórico. Netlify continua em espera.

Em **Bruna · Valores**, confira a conversa particular e use uma mensagem por linha. Aproveite o procedimento e a região que a pessoa já mencionou. Não peça que ela escolha o hospital ou a anestesia. A Dra. Amanda define o plano de anestesia na avaliação. Na otoplastia e na ninfoplastia, mantenha a faixa completa mesmo que a pessoa mencione uma preferência. Na primeira referência, use só o valor de tabela da equipe à vista e explique que o hospital é cobrado à parte. Se pedirem a estimativa hospitalar, apresente separadamente os pacotes compatíveis do Santa Rita e do Sírio-Libanês. Sem pacote confirmado, solicite cotação. Não some os dois componentes no WhatsApp. Valores dependem de revisão humana. A proposta formal continua com o total estimado e o hospital discriminado.

## Filas da Amanda e revisão de mensagens · v190 · 13/12/2026

Na Central LIV, use “Revisar filas e mensagens da Amanda”. O painel separa os compromissos, a revisão interna, a espera e o cuidado. Recuperação é um filtro adicional. Aprovar um rascunho nessa tela não envia nem agenda. Para envios diretos no WhatsApp, conferir o texto manualmente. Etapa 1 publicada no Apps Script. Conferidos os 30 arquivos, os 80 testes da cópia, o filtro de recuperação, três verificações de texto e os dois recibos no painel real. Etapa 2 da Bruna ainda local em 04a50fc1. A equipe Free Legacy registrou 286 de 300 minutos usados, abaixo da reserva de 15 minutos disponíveis. Não houve push, build ou alteração na Netlify nesta etapa. O PR 2 gera prévias até para commits de registro. Revalidar saldo e agrupar a próxima publicação. A equipe deve conferir o conteúdo antes de repetir o contato. Se a leitura atingir o limite de 100 arquivos, conferir também o histórico no WhatsApp.

## Recibos da Amanda na Central · v189 · 13/12/2026

A Central confere a cópia de preparo com o registro de aceitação pelo provedor e exclui avisos automáticos de madrugada da análise de respostas. Preparo e aceitação não comprovam entrega. Os 73 testes da versão recuperada passaram. Em 13/12, o menu em produção mostrou “Possível resposta com recibo” nos dois atendimentos de 27 e 28/11, sem leitura parcial, mensagens ou alterações de cadastro. A equipe deve conferir o conteúdo antes de repetir o contato. Se a leitura atingir o limite de 100 arquivos, conferir também o histórico no WhatsApp.

## Recibos da Amanda na Central · v188 · 13/12/2026

A conferência da resposta desconsidera a cópia da última mensagem recebida quando telefone, ID da mensagem, oportunidade e profissional coincidem e os horários diferem em até 1 ms. Os 69 testes automatizados passaram no código recuperado do Google. Nos dois testes em produção de 13/12, com atendimentos de 27 e 28/11, a leitura foi completa e o alerta de vínculo ou contexto persistiu. A causa segue em investigação. Nenhuma mensagem, reserva ou atualização cadastral foi realizada nos testes. A equipe deve conferir o conteúdo antes de repetir o contato. Se a leitura atingir o limite de 100 arquivos, conferir também o histórico no WhatsApp.

## Conferências da Amanda e atendimento da Bruna · 13/12/2026

Apps Script v187, no mesmo endereço. Conferidos os 30 arquivos, a saúde do serviço e 68 testes da versão recuperada. Na planilha LEADS, o menu Central LIV permite conferir uma linha de “Resposta agora” e comparar a agenda da Amanda com Consultas e CRM. Os dois comandos são de leitura e exigem decisão humana. O teste da agenda apresentou 25 sinais, incluindo 14 eventos sem consulta ativa vinculada, que podem incluir bloqueios ou outros profissionais.

O comando de resposta consulta até 100 arquivos modificados de uma hora antes até 36 horas depois da interação. Um teste ao vivo atingiu o limite e mostrou leitura parcial. Em dois testes com leitura completa o comando solicitou revisão de vínculo ou contexto em vez de exibir o possível recibo. A diferença de 1 ms entre as fontes reproduziu o comportamento em simulação. Uma correção local exige o mesmo ID de mensagem e o mesmo vínculo para tolerar esse arredondamento. Não publicada. Nunca interpretar ausência de correspondência como prova de silêncio. Conferir o WhatsApp e outros canais antes de repetir um contato.

Bruna 715e8cbf publicada na Netlify em 6b1eeed9e812111e942b88dd. A oferta prioriza até duas opções compatíveis da Amanda e usa 16h como início do fim do dia. Perguntas genéricas sobre preço após abertura de otoplastia recebem esclarecimento. Na resposta de preço da consulta de otoplastia ou blefaroplastia, contextualizar a região apenas quando ainda necessário. Sem alteração de valores, regras de reserva, anúncios ou páginas. Os testes não enviaram WhatsApp, não reservaram horários e não corrigiram cadastros.

Verificar o primeiro atendimento espontâneo elegível e acompanhar oferta compatível, marcações e comparecimento. A segunda rodada de anúncios segue separada. O teste técnico de atribuição ficou local, com 540 verificações simuladas. Não comprova o envio voluntário em aparelhos físicos.

## Conversão da Amanda, primeira etapa publicada · 13/12/2026

O Apps Script v186 passou a reconhecer AG_CERVICOPLASTIA no grupo AG_LIFTING_CERVICAL. Os conflitos reais e as origens desconhecidas continuam separados. Na simulação, 6 das 6 oportunidades tiveram o grupo identificado, ante 4 na versão anterior. O total permaneceu igual. Conferidos os 30 arquivos, os 22 testes da cópia da v186 e a resposta do serviço ativo. Aguardar o próximo ciclo automático dos agregados. Nenhum envio ou recálculo manual.

A Bruna acrescenta “Incluir o pescoço pode mudar o valor.” na primeira resposta a duas aberturas específicas sobre preço de lifting facial, sem histórico. As faixas de preço, a retomada anterior e as regras de agendamento foram preservadas. Netlify 6b1ee53b8e6db6605c8bde4d em produção, commit 398b37e1. O serviço respondeu ativo com assinatura e integração configuradas. Nove testes direcionados passaram em simulação. Sem envio real, reserva ou teste pago de IA.

O link da conta “Resultados de Cirurgias” passou a “Áreas de atuação” e leva a /procedimentos/. Ativo e em análise no Google na conferência. Na campanha S_BR_SP_BLEFAROPLASTIA, “Custos da blefaroplastia” ficou elegível e o segundo link de preço foi pausado. Os dois destinos retornaram HTTP 200. Orçamento de R$ 23 por dia da campanha, lances e anúncios responsivos preservados. As demais propostas ficaram para a segunda rodada.

As 12 páginas e 23 recursos públicos conferem com a versão aprovada. Conferir a revisão do Google e, em 24 h, 48 h e 7 dias, acompanhar conversas espontâneas, continuidade após o preço e agendamentos confirmados, separando cliques de contatos. Não atribuir novos resultados ao histórico dos IDs editados.

## Mamas, contorno corporal, guias de custos e procedimentos · 13/12/2026

Site 4c968a95 publicado e verificado no domínio da Dra. Amanda. Netlify 6b1ed6f004720fc245b75a21. As 12 páginas geradas e 23 recursos conferidos coincidiram com a versão aprovada. Chrome em 390 e 1366 px, com 288 verificações de contato nas cinco páginas. Testes sem envio ao WhatsApp e sem confirmar a resposta da Bruna ao vivo. A versão 185 do Apps Script reconhece /mama/, /contorno-corporal/ e /procedimentos/ no relatório de conversão. A publicação de 13/12/2026 preservou o endereço da integração. Os 30 arquivos foram conferidos. A consulta de saúde retornou sucesso. Passaram os 201 testes de regressão selecionados e os 21 testes sobre a cópia da versão publicada, incluindo a simulação de três rotas reconhecidas e uma desconhecida. Nenhuma rotina de envio ou atualização da planilha foi acionada manualmente. Conferir a próxima atualização automática dos agregados e a origem dos contatos reais. Uma página sem contatos pode não aparecer no período.

Conferir o primeiro contato espontâneo e a atribuição por área em 24 h, 48 h e sete dias. Separar dúvidas, pedidos de horários e orçamentos.

## Página inicial e perfil da Dra. Amanda · 13/12/2026

Commit aprovado e publicado ee48ac0b. Netlify 6b1ec46763c207ae16ce2c51. A entrada apresenta face, mamas e corpo. O perfil mantém a ênfase em cirurgia facial. A conferência pública dos sete HTML e de 14 recursos coincidiu com o pacote local após normalizar as quebras de linha. O código da Bruna e o Apps Script permaneceram inalterados.

Acompanhar o primeiro contato espontâneo e revisar em 24 h, 48 h e sete dias a origem e o motivo dos contatos. Conferir especialmente as dúvidas sem referência e os pedidos de orçamento sem procedimento definido encaminhados à equipe. As simulações locais não comprovam entrega ou conversão real.

## Sete páginas de face e atendimento da Bruna · 13/12/2026

Pacote aprovado 3e5e10a5, integração b3797ec7, Netlify 6b1e26ca92c0f358d6897cac e Apps Script v184. A página inicial, o perfil da Dra. Amanda, a avaliação facial, a blefaroplastia, o lifting facial e os dois guias de preço foram conferidos no domínio público. Os sete documentos, os estilos, o script de face e a atribuição coincidiram com a montagem local após normalizar as quebras de linha. A conferência completa dos 21 recursos das páginas, incluindo imagens e fontes, passou sem divergências.

A Bruna conserva a pergunta de origem e a preferência de horário ao responder sobre consulta, hospital e acompanhamento. A versão 183 reconhece a página da médica e três posições de contato. A v184 preserva esses registros e a revisão obrigatória e a dupla conferência do piloto de retomadas, implementadas em 35dcfb9b e publicadas inicialmente no Netlify 6b1e25481d7621d1c495692d. Os 30 arquivos ativos conferem com o pacote integrado. O piloto segue desligado. Não houve alteração de campanhas nem disparo de teste.

Passaram 2.941 testes na integração e 276 verificações dirigidas. Saúde HTTP 200 com atendimento ativo e entrada durável. Conferir a primeira conversa natural, depois em 24 e 48 horas e em sete dias, cruzando WhatsApp, LEADS e CRM sem duplicar contatos. Verificar dúvida inicial, resposta, preferência, agendamento e comparecimento separadamente. Interromper e revisar diante de troca de profissional, perda da pergunta, promessa indevida ou duplicação. Para desfazer, reverter apenas o pacote de face sobre a base anterior, preservar as alterações de retomadas e os registros existentes e repetir as verificações antes de publicar.

## Recibos do piloto de retomadas · 13/12/2026

Apps Script v182, commit 109f5d35, Netlify 6b1e1a9fb166886ad5428484. As três novas situações seguem em sombra. Não foram criados planos de piloto nem ativado o envio. Antes de liberar a primeira vaga, revisar o primeiro candidato natural em sombra, conferir LEADS, CRM e agenda e validar a criação do plano com os limites ativos. As 43 respostas exclusivas da equipe continuam reservadas.

A propriedade RETOMADAS_RECIBOS_PILOTO_V1 guarda o controle real separado da simulação. A reserva exige RETOMADAS_PILOTO_ATIVO habilitado, controle inicializado com origem ycloud e plano assinado para a combinação de telefone, mensagem de origem e oportunidade. No envio, conferir novamente as fontes sob trava. Exigir a reserva no Netlify. O aceite ocupa uma vaga e só permite avançar depois de confirmar entrega ou leitura da mesma mensagem. Um recibo repetido não ocupa outra vaga. Um recibo antecipado sem referência só pode ser associado pelos identificadores protegidos do provedor. Falha tardia vinculada prevalece sobre leitura, mesmo que a aba de custos mostre apenas o status mais avançado.

Se faltar confirmação, manter o caso pendente. Se houver falha, conflito ou resultado incerto após a reserva, manter o piloto parado. Conferir fila, histórico e YCloud antes de qualquer decisão. Não zerar o controle, reenviar ou reabrir planos para tentar resolver. Para reverter, manter o piloto desligado e restaurar Apps Script v181 e Netlify 6b1e0b0dc2b7020a1112c2bf, preservando os registros.

Passaram 2.821 testes locais, incluindo 212 dirigidos com transporte simulado. A conferência histórica na LEADS encontrou um registro de custo por retomada enviada, com 32 leituras, 23 entregas e uma mensagem apenas enviada. São 56 registros de fluxos anteriores. Falta validar o ciclo completo com um envio natural do piloto quando a etapa for liberada. Os 30 arquivos da v182 foram comparados com o pacote enviado, com mudanças apenas em Retomadas e WhatsAppCosts.

## Limites do piloto em sombra · 13/12/2026

Apps Script v181, commit 3fd3c9af. A simulação conta até um candidato por dia em São Paulo e para no terceiro até revisão. A regra da segunda etapa permite até três por dia a partir do dia seguinte ao terceiro caso e encerra no décimo. Não há promoção automática. A cota simulada não consome vagas reais. Nenhum novo envio foi ativado.

A propriedade RETOMADAS_COTA_SOMBRA_V1 registra apenas a fase, o estado da pausa e até dez registros com dia local, assinatura HMAC e estado. O evento bruna_followup_quota_shadow contém somente contagens e estado. Se a reserva ficar pendente ou a gravação falhar, conferir o histórico antes de qualquer intervenção. Não limpar o controle para tentar de novo. Uma repetição da mesma origem não consome outra vaga. Os outros fluxos não dependem dessa cota.

Os testes simularam timeout, entrega incerta, duplicidade, mudança de contexto e tomada humana. O transporte real do piloto continua desconectado. Antes de ativá-lo, validar o primeiro candidato natural, vincular a reserva ao recibo real, tratar falhas posteriores do YCloud e manter controle separado da sombra. Reversão pela v180, sem reabrir planos.

## Conferência no envio automático · 13/12/2026

Commit 0a9e2730, Apps Script v180 no mesmo endereço, Netlify 6b1e0b0dc2b7020a1112c2bf. As primeiras retomadas comerciais automáticas da Dra. Amanda agora exigem confirmação após a revisão do texto. A análise das três novas situações continua em sombra. Nenhuma autorização de envio foi criada a partir de cancelamentos, da sombra ou de material exclusivo da equipe.

Passaram 2.799 testes locais, incluindo 40 cenários integrados com transporte simulado. Duas aprovações e 38 vetos. Verificação da implantação e dos 30 arquivos concluída sem envio a pacientes. Falta observar o primeiro caso automático natural e conferir o resultado na fila e no YCloud. Antes de ampliar a elegibilidade, validar o primeiro caso natural em sombra e implementar os limites e a pausa do piloto.

## Proteção das retomadas comerciais · 12/12/2026

Commit 20c88685, implantação Netlify 6b1e05fd7cb8e66a7553cd1e. A reserva é única por telefone, última mensagem recebida e etapa, mesmo que o texto, a data ou a aprovação mudem. Se houver entrada nova ou intervenção humana detectada antes do despacho, a retomada fica bloqueada. A consulta de status é somente leitura. Aceite do provedor não comprova entrega.

No armazenamento isolado do Netlify, cinco lotes de dez chamadas concorrentes passaram com transporte simulado. Houve uma tentativa nos casos de aceite, timeout e resposta vazia. A intervenção humana e a nova entrada do paciente impediram o envio. Não houve mensagem de teste para pacientes.

Aguardar o primeiro candidato natural na sombra da v179. Em 12/12 às 23h43, a última linha da fila era de 11/12. Nenhum plano programado ou em envio. As três novas retomadas permanecem sem envio. Antes da liberação, conferir novamente o CRM e a agenda após a revisão, aplicar o limite diário e testar a suspensão do piloto.

## Retomadas simples em sombra · 12/12/2026

Apps Script v179, commit 30c15c8d, verificado às 20h50 de São Paulo. A sombra analisa primeiras retomadas automáticas canceladas por revisão ou atendimento humano. Distingue faixa geral de lifting facial ou cervical e avaliação de otoplastia em adultos. Não envia mensagens nem altera a fila. Reprodução em memória de sete cancelamentos desde novembro. Quatro candidatos, dois atendimentos humanos e um contexto complexo. Reavaliar o primeiro caso espontâneo e a adequação dos textos antes de autorizar envio.

## Retomada manual após oferta de horários · 12/12/2026

Apps Script v178, commit 4b5a6640, verificado às 20h21 de São Paulo. Quando a última mensagem sobre a consulta da Dra. Amanda oferece opções e pergunta se a pessoa prefere manhã ou tarde, a primeira sugestão manual genérica passa a perguntar se ficou alguma dúvida antes de escolher um horário. A simulação de 21 registros alterou um manual e preservou os sete automáticos. Verificar o primeiro caso natural na revisão de 18/12.

## Fechamentos em revisão · 12/12/2026

Apps Script v177, commit d7fc36e2, conferido às 20h05 de São Paulo no mesmo endereço de produção. Os relatórios do Google e da Meta excluem marcos com estado `review_required` da contagem de fechamentos. Uma oportunidade continua valendo no máximo uma vez por grupo, mesmo com vários aceites.

Os 2.742 testes locais passaram. A comparação em memória das versões 176 e 177 com a LEADS preservou as 16 linhas do Google, 52 de rotas e 17 da Meta. A simulação de aceite pendente passou de um fechamento a zero nos dois canais. Conferir a geração diária de 13/12 depois das 8h25 e o primeiro caso real em revisão. Sem alteração de campanhas, conversas ou reservas.

## Preço da consulta e condições de pagamento · 12/12/2026

Publicado em 12/12 às 19h23 de São Paulo, commit 1c52505c, implantação 6b1dc869927583475fd519a0. Passaram 2.742 testes locais. De 65 combinações de contexto e texto, cinco permitidas e 60 bloqueadas como esperado. A regra de preço foi conferida em três históricos sem reprocessar o CRM. O teste específico de WhatsApp usou transporte simulado. Falta observar uma conversa espontânea. Bruna ativa, modo modular, redação e verificador em sombra. Requisição sem assinatura recusada com 401. Se necessário, restaurar o deploy anterior 6b1dafc0eecbac3a7bfef64d sem repetir envios.

Daniel confirmou o total de R$ 500 no Pix ou duas parcelas de R$ 250 sem juros no cartão para a consulta presencial da Dra. Amanda. A resposta exata exige dúvida isolada, contexto presencial da profissional, seleção pelo servidor e confirmação semântica. Não estender a outros profissionais, cirurgia, teleconsulta, negociação ou retomada humana. A regra genérica da biblioteca continua sem números.

O classificador distingue o custo da consulta de uma estimativa obtida após avaliação. Informar somente o número de parcelas não resolve a comparação com Pix. Conferir na revisão de 18/12 as próximas ações e os casos de dúvida após agendamento. Preservar histórico e não contatar pacientes por causa da auditoria.

## Lembrete de consulta · vínculo automático ativo em 12/12/2026

Apps Script v176, commit ca90f298, no mesmo deployment. Os 30 arquivos foram conferidos e o serviço respondeu HTTP 200. O modelo de WhatsApp e o Netlify permanecem os mesmos. A rotina preserva o endereço e o mapa em uma linha. A chave LEMBRETES_VINCULAR_CONFIRMADAS foi ativada após a prévia e relida com as duas proteções de envio. Há um único acionador de 15 minutos, das 9h às 19h de São Paulo.

Às 19h02 BRT a prévia em produção mostrou uma consulta elegível ainda sem vínculo e nenhuma exceção. A consulta já reconciliada pelo Aníbal ficou fora da inclusão. Verificar a criação no próximo ciclo diurno e a entrega natural no provedor em D−1. Em novembro houve uma falha apesar da marca de envio local. Não reenviar automaticamente. Se houver divergência de identidade ou duplicidade, desligar a nova chave e preservar recibos. Para restaurar a v175, verificar primeiro as linhas incluídas e suspender os lembretes durante a reversão do editor e do deployment.

## Aníbal · reconciliação de reserva existente · 12/12/2026

Publicado o adaptador administrativo 8c84ee4d. A operação assistida reconciliou duas seleções da mesma consulta em um único lote. Releitura confirmou uma linha vinculada, um único evento com versão preservada e zero escritas na repetição. Corrigida a validação de sala que incidia indevidamente sobre a célula de resultado do lead. A rotina do Aníbal foi atualizada e relida. A primeira execução autônoma ainda precisa ser observada.

Passaram 2.721 testes da suíte e mais dois cenários de falha e releitura. O Apps Script v175 continua com um acionador de quinze minutos e ambas as proteções habilitadas. Lembretes habilitados no Netlify. A verificação sem envio reconheceu a janela de 24 horas. Conferir o recibo natural e eventuais mudanças com a rotina existente. Reverter suspendendo o adaptador, preservar a reserva e os recibos, encaminhar discrepâncias à equipe.

Operação administrativa em `scripts/anibal-calendar.mjs`. O conector lê a LEADS e o Calendar. Conferir os três módulos da versão vigente e usar o adaptador com o escopo de ConsultasSync, OpportunityStore e LembretesConsultas conforme AnibalCalendar.test.mjs. Revisar o diálogo até o último evento e exigir aceite, confirmação da equipe e prova do vínculo com a reserva. Primeiro nome isolado exige confirmação humana. O caso suportado é a primeira consulta presencial da Amanda na Sala 1, de uma hora, fora da grade e antes da janela de lembrete. Divergências ficam para a equipe.

Reler as fontes completas, conferir cabeçalhos, células livres, fórmulas, preferências e revisão antes do lote. Executar buildBatch uma vez via Sheets, com a chave de unicidade no mesmo lote. Calendar somente leitura. Após sucesso ou erro, reler as duas fontes e exigir uma consulta vinculada, agenda visível, seleções encerradas e zero novas escritas. Usar auditReminder sem envio. Sem acesso ao adaptador ou com dados parciais, sinalizar a pendência. Monitorar o recibo natural em D-1, sem disparar outro lembrete.

## Google Ads · cobertura e interação · 12/12/2026

Apps Script v174 e v175, commits 28881bca e 0b90dd32, e script 12117745 salvo e relido. Coortes de 7, 30 e 90 dias reconciliadas nas duas abas. De 12/11 a 11/12, 26 processados, 22 Novo, quatro qualificados ou posteriores e uma consulta realizada registrada. A leitura anterior confundia saída de Novo com processamento. Contagens de interação podem se sobrepor. Não houve mudança de fase, atendimento, conversão ou mídia.

Conferir no próximo ciclo das 8h15 e na revisão de 14/12 o frescor, a leitura de custos e os vínculos de grupo ausentes. Revisar em 19/12 a concordância de oferta e aceite com as conversas. Não inferir desistência por silêncio. Reverter o relatório em caso de exposição de dados, regressão de fases, divergência de somas ou falha de atualização.

## YCloud e registros da equipe no WhatsApp

Em 12/12/2026 17:15 (São Paulo), o Netlify publicou 400a796f no deploy 6b1daa5cc063d5f8d3dcbb4a. Para textos da equipe no fluxo da clínica, a confirmação ao YCloud agora depende da pausa da Bruna, do histórico e da gravação durável. A LEADS e as reservas são processadas em segundo plano. Reenvios usam a mesma chave por contato e mensagem. O comprovante preserva a modalidade e o resultado da reserva antes da etapa seguinte. Em caso de falha no disparo, a fila é verificada a cada cinco minutos. Áudio e encaminhamentos de profissionais externos mantêm o fluxo anterior.

Passaram 2.690 testes locais, incluindo os 102 dirigidos. As simulações cobriram espera de 28 segundos, duas entregas simultâneas, falha depois da reserva, paciente durante atendimento humano e eventos fora de ordem. Em produção, modo durável ativo, arquivo habilitado, assinatura exigida (401 sem assinatura), redação e verificador em sombra. Apps Script sem alteração. O teste hospedado aprovou 32 de 32 cenários sintéticos e 3 de 3 áudios, sem mensagem para pacientes. Até a verificação, a última tentativa do YCloud foi às 16h42, antes da publicação. As oito entradas e os três ecos anteriores constavam uma vez cada no histórico da LEADS. Os três ecos também constavam uma vez cada no controle humano. Pendente conferir o primeiro evento espontâneo após o deploy.

Reversão para dd319578 somente após drenar trabalhos de texto pendentes com a versão compatível. Acompanhar a confirmação no YCloud e conferir unicidade no histórico, atendimento humano e agenda nos próximos casos.

## Backup de texto do WhatsApp da clínica

Em 12/12/2026, um arquivo privado de zero bytes impedia a confirmação de um lote. A revisão única estava vazia. Às 16h05 (São Paulo), o arquivo foi preservado com nome de quarentena na mesma pasta do Drive. Antes da intervenção, 11 das 12 mensagens do dia na LEADS tinham cópia identificável, e a mensagem ausente no Drive foi confirmada no WhatsApp Web.

Às 16h10 e 16h15, o serviço estava ocupado. Às 16h18, uma execução do exportador vigente fora da janela das outras rotinas gerou duas cópias com SHA-256 válido, inclusive a revisão antes vazia. Foi agendada uma conferência local da integridade e da correspondência com a LEADS às 9h35, 15h35 e 21h35, com tolerância de 90 minutos para correspondências em atraso.

Às 16h20, o ciclo automático confirmou três revisões. A última pendência observada foi exportada às 16h36 após nova execução fora do horário de concorrência. A mensagem das 10h44 foi conferida no WhatsApp Web, na LEADS e no Drive. As 74 mensagens registradas na LEADS nos dias 11 e 12 até a conferência tinham cópia identificável. As 125 revisões JSONL examinadas passaram na verificação SHA-256. A cobertura do histórico completo do WhatsApp permanece desconhecida.

O commit d33f860a foi publicado no Apps Script v173 e no Netlify, deploy 6b1da30fa9cf3dab66fb5e15 às 16h44. O backup preserva o artefato vazio, recupera o conteúdo da fila validada e verifica a cópia antes de confirmar. A frequência continua em cinco minutos, com início deslocado em dois minutos. Às 16h47min09s, o primeiro ciclo automático retornou caught_up, sem registros pendentes. A Bruna permaneceu ativa. Passaram 188 testes de integração e 2.668 na suíte completa. Acompanhar a primeira gravação natural, as próximas 48 horas e a recorrência de erros. Reversão pelo Apps Script v172 e deploy 6b1d8e4309e9579bf332c416, preservando arquivos e fila.

## Revisão da amostra semanal da Bruna

Em 12/12/2026 17:38 (São Paulo), o Netlify publicou 3f1d718e no deploy 6b1dafc0eecbac3a7bfef64d. Na continuação sobre preço, 12 das 17 aberturas antes não eram reconhecidas como explicação da avaliação. As 17 agora são reconhecidas com e sem nome e respeitam mudança de procedimento. Preços, formas de pagamento e ressalvas preservados. Passaram 2.692 testes locais, incluindo 324 dirigidos. Modo de conversão e confirmação durável ativos, redação e verificador em sombra, POST sem assinatura rejeitado com 401. Na hospedagem passaram 32 cenários e três áudios sem envio a pacientes. Até 17h38, nenhum novo evento da equipe no YCloud após a correção. Os três anteriores aparecem uma única vez por aba na LEADS. Reversão para 89786afd.

Pendência operacional de 12/12 para revisão antes da próxima janela de lembretes. Em uma conversa de 10/12 a equipe confirmou a consulta e o lead consta como agendado. Há evento compatível na Sala 1, sem correspondência localizada na aba Consultas. Verificar identidade e vínculo antes de qualquer escrita. Não duplicar evento, reserva ou lembrete. Nenhuma agenda ou ficha alterada nesta conferência.

Em 12/12/2026 17:27 (São Paulo), o Netlify publicou 89786afd no deploy 6b1dad41b166886ad525c167. Quando uma abertura de campanha pergunta pela avaliação e há nome confiável, a Bruna explica a avaliação e faz uma pergunta ligada ao procedimento. Sem nome confiável, pergunta só como chamar a pessoa. A conversa sobre ninfoplastia continua reservada. Passaram 2.691 testes locais, inclusive 177 dirigidos. Em simulação, 68 combinações passaram pelo controlador e pela validação de envio. Modo de conversão e confirmação durável ativos, redação e verificação em sombra, POST sem assinatura rejeitado com 401. Na hospedagem, 32 de 32 cenários e três áudios passaram sem envio a pacientes. Até 17h28, nenhum evento novo da equipe no YCloud após a publicação da correção. Os três eventos anteriores continuam com um registro cada nas duas abas da LEADS.

Acompanhar, por procedimento, a proporção de aberturas com resposta espontânea em 24 horas e consultas confirmadas em sete dias, separando perfis com e sem nome. Não atribuir ganho à mudança sem base comparável. Reversão funcional para 400a796f.

Em 12/12/2026 16:59 (São Paulo), o Netlify publicou dd319578 no deploy 6b1da697603c2bce95930e1e. A abertura de campanha explica a avaliação de 17 procedimentos quando essa é a pergunta. A ninfoplastia preserva a abordagem reservada. Foram aprovados 2.682 testes locais e as 14 novas aberturas passaram pelo portão de envio em simulação. Webhook ativo em modo modular, redação e verificação em sombra e POST sem assinatura rejeitado com 401. Reversão funcional d33f860a. Monitorar respostas à abertura e agendamentos em conversas espontâneas.

Em 12/12 até 16h43, os oito IDs de entrada do YCloud estavam na LEADS uma vez cada. Três eventos de saída da equipe reapareceram após timeout. Os três estavam registrados uma vez no histórico e uma vez na aba de atendimento humano. Correção e verificação registradas na seção YCloud e registros da equipe no WhatsApp.

Em 12/12/2026 15:15 (São Paulo), o Netlify publicou o commit d947fd7a no deploy 6b1d8e4309e9579bf332c416. A Bruna encaminha dúvidas de exames do retorno com o Dr. Daniel, aproveita a preferência de dia e evita perguntar novamente quando o retorno já está marcado. Em mensagens de campanha que perguntam como funciona a avaliação de cervicoplastia, lifting facial ou otoplastia, a abertura inclui uma explicação específica. Passaram 2.662 testes locais, 15 cenários dirigidos de retorno e três simulações das aberturas no webhook. A validação hospedada com o modelo real passou na segunda execução após um timeout de 20 segundos no cenário de preço com fotos. Webhook ativo, modo modular, redação e verificação em sombra, POST sem assinatura rejeitado com 401. Conferir o primeiro atendimento real de cada fluxo, inclusive a entrega do alerta à equipe. Reversão funcional em 75ff805f.

Em 11/12/2026 11:38 (São Paulo), o Netlify publicou o commit 75ff805f no deploy 6b1c09ce3d859c7b984320f5. O webhook confirmou automação ativa, redação e verificador em sombra. Na reprodução com o código publicado, duas ofertas audiovisuais seguiram para silêncio e os pedidos pessoais de consulta e envio de fotos seguiram para atendimento. Na leitura da LEADS após a publicação, o último evento era de 08h19min50s, anterior à publicação. A bateria de conversa passou em 214 testes, incluindo preço após aceite de horários. Acompanhar a primeira ocorrência natural de cada rota e a continuidade após aceite de horários. Reversão funcional: 1057ec7a.

Em 11/12/2026 às 10h44 (São Paulo), o Netlify publicou o commit 1057ec7a3f3ed21d5463fa1e6a6aa65ecd5b0e7f no deploy 6b1bfcfcb7595cce5137d35e. A Bruna usa a apresentação aprovada nas aberturas de campanha, contextualiza os diferenciais e evita repetir o convite de agenda. O webhook confirmou automação ativa, modo modular, catálogo ativo, redação e verificação de conteúdo em sombra. A requisição sem assinatura recebeu HTTP 401. O catálogo público continua com 37 respostas e as 43 internas permanecem exclusivas da equipe. A suíte local passou em 2.643 testes. Acompanhar na próxima amostra real a continuidade após o pedido de horários. Versão funcional anterior para reversão: 8ddaaae2.

## Fase 6 · cobertura por família e modos das capacidades

Em 10/12/2026 às 22h52 (São Paulo), o Netlify publicou o commit 8ddaaae2890557acafe84539d584adf824aada61, deploy 6b1b561695d70c9e56b53c21. O build de produção passou com o teste de lipo de papada isolada corrigido para reconhecer “pele flácida”. O webhook confirmou automação ativa, modo modular, catálogo ativo, redação e verificador em sombra. Um POST sem assinatura recebeu HTTP 401. O catálogo contém 37 respostas públicas e as 43 internas seguem reservadas à equipe. A suíte local passou em 2.637 testes. A matriz cobre 81 configurações e a baseline protege 200 cenários. A calibração da naturalidade depende de notas humanas. Base de reversão publicada: 0c3327da, deploy 6b1b4b668025c58939f99164.

## Fase 6 · dúvidas gerais e indicação individual

Em 10/12/2026 às 22h06 (São Paulo), o Netlify publicou o commit 0c3327dab472194fcc5d3c982c87c74fb3d3ee41 no deploy 6b1b4b668025c58939f99164. O webhook de produção confirmou automação ativa, modo modular, redação e verificador em sombra. Um POST vazio sem assinatura recebeu HTTP 401. O catálogo automático contém 37 respostas públicas e mantém as 43 internas reservadas à equipe.

No ensaio hospedado, 25/25 perguntas gerais receberam resposta, 25/25 pedidos individuais foram para a equipe e 25/25 conclusões inseguras simuladas foram bloqueadas. A transcrição corrigida seguiu para revisão de agendamento. A suíte local passou em 2.635 testes. Ainda falta observar o primeiro atendimento espontâneo desta versão e medir o efeito sobre agendamentos. Base de reversão: commit 62d0b6ab, deploy 6b1b385dfce4be6872acd3d7.

## Fase 5A · publicação pendente em 10/12/2026

Os builds de produção 6b1b25c4fc880d59d823fae6 e 6b1b263f2592a6cfbf9334be receberam o commit autorizado cd978463. Ambos interromperam o primeiro cenário de preço pelo limite de 20 segundos. Os três áudios passaram em ambos. Produção observada em 06f770ce, deploy 6b1a9bfb5875239032943ece, com automação ativa, modo modular e redação em sombra. O candidato mantém 37 respostas automáticas e 43 exclusivas da equipe. O ensaio de branch passou em 33 conversas e sete entregas simuladas. A publicação depende da resolução do timeout.

## Oferta de horários após interesse na avaliação

Em 10/12/2026, foi publicada a explicação da consulta seguida de até dois horários disponíveis para a avaliação presencial com a Dra. Amanda. A oferta usa a grade da profissional e a disponibilidade da Sala 1. A confirmação segue o fluxo de agenda da equipe. Conferir as primeiras ofertas e escolhas em atendimentos espontâneos.

Commit funcional 06f770ce, deploy 6b1a9bfb5875239032943ece. Referência de reversão 66d4ccab, deploy 6b19ddec2248bf892516e903.

## Fase 4B · redação em sombra no WhatsApp

Em 09/12/2026, o webhook confirmou writerStage shadow no commit 771fbaa1, deploy 6b196391fec5c40f92496928. O observador roda após a aceitação da resposta de referência pelo provedor e só recebe capacidade de registrar métricas. O build passou em 32 cenários de decisão, 3 de áudio e nos dois ensaios sintéticos de redação. O catálogo automático contém 37 respostas; as 43 da equipe ficam fora. A primeira correlação natural entre envio e métrica segue pendente. Base de reversão: e3c40dba, deploy 6b195b943345b31babc35ae3.

## Fase 4A · modo modular ativo no WhatsApp

Em 09/12/2026, o webhook público confirmou o modo modular e a automação ativa no commit e3c40dba, deploy 6b195b943345b31babc35ae3. Passaram 32/32 cenários do modelo em produção, incluindo os dois de histórico completo, e 3/3 verificações de áudio. As 37 respostas públicas de procedimentos permanecem no catálogo. As 43 reservadas à equipe ficam fora dele. A assinatura continua obrigatória (HTTP 401 sem assinatura). Base para reversão por novo commit: ff8f4416, deploy 6b17464bd70b60072615b27c.

## Respostas da Bruna para procedimentos · Fase 2B

Commit ff8f4416, deploy 6b17464bd70b60072615b27c, versão 2026-12-07.1. O adaptador disponibiliza 37 respostas de baixo risco da Dra. Amanda. As 43 redações da equipe continuam fora do catálogo automático. Verificados 80 cenários de seleção, 2.400 testes locais e a versão do webhook em produção. Rollback funcional 1a9e7341, deploy 6b17413488da93ffddd20d80. Apps Script v171.

## Catálogo educativo da Bruna · Fase 2A

Commit 1a9e7341, deploy 6b17413488da93ffddd20d80, versão 2026-12-01.2. Vinte entradas migradas, 2.295 combinações com saídas idênticas e 2.398 testes aprovados. A aprovação de novos textos do site pertence à etapa 2B. Rollback funcional 75df97ab, deploy 6b0f719531d87c312d425068. Apps Script v171.

## Conversão da primeira consulta · dezembro de 2026

Commit 75df97ab, deploy 6b0f719531d87c312d425068, versão 2026-12-01.2. Exemplos educativos por procedimento e diferenciais da Amanda contextualizados. Acompanhar consultas confirmadas e realizadas por coorte. Rollback funcional 909c3fc8, deploy 6b0f6abb1c7e1c73261ada57. Apps Script v171.

## Fase 1 da Bruna publicada em 1 de dezembro de 2026

Commit 909c3fc8, Netlify 6b0f6abb1c7e1c73261ada57 e Apps Script v171. O portão registra vetos de saída. O alerta de revisão normaliza os espaços dos parâmetros do modelo. Na LEADS, o cabeçalho de custos foi realinhado em A:X após validar 1.396 linhas. Um evento natural de entrega foi gravado após a correção. Verificar o primeiro alerta natural de revisão e acompanhar os vetos na amostra semanal. Referência anterior 65c8473e, deploy 6b0f617940cbce23bfbb66f7 e Apps Script v170.

## Fase 0 da Bruna publicada em 1 de dezembro de 2026

Commit funcional 65c8473e, Netlify 6b0f617940cbce23bfbb66f7 e Apps Script v169 na implantação canônica. A LEADS confirmou 484 entradas e 39 avaliações disponíveis nas quatro semanas de 2 a 29 de novembro. A aba oculta foi relida integralmente e as 39 linhas de revisão têm validação de nota e motivo. A carga inicial usou a API do Sheets e o agregador publicado. A execução remota direta via clasp retornou NOT_FOUND. Para contenção, interromper o recálculo e preservar as avaliações. Referência anterior do site 212b0a9e, deploy 6b0f5793dc2b838166399634, e Apps Script v168.


## Abertura sem profissional identificado — publicada em 13/11/2026

A entrada foi persistida sem profissional e a avaliação semântica terminou, mas a abertura não foi enviada e seguiu para revisão humana. O recibo operacional confirma esse caminho; a decisão bruta original não está disponível. A reprodução sintética demonstra que uma saudação segura aprovada sem o código exato de esclarecimento ficava bloqueada.

`semantic-reply-policy.mjs` normaliza somente a primeira abertura genérica aprovada semanticamente, com alta confiança, sem histórico, profissional ou procedimento. Usa a pergunta neutra já aprovada, preserva o profissional desconhecido e não cria oportunidade por suposição. `ycloud-webhook.mjs` consome a decisão e registra metadados seguros da avaliação. Revisão humana, urgência, ignore, confiança baixa, posse humana, pendências, duplicidade e gate final continuam obrigatórios. O prompt explicita que saudação genérica sem profissional pede esclarecimento, não transferência por esse motivo isolado.

Publicado e verificado: pacote 2026-11-13.1, commit funcional 8132af4d6d52d932988c25d5936af4593b44a333, Netlify 6af71c6d3423efc08b1cfc0b, publicado em 2026-11-13T14:23:28.158Z (11h23 BRT). 2.379/2.379 testes locais; log real observado confirma 29/29 cenários, incluindo a primeira abertura sem rota, dois históricos completos e 3/3 áudios sintéticos. Site e saúde 200 e POST sem assinatura 401 no domínio e URL imutável; automação active, quinze funções e seis programações preservadas. Apps Script v168 permanece por recibo, sem republicação. Atendimento manual superveniente foi constatado no caso original: nenhuma segunda saudação, replay ou escrita de dados operacionais foi realizada. A continuidade após novo pedido segue o proprietário de retomada humana já existente; não se removeu controle humano nem se comprovou uma resposta automática natural. Monitorar primeiro caso elegível e 48h pela supervisão existente. Rollback por novo commit/build restrito ao comportamento 793a73e5c0031b61a2029fce6a9848ee53bb9a67, deploy 6af3a78c941d4b4d83a68b42, preservando dados e filas. Recibo e igualdade das mesmas projeções Drive: auditorias/bruna-abertura-sem-rota-2026-11-13/PUBLICACAO.json.

## Blefaroplastia — referência privada solicitada em 10/11/2026

Candidato BRUNA-FAIXA-BLEFAROPLASTIA-2026-11-10, somente Netlify. Daniel solicitou automatizar a referência de R$ 10 mil a R$ 18 mil; a resposta humana de referência da mesma data especifica blefaroplastia superior e inferior juntas. Explicar composição do valor global, orçamento individual após avaliação e oferecer uma única continuação informativa. Não aplicar a pálpebra isolada, revisão ou associação; não repetir referência já enviada, presumir indicação ou oferecer horário sem iniciativa. Site, Ads, preços dos demais procedimentos, Apps Script v168 e dados vivos permanecem.

Publicado e verificado: pacote 2026-11-10.3, commit funcional 793a73e5c0031b61a2029fce6a9848ee53bb9a67, Netlify 6af3a78c941d4b4d83a68b42, publicado em 2026-11-10T23:27:11.802Z. Conteúdo idêntico ao candidato e3753a13b4357f962e4d93caabc13f6708a50a8f aprovado por Daniel; árvore 58698b6e18efde4a45ccd9326dbfb06eb868bc78. 2377/2377 testes locais. Gate hospedado: 28/28 cenários, dois históricos completos e 3/3 áudios sintéticos, conforme log observado. Saúde 200 e POST sem assinatura 401 no domínio e URL imutável; quinze funções e seis programações preservadas. Apps Script v168 preservado por recibo, sem republicação ou nova inspeção do editor. Nenhuma mensagem real de teste, replay ou escrita de dados operacionais. Recibo: auditorias/bruna-faixa-blefaroplastia-2026-11-10/PUBLICACAO.json.

Acompanhar as primeiras conversas naturais e revisar em 17/11/2026: respostas completas/solicitações elegíveis, erros de escopo, aceites da avaliação e consultas confirmadas/realizadas na mesma coorte. Sem inferir ganho. Uma faixa indevida ou duplicada justifica contenção e novo commit/build restrito ao comportamento 9de9f447c8888edcd8fc057477e02adad2e50cc9, Netlify 6af38567abdf034950290235, preservando recibos e Apps Script.

## Coerência da lógica — publicada em 10/11/2026

Candidato BRUNA-COERENCIA-LOGICA-2026-11-10, baseline e69bf442. Daniel autorizou implementar os ajustes remanescentes e publicar. Pacote Netlify 2026-11-10.2: identidade virtual explícita e veto a falsa identidade humana; uma obrigação para fragmentos de preço semanticamente correlacionados; mídia sem leitura não gera recibo genérico; versões de telemetria vêm do manifesto embarcado. Não altera preços, campanhas, flags, aprovação humana ou cadências.

Apps Script v168: evento vinculado ausente exige reconciliação sem recriação; equivalência do sufixo iCalUID; notas da equipe persistem entre versões da mesma oportunidade sem copiar aprovações; arquivo vazio duplicado não impede reutilizar uma única revisão privada com hash válido; escritor de custos recusa cabeçalhos deslocados sem sobrescrever dados. Apps Script v168 publicado em 10/11/2026 às 18h37 BRT na implantação canônica, com a mesma URL, conta de execução e acesso. Antes da escrita, 28 fontes visíveis coincidiram com a base e69bf442; após salvar e recarregar, as quatro fontes alteradas coincidiram por SHA-256 com 9de9f447c8888edcd8fc057477e02adad2e50cc9. Saúde GET 200 e POST sem segredo recusado. 133/133 testes focados e 2371/2371 na validação integral original. Sem execução de rotinas, mensagens, mudanças de acionadores ou edições de dados.

Revisão das propostas anteriores: pausa/opt-out, perguntas administrativas simples, contexto de procedimento, confirmação humana, preservação de data realizada, validação de nome, cabeçalhos de agendamento e fechamento de promessa por identidade já têm implementação e testes. Não republicar v167 como pendente. Divergências individuais de agenda, confirmação de entrega, conciliação de compromissos humanos e correção de cabeçalhos de custos dependem de evidência operacional e não são resolvidas por inferência ou migração automática. A causa das falhas de alertas não foi demonstrada.

2371/2371 testes locais aprovados, arquitetura, contrato e artefato aprovados. Contato não paciente com classificação canônica atual também deixa de gerar fila clínica; mensagem posterior volta à revisão humana. Netlify publicado em 10/11 às 18h02 BRT: commit 9de9f447c8888edcd8fc057477e02adad2e50cc9, deploy 6af38567abdf034950290235 READY; quinze funções e seis programações preservadas. O sucesso do build comprova o gate obrigatório do commit; as contagens finais do log de modelo não foram recuperadas diretamente. Monitorar primeiro caso natural e 48h; nenhum replay ou mensagem real de teste. Rollback: Apps Script v167 na mesma implantação; se necessário, Netlify pelo comportamento do commit a2c25c3d9e4f5d49e267bbb259ec78d0ce475fed e deploy 6af368511bde0c08349f21d6, preservando dados e recibos. Monitorar o primeiro caso natural e 48h pelo fluxo existente.

## Pendências locais da Bruna — publicadas em 10/11/2026

Commit funcional aprovado a2c25c3d9e4f5d49e267bbb259ec78d0ce475fed; Apps Script v167 no mesmo deployment canônico e Netlify 6af368511bde0c08349f21d6, READY e publicado às 15h57 BRT (2026-11-10T18:57:37.341Z). As duas fontes Apps Script foram recarregadas e coincidiram com o commit. Cabeçalhos de _AGENDAMENTOS_PENDENTES realinhados em A:I; as 32 linhas de dados permaneceram idênticas. A data realizada registrada é preservada e respostas como “não”, “sim” e “ok” deixam de ser aceitas como nome na saudação.

Validação: 2357/2357 testes locais; arquitetura, contrato e artefato aprovados. Log hospedado observado diretamente: 27/27 cenários, dois históricos completos e 3/3 áudios sintéticos. Site e saúde 200 no domínio e URL imutável; POST sem assinatura 401. Apps Script saudável e segredo inválido recusado. Quinze funções e seis programações preservadas. Nenhuma mensagem real de teste ou replay; primeiro caso natural e impacto em conversão ainda não observados.

Rollback: novo commit/build restrito ao comportamento 83eb9805a7227245ffd66fed7f1ad85c7410e5c6 / Netlify 6ae09cbdac0c5fed4c97010c; Apps Script v166 no mesmo deployment. Preservar dados, cabeçalhos alinhados e recibos. Monitorar primeiro caso natural e 48 horas pela supervisão existente. Igualdade das mesmas projeções Drive e fechamento final no recibo auditorias/bruna-pendencias-locais-2026-11-10/PUBLICACAO.json.

Permanecem para reconciliação operacional a identificação dos vínculos ambíguos de Consultas/Calendar, cancelamentos já acolhidos, investigação dos alertas internos e recuperação de saídas ausentes pelo ID original. A causa do incidente natural de saudação continua indeterminada. O ajuste local cobre a reprodução com entrada não nominal.

## Pausa de decisão — correção autorizada em 26/10/2026

Daniel autorizou corrigir e publicar a insistência após recusa de agendamento ou pedido de mais tempo. Candidato BRUNA-PAUSA-DECISAO-2026-10-26: controlador único de pausa, preservação diante de respostas vagas, guarda final contra candidato semântico e veto no endpoint existente de retomadas comerciais. Novas dúvidas concretas permanecem elegíveis; identidade, opt-out, atendimento humano, cuidados e confirmação de agenda permanecem nos contratos atuais. Nenhum envio de teste ou replay.

Estado: 2352/2352 testes locais aprovados em America/Sao_Paulo; arquitetura, escopo e artefato de 193 arquivos/54 páginas aprovados. Netlify observado em produção em 10/11: deploy 6ae09cbdac0c5fed4c97010c READY, commit 83eb9805 (mesma árvore de b023e75f), publicado em 27/10 às 09h49 BRT. A reconciliação da projeção Drive deste histórico integra o fechamento do pacote local de 10/11. Baseline operacional 7e5d33cae9e03b68d2c1a158611039d680fe4ae4; Netlify funcional f8753f985a5b3eca15c521e311e1eee56c9046d8 / deploy 6ad253ae7b4cafb02a15a633 observado READY. Apps Script v166 por recibo canônico, sem acesso ao editor nem alteração neste pacote. Testes cobrem pausa, fragmentação, resposta vaga, nova iniciativa, retomada humana e bloqueio final com zero efeitos externos. Evidência individual permanece privada. Monitorar o primeiro caso natural e 48 horas pela supervisão existente; conversão N/D. Rollback por novo commit/build restrito, preservando dados, recibos e trabalho paralelo.


## Lembrete único 24 horas antes — publicado e ativado em 16/10/2026

Solicitação autorizada: ativar lembrete para todos os agendamentos elegíveis, inclusive confirmados. O alvo passa a ser o horário da consulta menos 24 horas, conservando minutos; execução no ciclo existente de 15 minutos, somente entre 09h e 19h. Consulta criada tardiamente ou alvo fora da janela pode ser processado no próximo ciclo permitido antes da consulta. Recusas, bloqueio ao robô, cancelamentos, profissional, vínculo vivo de Calendar e recibos anteriores continuam obrigatórios. Sem segundo lembrete, replay, mudança de preço, campanha ou conversão. A chave geral estava true, mas a chave do contrato seguro estava ausente: a rotina retornava sem enviar. Publicação v166 do commit 71d14078580165ac6f3fb3e0917b0c0897f8ce2a verificada por igualdade integral LF do arquivo persistido. Ativação canônica concluída às 16h08 de 16/10; ambas as chaves true, um acionador de lembretes e onze no total. Saúde HTTP 200; 2320/2320 testes, arquitetura, escopo e artefato aprovados.

Um agendamento autorizado foi confirmado e reconciliado em Consultas, CRM e Calendar, sem reenviar a confirmação já feita pela equipe. Evidência com identidade permanece privada. A sincronização inicial encontrou validação incompatível na origem; a linha parcial foi concluída e o único evento vivo conferido. Revisar a validação de origem e de resultado de agendamento em pacote separado.

Código publicado e ativação verificada; recibo e igualdade da projeção Drive em auditorias/lembretes-24h-2026-10-16/PUBLICACAO.json. Nenhuma linha de Consultas foi alterada pela ativação e nenhum lembrete real de teste foi enviado. Dos quatro agendamentos futuros observados, um satisfaz as guardas locais; dois aguardam vínculo Calendar (um também sem nome) e um pertence a profissional não habilitado neste proprietário. Aníbal: equipe deve conferir os registros de 03/11 às 14h e 09/11 às 10h, e definir o envio humano do atendimento do outro profissional em 23/10 às 14h antes de D-1; evidência e linhas localizáveis somente no recibo privado. Não habilitar esses casos por suposição. Preservado o release paralelo 9a81dee0, Netlify 6ad253ae7b4cafb02a15a633. Monitorar primeiro ciclo natural, 48h e consulta seguinte pela supervisão existente. Rollback: desativar somente o lembrete e reverter apenas este delta em novo commit; conservar dados, recibos e demais acionadores.

## Silêncio comercial e logística direta — publicado em 16/10/2026

Ofertas de marketing, vendas e fornecedores conhecidos permanecem ignoradas, inclusive após conteúdo indisponível; uma nova procura pessoal explícita é reavaliada. Estacionamento pago no local e proximidade da estação Pinheiros do metrô foram confirmados por Daniel em 16/10/2026. Perguntas administrativas independentes com fatos aprovados recebem resposta direta, sem confirmação intermediária de recebimento ou promessa de retorno. Não inventar tarifa, gratuidade, reserva, distância, horário ou acessibilidade. Posse humana, espera vigente, urgência, veto semântico, preços e confirmação de agenda permanecem. Registro técnico de publicação abaixo e no recibo do pacote.

Commit funcional f8753f985a5b3eca15c521e311e1eee56c9046d8; Netlify de produção 6ad253ae7b4cafb02a15a633, READY e publicado em 2026-10-16T16:45:22.642Z (13h45 BRT). Validação local: 2318/2318 testes, arquitetura, escopo e artefato aprovados. O sucesso do build de produção no SHA exato confirma o gate obrigatório definido no commit: 27 cenários, dois históricos completos e três áudios sintéticos. Essa contagem é inferida do contrato executado; as linhas do log hospedado não foram recuperadas, e não houve repetição paga para obtê-las. Domínio e URL imutável responderam página/saúde 200 e rejeitaram POST sem assinatura com 401 em 2026-10-16T17:24:01.328949Z. Quinze funções e seis programações preservadas. Apps Script v165 permanece por recibo, sem republicação ou inspeção do editor nesta tarefa.

Rollback somente por novo commit/build restrito para o comportamento a11d020856622a24e114de8968e409a6230ccf71 / deploy6ad231358102a7e6a3f30726, preservando dados, filas, recibos e trabalho paralelo, sem replay. Nenhuma mensagem a paciente, escrita operacional ou nova automação foi executada neste pacote. O primeiro caso natural após a publicação e o impacto em conversão ainda são N/D. Monitorar o primeiro caso elegível, integridade em 48h e maturação em 23/10 pela supervisão existente. Igualdade das mesmas projeções Drive e fechamento documental ficam no recibo auditorias/bruna-admin-silencio-2026-10-16/PUBLICACAO.json.


## Continuidade das respostas — correção publicada em 16/10/2026

Commit funcional aprovado a11d020856622a24e114de8968e409a6230ccf71; Netlify de produção 6ad231358102a7e6a3f30726, READY e publicado em 2026-10-16T14:18:43.506Z (11h18 BRT). O log hospedado confirmou 25/25 cenários, dois históricos completos e 3/3 áudios em 2026-10-16T14:18:27.228Z. Validação local: 239/239 testes focados e 2307/2307 integrais. As 15 funções e seis programações permanecem; somente human-resume e human-resume-background mudaram de artefato. Domínio e URL imutável responderam saúde 200 e rejeitaram POST sem assinatura com 401. Apps Script v165 preservado, sem republicação. Rollback por novo commit/build restrito para comportamento 478a8d4a28ae097157a310cdb166b1f69f865055 / deploy6ad1ec48cbd7eeb7c47f6351, preservando dados, filas e recibos, sem replay.

Daniel autorizou corrigir, publicar e continuar as dúvidas conhecidas. O worker executava, mas uma pergunta de avaliação terminou em bloqueio monetário. A regressão reproduziu a ausência da prévia canônica de consulta na continuidade; human-resume agora consome o mesmo proprietário da resposta aprovada. O gate monetário, a preferência humana de dez minutos, a revisão de mídia, os limites de agenda e o veto semântico permanecem. A redação bruta rejeitada não foi recuperada.

Nesta continuidade foram enviadas quatro mensagens a três contatos pelo WhatsApp Business oficial, com quatro entregas observadas e ao menos três leituras; as quatro saídas também apareceram no registro canônico. São respostas administrativas e um acolhimento de pausa, separados das 76 retomadas anteriores. A equipe assumiu a negociação de horário e houve escolha de uma opção; confirmação operacional ainda exige a equipe. Pausa por orçamento e decisão de retornar depois devem ser respeitadas, sem insistência. Nenhuma fase, conversão Ads ou agendamento foi alterado por esta execução. Identidades e comprovantes permanecem privados.

A continuidade única do lote permanece PAUSED; a supervisão periódica existente continua inalterada. A publicação e as respostas manuais não comprovam um novo ciclo natural automático após a correção. Monitorar esse primeiro ciclo, 48 horas e 22/10 pela rotina existente. Intervenções humanas são comunicadas por Aníbal nesta conversa. Igualdade das mesmas projeções Drive e fechamento documental seguem auditorias/bruna-continuidade-retomadas-2026-10-16/PUBLICACAO.json.

## Rodada concluída — retomadas manuais de 16/10/2026

Daniel autorizou a execução individual das **78 mensagens preparadas** — 27 prioridades altas, 28 intermediárias e 23 opcionais — pelo WhatsApp oficial da Clínica LIV. Os 78 contatos foram conferidos em LEADS/CRM e 77 históricos ficaram disponíveis para revisão na interface. Entre **09h39 e 10h44 BRT**, foram tentadas e submetidas **76 mensagens**, todas com envio observado: **75 da Dra. Amanda e uma resposta administrativa do Dr. Daniel**. Na consolidação com a releitura posterior às **10h47min53s**, havia **56 entregas observadas, incluindo ao menos três leituras confirmadas**, e **20 apenas com envio observado**. As leituras já estão incluídas nas entregas: duas confirmações posteriores promoveram itens entregues a lidos sem aumentar o total de entregas. Essas contagens não comprovam conversão. Não houve falha de envio registrada.

**Dois contatos foram adiados, sem tentativa de envio:** em um caso, o conteúdo de uma saída anterior não pôde ser recuperado com segurança no export ou na interface; no outro, a identidade foi conferida, mas o histórico atual não apareceu na interface. Ambos exigem revisão manual e não ficam pendentes de disparo automático. Houve uma abordagem por destinatário enviado, sem repetição do contato já realizado em 15/10 às 18h49. Esse envio anterior está fora da nova contagem. O contato original do incidente abaixo também está fora do denominador de 78 e não foi abordado nesta rodada. Os textos, identidades e comprovantes individuais permanecem privados.

A continuidade única `executar-retomadas-revisadas-da-cl-nica-liv` foi encerrada operacionalmente com estado **PAUSED**, confirmado pela ferramenta e pela releitura do arquivo às **10h46 BRT**. Não foram criadas novas rotinas; a supervisão periódica existente permanece separada. Há **zero itens pendentes de envio automático** neste lote. Nenhuma mudança de classificação, Ads, agenda ou runtime integra este fechamento documental.

O postflight confirmou **76 de 76 saídas com texto exato no registro canônico e 76 de 76 no registro humano**. Foram verificados **15 de 76 arquivos brutos no Drive**, com hash da revisão, identidade, evento e texto correspondentes; **61 ainda não foram observados naquele corte**, encerrado às 10h49min27s. Essa cobertura parcial do arquivamento assíncrono não comprova perda nem equivale a cobertura integral. Acompanhar pelo fluxo existente, sem reenviar mensagens. Registro e arquivo não substituem prova de entrega.

**Pendência de acompanhamento:** uma entrada observada na interface, em conversa fora do lote, não apareceu nas fontes canônicas consultadas. Conferir o espelhamento e a necessidade de atendimento sem fabricar evento, repetir webhook ou disparar nova mensagem automaticamente.

O acompanhamento confirmou **duas demandas administrativas ainda sem resposta posterior da clínica** — consulta/convênio e custo da avaliação —, **duas incompatibilidades de localização** e **um agradecimento**. A equipe foi alertada; não houve nova mensagem enviada nesse postflight. Responder às dúvidas concretas e respeitar a localização informada têm precedência sobre qualquer nova retomada.

Responsável: Daniel/equipe, nesta conversa. Igualdade desta mesma projeção Drive com o commit documental e estado final do fechamento seguem o [recibo próprio de 16/10](../auditorias/retomadas-manuais-2026-10-16/PUBLICACAO.json), com comparação de bytes e SHA256. O recibo técnico do incidente abaixo não substitui as provas deste lote.

## Entrada registrada, resposta desviada para revisão — 16/10/2026, correção publicada

Commit funcional aprovado 478a8d4a28ae097157a310cdb166b1f69f865055; Netlify de produção 6ad1ec48cbd7eeb7c47f6351, READY e publicado em 2026-10-16T09:24:24.822Z (06h24 BRT). O log real confirmou25/25 cenários, dois históricos completos e3/3 áudios em 2026-10-16T09:24:08.686Z; primeiro pedido de faixa sem nome/histórico respondeu com uma chamada e gate aprovado. 2303/2303 testes locais. Quinze funções e seis programações preservadas. Domínio e URL imutável tiveram página/saúde200 e rejeição de POST sem assinatura401 em 2026-10-16T09:24:50.627Z. Apps Script v165 preservado, sem republicação. Rollback restrito por novo commit/build para4a21792bc311c8220eb9908204e6fa80d6098847 /6ad15ebcc63792b19f648797, mantendo dados, filas e recibos; sem replay. Igualdade das mesmas projeções Drive e fechamento final são registrados em auditorias/bruna-prefill-preco-2026-10-16/PUBLICACAO.json. Publicação técnica não comprova resposta entregue ao contato original nem nova conversa natural.

**Falha reproduzida no adaptador:** no primeiro contato sem nome pessoal utilizável, o guard de apresentação acrescentava “Como posso te chamar?” mesmo com maxQuestions=0. Essa pergunta criada pelo próprio código provocava revisão de estilo e podia impedir a resposta aprovada. O guard passa a respeitar o contrato ao acrescentar perguntas, mantendo saudação e apresentação. A regressão usa a prévia integral, sem ajustar o mock para esconder a falha. O motivo bruto do evento natural não foi recuperado; essa reprodução prova o defeito, sem atribuir ao modelo bruto uma decisão não observada.

Daniel pediu investigar, corrigir e publicar. Readback autenticado confirmou mensagem, LEADS e CRM vinculados, atribuição Google preservada e Novo correto para prefill isolado. Não houve tentativa de resposta à pessoa: o adaptador semântico devolveu revisão após seus guards e o wrapper registrou 'deterministic_context_mismatch'. Alerta por e-mail entregue; alerta interno WhatsApp posteriormente falhou. A falha deste alerta não comprova falha de transporte à paciente. Evidência identificável permanece privada.

Correção isolada: transmitir o tipo de entrada resolvido pelo proprietário e remover a instrução contraditória que obrigava abertura genérica pelo marcador do site, mesmo diante de pedido explícito autorizado de faixa. Preservar veto semântico, procedimento/faixa/ressalvas, envio único e classificação. Sem alteração de Google Ads, LEADS, Apps Script v165, campanha ou retomadas. O gate do modelo real passa a testar esse primeiro turno sem histórico e exemplos genéricos de controle. Baseline80cea30f / runtime4a21792 / Netlify6ad15ebcc63792b19f648797.

**Estado registrado no fechamento técnico de 16/10 às 06h27 BRT:** o contato original aguardava resposta humana e as 78 retomadas permaneciam pausadas; a publicação do incidente não ativou aquele lote. A execução posteriormente autorizada e a resposta individual, se realizada, seguem a seção própria acima. Não reprocessar o webhook concluído nem apagar recibos para forçar envio. Responsável Daniel/equipe; revisão de integridade após publicação, em 48 horas e 22/10. Não inferir ganho de conversão. Publicação técnica e igualdade das projeções daquele fechamento estão registradas em `auditorias/bruna-prefill-preco-2026-10-16/PUBLICACAO.json`.


## Correções e publicação verificadas — conversas importadas em 15/10/2026

**Estado técnico:** Daniel autorizou o commit `4a21792bc311c8220eb9908204e6fa80d6098847`. Apps Script **v165 publicado e verificado**, na mesma implantação canônica, com quatro fontes recarregadas e iguais ao commit e saúde HTTP 200 em **2026-10-15T23:16:04.1644112Z** (20h16 BRT). Netlify de produção `6ad15ebcc63792b19f648797`, do mesmo commit, **READY em 2026-10-15T23:19:41.688Z** (20h19 BRT). O log confirmou 21/21 cenários hospedados, incluindo dois históricos completos, e 3/3 áudios; 15 funções e seis programações preservadas. Domínio e URL imutável tiveram saúde HTTP 200 e rejeição de POST sem assinatura HTTP 401 às **23:23:36.9828665Z**. A publicação técnica coordenada está verificada; o fechamento documental e a igualdade das mesmas projeções Drive seguem `auditorias/bruna-revisao-conversas-2026-10-15/PUBLICACAO.json`. Rollback: Apps Script v164 na mesma implantação e novo commit/build restrito para o comportamento de `2fae17f1e0c0903a7d282d93ac7467a786a1fb58` / Netlify `6ad140400f41025d3ef0a3f7`, preservando dados, filas, recibos e trabalho paralelo, sem replay.

Lote de 228 ZIPs, 224 conteúdos distintos, comparado às fontes operacionais vivas. Corrigidas 37 oportunidades: quinze novas qualificações sem origem Google, uma consulta comprovadamente realizada, uma reversão de convertido sem aceite e vinte correções somente administrativas. Releitura de 518 campos LEADS/CRM sem divergência. Dois vínculos no profissional errado arquivados preservando o profissional correto; oito compromissos antigos atendidos concluídos; um cancelamento reconciliado em Consultas/Calendar.

As 18 conversas Google mantêm fases adequadas; os 12 eventos ready correspondem exatamente às 12 transações da fonte. Conexão LEADS: 12 importados e zero erros em 15/10 às 05h05 BRT. De 27 casos de retomada revisados, uma mensagem contextual foi entregue às 18h49min38s BRT; duas candidatas carecem de plano individual acionável e 24 não comportavam envio automático naquele contexto. Respostas prometidas e atendimento humano têm precedência; entrega não comprova conversão.

**Segunda rodada de retomadas, 15/10 — seleção ampliada e execução pendente naquele fechamento.** O pedido explícito de contato levou à revisão dos 228 arquivos brutos/224 conteúdos únicos com export completo e fontes operacionais relidas às 19h43–19h45 BRT. A revisão independente removeu pausas explícitas, promessas clínicas sem resposta, mídia não interpretável, vínculos incompletos e rascunhos por preencher; histórico humano antigo e ausência de cartão não são vetos isolados. A seleção final contém **78 destinatários distintos com textos revisados**: 77 da Dra. Amanda e uma resposta administrativa de cardiologia/Dr. Daniel; 27 prioridades altas, 28 intermediárias e 23 opcionais. As 150 entradas restantes ficam fora da seleção, incluindo duplicatas. Todos exigem nova conferência antes do envio. **Zero novas mensagens enviadas ou agendadas no provedor nesta segunda rodada**; o envio anterior entregue às 18h49 não deve ser repetido. Detalhes, rascunhos e identidades ficam privados; [registro da rodada](../auditorias/bruna-revisao-conversas-2026-10-15/RELATORIO.md).

**Decisão registrada em 15/10 — aguardar pedido de Daniel:** a lista privada dos 78 destinatários únicos ficou pronta, com 27 prioridades altas, 28 intermediárias e 23 opcionais. A continuidade única `executar-retomadas-revisadas-da-cl-nica-liv`, antes marcada para 09h30, foi PAUSADA naquela data, com estado relido. Daniel indicou WhatsApp Web, sem YCloud ou recarga, e nova conferência antes de cada contato. A autorização posterior e o andamento de 16/10 estão na seção própria acima; os textos prontos não equivalem a contatos enviados ou agendados. A rotina periódica de supervisão permaneceu separada.

A Central observada projeta `crm:` no lugar de `conversation:` e não expõe o caso `waitingConversion` exigido pelo criador individual publicado. Esse bloqueio técnico de criação de planos continua pendente **independentemente de pagamento ou recarga**; nenhuma fonte, âncora ou linha técnica foi fabricada para contorná-lo. No preparador YCloud Bulk Campaigns, o trial restringiu o envio ao próprio usuário e exibiu recarga mínima de **US$ 10 para a carteira pré-paga, não mensalidade**. Essa observação é específica do Bulk: a API já entregou a retomada das 18h49 com o template `retomada_manual_bruna_v1`, e o recibo final registra **US$ 0,0625**. Para 78 entregas sob a mesma tarifa, a estimativa de transporte é **78 × US$ 0,0625 = US$ 4,875**, sem IA ou conversão cambial; não é orçamento confirmado para o lote. Recarga não é requisito universal comprovado para todas as rotas. Nenhum pagamento ou recarga foi realizado pelo agente.

Antes de qualquer contato, revalidar conversa/destinatário, preferência, duplicação, texto completo e janela; na rota por API, conferir também o template aplicável. No fechamento de 15/10, o único envio comprovado era o das 18h49; ele não deve ser repetido e não compõe o lote de 16/10. A publicação técnica não envia nem programa os 78 contatos; checkout principal preservado. O fechamento documental deve substituir a projeção existente do painel no Drive após commit, com readback; seu estado segue o recibo de publicação.

Delta técnico isolado sobre runtime 2fae17f1 e fechamento documental 723a43ba: qualificação por interesse pessoal sem exigir agenda, interpretação de aceite curto pela oferta imediata e inequívoca, bloqueio de profissional divergente, recuperação administrativa de oito eventos route_pending e invalidação auditada de um accepted indevido. Nove contatos continuam sem oportunidade: oito recuperáveis pelo proprietário administrativo publicado e um sem evento original, fora deste contrato. O marco indevido aguarda a nova operação; sua fase já foi corrigida. Nenhum click ID ou identidade de provedor fabricado. A propriedade de operador não foi configurada nesta tarefa; recuperação dos oito eventos e invalidação do marco seguem bloqueadas até operador permitido, releitura viva e preflight de cada lote. Publicação não executa essas correções.

Supervisão já atualizada separadamente: plugin privado 1.0.2 salvo e relido; rotina cloud existente “Revisar Bruna e agenda” ativa às 09h/17h em dias úteis, com prompt que carrega a versão atual. Próxima execução exibida: 16/10 às 09h. Critérios contextuais, correção inequívoca pelo proprietário publicado, reconciliação Ads e cobertura do arquivo passam a integrar a rodada. Sem rotina duplicada, IA paga de revisão ou envio de paciente. Checkpoint existente ainda parcial; não avançado pelo fechamento documental. Conferir resultado natural da próxima rodada, sem run_now de teste.

Arquivo automático comprovado: 125/125 JSONL íntegros; 50/50 mensagens pós-ativação do ledger representadas; um áudio natural com transcrição e fila drenada (`caught_up`) em 15/10 às 19h20min28s BRT. Tentativas busy_retry foram recuperadas. Texto/transcrições somente, sem binários nem garantia de mensagens que nunca chegaram à integração. Nas próximas rodadas conferir atraso/cobertura e manter lacunas históricas separadas; nenhum ajuste de armazenamento foi necessário.

2298/2298 testes locais, 250 focados/consumidores do novo delta, 172 do contrato Ads e 30 cenários adversariais independentes aprovados, além das revisões administrativas anteriores. A auditoria de publicação repetiu 118 testes Apps Script, todos aprovados. Build/site, escopo de 23 arquivos e arquitetura aprovados. Publicação concluída na ordem Apps Script canônico primeiro e Netlify depois, com os gates hospedados confirmados no log do build. Responsável Daniel/equipe; conferir primeira classificação natural e integridade em 48 horas após publicação, conversão em D+7 sem atribuir causalidade com amostra pequena. [Relatório e limites](../auditorias/bruna-revisao-conversas-2026-10-15/RELATORIO.md). Este painel é a fonte da projeção no mesmo arquivo Drive; a igualdade exige commit e releitura autenticada, com resultado no recibo de publicação. Não há evidência de conversa natural posterior ou ganho de conversão por este release.

## Publicado — referência global, 15/10/2026

Daniel aprovou explicitamente `2fae17f1e0c0903a7d282d93ac7467a786a1fb58`; o pacote `2026-10-15.4` foi publicado pelo Git/Netlify em `6ad140400f41025d3ef0a3f7`, ready em 2026-10-15T21:09:42.941Z (18h09 BRT). Baseline/rollback por novo commit/build restrito: `6c9cb7ee0129260dd0f9394b1d74c0bd49a05228`, deploy `6ad120701654730b8c969605` (`.2`), preservando dados, filas, flags e Apps Script, sem replay. Código e números correspondem ao commit aprovado; nenhuma alteração funcional integra este fechamento documental. Validação, evidência e limites em `auditorias/bruna-referencia-global-2026-10-15/PUBLICACAO.json`.

O estado operacional anterior `458c99d78747f79dbc8f028d799f7c310f19fe1b` foi preservado e relido na branch `codex/bruna-preservada-458c99d-20261015` antes de promover o SHA exato autorizado, com lease. Os recibos de `.2/.3` foram preservados; o código `.3` ficou fora do runtime. Daniel avisou sobre alterações paralelas no desktop: este fechamento usa branch isolada, releitura do HEAD e integração somente por avanço compatível, sem substituir trabalho novo. O desktop não foi inspecionado.

Passaram 2260/2260 testes locais, 19/19 do harness simulado, escopo, arquitetura e build/check. O sucesso do build de produção confirma o gate obrigatório desta versão; os totais de 21 cenários, dois históricos e três áudios são deduzidos do contrato executado, sem leitura direta das linhas do log. Nenhuma chamada adicional foi feita para recuperar essa evidência. Saúde 200 e assinatura 401 verificadas no domínio e URL imutável em 21:26:20Z; 15 funções/seis programações preservadas. Nenhuma mensagem real ou escrita em LEADS/Calendar/Apps Script. Igualdade das mesmas projeções Drive e fechamento final seguem o recibo, sem presumir sincronização antecipada.

Próximas revisões: integridade em 16/10 (24h) e clareza/continuidade em 22/10 (D+7), por n/N e coortes/procedimentos/maturação compatíveis. Resultado de conversas naturais, ganho causal de conversão e economia financeira atuais: N/D. Nenhuma nova automação.

## Publicação bloqueada preservada — medição por categoria, 15/10/2026

O candidato `.3` continua bloqueado: commit `a599aea842545c666b3b2cee780dfc22d7c52f55`, deploy `6ad12b0ac06af392d0dda00a`, timeout em `approved_price_with_photo_request` (20.011 ms para limite de 20.000 ms). Passaram 12/13 cenários executados; oito não foram executados, os dois históricos não foram alcançados; áudio 3/3. Causa da lentidão N/D. Sem retry pago, bypass, remoção de cenário ou aumento de prazo. O sucesso do novo pacote de preço não comprova a resolução do incidente anterior. Evidência integral preservada em `auditorias/bruna-consumo-categorias-2026-10-15/TENTATIVA-PUBLICACAO.json`; investigar recibos/simulações antes de outra tentativa autorizada.

## Estado anterior reconciliado — Bruna coerente e integração pela conta, 15/10/2026

Fonte de detalhe: [relatório técnico](../auditorias/bruna-coerencia-conta-2026-10-15/RELATORIO.md). Este painel continua sendo o único planejamento executivo. `.2` foi publicada em 15/10 às 18:54:29.938Z, conforme o baseline acima, e foi sucedida pela `.4`. Este fechamento atualiza os registros e suas mesmas projeções no Drive; não altera plugin, rotina ou dado operacional.

| Ordem | Entrega | Estado / gate | Momento de avaliação |
| --- | --- | --- | --- |
| 1 | Dois falsos bloqueios de continuidade corrigidos no pacote 2026-10-15.2 | Publicado e verificado no baseline acima; 2254/2254 locais, 21/21 hospedados e 3/3 áudios do recibo anterior. Apps Script não muda. | Revisar 16/10 e 22/10; resultado de conversas naturais ainda N/D. |
| 2 | Usar plugin 1.0.2 para revisão contextual, correções inequívocas autorizadas e supervisão do arquivo pela conta | Salvo e relido em 15/10; rotina cloud 9h/17h em dias úteis confirmada ativa, usando a versão atual. Não equivale a ponte do bot. Checkpoint histórico ainda parcial. | Conferir próxima execução natural em 16/10 às 09h; preservar a rotina existente e não avançar cobertura incompleta. |
| 3 | Medição por categoria e piloto assíncrono pela conta | `.3` autorizado e bloqueado pelo gate, sem publicação; separado deste candidato de preço. Piloto permanece proposto/default-off e depende de contrato próprio. | Investigar evidência/simulações antes de nova tentativa paga; janela só após publicação verificada. |
| 4 | Ativar substituição limitada, sem processamento duplo | Exige zero efeito com resultado obsoleto/duplicado, trilha e comparação de qualidade/custo. Sem fallback pago silencioso; falta de quota vira pendência visível. | Pelo menos 7 dias de piloto e amostra suficiente por tipo; estender se insuficiente. |
| 5 | Considerar atendimento imediato pela conta | Observar, não executar agora. Só após provar latência, disponibilidade, quota, privacidade e entrega ponta a ponta. | Depois do piloto, sem data artificial. |
| 6 | Reavaliar vetos lexicais de CTA por contrato de atos conversacionais | Adiado. Protótipo de “se quiser” revertido antes do commit por escapes de convite e falso bloqueio de negação. Não ampliar lista de regex como solução geral. | Desenho e testes próprios antes de nova autorização de publicação. |

Não afirmar economia financeira atual: custo por tarefa e volume faturado são N/D nesta revisão. Preservar modelo, esforço, história completa, proteção clínica, preço, agenda, takeover e idempotência. A igualdade da projeção deste painel no mesmo arquivo do Drive é controlada pelo hash, commit de origem e releitura autenticada no recibo `auditorias/bruna-referencia-global-2026-10-15/PUBLICACAO.json`; nenhum planejamento concorrente é criado.

<!-- BRUNA-AUTONOMIA-CONTEXTUAL-2026-10-15 -->
## Publicado e verificado — autonomia contextual, 15/10/2026

Commit autorizado 74c53a17555e95cb81915c33eea8a6053a23a8b4; deploy 6ad0f6c1fd759be7d5f15b0f; publicado em 2026-10-15T15:55:58.973Z e verificado em 2026-10-15T15:56:44Z.

A redação contextual deixa de depender de uma lista de reply codes: um preview semanticamente confirmado pode usar o rascunho quando a escolha é contextual, o candidato operacional não exige approved_exact e preservesProtectedFacts passa. Escolha semântica ou operacional approved_exact conserva a cópia. O comparador protege números, URLs e afirmações explícitas, com equivalência BRL conservadora; não é um verificador semântico geral. O prompt exige o trecho financeiro aprovado e o seletor conserva a ressalva aplicável.

Entrada e retomada usam a mesma seleção. O contrato semântico precede a revisão de estilo; clarificação e continuação admitem no máximo uma pergunta específica útil. Continuação informativa exige resposta direta autorizada, posse da Bruna, risco verde ou amarelo e ausência de pendência ou posse humana. Links, CTA comercial e agenda seguem bloqueados. Convite explícito para agendar prevalece sobre oferta informativa na classificação de CTA, inclusive em texto misto; explicações descritivas continuam permitidas.

Passaram 2251/2251 testes integrais e as suítes focadas ownerAndConsumers: 200/200; styleAndSafety: 211/211; hostedGateHarness: 19/19, com sobreposição; 74 arquivos de contratos estão cobertos. O build autorizado passou em 21/21 cenários hospedados, incluindo dois históricos completos, e 3/3 áudios. Saúde, proteção de assinatura, 15 funções e seis programações foram conferidas. O caso de papada para terceira pessoa usa o construtor semântico real e reforça um cenário existente, sem chamada adicional. Nenhuma mensagem real foi enviada como teste.

Pacote, prompt e identificador do snapshot avançam juntos para 2026-10-15.1; o snapshot representa o mesmo conhecimento aprovado, sem preço ou fato novo. Modelo, esforço, história completa, limites de geração, áudio e Apps Script v164 permanecem. Identidade, destinatário, procedimento, urgência, cuidado ativo, takeover, pendências, revisão da conversa e idempotência continuam protegidos. Não há prova de conversa natural posterior, ganho de conversão ou economia financeira. Os três componentes Ads e seus recibos são preservados.

Reversão por novo commit/build restrito ao delta para o comportamento de b7bad3c4e93f313993f8c9cb6b08b1a6ba7506f1 / 6ad0ca6cd91f0138092c5d88, preservando dados, filas, flags, Apps Script e trabalho paralelo; sem replay. Monitorar primeira conversa e retomada natural elegíveis e 48 horas, sem automação nova. A igualdade das mesmas projeções no Drive e o estado final constam em auditorias/bruna-autonomia-contextual-2026-10-15/PUBLICACAO.json; publicação técnica não substitui o fechamento documental.

<!-- BRUNA-PROCEDIMENTO-CONTEXTUAL-2026-10-15 -->
## Publicado e verificado — procedimento contextual, 15/10/2026

Commit autorizado b7bad3c4e93f313993f8c9cb6b08b1a6ba7506f1; deploy 6ad0ca6cd91f0138092c5d88; publicado em 2026-10-15T12:46:37.032Z e verificado em 2026-10-15T12:47:27Z.

O pedido explícito atual prevalece sobre o último procedimento explicitado pela pessoa, e ambos prevalecem sobre a origem do site ou anúncio. A origem permanece para atribuição. Ambiguidade ou recusa bloqueia a faixa antiga. Entrada e retomada compartilham a resolução, preservando perguntas de procedimento e recuperação e o contexto de quem pesquisa para outra pessoa.

Passaram 2232/2232 testes integrais, 187/187 focados, 88/88 de retomada e 19/19 do harness simulado, com sobreposição; 59 arquivos de contratos estão cobertos. O build autorizado passou em 21/21 cenários hospedados, incluindo dois históricos completos, e 3/3 áudios. Saúde, proteção de assinatura, 15 funções e seis programações foram conferidas. O cenário contextual reforça um caso existente, sem aumentar chamadas. Nenhuma mensagem real foi enviada como teste.

Pacote 2026-10-14.5, prompt, conhecimento, preços, fatos e fontes permanecem; Apps Script v164 não mudou. Não há prova de conversa natural posterior, ganho de conversão ou economia financeira. Os três componentes Ads e seus recibos são preservados.

Reversão por novo commit/build restrito ao delta para o comportamento de 3b66195b8b13a896ccdd63740e3f67398f7d7d4c / 6ad0c377e0be1096575458ca, preservando dados, filas, flags, Apps Script e trabalho paralelo; sem replay. Monitorar primeira conversa e retomada natural elegíveis e 48 horas, sem automação nova. A igualdade das mesmas projeções no Drive e o estado final constam em auditorias/bruna-procedimento-contextual-2026-10-15/PUBLICACAO.json; publicação técnica não substitui o fechamento documental.

## Publicado e verificado em produção — API essencial, 15/10/2026

Commit autorizado 3b66195b8b13a896ccdd63740e3f67398f7d7d4c; deploy 6ad0c377e0be1096575458ca; publicado em 2026-10-15T12:17:05.865Z e verificado em 2026-10-15T12:18:04.837Z. O gate hospedado registra o timeout observado sem repetir uma requisição paga apenas para diagnóstico. A retomada confere remetente, chave de transporte e template aplicável antes da revisão semântica; configuração ausente continua bloqueando, e configuração válida mantém o veto e os caminhos determinísticos estritos.

Passaram 21/21 cenários hospedados, incluindo dois históricos completos, e 3/3 áudios sintéticos. Saúde, proteção de assinatura, 15 funções e seis programações foram conferidas. Modelo, histórico, áudio, política, mensagens e cadência permanecem preservados; Apps Script v164 não mudou. O plugin privado de revisão foi atualizado separadamente para usar a conta em análises, propostas e cálculos, sem fallback pago; isso não substitui o backend do WhatsApp. Não há economia financeira comprovada nem conversa natural pós-publicação verificada por estes testes.

Reversão: novo commit/build restrito a estes deltas para o comportamento de 7242d54df4e4487aeb59e1f7ec37c0f0c4dc6788 / 6ad0b88d46ff84caa6a749e7, preservando dados, filas, flags, recibos e Apps Script; sem replay. Monitorar primeira retomada natural elegível e 48 horas. O estado da reconciliação documental das mesmas projeções existentes no Drive e seus hashes/readbacks consta exclusivamente em `auditorias/bruna-api-essencial-2026-10-15/PUBLICACAO.json`; publicação técnica não substitui esse fechamento. Evidência e limites em `auditorias/bruna-api-essencial-2026-10-15/RELATORIO.md`.

## Publicado e verificado — respostas e retomadas de 15/10

Pacote 2026-10-14.5 publicado e verificado: commit 7242d54df4e4487aeb59e1f7ec37c0f0c4dc6788; deploy 6ad0b88d46ff84caa6a749e7; publicação 2026-10-15T11:30:20.211Z; verificação 2026-10-15T11:30:58.679Z. Passaram 21/21 cenários hospedados de modelo, incluindo dois de histórico completo e os dois de papada, e 3/3 áudios sintéticos. Saúde pública HTTP 200 e rejeição sem assinatura HTTP 401 verificadas; 15 funções e seis programações preservadas. Apps Script v164 inalterado. Nenhuma mensagem real foi enviada como teste; conversa natural posterior e melhora de conversão ainda não foram comprovadas. Rollback: novo commit/build que reverta somente este pacote para o comportamento de cbda0cf80a817e5cbaf967d44abe8bd9f3c0c58d / 6acff7b9dc7d30f39ad66b31, preservando dados, filas, flags, recibos e Apps Script; sem replay.

Histórico preservado em TENTATIVA-PUBLICACAO.json: (1) commit 30b01f4 / deploy 6ad0a6f33904b3954a95aec5, bloqueio cuja causa exata não pôde ser confirmada sem o recibo final no log; a contradição do prompt foi corrigida independentemente. (2) commit 94f066e / deploy 6ad0abedf8ca5991c929014d, classificação consulta_online em procedure em vez de unknown; 15/16 cenários executados e 3/3 áudios passaram. (3) commit 3be4621 / deploy 6ad0b3b112e2fc6ad811f8e1, conector “a” na faixa de lifting onde política e cenário exigem “e”; 12/13 cenários executados e 3/3 áudios passaram, sem alcançar os históricos. A correção exige copiar o trecho financeiro literal e contextualizar ao redor; política monetária, asserções, parser, prazos e retries permanecem preservados. O preflight de 51e57c69 bloqueado antes do push e a integração dos registros Ads também permanecem intactos no histórico.

O pacote conserva procedimento e recuperação nas perguntas conjuntas e incorpora exclusivamente a referência de lipo de papada isolada autorizada pelo responsável. Solicitação explícita, procedimento inequívoco, envio único, ressalvas e revisão de associações permanecem obrigatórios.

**15/10, manhã — Daniel/equipe:** conferir primeiro esclarecimentos administrativos de consulta iminente, retorno prometido para a manhã e promessas anteriores sem resposta. Validar com Amanda preço ou material individual pendente e entregar informação concreta. Após isso, considerar somente continuidades individuais justificadas; excluir pausa, recusa, cuidado ativo e convites recentes. Registros e identidades permanecem na Central/CRM privados. Não transformar cartões manuais antigos em lote automático. Não existe autorização de envio por este registro.

**Fechamento documental:** O estado da reconciliação das projeções existentes do manual e do Plano no Drive está registrado em PUBLICACAO.json e REVISAO.json deste pacote. Os recibos distinguem hashes locais de releituras autenticadas; a igualdade documental exige comparação exata com o commit de origem e com os mesmos arquivos existentes, além dos gates finais de fechamento. Relatório e recibo: auditorias/bruna-respostas-retomadas-2026-10-14/RELATORIO.md e PUBLICACAO.json.

**Revisão:** 15/10 para obrigações; 48 horas após a publicação e 22/10 para completude, promessas, duplicidade e contato indevido. Manter abordagem somente com continuidade útil; corrigir qualquer mistura de preço/procedimento ou insistência. As orientações individuais foram registradas apenas em Observação da equipe na Central canônica, com identidade e histórico relidos antes da escrita e igualdade dos demais campos verificada depois. Pausas e recusa preservadas. Nenhuma campanha, flag, gatilho, fila, agenda ou mensagem foi alterada por esse planejamento.


Versão pública revisada em 14/10/2026 com autorização do responsável. O conteúdo integral anterior foi preservado como histórico fechado em área restrita. Esta edição remove contatos, gastos, identificadores de contas/campanhas e registros operacionais detalhados; não cancela decisões ou pendências anteriores. Não altera permissões de arquivos nem apaga o histórico Git já existente.

## Google Ads — configuração publicada e acompanhamento

### Recursos visuais — publicados e verificados no Google Ads, 15/10/2026

Removidas 14 associações de Imagem reprovadas por sobreposições, após confirmar cobertura aprovada em todas as seis campanhas afetadas. A tabela passou de 71 para 57 associações: a comparação do multiconjunto completo confirmou as 57 aprovadas preservadas, inclusive recursos repetidos em grupos diferentes. A operação atingiu apenas vínculos no nível campanha; não excluiu originais da biblioteca nem alterou anúncios, destinos, palavras, orçamento ou lances. Sete associações de logotipos reprovadas continuam pendentes do arquivo original aprovado. Não há mudança da identidade visual ou ganho comercial presumido.

**Execução Ads concluída:** commit aprovado `86670909b3e02a9541b7e7f8e2fb9188f20ed01a`, gate anterior à escrita em 15/10/2026 às 12:08:01 UTC e comparação pós-publicação às 12:08:56 UTC. Os 14 pares foram relidos como Removida e os 36 campos protegidos das seis campanhas permaneceram iguais às 12:10:10 UTC. Passaram 2.208 testes integrais e 254 de contratos, com sobreposição, arquitetura, escopo exato de oito arquivos e build/check. Bruna, site e Apps Script preservam seus recibos próprios. O estado da projeção deste mesmo Plano no Drive e da igualdade autenticada está em `auditorias/google-ads-recursos-visuais-2026-10-15/REVISAO.json`; a execução Ads não antecipa esse fechamento documental.

**Pendências mantidas:** obter original aprovado dos logotipos; classificar individualmente os 12 contatos com evidência da conversa; confirmar a cadeia natural cervical até a LEADS. A URL efetiva e a atribuição herdada do anúncio de lipo de papada foram confirmadas, encerrando essa suspeita específica, mas sem comprovar uma entrada natural ponta a ponta. Nenhuma fase, origem ou mensagem é fabricada para encerrar a auditoria. Daniel/equipe conferem integridade em 16/10 e política em 17/10. Rollback: reassociar somente os mesmos 14 pares e níveis documentados, depois de reler o estado; sem duplicar ou excluir recursos. Nenhuma automação nova.

### Complementos de comunicação — publicados no Google Ads, 15/10/2026

Publicados sob a autorização de fazer o restante das sugestões e publicar ao fim: 11 campos em três anúncios de lifting geral/preço e otoplastia adulta, descrição do link de preço lifting e destino adulto de proporção das orelhas. Foram atualizados três textos de destaques existentes de Conta, preservando todos os status e associações; CO04 fica excluído porque a associação OTO inclui infantil. Recursos de MARCA permanecem íntegros, sem inferir dupla exibição entre níveis. O preflight vivo confirmou os objetos, destinos e baseline; a projeção mais recente do Drive foi integrada sem sobrescrever o bloqueio e a correção Bruna. Preflight e testes locais concluídos na integração mais recente: 2.207 integrais, 1.533 de contratos com sobreposição, contrato de 44 arquivos, arquitetura e build. Os oito objetos foram salvos, reabertos e comparados: 16 alterações exatas de campos, com demais campos e associações preservados. Commit aprovado `66b881e46234d7d8b4a6936a8144dfd9edc90dd7` e gate anterior às escritas. RSAs Ativado/Qualificada, com força do anúncio Pendente; os dois sitelinks e três destaques estão Ativados, Pendente/Em análise. Isso não confirma aprovação final ou exibição. A deriva mais recente no Drive foi integrada de `7242d54d`, preservando integralmente a terceira tentativa Bruna bloqueada e sua correção financeira literal. A integração passou em 2.208 testes integrais e 1.534 de contratos, com sobreposição. A execução no Google Ads está concluída; o registro de sincronização e igualdade da mesma projeção Drive fica em `auditorias/google-ads-complementos-2026-10-15/REVISAO.json`. Plano e recibo: `auditorias/google-ads-complementos-2026-10-15/`.

Preservar o primeiro lote publicado, orçamento, lances, metas, segmentação, palavras/negativas e estados. Escala, CPA desejado, novas palavras e reativação de campanhas finalizadas aguardam evidência própria. Nenhum deploy de site, Apps Script ou Bruna integra a autorização Ads. A publicação Bruna foi concluída sob autorização própria e está registrada acima. Daniel/equipe conferem 16/17 e 22/29 de outubro, e 12 de novembro de 2026, por contatos válidos, qualificados e consultas, sem automação nova. Reverter só o campo responsável diante de erro ou regressão consistente. A projeção deste mesmo arquivo no Drive e seu readback seguem o recibo do componente; o estado do fechamento global está nos recibos do pacote Bruna.

A leitura anônima do funil confirmou a mesma coorte de 14/09 a 13/10: 17 contatos, cinco classificados/qualificados, três agendados e um realizado; 12 seguem sem classificação. O qualificado de MAMA sem identificador de clique não foi preparado, sem evidência de falha de upload. O Google confirmou a execução programada de 15/10 às 05:05 (GMT-03), com 12 linhas importadas e zero erros; isso não representa 12 conversões novas nem reconciliação por ID de transação. Classificação individual e continuidade cervical seguem abertas; P0 permanece parcial, sem mudança de mensuração ou importação manual. Recibo anônimo no componente complementar.

### Comunicação e destinos, 15/10/2026

**Publicado e conferido no Google Ads em 15/10/2026.** Três destinos de sitelinks corrigidos em quatro associações existentes, 13 campos de três anúncios e duas URLs de palavras existentes de preço de blefaroplastia. Todos os campos foram salvos, reabertos e comparados ao lote aprovado; QA independente aprovada. Commit autorizado `2f5adbecb3712e99786cbf91acfa32510103b975`, com gate do HEAD exato antes das escritas. Recibos: `auditorias/google-ads-comunicacao-2026-10-15/REVISAO.json`.

Orçamentos, lances e estados das campanhas preservados; nenhuma palavra nova/negativa, associação adicional ou reativação. Identificação médica, fixações, demais textos, URLs de RSA e atribuição preservados. Sem alteração de site, atendimento ou dados. Três anúncios relidos Ativado/Qualificada, com indicador de qualidade Pendente, distinto do status de política. Duas palavras ativadas: ficaram Pendente/Em análise após editar o destino e, na releitura das 10:31 UTC, voltaram a Qualificada (limitada), raramente mostrado por baixo Índice de qualidade já preexistente. Não há alegação de exibição ou ganho comercial.

Daniel/equipe: conferir integridade e política em **17/10/2026**; avaliar contatos válidos, qualificados e consultas em **29/10/2026** e **12/11/2026**, com maturação e cobertura comparáveis. Baixa amostra continua inconclusiva. Restaurar somente o campo responsável ao before vivo diante de erro, reprovação atribuível ao delta ou regressão consistente, preservando histórico. Nenhuma automação nova.

O fechamento documental do componente Ads exige substituir esta mesma projeção no Drive, baixar novamente e comprovar igualdade; o resultado efetivo fica no recibo, sem criar planejamento concorrente. A autorização Ads permanece restrita ao seu componente. O pacote Bruna foi publicado sob sua autorização própria registrada acima; o estado comprovado da projeção integrada e do fechamento global está nos recibos deste pacote. Publicações anteriores abaixo permanecem preservadas.

## Publicação verificada

### Site — continuidade e guia de preço, 14/10/2026

**Publicado e verificado em 14/10/2026; commit cbda0cf.** Pacote restrito ao site: convites e mensagens do WhatsApp coerentes, destinos de seção, navegação estrutural única e abertura breve do guia de preço de lifting. As mensagens não presumem leitura nem reserva; códigos, consentimento e distinção de intenção são preservados. Nenhuma alteração de campanhas, atendimento automático, preços, Apps Script ou dados.

Base: a2dc468942a74639bebb3f12489db79007ea4863, com produção funcional 4869b38a51d55b76176cf2b1cf8021c4f2ea46be / 6acfecf0d71ca630f8f9469a preservada. Novo deploy do site: 6acff7b9dc7d30f39ad66b31, publicado em 2026-10-14T21:47:42.198Z. Recibos técnicos: auditorias/site-continuidade-2026-10-14/. Os 61 arquivos públicos alterados foram verificados no domínio e na URL imutável: 55 por igualdade exata e seis com a mesma reescrita de URL da hospedagem comprovada no deploy anterior, sem mudar destino ou conteúdo. Passaram 2.175 testes integrais, quatro novos testes runtime, 19 cenários hospedados de modelo e três áudios sintéticos. Preservadas 15 funções e seis rotinas. Conferência mobile, links, mensagem inicial e navegação concluída; nenhuma mensagem enviada. A igualdade da projeção existente no Drive é registrada no recibo de publicação.

Daniel/equipe: integridade imediata e em 21/10/2026; avaliação comercial em 11/11/2026 por etapas reais, com maturação equivalente. Reparos e abertura compõem um pacote, sem prova causal individual. Reverter somente esse pacote via novo commit/build diante de destino errado, perda de atribuição, mensagem incompatível ou informação indevida. Nenhuma automação nova.

### Atendimento — publicação anterior preservada

**2026-10-14.4 — publicado e verificado em 14/10/2026 às 18:01:55, America/Sao_Paulo.** O pacote impede que contexto remoto se transforme em consulta presencial por omissão. A confirmação estruturada consulta o histórico antes da sincronização. Áudio pode bloquear uma reserva conflitante, mas não autoriza identidade, data, hora ou aceite. A mensagem remota informa o horário de São Paulo e que o acesso precisa ser confirmado pela equipe.

O código de atendimento permaneceu idêntico ao candidato já testado; a revisão adicional é documental. Passaram 2.170 testes integrais, 58 focados incluídos nesse total e a união de contratos de 1.572 testes, com sobreposição. Contrato, arquitetura, build e diff passaram. Os 19 cenários hospedados de modelo, incluindo histórico completo, e os três áudios sintéticos passaram e continuam obrigatórios no build de produção.

Commit funcional: 4869b38a51d55b76176cf2b1cf8021c4f2ea46be. Deploy funcional: 6acfecf0d71ca630f8f9469a. Produção, alias da branch e URL imutável responderam HTTP 200; webhook sem assinatura foi recusado com HTTP 401. Foram preservadas 15 funções e seis rotinas agendadas. Nenhuma mensagem a paciente foi enviada pelos testes. Apps Script v164 não foi alterado.

Nenhum envio a paciente, convite, mudança de preço, campanha, flag, schema ou Apps Script integra este pacote. Este registro contém somente escopo técnico e resultados de testes sintéticos.

## Baseline verificado

Os identificadores abaixo são referências de releases públicos de software, já presentes na versão pública anterior deste arquivo. Não são credenciais, IDs de contas privadas nem identificadores de pessoas. Foram conferidos por leitura HTTP sem autenticação do baseline Git público.

- Pacote publicado antes desta mudança: 2026-10-14.3.
- Commit funcional: bed7810a3dda4bbef39913edc48999b5a31aa06d.
- Deploy funcional: 6acf8f3d0c1fdf2d868cceb3.
- Apps Script: versão 164, sem alteração neste pacote.
- Baseline de reversão registrado pelo release anterior: bbf297da98946badd4460989064e4f2636f1211c / 6acf71e94079694bfc8221a4.
- Reversão desta mudança: novo commit equivalente ao baseline funcional acima, pela integração Git, preservando dados, filas, recibos e Apps Script; sem replay.

## Prioridades e próximas ações

| Tema | Estado | Próxima ação |
|---|---|---|
| Modalidade de consulta | Publicado e verificado | Observar primeira confirmação natural e revisar as 48 horas após a publicação |
| Integridade da agenda | Contrato preservado | Exigir identidade, consentimento e modalidade inequívocos antes de qualquer efeito |
| Outras pendências operacionais | Fora deste registro público | Consultar as fontes restritas antes de definir qualquer ação |
| Comunicação e destinos no Google Ads | Publicado e relido; análise e qualidade em estados distintos | Integridade/política em 17/10; etapas comerciais em 29/10 e 12/11; recibo de igualdade documental obrigatório |
| Conteúdos e imagens | Revisão conforme fonte | Preservar consentimento e revisão clínica, sem supor aprovação |
| Histórico anterior | Arquivo restrito fechado | Revalidar pendências nas fontes atuais antes de retomar a execução |

As decisões anteriores de aquisição, mídia, conteúdo, agenda e atribuição não são declaradas concluídas por esta limpeza documental. O norte estratégico e as plataformas ao vivo continuam sendo as fontes dos respectivos assuntos.

## Critérios de publicação

1. Escopo isolado, autorização explícita, worktree limpo e commit exato aprovado.
2. Testes do proprietário, consumidores e contratos; suíte integral, arquitetura, build e diff aprovados.
3. Alvo de produção revalidado; nenhuma mudança concorrente desconhecida.
4. Nenhuma informação pessoal, contato interno, credencial ou detalhe financeiro privado no payload público.
5. Gates hospedados preservados; falha impede publicação, sem ampliar prazo ou reduzir asserções para passar.
6. Verificação após publicar e recibos reais, incluindo equivalência das projeções documentais existentes.

Uma limitação que não é modificada pelo pacote continua explicitamente pendente. Identidade, consentimento, profissional, disponibilidade ou modalidade ambíguos impedem o efeito correspondente. Reserva não comprova comparecimento; saída registrada não comprova entrega; publicação não comprova melhora clínica ou de conversão.

## Monitoramento e reversão

Observar a primeira confirmação natural e revisar após 48 horas. Esperado: zero confirmação com modalidade conflitante, zero duplicidade e prioridade humana preservada. Encaminhamentos adicionais por ambiguidade são previstos. Interromper a aplicação do comportamento por correção via Git diante de regressão comprovada; não apagar dados, filas ou recibos.

## Manutenção

Este é o painel executivo ativo. Após execução, atualizar estado, evidência e próxima ação no mesmo arquivo; substituir a projeção existente no Drive e registrar a igualdade. O histórico restrito é uma cópia fechada de evidência, não um segundo planejamento editável. Não criar CRM, fila, calendário ou planejamento concorrente.

Contratos: docs/CONTRATO-DE-ALTERACAO-SEGURA.md e docs/ARQUITETURA-JORNADA-PACIENTE.md. Recibos deste pacote: auditorias/bruna-confirmacao-modalidade-2026-10-14/. Informações de pacientes e decisões individuais permanecem nas fontes privadas.
