import assert from "node:assert/strict";
import test from "node:test";
import {
  cameFromWebsite,
  getRecommendedSiteResource,
} from "./site-content.mjs";

const RESEARCH_CONVERSATION = [
  { role: "assistant", text: "Você está começando a pesquisar?" },
  { role: "patient", text: "Sim, ainda estou pesquisando." },
];

test("a personal appearance concern receives conversation before an unsolicited article", () => {
  const input = {procedure: "lifting_cervical", referenceCategory: "whatsapp_uncoded",
    recentConversation: RESEARCH_CONVERSATION, currentMessage: "Minha papada me incomoda e estou acima do peso."};
  assert.equal(getRecommendedSiteResource(input), null);
  assert.match(getRecommendedSiteResource({...input, currentMessage: input.currentMessage + " Pode mandar um artigo sobre papada?"}).url, /papada-contorno-cervical/);
  for (const currentMessage of ["Meu olhar parece cansado e tenho bolsas", "Emagreci muito depois da bariátrica", "Tenho gordura na papada", "Quero melhorar o contorno do rosto"]) {
    assert.equal(getRecommendedSiteResource({...input,currentMessage}),null,currentMessage);
  }
});

test("offers the complete procedure page after the first meaningful exchange", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: "blefaroplastia",
      referenceCategory: "whatsapp_uncoded",
      recentConversation: RESEARCH_CONVERSATION,
      currentMessage: "Quero conhecer melhor",
    }),
    {
      title: "Blefaroplastia",
      url: "https://draamandaschroeder.com.br/blefaroplastia/",
      context:
        "Página completa do procedimento, com explicações, consulta, recuperação, dúvidas e casos reais com antes e depois.",
    },
  );
});

test("does not offer a site link routinely in the first response", () => {
  assert.equal(
    getRecommendedSiteResource({
      procedure: "blefaroplastia",
      referenceCategory: "meta_uncoded",
      recentConversation: [],
      currentMessage: "Quero saber mais sobre blefaroplastia",
    }),
    null,
  );
});

test("does not treat the ad template as a meaningful patient reply", () => {
  assert.equal(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "meta_coded",
      recentConversation: [
        {
          role: "patient",
          text:
            "Ol\u00e1! Quero saber sobre lifting facial com a Dra. Amanda. " +
            "Ref. M26F01W-C06H01",
          templateId: "procedure_evaluation_v1",
        },
        {
          role: "assistant",
          text:
            "Eu sou a Bruna. O que seria mais \u00fatil entender primeiro?",
        },
      ],
      currentMessage: "Como funciona a avalia\u00e7\u00e3o?",
    }),
    null,
  );
});

test("offers the procedure page after the first real research reply", () => {
  assert.equal(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "meta_coded",
      recentConversation: [
        {
          role: "patient",
          text:
            "Ol\u00e1! Quero saber sobre lifting facial com a Dra. Amanda. " +
            "Ref. M26F01W-C06H01",
          templateId: "procedure_evaluation_v1",
        },
        {
          role: "assistant",
          text:
            "Eu sou a Bruna. O que seria mais \u00fatil entender primeiro?",
        },
      ],
      currentMessage: "Estou come\u00e7ando a pesquisar.",
    })?.url,
    "https://draamandaschroeder.com.br/lifting-facial/",
  );
});

test("blocks proactive links during price, scheduling and closing turns", () => {
  for (const currentMessage of [
    "Qual \u00e9 o valor da cirurgia?",
    "Quais hor\u00e1rios voc\u00eas t\u00eam amanh\u00e3?",
    "Vou pensar e depois entro em contato.",
  ]) {
    assert.equal(
      getRecommendedSiteResource({
        procedure: "lifting_facial",
        referenceCategory: "meta_coded",
        recentConversation: RESEARCH_CONVERSATION,
        currentMessage,
      }),
      null,
      currentMessage,
    );
  }
});

test("answers a direct request for the site even in the first response", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: "blefaroplastia",
      referenceCategory: "whatsapp_uncoded",
      recentConversation: [],
      currentMessage: "Qual é o link da página de blefaroplastia?",
    }),
    {
      title: "Blefaroplastia",
      url: "https://draamandaschroeder.com.br/blefaroplastia/",
      context:
        "Página completa do procedimento, com explicações, consulta, recuperação, dúvidas e casos reais com antes e depois.",
    },
  );
});

test("routes a results request directly to the educational before-and-after section", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "google_coded",
      recentConversation: RESEARCH_CONVERSATION,
      currentMessage: "Tem fotos de antes e depois?",
    }),
    {
      title: "Resultados reais de lifting facial",
      url: "https://draamandaschroeder.com.br/lifting-facial/#resultados",
      context:
        "Seção com casos reais e antes e depois em contexto educativo, sem garantia de resultado semelhante.",
    },
  );
});

