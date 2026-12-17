# WhatsApp Clínica LIV — rotina operacional

## Site, Bruna e Central em produção · 17/12/2026

A Netlify publicou c3f9c85b no deploy 6b240e330532547e8b6c5f9f. A Central está na v195, conferida nos 37 arquivos, no serviço e na página de orçamento. Esta atualização substitui o estado local das revisões incluídas abaixo. O atendimento mantém as configurações de agenda e as confirmações humanas. Sem mudanças em anúncios.

O primeiro build parou no plugin e o segundo atingiu o limite de tempo na recusa de retomada. Com a regra de pausa direta e o teste adicional de recusa indireta, passaram 32 cenários, incluindo dois históricos completos, três áudios e dois testes de redação com dados fictícios. As 54 páginas e 31 recursos do site responderam corretamente. Em seis páginas o link da marca foi normalizado pela Netlify para a raiz. As três vistas do caso combinado estão fora do acesso estático e a função exige a declaração de idade. Não há envio a pacientes nos testes.

Conferir a primeira entrega natural e rever em 24h, 48h e 7 dias os pedidos de horário, os alertas sem resposta, a entrega da YCloud e as consultas confirmadas por origem. Não contar clique, pedido de horário ou retomada como consulta. Rever o alerta se houver falha de IA ao receber pedido de foto. Para reverter, usar 8c302dac no deploy 6b2071b1fbc43249d57da8af e, se necessário, restaurar a Central v194 na mesma implantação e no editor. Preservar as filas e os recibos, sem reenvio.

## Central LIV v194 · 17/12/2026

Publicada às 13h10 de Brasília a partir de 19eada45. O editor e a implantação conferem com os 37 arquivos. Serviço e página de orçamento responderam HTTP 200. A Central aceita as duas formas de registrar o pedido de horário. Mantidos o endereço, as permissões e as configurações de agenda. Conferir a conversa antes de agir sobre uma retomada ou um pedido em aberto. Para reverter, restaurar a v193 no editor e na mesma implantação, preservando os registros e sem repetir envios.

## Entrega e custo da YCloud · revisão de 17/12/2026

**Conta em uso.** Plano gratuito. Alerta por e-mail ativado abaixo de US$ 2. Recarga automática desligada. Recarga avulsa de US$ 10 confirmada em 17/12 às 9h09 de Brasília. A carteira indicava US$ 10,001. Não repetir o pagamento.

**Versão local da Bruna e da Central.** Os alertas de rotina usam o e-mail com confirmação de envio ou duplicidade já registrada. Se faltar recibo, a via de contingência é o WhatsApp da equipe, com os controles de frequência e de atendimento humano. Para urgências, manter as duas vias. Um recibo de envio de e-mail não comprova que a equipe leu. Conferir a Central.

O aceite da API ainda aguarda entrega. HTTP 403 exige conferir o motivo, o saldo e as permissões. Corpo vazio, ilegível ou incompatível exige revisão. Uma recusa do provedor, mesmo com HTTP 200, não confirma a saída. Se o registro do resultado falhar, repetir apenas a gravação. Uma tentativa ainda em curso permanece pendente. Passado o prazo, conferir a conversa antes de qualquer ação. Uma falha tardia de resposta da Bruna aciona o e-mail com a mesma chave de revisão. O estado efetivo da Central protege entregas e leituras anteriores. Não disparar a resposta novamente.

**Depois da recarga.** Conferir saldo, próxima mensagem legítima, aceite, entrega ou leitura, registro único na LEADS, alertas e custo. Não repetir as seis respostas recusadas que tiveram atendimento humano posterior. Verificar a fila de alta prioridade. Se persistir a falha, consultar o código na YCloud e correlacionar pelo horário, sem colar mensagens, números ou segredos em relatórios. Reavaliar em 24 e 48 horas.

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

## Orçamentos da Amanda · Google v192 · 14/12/2026

A emissão está ativa no Google para Daniel e Amanda. Na LEADS, use a primeira opção de **Central LIV**, **Orçamentos da Amanda e valores para a Bruna**. Se não encontrar o menu, atualize a página e aguarde o carregamento. Selecione a consulta realizada, confira a indicação da Dra. Amanda, o contato e os valores. As simulações baixadas continuam separadas do atendimento real.

1. Confira as duas páginas. Em **Preparar WhatsApp**, confirme os dados e clique em **Preparar link pessoal**. Abra a conversa e confira o destinatário antes de enviar a mensagem completa.
2. Volte à janela e confirme **Registrar envio e liberar link** somente depois de enviar. Se a data ficar pendente, use **Sincronizar data** em Registros, sem repetir o envio.
3. O paciente confirma os quatro últimos dígitos do WhatsApp e pode sugerir até três datas. Em **Registros → Atualizar**, confira as preferências, a agenda e as condições. Em **Conferir e liberar aceite**, confirme os termos e a data. Envie a mensagem de liberação com o mesmo link.
4. Confira o aceite financeiro em **Registros**. Sinal, reserva, consentimento cirúrgico e fechamento comercial são decisões separadas. Para pausas, recusas ou silêncio, revise as preferências antes de qualquer contato.

O registro privado guarda versões, valores e respostas. Em Consultas, a integração grava apenas a data do envio na linha validada. Em caso de dúvida sobre duplicidade, acesso ou valores, desative a emissão em Controle, preserve o histórico e confira a versão antes de prosseguir. A Bruna continua com revisão humana de valores na Central. A publicação do bot no Netlify segue em espera.

