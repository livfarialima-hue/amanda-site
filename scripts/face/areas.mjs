// Os endereços e a identificação de cada página vêm do site, sem dados do visitante.
export const areaRoutes = {
  mama: "/mama/",
  "contorno-corporal": "/contorno-corporal/",
  "custos-mama": "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/",
  "custos-corpo": "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/",
  procedimentos: "/procedimentos/",
};

const icons = {
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  up: '<path d="M12 21V3m-7 7 7-7 7 7"/>',
  out: '<path d="M5 19 19 5M5 5h14v14"/>',
  down: '<path d="M12 3v17m-6-6 6 6 6-6"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  menu: '<path d="M2 6h20M2 12h20M2 18h20"/>',
  map: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  wa: '<path d="M4 17a10 10 0 1 1 3 3l-5 1.5Z"/><path stroke="none" fill="currentColor" d="M8 6.7C5 8 7.4 12.7 10.2 15s6.4 3.5 7.4.7c.4-1-.3-1.2-1.3-1.7l-1.7-.8c-.5-.2-.8-.1-1.2.4l-.9 1c-.9.2-4-2.7-4.1-3.7l.8-.9c.5-.5.2-1-.1-1.7-.6-1.5-.8-2.4-2.2-1.8Z"/>',
  play: '<path stroke="none" fill="currentColor" d="M7 4v16l13-8z"/>',
  plus: '<path d="M3 12h18M12 3v18"/>',
};
function icon(name, size) {
  if (!Object.hasOwn(icons, name)) throw Error("Ícone ausente: " + name);
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

const topics = {
  mama: "cirurgia de mama",
  "contorno-corporal": "cirurgia de contorno corporal",
  "custos-mama": "cirurgia de mama",
  "custos-corpo": "cirurgia de contorno corporal",
  procedimentos: "cirurgia plástica",
};

function contact(name, procedure, kind, location, style) {
  const area = topics[name];
  const options = {
    agenda: [
      "Pedir horários",
      `Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre ${area}.`,
    ],
    duvida: [
      "Tirar uma dúvida",
      `Olá! Gostaria de tirar uma dúvida com a equipe da Dra. Amanda sobre ${area}.`,
    ],
    custos: [
      "Perguntar sobre custos",
      `Olá! Gostaria de entender o que está incluído no orçamento de uma ${area} com a Dra. Amanda.`,
    ],
    intima: [
      "Tirar uma dúvida",
      "Olá! Gostaria de tirar uma dúvida com a equipe sobre a primeira consulta com a Dra. Amanda.",
    ],
    injetaveis: [
      "Tirar uma dúvida",
      "Olá! Gostaria de tirar uma dúvida com a equipe da Dra. Amanda sobre tratamentos sem cirurgia.",
    ],
  };
  const [label, message] = options[kind];
  const chat = kind === "agenda" ? "agenda" : kind === "custos" ? "preco" : "equipe";
  const intent = kind === "custos" ? "price_planning" : "consultation";
  const cls = style === "textlink" ? style : "btn " + style;
  return `<a class="${cls}" data-chat="${chat}" data-track="whatsapp" data-procedure="${procedure}" data-cta-location="${location}" data-prefill-intent="${intent}" href="https://wa.me/5511961957144?text=${encodeURIComponent(message)}">${icon("wa", 20)}${label}</a>`;
}

// A mesma página agora hospeda a demonstração. Reusar as legendas, imagens e
// ressalvas originais do caso combinado, sem criar outra rota ou cópia de mídia.
function originalCase(source, id) {
  const section = source.match(/<section\b[^>]*id="(resultados|caso-real)"[^>]*>[\s\S]*?<\/section>/);
  if (section?.[1] !== id || !section[0].includes('class="cv-body-results-note"'))
    throw Error("Contexto do caso ausente em " + id);
  return section[0]
    .slice(section[0].indexOf(">") + 1, -10)
    .replaceAll('src="../campanhas/', 'src="/campanhas/')
    .replace(/<p class="cv-swipe-hint">[^<]*<\/p>/, "");
}
export function renderArea(name, source, read) {
  const procedure = source.match(/<html[^>]*data-procedure="([\w-]+)"/)?.[1];
  if (!procedure) throw Error("Código de página ausente: " + name);
  const costs = name.startsWith("custos-");
  const second = costs ? "custos sticky_price_planning primary" : "duvida sticky_question outline";
  const dock = `<div id="contactbar" class="dock" hidden><!-- contato ${second} --><!-- contato agenda sticky ${costs ? "outline" : "primary"} --></div>`;
  return read(name + ".inc")
    .replace("<!-- rodape-institucional -->", () => read("rodape-institucional.inc"))
    .replace("<!-- barra-institucional -->", dock)
    .replace(/<!-- (acompanhamento|guia-pagamento|guia-lista) -->/g, (_, part) => read(part + ".inc"))
    .replace(/<!-- caso (resultados|caso-real) -->/g, (_, id) => originalCase(source, id))
    .replace(/<!-- contato (\w+) (\w+) ([\w -]+?) -->/g, (_, kind, location, style) =>
      contact(name, procedure, kind, location, style),
    )
    .replace(/<!-- icone (\w+) (\d+) -->/g, (_, symbol, size) => icon(symbol, size));
}
