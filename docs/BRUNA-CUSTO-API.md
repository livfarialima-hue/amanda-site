# Bruna e uso da API

Candidato local de 14/12/2026. A produção continua independente desta proposta.

## Perfis da versão local

| Função | Base publicada | Versão de teste |
| --- | --- | --- |
| Conversa e retomada após intervenção humana | Sol 6.1 médio | Sol 6.2 médio |
| Classificação | Sol 6.1 médio | Terra 6.1 baixo |
| Redação em observação | Sol 6.1 baixo | Terra 6.1 baixo |
| Revisão de retomadas agendadas e propostas de conhecimento | Sol 6.1 médio | Sem mudança |
| Verificação de afirmações em observação | Sol 6.1 baixo | Sem mudança |
| Transcrição | Whisper | Sem mudança |

O módulo bruna-model-config.mjs define os perfis. O manifesto e os testes de integração conferem esses valores. A versão mantém as mesmas permissões, a confirmação humana da agenda e as proteções de envio. Uma falha não dispara nova tentativa com outro modelo.

## Resultado em 14/12

O Playground do projeto de testes registrou 90 requisições sintéticas, 1.120.318 tokens e US$ 1,65. Cada par recebeu as mesmas instruções, entrada e formato, com ferramentas e registro de conversas desligados. As respostas foram avaliadas localmente com as regras da Bruna. Cada modelo respondeu uma vez por caso.

Nas conversas, os dois passaram em 31 de 31. A mediana de tempo do servidor caiu de 6,6 s para 4,6 s. O Sol 6.2 foi mais rápido em 27 casos. As duas configurações passaram nas oito classificações. Na redação, Terra passou nos seis testes e Sol em cinco. Na pergunta sobre nota fiscal, Sol respondeu corretamente à pergunta direta, mas omitiu a ressalva sobre reembolso exigida pelo teste.

O painel registrou US$ 0,81 para Sol 6.1 em 45 chamadas, US$ 0,83 para Sol 6.2 em 31 e US$ 0,01 para Terra em 14. A distribuição do cache foi diferente. O custo da versão proposta no ensaio ficou por volta de US$ 0,84. A velocidade justifica avaliar o Sol 6.2, mas não há evidência de redução da fatura pela troca isolada de modelos.

O Playground não valida o cache explícito, os limites da API via HTTP, a entrega nem o ambiente hospedado. A bateria de 121 pedidos descrita abaixo é independente. A verificação local dessa matriz não consome API. Antes de promover o candidato, medir o cache diretamente, repetir casos sensíveis e ampliar a classificação para incluir históricos contraditórios e mudanças de profissional.

