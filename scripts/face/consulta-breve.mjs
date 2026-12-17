// Short answers complement the full visit, without replacing the clinical content or the route to it.
const visits = {
  inicio: "Se a sua dúvida é sobre a cicatriz, por exemplo, a Dra. Amanda mostra onde ela ficaria. Vocês também conversam sobre os primeiros dias em casa e quando você poderia voltar ao trabalho.",
  "dra-amanda-schroeder": "Se estiver em dúvida entre duas opções, a Dra. Amanda compara com você o que mudaria em cada uma, onde ficariam as cicatrizes e como seriam os primeiros dias em casa.",
  procedimentos: "Você pode começar contando o que gostaria de mudar e o que faz questão de manter. Se houver mais de uma opção, vale perguntar o que cada uma deixaria como está.",
  "avaliacao-facial": "Um bom começo é mostrar o que você percebe no espelho e o que aparece nas fotos. A Dra. Amanda observa seu rosto em repouso e em movimento e explica o que cada tratamento alcança.",
  blefaroplastia: "Você pode mostrar em que momento percebe o peso nas pálpebras. A Dra. Amanda examina também as sobrancelhas e explica o que mudaria se operasse apenas as pálpebras.",
  "lifting-facial": "Se o que incomoda é o contorno do rosto, vale perguntar o que mudaria no pescoço com a mesma cirurgia. A Dra. Amanda compara as possibilidades depois de examinar as duas regiões.",
  "lifting-cervical": "A Dra. Amanda examina o pescoço em repouso e em movimento. Se o que incomoda aparece mais quando você fala ou baixa a cabeça, vale mostrar isso na consulta.",
  "lipo-de-papada": "A Dra. Amanda examina a pele e o volume sob o queixo. Você pode perguntar como ficaria a pele se a cirurgia retirasse apenas a gordura.",
  "lip-lifting": "Você pode mostrar quanto dos dentes aparece quando fala ou sorri. Se já fez preenchimento, conte quando foi e o que achou do efeito.",
  injetaveis: "Você pode mostrar quais linhas incomodam quando sorri e que expressão gostaria de preservar. Se já fez algum tratamento, conte do que gostou e o que faria diferente.",
  otoplastia: "Algumas pessoas se incomodam mais com a distância entre a orelha e a cabeça. Outras, com a diferença entre os dois lados. A Dra. Amanda examina cada orelha e conversa sobre o que pode mudar.",
  "otoplastia-adulto": "Se você usa óculos, capacete ou fones no trabalho, conte isso na consulta. Além de examinar as orelhas, a Dra. Amanda conversa sobre como organizar a volta à rotina.",
  "otoplastia-infantil": "A Dra. Amanda ouve a criança e os responsáveis. A família pode perguntar como seriam os cuidados em casa e quando a criança poderia voltar às aulas e às brincadeiras.",
  mama: "Se você quer levantar as mamas, mas gosta do tamanho que elas têm hoje, diga isso à Dra. Amanda. Vocês podem conversar sobre quanto do volume dá para manter.",
  mastopexia: "Se quer levantar as mamas sem aumentar o tamanho, diga isso à Dra. Amanda. Ela explica o que pode fazer com o tecido da própria mama e onde ficariam as cicatrizes.",
  "mastopexia-com-protese": "Você pode pedir para comparar a cirurgia com e sem prótese. A Dra. Amanda explica como o peso do implante e a quantidade de pele entram nessa escolha.",
  "protese-de-mama": "Uma referência de tamanho ajuda a começar a conversa. A Dra. Amanda mede o tórax e explica por que duas próteses com o mesmo volume podem ter formatos diferentes.",
  "mamoplastia-redutora": "Fale sobre o que o peso das mamas dificulta, como correr ou encontrar um sutiã confortável. A partir do exame, vocês conversam sobre o volume que gostaria de manter.",
  "contorno-corporal": "Mostre a região que mais incomoda e conte o que mudou depois de uma gestação ou de uma mudança de peso, se for o caso. A Dra. Amanda explica o que é pele em excesso e o que é gordura localizada.",
  abdominoplastia: "Se você já fez uma cesárea, pode perguntar como a cicatriz atual entraria no planejamento. A Dra. Amanda examina o abdômen e conversa sobre a nova cicatriz e a recuperação.",
  lipoaspiracao: "Mostre quais regiões gostaria de tratar. Além de avaliar a gordura localizada, a Dra. Amanda examina a pele e explica os limites da lipoaspiração.",
  "pos-bariatrica": "Se a pele em excesso incomoda em mais de uma região, conte qual delas mais atrapalha no dia a dia. Depois do exame, vocês conversam sobre qual tratar primeiro e por quê.",
  braquioplastia: "Se quiser saber se a cicatriz ficaria à mostra, conte que tipo de blusa costuma usar. A Dra. Amanda explica a extensão e a posição da cicatriz no seu caso.",
  ninfoplastia: "Não. Para marcar um horário, basta falar com a equipe. Você pode deixar para explicar o que incomoda pessoalmente, em uma consulta reservada.",
  "quanto-custa-blefaroplastia-sao-paulo": "A Dra. Amanda examina as pálpebras de cima e de baixo. Pergunte o que mudaria no seu olhar e no orçamento se a cirurgia fosse só nas de cima.",
  "quanto-custa-lifting-facial-sao-paulo": "Uma diferença entre dois orçamentos pode estar nas regiões incluídas. Pergunte se o plano abrange o pescoço e quais cuidados estão previstos depois da alta.",
  "quanto-custa-cirurgia-plastica-mama-sao-paulo": "Leve as propostas que quiser comparar. A Dra. Amanda explica se elas preveem a mesma cirurgia e o que muda no planejamento com ou sem prótese.",
  "quanto-custa-cirurgia-plastica-corporal-sao-paulo": "Quando há mais de uma região em discussão, vale perguntar o que seria feito na mesma cirurgia e o que ficaria para outra etapa. A equipe pode detalhar os custos de cada uma.",
  "quanto-custa-cirurgia-plastica-facial-sao-paulo": "Você pode começar mostrando o que mudou no seu rosto. Depois do exame, a Dra. Amanda explica quais regiões precisariam de tratamento e o que isso muda no orçamento.",
  "quanto-custa-lifting-cervical-sao-paulo": "Você pode perguntar se a cirurgia seria só no pescoço ou se incluiria o contorno do rosto. A equipe explica o que entra no orçamento de cada opção.",
};