test("an explicit request opens the selector without claiming a specific case", () => {
  for (const referenceCategory of ["whatsapp_uncoded", "instagram", "meta_coded", "site_page"]) {
    for (const currentMessage of ["Tem antes e depois?", "Antes/depois", "Tem fotos dos resultados?", "Quero ver casos reais", "Posso ver alguns resultados?", "Tem fotos das pacientes?", "Vi o Instagram, tem antes/depois?", "Tem fotos de outras pacientes?", "Vi o anúncio, vcs têm foto do antes e do depois?", "Quero ver o antes e o depois"]) {
      const result = getRecommendedSiteResource({ referenceCategory, currentMessage });
      assert.equal(result?.url, "https://draamandaschroeder.com.br/procedimentos/#resultados", currentMessage);
      assert.equal(result.scope, "directory");
    }
  }
  const other = getRecommendedSiteResource({procedure: "ninfoplastia", currentMessage: "Quero ver antes e depois"});
  assert.equal(other.scope, "directory");
  assert.doesNotMatch(other.title, /ninfoplastia/i);
});

test("combined surgery is named explicitly even for a single area request", () => {
  for (const procedure of ["contorno_corporal", "mastopexia", "protese_mama", "mamoplastia_redutora", "abdominoplastia"]) {
    const item = getRecommendedSiteResource({procedure, currentMessage: "Tem antes e depois?"});
    assert.equal(item.url, "https://draamandaschroeder.com.br/mama/#resultados");
    assert.match(item.context, /combinado.*18 anos.*isolada/i);
  }
});

test("a referral, a refusal or a care question is not permission to send photos", () => {
  for (const currentMessage of ["Vim do Instagram", "Ref. M26F01W-C06H01", "Quais cuidados antes e depois da cirurgia?", "Não quero antes e depois", "Tem antes e depois? Sem link, por favor.", "Posso mandar uma foto minha?", "Já vi o antes e depois no site", "Gostei do antes e depois", "Não me manda fotos", "Posso ver os resultados dos meus exames?", "Tem resultados naturais?", "O que precisa fazer antes e depois?", "Posso mandar meu antes e depois?", "Fiz um lifting, posso mandar fotos de antes e depois?", "O que posso tomar antes e depois da cirurgia?", "Preciso suspender a medicação antes e depois?"]) {
    assert.equal(getRecommendedSiteResource({currentMessage, procedure:"lifting_facial", referenceCategory:"meta_coded"}), null, currentMessage);
  }
});

test("selects a specific recovery article instead of the generic procedure page", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "meta_coded",
      recentConversation: RESEARCH_CONVERSATION,
      currentMessage: "Tenho dúvidas sobre o tempo de recuperação",
    }),
    {
      title: "Recuperação do lifting facial e cervical",
      url: "https://draamandaschroeder.com.br/conteudos/recuperacao-lifting-facial/",
      context:
        "Leitura educativa sobre edema, rotina, apoio e retornos na recuperação.",
    },
  );
});

test("selects a comparison article when the patient is deciding between approaches", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "google_coded",
      recentConversation: RESEARCH_CONVERSATION,
      currentMessage: "Qual a diferença entre lifting e preenchimento?",
    }),
    {
      title: "Lifting facial ou procedimentos injetáveis",
      url: "https://draamandaschroeder.com.br/conteudos/lifting-facial-ou-injetaveis/",
      context:
        "Comparação educativa entre cirurgia e procedimentos injetáveis, sem substituir a avaliação.",
    },
  );
});

test("prefers the complete procedure page over the generic consultation article", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "meta_coded",
      recentConversation: RESEARCH_CONVERSATION,
      currentMessage: "Como funciona a avaliação para lifting facial?",
    }),
    {
      title: "Lifting facial",
      url: "https://draamandaschroeder.com.br/lifting-facial/",
      context:
        "Página completa do procedimento, com explicações, consulta, recuperação, dúvidas e casos reais com antes e depois.",
    },
  );
});