## Filas da Amanda e revisão de mensagens · v190 · 13/12/2026

Na Central LIV, use “Revisar filas e mensagens da Amanda”. O painel separa os compromissos, a revisão interna, a espera e o cuidado. Recuperação é um filtro adicional. Aprovar um rascunho nessa tela não envia nem agenda. Para envios diretos no WhatsApp, conferir o texto manualmente. Etapa 1 publicada no Apps Script. Conferidos os 30 arquivos, os 80 testes da cópia, o filtro de recuperação, três verificações de texto e os dois recibos no painel real. Etapa 2 da Bruna ainda local em 04a50fc1. A equipe Free Legacy registrou 286 de 300 minutos usados, abaixo da reserva de 15 minutos disponíveis. Não houve push, build ou alteração na Netlify nesta etapa. O PR 2 gera prévias até para commits de registro. Revalidar saldo e agrupar a próxima publicação. A equipe deve conferir o conteúdo antes de repetir o contato. Se a leitura atingir o limite de 100 arquivos, conferir também o histórico no WhatsApp.

## Recibos da Amanda na Central · v189 · 13/12/2026

A Central confere a cópia de preparo com o registro de aceitação pelo provedor e exclui avisos automáticos de madrugada da análise de respostas. Preparo e aceitação não comprovam entrega. Os 73 testes da versão recuperada passaram. Em 13/12, o menu em produção mostrou “Possível resposta com recibo” nos dois atendimentos de 27 e 28/11, sem leitura parcial, mensagens ou alterações de cadastro. A equipe deve conferir o conteúdo antes de repetir o contato. Se a leitura atingir o limite de 100 arquivos, conferir também o histórico no WhatsApp.

## Recibos da Amanda na Central · v188 · 13/12/2026

A conferência da resposta desconsidera a cópia da última mensagem recebida quando telefone, ID da mensagem, oportunidade e profissional coincidem e os horários diferem em até 1 ms. Os 69 testes automatizados passaram no código recuperado do Google. Nos dois testes em produção de 13/12, com atendimentos de 27 e 28/11, a leitura foi completa e o alerta de vínculo ou contexto persistiu. A causa segue em investigação. Nenhuma mensagem, reserva ou atualização cadastral foi realizada nos testes. A equipe deve conferir o conteúdo antes de repetir o contato. Se a leitura atingir o limite de 100 arquivos, conferir também o histórico no WhatsApp.

## Menu Central LIV e preferências de atendimento · 13/12/2026

Apps Script v187, no mesmo endereço. Conferidos os 30 arquivos, a saúde do serviço e 68 testes da versão recuperada. Na planilha LEADS, o menu Central LIV permite conferir uma linha de “Resposta agora” e comparar a agenda da Amanda com Consultas e CRM. Os dois comandos são de leitura e exigem decisão humana. O teste da agenda apresentou 25 sinais, incluindo 14 eventos sem consulta ativa vinculada, que podem incluir bloqueios ou outros profissionais.

O comando de resposta consulta até 100 arquivos modificados de uma hora antes até 36 horas depois da interação. Um teste ao vivo atingiu o limite e mostrou leitura parcial. Em dois testes com leitura completa o comando solicitou revisão de vínculo ou contexto em vez de exibir o possível recibo. A diferença de 1 ms entre as fontes reproduziu o comportamento em simulação. Uma correção local exige o mesmo ID de mensagem e o mesmo vínculo para tolerar esse arredondamento. Não publicada. Nunca interpretar ausência de correspondência como prova de silêncio. Conferir o WhatsApp e outros canais antes de repetir um contato.

Bruna 715e8cbf publicada na Netlify em 6b1eeed9e812111e942b88dd. A oferta prioriza até duas opções compatíveis da Amanda e usa 16h como início do fim do dia. Perguntas genéricas sobre preço após abertura de otoplastia recebem esclarecimento. Na resposta de preço da consulta de otoplastia ou blefaroplastia, contextualizar a região apenas quando ainda necessário. Sem alteração de valores, regras de reserva, anúncios ou páginas. Os testes não enviaram WhatsApp, não reservaram horários e não corrigiram cadastros.

Verificar o primeiro atendimento espontâneo elegível e acompanhar oferta compatível, marcações e comparecimento. A segunda rodada de anúncios segue separada. O teste técnico de atribuição ficou local, com 540 verificações simuladas. Não comprova o envio voluntário em aparelhos físicos.

## Continuidade após o preço do lifting facial · 13/12/2026

A Bruna acrescenta “Incluir o pescoço pode mudar o valor.” na primeira resposta a duas aberturas específicas sobre preço de lifting facial, sem histórico. As faixas de preço, a retomada anterior e as regras de agendamento foram preservadas. Netlify 6b1ee53b8e6db6605c8bde4d em produção, commit 398b37e1. O serviço respondeu ativo com assinatura e integração configuradas. Nove testes direcionados passaram em simulação. Sem envio real, reserva ou teste pago de IA.

O Apps Script v186 passou a reconhecer AG_CERVICOPLASTIA no grupo AG_LIFTING_CERVICAL. Os conflitos reais e as origens desconhecidas continuam separados. Na simulação, 6 das 6 oportunidades tiveram o grupo identificado, ante 4 na versão anterior. O total permaneceu igual. Conferidos os 30 arquivos, os 22 testes da cópia da v186 e a resposta do serviço ativo. Aguardar o próximo ciclo automático dos agregados. Nenhum envio ou recálculo manual.

## Relatório de conversão da Dra. Amanda · 13/12/2026