Referências de preço por token e retenção disponíveis nas fichas de [Sol 6.1](https://developers.openai.com/api/docs/models/gpt-6.1-sol), [Sol 6.2](https://developers.openai.com/api/docs/models/gpt-6.2-sol), [Terra 6.1](https://developers.openai.com/api/docs/models/gpt-6.1-terra) e no [guia de cache](https://developers.openai.com/api/docs/guides/prompt-caching).

## Validação antes de uma publicação

O comando de produção mantém a auditoria estática. A primeira execução exige todos os casos de conversa, classificação e retomada, três áudios e as provas de redação. Uma falha interrompe a validação. A nova tentativa não reaproveita uma bateria incompleta.

O plugin guarda em cache privado um recibo de validação com os commits, o horário da prova integral e uma assinatura HMAC. A assinatura vincula o recibo ao projeto, ambiente, branch, versão do Node e configuração de IA e WhatsApp. O recibo fica fora da pasta publicada. Ele comprova testes, sem substituir a conferência do deploy nem a autorização de publicação.

Uma alteração exclusivamente visual pode reutilizar o recibo por até 24 horas desde a última bateria completa. A referência anterior do Netlify precisa coincidir com o recibo e ser ancestral do commit atual. O Git deve confirmar apenas arquivos existentes permitidos e sem alterações de código, links ou chamadas de contato. Ausência de cache, troca de configuração, alteração da Bruna ou dúvida sobre o histórico exigem a bateria completa. BRUNA_FORCE_LIVE_CHECK=1 força uma nova avaliação. Nenhuma variável permite dispensar a prova.

## Contexto e medição

Na conversa e classificação, o formato experimental separa instruções e dados em mensagens de desenvolvedor e de usuário. Somente as instruções recebem a marca explícita de cache, pelo período padrão. O histórico inteiro, os limites de tempo e a seleção da resposta continuam sob os proprietários atuais. A telemetria preserva as contagens de leitura e gravação informadas pela API e trata ausências como desconhecidas.

## Ensaio da versão candidata sem usar a Netlify

A partir da pasta principal, use `scripts\Testar-Bruna.cmd --conferir` ou `node scripts/check-bruna-local.mjs` para verificar a configuração sem cobrança. Para o ensaio pago, abra `scripts\Testar-Bruna.cmd`. Confira a versão, digite SIM e informe a chave exclusiva de testes no campo oculto. Não envie chaves pelo chat nem use a de produção. Quem já disponibilizou `BRUNA_TEST_API_KEY` ao processo pode usar `node scripts/check-bruna-local.mjs --live-synthetic` diretamente. Exige a branch principal limpa. A chave é retirada do ambiente do processo de teste antes de consultar o Git.

O ensaio verifica os mesmos 32 cenários sintéticos do atendimento, incluindo históricos de 80 e 81 mensagens, mais três arquivos de áudio sintéticos e duas verificações da redação em observação. Somente a API da OpenAI recebe requisições. Não há publicação, serviço de agenda, consulta a conversas reais, envio de WhatsApp ou gravação na Central. O relatório em `tmp/bruna-teste-local/` registra o commit, a situação de cada cenário e a estimativa de consumo. Não guarda a chave, o áudio, o texto das respostas ou dados de pacientes. Não vale como recibo de publicação.

A trava de US$ 5 é uma estimativa por execução. O programa reserva o custo antes de cada chamada e interrompe os próximos pedidos em caso de falha de transporte, modelo inesperado, ausência de consumo de texto verificável ou limite insuficiente. Não repita automaticamente. Antes de iniciar outra execução confira o relatório e a cobrança da OpenAI. Revalidar os [preços dos modelos](https://developers.openai.com/api/docs/pricing/) e do [Whisper](https://developers.openai.com/api/docs/models/whisper-1) se houver mudança de perfil ou tarifa.

## Comparação local

O comando `node scripts/compare-bruna-models.mjs` apenas verifica o desenho do ensaio, sem conexão. Para a medição paga, usar uma chave exclusiva de testes disponibilizada ao processo como `BRUNA_TEST_API_KEY` e `node scripts/compare-bruna-models.mjs --live-synthetic`. Nunca usar a chave da produção. Evitar repetir a execução automaticamente após falha. A trava de US$ 5 vale por execução. O custo final é o do painel da OpenAI.

A matriz usa os 30 casos de conversa da bateria, mais um caso de urgência combinado com preço. Compara Sol 6.1 médio no formato original, Sol 6.1 médio com cache explícito e Sol 6.2 médio com o mesmo cache. As oito classificações verificam fase, profissional, obrigação e evidência de consulta ou procedimento. As seis redações verificam conteúdo mínimo, números e restrições. Terra 6.1 baixo é comparado ao Sol 6.1 médio na classificação e ao Sol 6.1 baixo na redação. Cada caso é sintético. Agenda, prontuário, CRM, WhatsApp, verificação de afirmações e retomadas reais ficam fora do ensaio.

O controle de custos reserva o máximo de saída de cada pedido e usa uma estimativa conservadora de entrada em bytes antes de chamar a API. O relatório guarda apenas métricas, nomes de cenários, códigos e assinaturas dos exemplos. Falta de tokens não vira consumo zero. Os tempos de cada perfil devem ser comparados na mesma janela e com o mesmo histórico. A ordem dos ensaios pode favorecer cache quente.

A troca do modelo exige confirmar o modelo retornado, o comportamento em todos os casos obrigatórios e os custos por tarefa. A aprovação automática de um texto em teste não substitui a leitura humana de naturalidade. O perfil de redação permanece em observação. Nunca promover uma resposta experimental ao paciente.

## Retorno à configuração anterior

Para voltar ao formato implícito em nova revisão, usar o valor "default" em BRUNA_CACHE_MODE e em cacheMode do manifesto e ajustar os testes de transporte. Uma reversão total restaura os perfis da base, o comando de validação integral e o transporte anterior, sem reenviar eventos. Antes de qualquer publicação, reconciliar este ramo com o candidato integrado, revalidar a cota da equipe, confirmar o destino e obter autorização para o commit final.

## Piloto local de leitura de aberturas · 15/12/2026

O comando `node scripts/compare-bruna-models.mjs --opening-test` prepara dez casos sintéticos em ordem alternada entre Sol 6.2 médio e Terra 6.1 baixo. Não usa mensagens reais. O gabarito fica no avaliador. O teste compara identificação de temas e evidência literal, sem medir redação final ou conversão. Os dois perfis usam o mesmo esquema. O cache do provedor pode interferir na latência e no preço.

Somente para o ensaio pago, usar a chave exclusiva BRUNA_TEST_API_KEY no processo local e acrescentar `--live-synthetic` ao comando acima. Preservar a opção `--opening-test` para evitar executar o comparador geral. O teto estimado do piloto é US$ 1 por execução conforme a tabela local. Conferir preços antes de executar. O custo real depende do provedor. Falha de transporte, modelo divergente ou consumo desconhecido interrompem o ensaio. Uma omissão ou contradição exige revisão e impede aprovação automática. O teste não troca o modelo ativo.
