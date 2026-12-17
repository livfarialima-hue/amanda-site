# Fase 1 — candidato local de 1 de dezembro de 2026

2026-12-17.integrada.14 · Candidata local. O pedido de informações e preço de lifting facial com oferta de fotos passa a incluir a explicação do procedimento. A revisão do texto integral e a redação de um complemento são alternativas exclusivas. O teste local verifica os componentes da resposta e guarda somente indicadores.

2026-12-17.integrada.13 · Candidata local. O pedido de usar a forma de tratamento indicada no começo da conversa passa a acompanhar a prévia da consulta e a escolha da resposta aprovada. Divergências seguem para revisão. O cadastro é preservado. O ensaio local discrimina os critérios do histórico longo sem guardar o texto e pode terminar os demais casos após uma reprovação de conteúdo.

2026-12-17.integrada.12 · Candidata local. A desistência encerra a oferta mesmo depois de uma pergunta sobre preço. A recusa explícita de contato veta também a retomada já aprovada. Pedir uma resposta sem link preserva a pergunta. A Bruna pode unir a estimativa aprovada e a galeria ao receber uma oferta de foto, sem pedir imagem. A preferência por uma alternativa não invasiva impede presumir a cirurgia do anúncio.

2026-12-17.integrada.11 · Candidata local. A instrução do classificador distingue uma nova decisão da simples continuidade da conversa. Conferir a autoria, desconsiderar menção a orçamento antigo e separar envio de proposta de fechamento. Mantida a correção de oferta de foto e referência cervical. Nenhuma implantação.

2026-12-17.integrada.10 · Revisão local. Conferir a autoria e o conteúdo antes de registrar marcos comerciais. Respeitar a vez do paciente e a atuação da equipe. Impedir mensagens repetidas e encaminhar pendências à Central. Exige a revisão correspondente do Apps Script. Sem liberação de envio ou alteração de valores.

2026-12-17.integrada.9 · Candidata local. Ler o pedido de preço e a queixa juntos mesmo após uma saudação. Se o assunto mudar ou a pessoa restringir a região, interromper a faixa do anúncio e encaminhar o bloco completo para revisão. A recusa de mensagens no singular também interrompe o contato. Mantidas as faixas e as ressalvas financeiras. Pendente de revisão clínica, modelo real e autorização.

2026-12-17.integrada.8 · Revisão local. Preço de lifting facial e queixa de flacidez na papada no mesmo bloco de mensagens. Informar a referência autorizada do anúncio, distinguir o custo da queixa e deixar a indicação para a médica. Sem novo preço ou envio retroativo.

2026-12-17.integrada.7 · Candidata local. As perguntas dos guias mantêm o assunto do botão. A Bruna respeita recusas de contato e links, separa galeria, uso de imagem, cuidados e retorno e preserva perguntas combinadas. Alertas de rotina priorizam o e-mail confirmado. Urgências mantêm as duas vias. Recusa ou recibo duvidoso gera revisão sem reenvio automático. Pendente de revisão clínica, modelo real e liberação conjunta com a Central e o site.

2026-12-17.integrada.6 · Candidata local. Ao pedir antes e depois, a pessoa recebe a página oficial, a explicação sobre privacidade e a possibilidade de ver outros casos na consulta. A mesma regra vale para contatos vindos de Instagram ou Meta Ads. O pedido de perfil continua separado e o caso combinado permanece identificado. Conferir as galerias do site no mesmo pacote antes de ativar.

2026-12-16.integrada.5 · Candidata local, sem publicação. Sem recibo do alerta, a urgência permanece pendente. A escolha de horário exige confirmação compatível da Central e preserva os casos resolvidos. Cadastro automático desligado. Ensaio local de conversas, histórico, voz e redação separado da liberação na Netlify. Aprovação clínica e chamadas à API real pendentes.

2026-12-16.integrada.4 · Validação local, publicação pendente. Ampliada a revisão de urgências, menores e decisões clínicas individuais quando a pessoa também pergunta o preço. Bloqueados pedidos de imagens íntimas e instruções de alteração de medicamentos nas formulações testadas. Recusa de agenda em áudio preservada diante de menção ao turno de trabalho. Sem alteração de preços ou de limites de confiança da transcrição.

2026-12-16.integrada.3 · Candidata local. O atendimento distingue perguntas sobre retornos, receio com o resultado, pesquisa de preço e pedido de agenda. Em pedidos conjuntos, separa a estimativa cirúrgica do valor da consulta. Só avisa que vai verificar horários com a equipe após o recebimento do alerta. Mantidas as faixas e as exigências de revisão.

2026-12-16.integrada.2 · Candidata local. Redação das aberturas, consulta, dúvidas de preço e passagem para a agenda. A pesquisa explícita dispensa novos convites. As explicações e as perguntas de preferência anteriores continuam reconhecidas. Preservados os fatos do catálogo, as faixas e as revisões obrigatórias.

2026-12-07.1 — 37 redações aprovadas para a conversa sobre procedimentos. 43 redações de equipe permanecem fora do catálogo automático.

Etapa 2A — O catálogo approved-facts.json preserva os fatos educativos da versão 2026-12-01.2. source aponta ao trecho versionado de produção e sourceHash autentica o texto exato desse trecho. referencePage preserva a referência histórica, quando disponível. approved descreve o uso legado; approvedBy e approvedAt ficam nulos quando não há recibo nominal. Novas frases literais do site exigem a revisão da etapa B.