A versão 185 do Apps Script reconhece /mama/, /contorno-corporal/ e /procedimentos/ no relatório de conversão. A publicação de 13/12/2026 preservou o endereço da integração. Os 30 arquivos foram conferidos. A consulta de saúde retornou sucesso. Passaram os 201 testes de regressão selecionados e os 21 testes sobre a cópia da versão publicada, incluindo a simulação de três rotas reconhecidas e uma desconhecida. Nenhuma rotina de envio ou atualização da planilha foi acionada manualmente. Conferir a próxima atualização automática dos agregados e a origem dos contatos reais. Uma página sem contatos pode não aparecer no período.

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

A fila grava Enviando antes de liberar a trava. A consulta autenticada validate_followup_send relê os dados e devolve apenas a confirmação, a assinatura e o horário quando tudo confere. A assinatura vincula texto, histórico, identificação da mensagem recebida, oportunidade, versão e contexto do lead. A equipe e a entrada mais recente são verificadas de novo no Netlify. A confirmação perde validade após cinco segundos. A operação não revoga mensagens já despachadas.

A via automática exige uma única oportunidade aberta da Amanda, situação Novo, relacionamento new_lead, sob responsabilidade da Bruna e aguardando o paciente. Ela bloqueia telefone compartilhado com a aba do Dr. Daniel, divergência de versão, bloqueios de contato, intervenção humana, compromisso não resolvido, seleção de horário ou consulta vinculada. Os calendários de ambas as salas são lidos dos sete dias anteriores até 180 dias à frente. Fora disso prevalecem os vínculos das planilhas. Nome coincidente em evento sem vínculo ou reserva sem telefone alterada desde a entrada pode impedir a retomada mesmo que seja de outra pessoa. Conferir manualmente. Nunca associar automaticamente pelo nome.

Se o Netlify registrar followup_sources_not_confirmed ou a fila indicar Falha — revisar, conferir as fontes e o recibo. Se a trava não voltar, a linha mudar ou o envio ficar incerto, reconciliar antes de qualquer ação. Não duplicar o disparo. As aprovações humanas explícitas continuam na via própria. Lembretes e cuidados não usam essa checagem.

Passaram 2.799 testes locais, incluindo 40 cenários integrados com transporte simulado. Duas aprovações e 38 vetos. Verificação da implantação e dos 30 arquivos concluída sem envio a pacientes. Falta observar o primeiro caso automático natural e conferir o resultado na fila e no YCloud. Antes de ampliar a elegibilidade, validar o primeiro caso natural em sombra e implementar os limites e a pausa do piloto.

## Proteção das retomadas comerciais · 12/12/2026

Commit 20c88685, implantação Netlify 6b1e05fd7cb8e66a7553cd1e. A reserva é única por telefone, última mensagem recebida e etapa, mesmo que o texto, a data ou a aprovação mudem. Se houver entrada nova ou intervenção humana detectada antes do despacho, a retomada fica bloqueada. A consulta de status é somente leitura. Aceite do provedor não comprova entrega.

No armazenamento isolado do Netlify, cinco lotes de dez chamadas concorrentes passaram com transporte simulado. Houve uma tentativa nos casos de aceite, timeout e resposta vazia. A intervenção humana e a nova entrada do paciente impediram o envio. Não houve mensagem de teste para pacientes.

Em caso de estado incerto, reserva pendente ou perda de confirmação, não repetir o envio. Conferir primeiro o histórico do YCloud e a LEADS. Se existir aceite, reconciliar o registro sem novo disparo. Se faltar evidência, encaminhar à equipe. A proteção não cancela mensagens que já chegaram ao provedor. Não reabrir planos antigos. O piloto da v179 permanece em sombra.

## Retomadas simples em sombra · 12/12/2026

Apps Script v179, commit 30c15c8d, verificado às 20h50 de São Paulo. A sombra analisa primeiras retomadas automáticas canceladas por revisão ou atendimento humano. Distingue faixa geral de lifting facial ou cervical e avaliação de otoplastia em adultos. Não envia mensagens nem altera a fila. A equipe mantém a decisão. Não reabrir planos cancelados. Uma classificação em sombra não autoriza envio, proposta de preço ou reserva.

## Retomada manual após oferta de horários · 12/12/2026

Apps Script v178, commit 4b5a6640, verificado às 20h21 de São Paulo. Quando a última mensagem sobre a consulta da Dra. Amanda oferece opções e pergunta se a pessoa prefere manhã ou tarde, a primeira sugestão manual genérica passa a perguntar se ficou alguma dúvida antes de escolher um horário. A equipe revisa o texto e confere a agenda. Não reabrir contatos antigos.

## Fechamentos em revisão · 12/12/2026

Apps Script v177, commit d7fc36e2, conferido às 20h05 de São Paulo no mesmo endereço de produção. Os relatórios do Google e da Meta excluem marcos com estado `review_required` da contagem de fechamentos. Uma oportunidade continua valendo no máximo uma vez por grupo, mesmo com vários aceites. A exclusão vale para o indicador de fechamento por marco. O histórico e a fase do contato permanecem intactos. Aguardar o processamento diário para consultar as novas projeções. Não repetir o envio do orçamento nem reclassificar a conversa para atualizar o relatório.

## Lembrete de consulta · vínculo automático ativo em 12/12/2026