// One example the reader can bring to a consultation. Articles with their own
// questions beside the gallery or a dedicated checklist need no extra prompt.
const reading = {
  conteudos: ["Por onde começar?",
    "Se você ainda não sabe o nome da cirurgia, pode começar pela região que mais incomoda. Na consulta, a Dra. Amanda ajuda a comparar as alternativas."],
  "blefaroplastia-quando-faz-sentido": ["Sobre o formato dos olhos",
    "O que mudaria no meu olhar se eu operasse só as pálpebras? E o que continuaria igual?"],
  "botox-preenchimento-bioestimulador": ["Sobre tratamentos anteriores",
    "Já fiz um preenchimento. O produto usado e a data da aplicação mudam as opções que tenho agora?"],
  "cicatrizes-cirurgia-de-mama": ["Sobre cicatrizes antigas",
    "Tenho uma cicatriz de outra cirurgia que me incomoda. O que ela pode dizer sobre a minha cicatrização?"],
  "cirurgia-plastica-apos-emagrecimento": ["Sobre o intervalo entre cirurgias",
    "Se eu precisar de duas cirurgias, o que vocês vão avaliar na recuperação da primeira antes de marcar a segunda?"],
  "como-escolher-cirurgiao-plastico": ["Se as indicações forem diferentes",
    "Recebi duas propostas de cirurgia. O que levou você a recomendar essa técnica no meu caso e o que mudaria se eu escolhesse a outra?"],
  "como-escolher-protese-de-mama": ["Sobre o formato da prótese",
    "Se duas próteses têm o mesmo volume, o que muda no formato das mamas quando uma delas é mais larga?"],
  "como-se-preparar-cirurgia-plastica": ["Sobre a ajuda em casa",
    "Nos primeiros dias em casa, em quais tarefas vou precisar de ajuda? Por quanto tempo?"],
  "cuidados-cicatrizacao-cirurgia": ["Sobre os retornos",
    "Como vamos acompanhar a cicatriz e quais mudanças devo comunicar à equipe antes do próximo retorno?"],
  "lifting-facial-ou-injetaveis": ["Sobre os limites dos injetáveis",
    "O que um injetável poderia mudar na região que me incomoda? Em que ponto faria sentido discutir cirurgia?"],
  "lip-lifting-ou-preenchimento-labial": ["Sobre a duração de cada opção",
    "Quanto tempo costuma durar o efeito de cada opção? E se eu decidir não repetir o preenchimento?"],
  "lipoenxertia-facial": ["Sobre a retirada de gordura",
    "De onde viria a gordura usada no rosto? Como seria a recuperação dessa outra região?"],
  "minilifting-lifting-facial-deep-plane": ["Sobre as cicatrizes do lifting",
    "Onde ficariam as cicatrizes com cada técnica? Elas poderiam aparecer quando eu prender o cabelo?"],
  "naturalidade-envelhecimento": ["Sobre uma foto antiga",
    "Gosto de como meu rosto aparece nesta foto. Que diferenças você percebe hoje e quais delas seria possível tratar?"],
  "otomodelacao-ou-otoplastia": ["Sobre a posição das orelhas",
    "O que muda na posição e nas dobras das minhas orelhas com cada alternativa?"],
  "recuperacao-blefaroplastia": ["Sobre os primeiros dias em casa",
    "Uso lentes de contato e passo o dia no computador. Como posso me organizar para os primeiros dias depois da cirurgia?"],
  "recuperacao-lifting-cervical": ["Sobre a volta à rotina",
    "Quando poderei dirigir e retomar as atividades que exigem movimentar o pescoço?"],
  "recuperacao-lifting-facial": ["Sobre o inchaço",
    "O que costuma mudar entre o primeiro retorno e a volta ao trabalho? Como vamos acompanhar o inchaço?"],
};