test("routes explicitly requested educational material to the matching topic", () => {
  const cases = [
    [
      "blefaroplastia",
      "Meu olhar parece cansado e tenho bolsas",
      "/conteudos/blefaroplastia-quando-faz-sentido/",
    ],
    [
      "lipo_papada",
      "Minha dúvida é sobre papada e contorno do pescoço",
      "/conteudos/papada-contorno-cervical/",
    ],
    [
      "abdominoplastia",
      "Qual a diferença entre lipo e abdominoplastia?",
      "/conteudos/lipoaspiracao-ou-abdominoplastia/",
    ],
    [
      "mastopexia",
      "Mastopexia precisa de prótese ou silicone?",
      "/conteudos/mastopexia-com-ou-sem-protese/",
    ],
    [
      "protese_mama",
      "Como escolher o tamanho da prótese?",
      "/conteudos/como-escolher-protese-de-mama/",
    ],
    [
      "mamoplastia_redutora",
      "Como fica a cicatriz na mama?",
      "/conteudos/cicatrizes-cirurgia-de-mama/",
    ],
    [
      "contorno_corporal",
      "Emagreci muito depois da bariátrica",
      "/conteudos/cirurgia-plastica-apos-emagrecimento/",
    ],
    [
      "avaliacao_facial",
      "Qual a diferença entre botox e preenchimento?",
      "/conteudos/botox-preenchimento-bioestimulador/",
    ],
    [
      "lifting_facial",
      "Tenho dúvida sobre enxerto de gordura no rosto",
      "/conteudos/lipoenxertia-facial/",
    ],
    [
      "lifting_facial",
      "Tenho medo de ficar com resultado artificial",
      "/conteudos/naturalidade-envelhecimento/",
    ],
    [
      "otoplastia",
      "Tenho tendência a queloide e penso na cicatriz",
      "/conteudos/cuidados-cicatrizacao-cirurgia/",
    ],
    [
      "abdominoplastia",
      "Tenho medo da cirurgia e queria entender a segurança",
      "/conteudos/seguranca-cirurgia-plastica/",
    ],
    [
      null,
      "Como funciona a consulta de cirurgia plástica?",
      "/conteudos/consulta-cirurgia-plastica/",
    ],
  ];

  for (const [procedure, currentMessage, expectedPath] of cases) {
    const resource = getRecommendedSiteResource({
      procedure,
      referenceCategory: "google_coded",
      recentConversation: RESEARCH_CONVERSATION,
      currentMessage: currentMessage + " Pode mandar um material sobre isso?",
    });

    assert.equal(
      resource?.url,
      `https://draamandaschroeder.com.br${expectedPath}`,
      currentMessage,
    );
  }
});

test("does not proactively offer the site to people who came from it", () => {
  for (const referenceCategory of [
    "site_cta",
    "site_page",
    "site_uncoded",
  ]) {
    assert.equal(cameFromWebsite(referenceCategory), true);
    assert.equal(
      getRecommendedSiteResource({
        procedure: "blefaroplastia",
        referenceCategory,
        recentConversation: RESEARCH_CONVERSATION,
        currentMessage: "Estou pesquisando como funciona a avaliação",
      }),
      null,
    );
  }
});

test("does not send a second proactive site link", () => {
  assert.equal(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "meta_uncoded",
      recentConversation: [
        {
          role: "assistant",
          text: "Veja https://draamandaschroeder.com.br/lifting-facial/",
        },
        { role: "patient", text: "Entendi, obrigada." },
      ],
      currentMessage: "Tenho um pouco de medo da recuperação",
    }),
    null,
  );
});

test("allows a different specific resource after an explicit request for more material", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "meta_uncoded",
      recentConversation: [
        {
          role: "assistant",
          text: "Veja https://draamandaschroeder.com.br/lifting-facial/",
        },
        { role: "patient", text: "Li a página." },
      ],
      currentMessage: "Você tem algum material sobre a recuperação?",
    }),
    {
      title: "Recuperação do lifting facial e cervical",
      url: "https://draamandaschroeder.com.br/conteudos/recuperacao-lifting-facial/",
      context:
        "Leitura educativa sobre edema, rotina, apoio e retornos na recuperação.",
    },
  );
});

test("allows the results anchor when the patient explicitly asks for it", () => {
  assert.equal(
    getRecommendedSiteResource({
      procedure: "lifting_facial",
      referenceCategory: "whatsapp_uncoded",
      recentConversation: [
        {
          role: "assistant",
          text: "Veja https://draamandaschroeder.com.br/lifting-facial/",
        },
      ],
      currentMessage: "Pode mandar o link com os antes e depois?",
    })?.url,
    "https://draamandaschroeder.com.br/lifting-facial/#resultados",
  );
});

test("offers the general doctor page when the procedure is still unknown", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: "procedimento_inexistente",
      referenceCategory: "whatsapp_uncoded",
      recentConversation: RESEARCH_CONVERSATION,
      currentMessage: "Ainda não sei qual procedimento",
    }),
    {
      title: "Dra. Amanda Schroeder",
      url: "https://draamandaschroeder.com.br/",
      context:
        "Página geral com formação, foco de atuação, clínica e acesso aos procedimentos.",
    },
  );
});

test("offers the general doctor page to a direct lead without a procedure", () => {
  assert.deepEqual(
    getRecommendedSiteResource({
      procedure: null,
      referenceCategory: "whatsapp_uncoded",
      recentConversation: RESEARCH_CONVERSATION,
      currentMessage: "Vim pela Dra. Amanda",
    }),
    {
      title: "Dra. Amanda Schroeder",
      url: "https://draamandaschroeder.com.br/",
      context:
        "Página geral com formação, foco de atuação, clínica e acesso aos procedimentos.",
    },
  );
});