A Bruna procura nos próximos sete dias primeiras consultas presenciais de uma hora na Sala 1 da Dra. Amanda, com o título de horário seguido de “consulta nova” e nome. Exige identidade única no CRM e no cadastro, aceite no WhatsApp e confirmação da equipe compatíveis com o evento. O limite de leitura é de 1.200 mensagens recentes. Uma reserva sem dados suficientes fica para conferência. O processo inclui somente vínculos ausentes em Consultas, preserva os eventos originais e relê tudo em novo ciclo. O Aníbal deve consultar a linha existente antes de qualquer intervenção e evitar nova gravação. Pendências de sincronização administrativa não autorizam outra mensagem.

O lembrete único tem alvo 24 horas antes da consulta e dispensa aprovação individual. Uma tentativa sem recibo bloqueia repetição. A equipe verifica a entrega na YCloud. Consultas já registradas seguem a rotina anterior.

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

## Apps Script v170 — 1 de dezembro de 2026

Na implantação canônica, a v170 incorpora a correção de roteamento de 212b0a9e sobre a v169. A fonte publicada de OpportunityStore foi baixada e comparada com a fonte aprovada. A correção administrativa individual foi executada pelo editor e conferida no CRM e nas duas abas operacionais. O recibo permanece na LEADS restrita.

## Fase 0 da Bruna publicada em 1 de dezembro de 2026

Commit funcional 65c8473e, Netlify 6b0f617940cbce23bfbb66f7 e Apps Script v169 na implantação canônica. A LEADS confirmou 484 entradas e 39 avaliações disponíveis nas quatro semanas de 2 a 29 de novembro. A aba oculta foi relida integralmente e as 39 linhas de revisão têm validação de nota e motivo. A carga inicial usou a API do Sheets e o agregador publicado. A execução remota direta via clasp retornou NOT_FOUND. Para contenção, interromper o recálculo e preservar as avaliações. Referência anterior do site 212b0a9e, deploy 6b0f5793dc2b838166399634, e Apps Script v168.


## Abertura sem profissional identificado — publicada em 13/11/2026

A entrada foi persistida sem profissional e a avaliação semântica terminou, mas a abertura não foi enviada e seguiu para revisão humana. O recibo operacional confirma esse caminho; a decisão bruta original não está disponível. A reprodução sintética demonstra que uma saudação segura aprovada sem o código exato de esclarecimento ficava bloqueada.

`semantic-reply-policy.mjs` normaliza somente a primeira abertura genérica aprovada semanticamente, com alta confiança, sem histórico, profissional ou procedimento. Usa a pergunta neutra já aprovada, preserva o profissional desconhecido e não cria oportunidade por suposição. `ycloud-webhook.mjs` consome a decisão e registra metadados seguros da avaliação. Revisão humana, urgência, ignore, confiança baixa, posse humana, pendências, duplicidade e gate final continuam obrigatórios. O prompt explicita que saudação genérica sem profissional pede esclarecimento, não transferência por esse motivo isolado.

Publicado e verificado: pacote 2026-11-13.1, commit funcional 8132af4d6d52d932988c25d5936af4593b44a333, Netlify 6af71c6d3423efc08b1cfc0b, publicado em 2026-11-13T14:23:28.158Z (11h23 BRT). 2.379/2.379 testes locais; log real observado confirma 29/29 cenários, incluindo a primeira abertura sem rota, dois históricos completos e 3/3 áudios sintéticos. Site e saúde 200 e POST sem assinatura 401 no domínio e URL imutável; automação active, quinze funções e seis programações preservadas. Apps Script v168 permanece por recibo, sem republicação. Atendimento manual superveniente foi constatado no caso original: nenhuma segunda saudação, replay ou escrita de dados operacionais foi realizada. A continuidade após novo pedido segue o proprietário de retomada humana já existente; não se removeu controle humano nem se comprovou uma resposta automática natural. Monitorar primeiro caso elegível e 48h pela supervisão existente. Rollback por novo commit/build restrito ao comportamento 793a73e5c0031b61a2029fce6a9848ee53bb9a67, deploy 6af3a78c941d4b4d83a68b42, preservando dados e filas. Recibo e igualdade das mesmas projeções Drive: auditorias/bruna-abertura-sem-rota-2026-11-13/PUBLICACAO.json.

## Blefaroplastia — referência privada publicada em 10/11/2026

Publicado e verificado: pacote 2026-11-10.3, commit funcional 793a73e5c0031b61a2029fce6a9848ee53bb9a67, Netlify 6af3a78c941d4b4d83a68b42, publicado em 2026-11-10T23:27:11.802Z. Conteúdo idêntico ao candidato e3753a13b4357f962e4d93caabc13f6708a50a8f aprovado por Daniel; árvore 58698b6e18efde4a45ccd9326dbfb06eb868bc78. 2377/2377 testes locais. Gate hospedado: 28/28 cenários, dois históricos completos e 3/3 áudios sintéticos, conforme log observado. Saúde 200 e POST sem assinatura 401 no domínio e URL imutável; quinze funções e seis programações preservadas. Apps Script v168 preservado por recibo, sem republicação ou nova inspeção do editor. Nenhuma mensagem real de teste, replay ou escrita de dados operacionais. Recibo: auditorias/bruna-faixa-blefaroplastia-2026-11-10/PUBLICACAO.json.

Referência automática de R$ 10 mil a R$ 18 mil para superior e inferior juntas mediante pedido elegível, com ressalva de valor global e avaliação individual. Preservar controle humano, veto semântico, uso único e bloqueio de variante isolada/revisão/combinação. Monitorar primeiro caso natural, integridade em 48 horas e coorte em 17/11/2026 pela supervisão existente. Rollback por novo commit/build para 9de9f447c8888edcd8fc057477e02adad2e50cc9 / 6af38567abdf034950290235, preservando Apps Script v168, dados e recibos.