// The first link explained the visit already. A later question can help the
// reader prepare for it without repeating the next section about the team.
const preparation = {
  "avaliacao-facial": "Uma foto antiga em que você goste do seu sorriso pode ajudar a mostrar à Dra. Amanda o que você quer preservar.",
  "quanto-custa-blefaroplastia-sao-paulo": "Se já passou por uma cirurgia nos olhos ou nas pálpebras, leve os registros que tiver e conte como foi a recuperação.",
  "quanto-custa-lifting-facial-sao-paulo": "Se já fez preenchimento ou outro tratamento no rosto, anote quando foi e em quais regiões. Leve também as dúvidas que ficaram sobre o orçamento.",
  "quanto-custa-cirurgia-plastica-corporal-sao-paulo": "Se precisar organizar as férias ou a ajuda em casa, anote quais tarefas fazem parte da sua rotina. Fica mais fácil conversar sobre o tempo de afastamento.",
  "quanto-custa-cirurgia-plastica-mama-sao-paulo": "Se já usa prótese e tem o cartão do implante, leve-o. Também pode levar exames recentes das mamas e as dúvidas que ficaram sobre a cirurgia.",
};

// The photograph is a starting point for a question, never a prediction.
const photographs = {
  inicio: "Você pode mostrar a foto à Dra. Amanda e apontar o detalhe que chamou sua atenção. Se foi o contorno do rosto, por exemplo, pergunte o que seria possível mudar no seu caso e o que ficaria igual.",
  avaliacao: "Vale mostrar qual detalhe da foto você gostaria de discutir e qual traço do seu rosto quer preservar. A Dra. Amanda observa também como sua expressão muda quando você sorri.",
  palpebras: "Se o olhar parece diferente, pergunte quais regiões foram operadas. A posição das sobrancelhas também entra na avaliação de quem pensa em operar as pálpebras.",
  cervical: "Uma foto de perfil pode ajudar a mostrar o contorno que incomoda você. A Dra. Amanda examina a pele e o volume sob o queixo para discutir o seu caso.",
  lifting: "Se foi a linha da mandíbula que chamou sua atenção, vale perguntar se o caso incluiu o pescoço. Uma foto sozinha não esclarece essa diferença.",
  corpo: "Nesta comparação, as mamas e o abdômen foram operados juntos. Se a sua dúvida é sobre uma região só, pergunte o que mudaria com a cirurgia isolada.",
};

function answer(title, text, href, label, group = "") {
  const link = href ? `<a href="${href}">${label} <span aria-hidden="true">→</span></a>` : "";
  return `<details class="am-answer${group ? " " + group : ""}"><summary>${title}</summary><div class="am-reply"><p>${text}</p>${link}</div></details>`;
}

function guideQuestion(main, key) {
  if (!reading[key]) return main;
  const [topic, text] = reading[key];
  const index = key === "conteudos";
  const box = answer(topic, index ? text : "“" + text + "”",
    "/#consulta", "Como funciona a primeira consulta", "am-reading");
  // Keep the question with the article, ahead of references and related pages.
  // The final contact invitation stays separate and unchanged.
  const end = index ? /<section class="cl-final"/ : /<(?:details|section) class="article-(?:references|related)"/;
  if (!end.test(main)) throw new Error("Não foi possível situar a pergunta em " + key);
  const prompt = index ? box : '<div class="am-prompt"><span>Para perguntar na consulta</span>' + box + '</div>';
  return main.replace(end, tag => prompt + tag);
}