2026-12-01.2 — Redação contextual por procedimento e diferenciais verificados da Dra. Amanda. Preserva vetos, preços e agenda.

No candidato 2026-12-01.1, a recusa do portão final grava outbound_reply_blocked com o código da regra, a versão e a entrada de origem. O painel conta a decisão por versão, preserva o envio ou encaminhamento posterior e trata a repetição pelo par Event ID e Tipo usado no ledger. A publicação requer atualizar primeiro o leitor e o coletor do Apps Script.

Os 40 padrões existentes das duas verificações de conteúdo foram extraídos para gate-patterns.mjs. A ordem e as condições de aplicação continuam no portão. As 640 comparações com o commit 0bf8f3fb reproduziram a decisão e o motivo.

O portão agora cobre seis afirmações diretas em turnos autorizados para resposta. individual-candidacy, individual-liposuction-indication e remote-skin-assessment tratam indicação e diagnóstico individuais. natural-result-assurance, scar-visibility-assurance e easy-recovery-assurance tratam promessas clínicas. Cada ID inclui um exemplo bloqueado e um permitido em gate-patterns.mjs. Rever o padrão individual se uma resposta educativa aprovada for bloqueada. A janela de 2 a 29 de novembro contém 692 resultados unknown, 48 passed e 53 review; o ranking de bloqueios está indisponível.

# 2026-12-01 — candidato local da Fase 0

O Apps Script reúne métricas semanais de qualidade e prepara até dez envios automáticos para avaliação humana na aba Revisões do Bot.

# 2026-11-10.1 — candidato local

- A validação compartilhada descarta respostas curtas tratadas como nome, preservando a saudação sem vocativo.
- No Apps Script, a seleção pendente corrige o deslocamento conhecido de cabeçalhos e a classificação preserva a data realizada já registrada.

# 2026-10-26.1 — pausa de decisão

Deploy ativo observado em 10/11/2026: 6ae09cbdac0c5fed4c97010c, commit 83eb9805, publicado em 27/10 às 09h49 BRT. A conferência das projeções do Drive permanece pendente.

- Pausa após recusa contextual de agenda ou pedido de tempo; respostas vagas não reabrem a conversa.
- Nova dúvida concreta permanece elegível. Controlador, retomada humana, gate final e retomada comercial compartilham o mesmo proprietário.
- Cenários sintéticos de silêncio, fragmentos, nova pergunta e duplicatas; sem dados pessoais ou mensagens reais de teste.

## 2026-10-16.3 — publicado

Silêncio preservado para fornecedor conhecido após conteúdo indisponível. Resposta direta sobre estacionamento pago e estação Pinheiros; mesma prévia canônica em entrada/retomada, sem recibo genérico. Gates humanos e semânticos preservados. Commit funcional f8753f985a5b3eca15c521e311e1eee56c9046d8, deploy de produção 6ad253ae7b4cafb02a15a633, publicado em 16/10/2026 às 13h45 BRT. 2318 testes locais; gate obrigatório de 27 cenários, dois históricos e três áudios confirmado pelo sucesso do build, sem leitura direta do log. Saúde e assinatura verificadas. Recibo em auditorias/bruna-admin-silencio-2026-10-16/PUBLICACAO.json.

## 2026-10-16.2 — publicado

Continuidade após contato humano passa a compor a prévia de consulta do mesmo proprietário usado no webhook. Confirmação semântica, proteção de fatos, tempo de espera, atividade nova, consentimento, pendências e gate monetário permanecem. Sem preços ou fatos novos. Teste sintético falhou antes da correção; cenário real teve bloqueio monetário, sem rascunho bruto recuperado.

Publicado no commit a11d020856622a24e114de8968e409a6230ccf71, deploy 6ad231358102a7e6a3f30726; 2307 testes locais e 25/25 cenários hospedados, dois históricos completos e 3/3 áudios. Recibo em auditorias/bruna-continuidade-retomadas-2026-10-16/PUBLICACAO.json.

# Histórico público de alterações

O histórico integral anterior foi preservado em área restrita antes da revisão documental autorizada. Esta edição evita reproduzir registros operacionais detalhados; não apaga versões já existentes no Git.

## 2026-10-14.4 — confirmação da modalidade

Publicado e verificado em 14/10/2026: commit 4869b38a51d55b76176cf2b1cf8021c4f2ea46be, deploy 6acfecf0d71ca630f8f9469a. Contexto remoto impede confirmação presencial por omissão. O comprovante estruturado consulta o histórico antes da sincronização. Áudio pode vetar, mas não autoriza reserva. A confirmação remota informa fuso e acesso a confirmar pela equipe, sem inventar link ou endereço.

Validação hospedada: 19/19 cenários de modelo, incluindo histórico completo, e 3/3 áudios sintéticos. Proteção de assinatura e saúde do serviço verificadas após publicação, sem envio a paciente. Os gates permanecem ativos para builds futuros.

Testes sintéticos protegem o proprietário e o consumidor. O teste de encerramento foi alinhado aos 19 cenários que o pacote anterior já exigia, sem redução de gates. Nenhum preço, configuração, schema ou cadência muda.

## Baseline

O pacote anterior permanece em produção até a conclusão do novo build e sua verificação. Recibos e escopo: auditorias/bruna-confirmacao-modalidade-2026-10-14/ e ops/CHANGE-CANDIDATE.json.