## Pacote de coerência da lógica — 10/11/2026

Commit funcional 9de9f447c8888edcd8fc057477e02adad2e50cc9; Netlify 6af38567abdf034950290235, pacote 2026-11-10.2. Apps Script v168 publicado em 10/11/2026 às 18h37 BRT na implantação canônica, com a mesma URL, conta de execução e acesso. Antes da escrita, 28 fontes visíveis coincidiram com a base e69bf442; após salvar e recarregar, as quatro fontes alteradas coincidiram por SHA-256 com 9de9f447c8888edcd8fc057477e02adad2e50cc9. Saúde GET 200 e POST sem segredo recusado. 133/133 testes focados e 2371/2371 na validação integral original. Sem execução de rotinas, mensagens, mudanças de acionadores ou edições de dados.

Rollback: Apps Script v167 na mesma implantação; se necessário, Netlify pelo comportamento do commit a2c25c3d9e4f5d49e267bbb259ec78d0ce475fed e deploy 6af368511bde0c08349f21d6, preservando dados e recibos. Monitorar o primeiro caso natural e 48h pelo fluxo existente. Recibo: auditorias/bruna-coerencia-logica-2026-11-10/PUBLICACAO.json.

## Pendências locais da Bruna — publicadas em 10/11/2026

Commit funcional aprovado a2c25c3d9e4f5d49e267bbb259ec78d0ce475fed; Apps Script v167 no mesmo deployment canônico e Netlify 6af368511bde0c08349f21d6, READY e publicado às 15h57 BRT (2026-11-10T18:57:37.341Z). As duas fontes Apps Script foram recarregadas e coincidiram com o commit. Cabeçalhos de _AGENDAMENTOS_PENDENTES realinhados em A:I; as 32 linhas de dados permaneceram idênticas. A data realizada registrada é preservada e respostas como “não”, “sim” e “ok” deixam de ser aceitas como nome na saudação.

Validação: 2357/2357 testes locais; arquitetura, contrato e artefato aprovados. Log hospedado observado diretamente: 27/27 cenários, dois históricos completos e 3/3 áudios sintéticos. Site e saúde 200 no domínio e URL imutável; POST sem assinatura 401. Apps Script saudável e segredo inválido recusado. Quinze funções e seis programações preservadas. Nenhuma mensagem real de teste ou replay; primeiro caso natural e impacto em conversão ainda não observados.

Rollback: novo commit/build restrito ao comportamento 83eb9805a7227245ffd66fed7f1ad85c7410e5c6 / Netlify 6ae09cbdac0c5fed4c97010c; Apps Script v166 no mesmo deployment. Preservar dados, cabeçalhos alinhados e recibos. Monitorar primeiro caso natural e 48 horas pela supervisão existente. Igualdade das mesmas projeções Drive e fechamento final no recibo auditorias/bruna-pendencias-locais-2026-11-10/PUBLICACAO.json.

## Lembrete único 24 horas antes — publicado e ativado em 16/10/2026

Solicitação autorizada: ativar lembrete para todos os agendamentos elegíveis, inclusive confirmados. O alvo passa a ser o horário da consulta menos 24 horas, conservando minutos; execução no ciclo existente de 15 minutos, somente entre 09h e 19h. Consulta criada tardiamente ou alvo fora da janela pode ser processado no próximo ciclo permitido antes da consulta. Recusas, bloqueio ao robô, cancelamentos, profissional, vínculo vivo de Calendar e recibos anteriores continuam obrigatórios. Sem segundo lembrete, replay, mudança de preço, campanha ou conversão. A chave geral estava true, mas a chave do contrato seguro estava ausente: a rotina retornava sem enviar. Publicação v166 do commit 71d14078580165ac6f3fb3e0917b0c0897f8ce2a verificada por igualdade integral LF do arquivo persistido. Ativação canônica concluída às 16h08 de 16/10; ambas as chaves true, um acionador de lembretes e onze no total. Saúde HTTP 200; 2320/2320 testes, arquitetura, escopo e artefato aprovados.

Um agendamento autorizado foi confirmado e reconciliado em Consultas, CRM e Calendar, sem reenviar a confirmação já feita pela equipe. Evidência com identidade permanece privada. A sincronização inicial encontrou validação incompatível na origem; a linha parcial foi concluída e o único evento vivo conferido. Revisar a validação de origem e de resultado de agendamento em pacote separado.

Código publicado e ativação verificada; recibo e igualdade da projeção Drive em auditorias/lembretes-24h-2026-10-16/PUBLICACAO.json. Nenhuma linha de Consultas foi alterada pela ativação e nenhum lembrete real de teste foi enviado. Dos quatro agendamentos futuros observados, um satisfaz as guardas locais; dois aguardam vínculo Calendar (um também sem nome) e um pertence a profissional não habilitado neste proprietário. Aníbal: equipe deve conferir os registros de 03/11 às 14h e 09/11 às 10h, e definir o envio humano do atendimento do outro profissional em 23/10 às 14h antes de D-1; evidência e linhas localizáveis somente no recibo privado. Não habilitar esses casos por suposição. Preservado o release paralelo 9a81dee0, Netlify 6ad253ae7b4cafb02a15a633. Monitorar primeiro ciclo natural, 48h e consulta seguinte pela supervisão existente. Rollback: desativar somente o lembrete e reverter apenas este delta em novo commit; conservar dados, recibos e demais acionadores.

