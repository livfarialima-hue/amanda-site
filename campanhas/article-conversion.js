(() => {
  'use strict';

  const root = document.documentElement;
  const slug = location.pathname.split('/').filter(Boolean).pop() || '';
  const articles = {
    'botox-preenchimento-bioestimulador': {
      summary: [
        ['Rugas', 'Algumas linhas aparecem quando você sorri ou franze a testa.'],
        ['Volume', 'O preenchimento pode repor volume em áreas específicas.'],
        ['Firmeza', 'Os bioestimuladores ajudam a pele a produzir colágeno.']
      ],
      asideTitle: 'O que muda quando você sorri?',
      asideText: 'A Dra. Amanda observa seu rosto em repouso e em movimento. Isso ajuda a diferenciar uma ruga de expressão de uma mudança no volume.'
    },
    'naturalidade-envelhecimento': {
      summary: [
        ['Expressão', 'Quais traços você quer preservar?'],
        ['Proporção', 'A quantidade de produto é só uma parte da escolha.'],
        ['Tempo', 'Esperar também é uma opção.']
      ],
      asideTitle: 'Quero continuar me reconhecendo',
      asideText: 'Uma foto em que você gosta da sua expressão pode ajudar a mostrar à Dra. Amanda o que deseja manter.',
      hubHref: '../../injetaveis/',
      hubLabel: 'Ver página de tratamentos injetáveis'
    },
    'cuidados-cicatrizacao-cirurgia': {
      summary: [
        ['Cicatrização', 'O ritmo varia de uma pessoa para outra.'],
        ['Cuidados', 'Sol, tabagismo e tensão na pele podem interferir na cicatrização.'],
        ['Sinais de alerta', 'Avise a equipe se notar algo inesperado.']
      ],
      asideTitle: 'Já fez outra cirurgia?',
      asideText: 'Conte como foi a cicatrização e quais cuidados teve em casa. Se a dúvida é sobre uma cirurgia recente, fale com a equipe que acompanha sua recuperação.',
      hubHref: '../seguranca-cirurgia-plastica/',
      hubLabel: 'Ver conteúdo sobre segurança cirúrgica'
    },
    'lifting-facial-ou-injetaveis': {
      summary: [
        ['Lifting', 'O lifting reposiciona os tecidos do rosto.'],
        ['Preenchimento', 'Pode repor volume onde houve perda.'],
        ['Expressão', 'O movimento do rosto também conta na escolha.']
      ],
      asideTitle: 'E se eu gostar do volume do meu rosto?',
      asideText: 'Na consulta, a Dra. Amanda examina a pele e a sustentação das bochechas. Vocês podem comparar o que mudaria com um lifting e com o uso de injetáveis.'
    },
    'blefaroplastia-quando-faz-sentido': {
      summary: [
        ['Pálpebras', 'O excesso de pele e as bolsas podem dar um ar de cansaço.'],
        ['Sobrancelhas', 'A posição delas também influencia o olhar.'],
        ['Recuperação', 'A técnica influencia a cicatriz e o tempo de recuperação.']
      ],
      asideTitle: 'O que pesa no olhar?',
      asideText: 'Mostre se o incômodo está na dobra da pálpebra, nas bolsas sob os olhos ou nas sobrancelhas. A Dra. Amanda examina essas regiões em conjunto.'
    },
    'recuperacao-lifting-facial': {
      summary: [
        ['Primeiros dias', 'Quem poderá ajudar em casa?'],
        ['Trabalho', 'A volta depende da sua rotina e de como você se recupera.'],
        ['Retornos', 'A cirurgiã acompanha a cicatrização.']
      ],
      asideTitle: 'Quando vou poder voltar ao trabalho?',
      asideText: 'Trabalhar de casa e voltar a atender o público podem exigir prazos diferentes. Leve à consulta as datas que precisa organizar.'
    },
    'lipoenxertia-facial': {
      summary: [
        ['Volume', 'A cirurgia usa gordura da própria pessoa.'],
        ['Contorno', 'Repor volume e reposicionar tecidos têm efeitos diferentes.'],
        ['Resultado', 'Quanto da gordura permanece varia conforme a região e a pessoa.']
      ],
      asideTitle: 'Quais áreas receberiam gordura?',
      asideText: 'Peça à Dra. Amanda que mostre onde vê perda de volume e o que espera mudar em cada região.',
      hubHref: '../../lifting-facial/',
      hubLabel: 'Ver página de rejuvenescimento facial'
    },
    'papada-contorno-cervical': {
      summary: [
        ['Gordura', 'O volume sob o queixo pode ter mais de uma causa.'],
        ['Pele', 'A flacidez interfere no contorno do pescoço.'],
        ['Perfil', 'A musculatura e a posição do queixo também contam.']
      ],
      asideTitle: 'A lipo de papada seria suficiente?',
      asideText: 'A Dra. Amanda examina o pescoço e o queixo para explicar o que pode mudar com a lipo e quando considerar o lifting.',
      hubHref: '../../lifting-facial/',
      hubLabel: 'Ver página de lifting facial e pescoço'
    },
    'cicatrizes-cirurgia-de-mama': {
      summary: [
        ['Desenho', 'A pele e a posição da aréola influenciam o formato da cicatriz.'],
        ['Cicatrização', 'A tensão na pele e os cuidados após a cirurgia também contam.'],
        ['Consulta', 'Pergunte onde a cicatriz começaria e terminaria.']
      ],
      asideTitle: 'Onde ficaria a cicatriz?',
      asideText: 'Peça para ver o traçado previsto e pergunte se ele muda conforme o quanto você deseja levantar ou reduzir as mamas.'
    },
    'como-escolher-protese-de-mama': {
      summary: [
        ['Medidas', 'A largura do tórax orienta a escolha.'],
        ['Pele', 'A cobertura da prótese varia de pessoa para pessoa.'],
        ['Formato', 'O volume em mililitros não diz quanto a mama vai se projetar.']
      ],
      asideTitle: 'Como comparar duas próteses?',
      asideText: 'Além do volume, pergunte sobre a largura e a projeção de cada modelo. A Dra. Amanda explica como essas medidas se relacionam com o seu tórax.'
    },
    'mastopexia-com-ou-sem-protese': {
      summary: [
        ['Elevação', 'Em alguns casos, é possível levantar as mamas sem prótese.'],
        ['Volume', 'A prótese pode acrescentar volume ao colo.'],
        ['Cicatriz', 'A quantidade de pele a retirar influencia o traçado.']
      ],
      asideTitle: 'Posso manter o tamanho das mamas?',
      asideText: 'A Dra. Amanda examina a pele e o volume que você já tem. Depois, explica o que mudaria com e sem prótese.'
    },
    'lipoaspiracao-ou-abdominoplastia': {
      summary: [
        ['Gordura', 'A lipoaspiração trata gordura localizada.'],
        ['Pele', 'A abdominoplastia pode retirar o excesso de pele.'],
        ['Diástase', 'O afastamento dos músculos precisa de avaliação própria.']
      ],
      asideTitle: 'Qual é a diferença no meu caso?',
      asideText: 'A Dra. Amanda examina a pele, a gordura e a parede abdominal. Pergunte como a escolha da cirurgia muda a cicatriz e a recuperação.'
    },
    'cirurgia-plastica-apos-emagrecimento': {
      summary: [
        ['Momento', 'A estabilidade do peso e a saúde influenciam a escolha da data.'],
        ['Prioridade', 'Que região mais interfere na sua rotina?'],
        ['Etapas', 'Pode ser preciso fazer mais de uma cirurgia.']
      ],
      asideTitle: 'Por onde começar depois de emagrecer?',
      asideText: 'Conte o que mais atrapalha no dia a dia e quanto tempo terá para se recuperar. A Dra. Amanda explica quais regiões podem ser tratadas em cada etapa.'
    }
  };

  const config = articles[slug];
  if (!config) return;
  root.dataset.articleModern = 'true';

  const makeElement = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };

  const hero = document.querySelector('.article-hero');
  const lead = hero?.querySelector('.lead');
  if (hero && lead && !hero.querySelector('.article-summary')) {
    const summary = makeElement('section', 'article-summary');
    summary.setAttribute('aria-label', 'Pontos principais deste conteúdo');

    config.summary.forEach(([label, copy]) => {
      const item = makeElement('div', 'article-summary-item');
      item.append(makeElement('strong', '', label), makeElement('span', '', copy));
      summary.append(item);
    });

    const jump = hero.querySelector('.am-contact-jump');
    (jump || lead).insertAdjacentElement('afterend', summary);
  }

  const aside = document.querySelector('.article-aside-card');
  if (aside) {
    const eyebrow = aside.querySelector('.eyebrow');
    const title = aside.querySelector('h2');
    const copy = aside.querySelector(':scope > p');
    const button = aside.querySelector('.btn');

    if (eyebrow) eyebrow.textContent = 'Na consulta';
    if (title) title.textContent = config.asideTitle;
    if (copy) copy.textContent = config.asideText;

    if (button && !aside.querySelector('.article-consultation-details')) {
      const details = makeElement('div', 'article-consultation-details');
      details.setAttribute('aria-label', 'Informações da consulta');
      [
        'Consulta particular · R$ 500',
        'Pix, débito ou cartão de crédito em até 2x',
        'Clínica LIV, em Pinheiros · nota fiscal disponível'
      ].forEach((text) => details.append(makeElement('span', '', text)));
      button.insertAdjacentElement('beforebegin', details);
    }

    if (button && !button.dataset.prefillIntent) {
      button.textContent = 'Conversar sobre a consulta';
      button.setAttribute('aria-label', 'Conversar sobre a consulta pelo WhatsApp');
    }

    if (config.hubHref && !aside.querySelector('.text-link')) {
      const hubLink = makeElement('a', 'text-link', config.hubLabel);
      hubLink.href = config.hubHref;
      aside.append(hubLink);
    }
  }

  let finalCta = document.querySelector('main > .cta');
  if (!finalCta) {
    const main = document.querySelector('main');
    const sourceButton = aside?.querySelector('.btn');
    if (main && sourceButton) {
      finalCta = makeElement('section', 'cta');
      const wrap = makeElement('div', 'container cta-wrap');
      const copyWrap = makeElement('div');
      copyWrap.append(makeElement('h2'), makeElement('p'));
      const finalButton = sourceButton.cloneNode(true);
      finalButton.removeAttribute('aria-label');
      wrap.append(copyWrap, finalButton);
      finalCta.append(wrap);
      const next = main.querySelector('.am-read-next');
      if (next) next.before(finalCta);
      else main.append(finalCta);
    }
  }

  if (finalCta && !finalCta.querySelector('[data-prefill-intent="recovery_return"]')) {
    const title = finalCta.querySelector('h2');
    const copy = finalCta.querySelector('p');
    const button = finalCta.querySelector('.btn');
    if (title) title.textContent = 'Consulta em Pinheiros';
    if (copy) copy.textContent = 'A Dra. Amanda atende na Clínica LIV Faria Lima, na Rua Pais Leme, 215, conjunto 710.';
    if (button && !button.dataset.prefillIntent) button.textContent = 'Conversar sobre a consulta';

    // In one column the two cards touch. Merge only identical contact options.
    const context = aside?.querySelector('.btn');
    const details = aside?.querySelector('.article-consultation-details');
    if (details && context && button && context.href === button.href &&
        context.dataset.procedure === button.dataset.procedure &&
        context.dataset.prefillIntent === button.dataset.prefillIntent) {
      details.append(makeElement('span', 'am-address', 'Rua Pais Leme, 215, conjunto 710'));
      finalCta.dataset.sameVisit = 'true';
    }
  }

  const navCta = document.querySelector('.nav-cta');
  if (navCta && !navCta.dataset.prefillIntent) navCta.textContent = 'Conversar sobre a consulta';

  const floatingCta = document.querySelector('.whatsapp-float');
  if (floatingCta && !floatingCta.dataset.prefillIntent) {
    floatingCta.textContent = 'Conversar sobre a consulta';
    floatingCta.setAttribute('aria-label', 'Conversar sobre a consulta pelo WhatsApp');
  }

  document.querySelectorAll('a[data-track="whatsapp"]').forEach((link) => {
    if (link.dataset.prefillIntent && link.textContent.trim()) link.setAttribute('aria-label', link.textContent.trim() + ' pelo WhatsApp');
    let locationName = 'article';
    if (link.matches('.nav-cta')) locationName = 'navigation';
    else if (link.closest('.article-aside-card')) locationName = 'article_context';
    else if (link.closest('main > .cta')) locationName = 'article_final';
    else if (link.matches('.whatsapp-float')) locationName = 'floating';
    link.dataset.ctaLocation = locationName;
  });
})();