function continuity(main, key) {
  if (!main.includes('id="consulta"') || main.includes('class="visit-care"') || key === "injetaveis") return main;
  const care = key === "otoplastia-infantil"
    ? "Se houver cirurgia, a Dra. Amanda opera e acompanha a criança nos retornos."
    : "Se houver cirurgia, é a Dra. Amanda quem opera e acompanha você nos retornos.";
  // When the introduction already names the surgeon, keep the reminder only
  // for visitors who landed directly on the consultation.
  const before = main.split('id="consulta"')[0];
  const covered = /(?:opera|faz a cirurgia|realiza (?:a cirurgia(?: no hospital)?|o procedimento)) e acompanha|Quem vai me operar\?/i;
  const direct = covered.test(before.replace(/\s+/g, " ")) ? " am-direct" : "";
  return main.replace(/(<section\b[^>]*id="consulta"[^>]*>[\s\S]*?<\/p>)/, block =>
    block + `<p class="am-care${direct}">${care}</p>`);
}

const questionLink = /<a\b([^>]*\bhref="([^"]*#(?:consulta|etapas))"[^>]*)>\s*(Como é a consulta\?|Entender como funciona a avaliação|Entender a consulta com a família|Como solicitar avaliação)[\s\S]*?<\/a\s*>/g;

// Only editorial questions expand in place. Menu links, price and contact actions
// keep their original destinations. No script or event tracking is needed.
export function briefVisit(file, html) {
  if (file === "privacidade/index.html") return html;
  const key = file.split("/").at(-2) || "inicio";
  return html.replace(/<main\b[^>]*>[\s\S]*?<\/main>/, main => {
    // One local jump to the existing options. Keep procedure, return and
    // first-consultation links distinct, with their original attribution.
    if (main.includes('<aside class="article-aside">') && main.includes('<header class="article-hero container">')) {
      main = main.replace('<aside class="article-aside">','<aside class="article-aside" id="contato-artigo" tabindex="-1">')
        .replace('</p>', '</p><a class="am-contact-jump" href="#contato-artigo">Ver opções de contato <span aria-hidden="true">↓</span></a>');
    }
    const gallery = main.match(/<section class="cg[^"]*" data-group="([^"]+)"/)?.[1];
    let answered = false;
    main = main.replace(questionLink, (original, attrs, href, label) => {
      if (attrs.includes('class="cg-next"')) {
        if (!photographs[gallery]) throw new Error("Galeria sem contexto em " + file);
        return answer("E no meu caso?", photographs[gallery], href, "Ver como é a avaliação", "am-photo-question");
      }
      if (answered) {
        if (attrs.includes('class="cg-route"')) {
          // The full visit follows the short biography directly on these pages.
          if (key === "procedimentos" || main.includes('class="cg-bio"')) {
            return original.replace(label, "Ver a avaliação").replace("→", "↓");
          }
          if (!preparation[key]) throw new Error("Segunda pergunta sem contexto em " + file);
          return answer("O que levar à consulta?", preparation[key], href, "Ver detalhes da consulta", "am-bio-question");
        }
        if (key === "dra-amanda-schroeder") {
          return answer("E se eu já tiver um orçamento?", "Pode trazê-lo. A Dra. Amanda explica se as propostas incluem os mesmos procedimentos e por que pode haver diferenças entre elas.", href, "Ver detalhes da consulta");
        }
        return original;
      }
      if (!visits[key]) throw new Error("Consulta sem contexto em " + file);
      answered = true;
      const title = key === "otoplastia-infantil" ? "O que a família pode perguntar?" :
        key === "otoplastia-adulto" ? "Como planejar a volta ao trabalho?" :
        key === "ninfoplastia" ? "Preciso enviar fotos?" : "Como é a consulta?";
      const details = href === "#etapas" ? "Ver as etapas da avaliação" :
        key === "inicio" || key === "dra-amanda-schroeder" ? "Ver valor e dúvidas frequentes" : "Ver detalhes da avaliação";
      return answer(title, visits[key], href, details, attrs.includes("cg-route") ? "am-bio-question" : "");
    });
    if (!answered && ["braquioplastia", "lip-lifting", "pos-bariatrica"].includes(key)) {
      const prompt = answer("Como é a consulta?", visits[key], "#consulta", "Ver detalhes da avaliação", "am-reading");
      main = main.replace(/<section\b[^>]*id="indicacoes"[^>]*>/, tag => prompt + tag);
    }
    return continuity(guideQuestion(main, key), key);
  });
}