## Silêncio comercial e logística direta — publicado em 16/10/2026

Ofertas de marketing, vendas e fornecedores conhecidos permanecem ignoradas, inclusive após conteúdo indisponível; uma nova procura pessoal explícita é reavaliada. Estacionamento pago no local e proximidade da estação Pinheiros do metrô foram confirmados por Daniel em 16/10/2026. Perguntas administrativas independentes com fatos aprovados recebem resposta direta, sem confirmação intermediária de recebimento ou promessa de retorno. Não inventar tarifa, gratuidade, reserva, distância, horário ou acessibilidade. Posse humana, espera vigente, urgência, veto semântico, preços e confirmação de agenda permanecem. Registro técnico de publicação abaixo e no recibo do pacote.

Commit funcional f8753f985a5b3eca15c521e311e1eee56c9046d8; Netlify de produção 6ad253ae7b4cafb02a15a633, READY e publicado em 2026-10-16T16:45:22.642Z (13h45 BRT). Validação local: 2318/2318 testes, arquitetura, escopo e artefato aprovados. O sucesso do build de produção no SHA exato confirma o gate obrigatório definido no commit: 27 cenários, dois históricos completos e três áudios sintéticos. Essa contagem é inferida do contrato executado; as linhas do log hospedado não foram recuperadas, e não houve repetição paga para obtê-las. Domínio e URL imutável responderam página/saúde 200 e rejeitaram POST sem assinatura com 401 em 2026-10-16T17:24:01.328949Z. Quinze funções e seis programações preservadas. Apps Script v165 permanece por recibo, sem republicação ou inspeção do editor nesta tarefa.

Rollback somente por novo commit/build restrito para o comportamento a11d020856622a24e114de8968e409a6230ccf71 / deploy6ad231358102a7e6a3f30726, preservando dados, filas, recibos e trabalho paralelo, sem replay. Nenhuma mensagem a paciente, escrita operacional ou nova automação foi executada neste pacote. O primeiro caso natural após a publicação e o impacto em conversão ainda são N/D. Monitorar o primeiro caso elegível, integridade em 48h e maturação em 23/10 pela supervisão existente. Igualdade das mesmas projeções Drive e fechamento documental ficam no recibo auditorias/bruna-admin-silencio-2026-10-16/PUBLICACAO.json.


## Continuidade após retomadas — publicada em 16/10/2026

Commit funcional aprovado a11d020856622a24e114de8968e409a6230ccf71; Netlify de produção 6ad231358102a7e6a3f30726, READY e publicado em 2026-10-16T14:18:43.506Z (11h18 BRT). O log hospedado confirmou 25/25 cenários, dois históricos completos e 3/3 áudios em 2026-10-16T14:18:27.228Z. Validação local: 239/239 testes focados e 2307/2307 integrais. As 15 funções e seis programações permanecem; somente human-resume e human-resume-background mudaram de artefato. Domínio e URL imutável responderam saúde 200 e rejeitaram POST sem assinatura com 401. Apps Script v165 preservado, sem republicação. Rollback por novo commit/build restrito para comportamento 478a8d4a28ae097157a310cdb166b1f69f865055 / deploy6ad1ec48cbd7eeb7c47f6351, preservando dados, filas e recibos, sem replay.

A prévia canônica AMANDA-CONSULTA-INFO-01 passa a ser consumida também após atendimento humano. Preservar posse, dez minutos de preferência humana, confirmação semântica, gate monetário, opt-out, pendências e novas atividades. Não reprocessar eventos concluídos. Quatro respostas manuais a três contatos foram verificadas separadamente do lote; a continuidade única permanece PAUSED e a supervisão periódica não mudou. O primeiro ciclo natural automático após esta correção ainda precisa ser observado. Fechamento documental no recibo de continuidade e estado atual no Plano Executivo. Os registros seguintes são históricos.

## Primeiro pedido de faixa — publicado em 16/10/2026

Commit funcional aprovado 478a8d4a28ae097157a310cdb166b1f69f865055; Netlify de produção 6ad1ec48cbd7eeb7c47f6351, READY e publicado em 2026-10-16T09:24:24.822Z (06h24 BRT). O log real confirmou25/25 cenários, dois históricos completos e3/3 áudios em 2026-10-16T09:24:08.686Z; primeiro pedido de faixa sem nome/histórico respondeu com uma chamada e gate aprovado. 2303/2303 testes locais. Quinze funções e seis programações preservadas. Domínio e URL imutável tiveram página/saúde200 e rejeição de POST sem assinatura401 em 2026-10-16T09:24:50.627Z. Apps Script v165 preservado, sem republicação. Rollback restrito por novo commit/build para4a21792bc311c8220eb9908204e6fa80d6098847 /6ad15ebcc63792b19f648797, mantendo dados, filas e recibos; sem replay. Igualdade das mesmas projeções Drive e fechamento final são registrados em auditorias/bruna-prefill-preco-2026-10-16/PUBLICACAO.json. Publicação técnica não comprova resposta entregue ao contato original nem nova conversa natural.

O marcador do site continua sendo proveniência para classificação; o pedido explícito autorizado pode ser respondido. O guard de apresentação não acrescenta pergunta de nome quando maxQuestions=0. Preservar veto semântico, urgência, tomada humana e envio único. Contato original aguarda resposta humana contextual, com cartão privado; retomadas 78 continuam pausadas.

## Runtime publicado — revisão de conversas, 15/10/2026

Apps Script **v165** publicado em 15/10/2026 às 20:15 BRT, a partir do commit aprovado `4a21792bc311c8220eb9908204e6fa80d6098847`, no mesmo deployment `AKfycby-ylkJVFEcq5cfABOkazHBIszpissNJh2P8CEqYFMo0Hog5XP-e5KT3bcbSZuBUKX79A`. Projeto e planilha canônicos preservados. Os quatro arquivos alterados foram recarregados e comparados integralmente ao commit com normalização LF. Em `2026-10-15T23:16:04.1644112Z`, saúde GET HTTP 200/`ok:true` e cancelamento com token inválido rejeitado com segurança, HTTP 200. Evidências privadas: `release-source-persisted-comparison.json` e `release-apps-script-v165.json`.

**Netlify publicado e verificado:** deploy de produção `6ad15ebcc63792b19f648797`, estado READY, mesmo SHA aprovado, publicado em `2026-10-15T23:19:41.688Z`. O log real do build confirmou 21/21 cenários do modelo, dois históricos completos e 3/3 áudios em `2026-10-15T23:19:25.770Z`; testes sintéticos, sem envio a paciente. Quinze funções e seis programações confirmadas pela API. Domínio e URL imutável responderam 200 para página e saúde, com POST sem assinatura recusado em 401, em `2026-10-15T23:23:36.9828665Z`. Evidências privadas: `release-netlify-visible-log.txt` e `release-netlify-health.json`.

A igualdade das mesmas projeções no Drive e o estado final seguem `auditorias/bruna-revisao-conversas-2026-10-15/PUBLICACAO.json`; publicação técnica não substitui o readback autenticado. A publicação não comprova configuração ou execução da ponte administrativa, retomada enviada, nova consulta ou conversão. Rollback Apps Script: v164 no mesmo deployment, preservando dados e recibos, sem replay. O baseline Netlify desta publicação é `2fae17f1e0c0903a7d282d93ac7467a786a1fb58` / `6ad140400f41025d3ef0a3f7`; os registros abaixo são históricos.

Histórico `.2`: commit `6c9cb7ee0129260dd0f9394b1d74c0bd49a05228`, deploy `6ad120701654730b8c969605`, publicado em 2026-10-15T18:54:29.938Z; projeto canônico relido em 2026-10-15T20:31:56Z com o mesmo deploy ready. Rollback do recibo `.2`: novo commit/build restrito para comportamento `74c53a17555e95cb81915c33eea8a6053a23a8b4`, deploy de referência `6ad0f6c1fd759be7d5f15b0f`, preservando dados, filas e flags, sem replay. Naquela observação, Apps Script v164 era referência herdada, sem inspeção do editor.

Pacote `.4` de referência global publicado no commit aprovado `2fae17f1e0c0903a7d282d93ac7467a786a1fb58`, deploy `6ad140400f41025d3ef0a3f7`, em 2026-10-15T21:09:42.941Z. Saúde 200 e assinatura 401 conferidas em domínio/URL imutável às 21:26:20Z; 15 funções e seis programações preservadas. Valores existentes permanecem; composição não autoriza novas inclusões e o gate final exige a ressalva atual. `.3` continua bloqueada na branch preservada `codex/bruna-preservada-458c99d-20261015`, sem entrar no runtime. Testes locais não enviaram mensagens reais. Registro detalhado e igualdade documental em `auditorias/bruna-referencia-global-2026-10-15/PUBLICACAO.json`; trabalho paralelo deve ser preservado por releitura/lease antes de integrar o fechamento.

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

## Publicado e verificado — 2026-10-14.5

Pacote 2026-10-14.5 publicado e verificado: commit 7242d54df4e4487aeb59e1f7ec37c0f0c4dc6788; deploy 6ad0b88d46ff84caa6a749e7; publicação 2026-10-15T11:30:20.211Z; verificação 2026-10-15T11:30:58.679Z. Passaram 21/21 cenários hospedados de modelo, incluindo dois de histórico completo e os dois de papada, e 3/3 áudios sintéticos. Saúde pública HTTP 200 e rejeição sem assinatura HTTP 401 verificadas; 15 funções e seis programações preservadas. Apps Script v164 inalterado. Nenhuma mensagem real foi enviada como teste; conversa natural posterior e melhora de conversão ainda não foram comprovadas. Rollback: novo commit/build que reverta somente este pacote para o comportamento de cbda0cf80a817e5cbaf967d44abe8bd9f3c0c58d / 6acff7b9dc7d30f39ad66b31, preservando dados, filas, flags, recibos e Apps Script; sem replay.

Histórico preservado em TENTATIVA-PUBLICACAO.json: (1) commit 30b01f4 / deploy 6ad0a6f33904b3954a95aec5, bloqueio cuja causa exata não pôde ser confirmada sem o recibo final no log; a contradição do prompt foi corrigida independentemente. (2) commit 94f066e / deploy 6ad0abedf8ca5991c929014d, classificação consulta_online em procedure em vez de unknown; 15/16 cenários executados e 3/3 áudios passaram. (3) commit 3be4621 / deploy 6ad0b3b112e2fc6ad811f8e1, conector “a” na faixa de lifting onde política e cenário exigem “e”; 12/13 cenários executados e 3/3 áudios passaram, sem alcançar os históricos. A correção exige copiar o trecho financeiro literal e contextualizar ao redor; política monetária, asserções, parser, prazos e retries permanecem preservados. O preflight de 51e57c69 bloqueado antes do push e a integração dos registros Ads também permanecem intactos no histórico.

O estado da reconciliação das projeções existentes do manual e do Plano no Drive está registrado em PUBLICACAO.json e REVISAO.json deste pacote. Os recibos distinguem hashes locais de releituras autenticadas; a igualdade documental exige comparação exata com o commit de origem e com os mesmos arquivos existentes, além dos gates finais de fechamento.

Correção publicada e verificada: perguntas conjuntas devem conservar explicação e recuperação aprovadas; a faixa R$12–18mil autorizada para lipo de papada isolada segue contrato próprio de escopo e envio único. Pendências variáveis permanecem com a equipe e promessa exige encaminhamento real. A tabela histórica genérica não comprova preço de lipo de papada.

Em 15/10, a equipe confere primeiro respostas devidas e consulta iminente, depois continuidades individuais úteis. Fila antiga/manual não é autorização de disparo. Consultar a estratégia canônica e os registros privados antes de cada ação; nenhum rascunho deste pacote foi enviado. Apps Script v164 e todos os acionadores/flags permanecem intactos. Publicação e gates vivos aprovados; evidências de equivalência documental e do fechamento Git registradas em PUBLICACAO.json e REVISAO.json deste pacote.


Edição pública revisada em 14/10/2026. O conteúdo integral anterior foi preservado como evidência fechada em área restrita. Este documento não publica contatos, IDs de contas, configuração de ambiente, códigos de campanha, credenciais ou observações individuais. Não apaga o histórico Git anterior.

## Correção publicada

Pacote 2026-10-14.4, publicado e verificado em 14/10/2026. O proprietário da interpretação de agendamento bloqueia a modalidade presencial implícita diante de contexto remoto. Confirmação remota deve ser inequívoca. Áudio pode acrescentar um veto e não comprova identidade, aceite ou data. O consumidor verifica o contexto antes do efeito externo.

Commit funcional 4869b38a51d55b76176cf2b1cf8021c4f2ea46be; deploy 6acfecf0d71ca630f8f9469a, publicado às 18:01:55, America/Sao_Paulo. Passaram 19 cenários hospedados de modelo, incluindo histórico completo, e três áudios sintéticos. Serviço respondeu HTTP 200 e requisição sem assinatura foi recusada com HTTP 401; 15 funções e seis rotinas agendadas preservadas. Reversão por novo commit equivalente ao baseline bed7810a3dda4bbef39913edc48999b5a31aa06d / 6acf8f3d0c1fdf2d868cceb3, sem restaurar deploy por atalho ou reproduzir filas.

A resposta de confirmação remota informa o horário de São Paulo e a necessidade de confirmação das orientações de acesso pela equipe. Não inventa endereço, link, disponibilidade ou conclusão de etapa administrativa.

A alteração não muda preço, consentimento, papel humano, dados, configuração, cadência ou integração de agenda. As regras detalhadas continuam no código e nos testes dos respectivos proprietários; este resumo não concede permissão de execução.

## Referências de software já públicas

Os identificadores abaixo são referências públicas de versões de software, verificadas por HTTP sem autenticação no baseline deste repositório. Não são segredos nem identificam pessoas ou contas privadas.

- Commit funcional anterior: bed7810a3dda4bbef39913edc48999b5a31aa06d.
- Deploy funcional anterior: 6acf8f3d0c1fdf2d868cceb3.
- Reversão registrada do release anterior: bbf297da98946badd4460989064e4f2636f1211c / 6acf71e94079694bfc8221a4.
- Apps Script: versão 164, preservada.

## Invariantes

- Dados ausentes ou conflitantes bloqueiam o efeito correspondente e exigem revisão humana.
- Mensagem gravada, aceita pelo provedor e entregue são estados distintos.
- Reserva não prova comparecimento, orçamento ou fechamento.
- Autoria humana permanece distinta da automação; uma assinatura no texto não prova autoria.
- Respeitar consentimento, pausa, recusa, preferência de contato, contexto atual e prioridade humana.
- Manter idempotência e reler o estado após respostas ambíguas, sem replay cego.
- Informação clínica e indicação individual permanecem com profissionais habilitados e fontes aprovadas.
- Nenhum teste sintético deve enviar mensagem real, convite ou alterar cadastro de paciente.

O pós-consulta segue a cadência já existente: uma única tentativa elegível aproximadamente três horas depois da marcação de realização, dentro da janela comercial. Recusa, interação humana posterior, contato inválido e recibo prévio impedem novo disparo. Este registro preserva a regra; não ativa envio nem comprova comparecimento.

## Validação e publicação

Publicar somente o commit exato autorizado após teste do proprietário, consumidores e contratos, suíte integral, arquitetura, build, revisão de diff e preflight do alvo. Os gates hospedados de modelo, histórico e áudio continuam obrigatórios. Conferir o deploy efetivamente ativo e as proteções de assinatura antes de registrar conclusão.

Monitorar a primeira confirmação natural e 48 horas após publicação. Diante de modalidade conflitante, duplicidade ou perda de prioridade humana, corrigir por novo commit e novo build, preservando dados, filas e recibos. Não restaurar um deploy antigo por atalho.

Fonte de comportamento: docs/estrategia-abordagem-bruna.md. Fronteiras: docs/ARQUITETURA-JORNADA-PACIENTE.md. Fluxo de alteração: docs/CONTRATO-DE-ALTERACAO-SEGURA.md. Recibos técnicos: auditorias/bruna-confirmacao-modalidade-2026-10-14/. Detalhes operacionais e evidências individuais permanecem restritos.
