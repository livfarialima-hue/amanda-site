(function () {
  'use strict';

  var journeys = {
    'otoplastia-infantil': {
      actionLabel: 'Entender a avaliação',
      reference: 'OT02',
      message: 'Olá! Tenho interesse em otoplastia para criança ou adolescente com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.\n\nRef. OT02'
    },
    'otoplastia-adulto': {
      actionLabel: 'Entender a avaliação',
      reference: 'OT01',
      message: 'Olá! Tenho interesse em otoplastia em adultos com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.\n\nRef. OT01'
    }
  };

  function prepareWhatsAppJourney() {
    var procedure = document.documentElement.dataset.procedure || '';
    var journey = journeys[procedure];
    if (!journey) return;

    document.querySelectorAll('a[data-track="whatsapp"][data-procedure="' + procedure + '"]').forEach(function (link) {
      try {
        var url = new URL(link.href, window.location.href);
        if ((procedure === 'otoplastia-adulto' && /^(adult_times|adult_cost)$/.test(link.dataset.prefillIntent)) ||
            (procedure === 'otoplastia-infantil' && link.dataset.prefillIntent === 'family_review')) {
          // Keep the authored CTA when an older tracker rewrites the message
          // during capture. Preserve only the tracker's existing reference tail.
          var request = (url.searchParams.get('text') || '').split(/\s+Ref\.\s/)[0];
          link.dataset.originalReference = journey.reference;
          function restoreRequest() {
            var current = new URL(link.href, window.location.href);
            var message = current.searchParams.get('text') || '';
            var suffix = message.match(/\s+Ref\.\s[\s\S]*$/);
            if (!request || !suffix || message.slice(0, suffix.index) === request) return;
            current.searchParams.set('text', request + suffix[0]);
            link.href = current.toString();
          }
          link.addEventListener('click', restoreRequest);
          link.addEventListener('auxclick', restoreRequest);
          document.addEventListener('DOMContentLoaded', restoreRequest);
          return;
        }
        url.searchParams.set('text', journey.message);
        link.dataset.procedure = procedure;
        link.dataset.originalReference = journey.reference;
        link.dataset.templateId = 'procedure_evaluation_v1';
        link.href = url.toString();
        if (['hero', 'consulta', 'final'].indexOf(link.dataset.ctaLocation || '') !== -1 && !link.querySelector('svg')) {
          link.textContent = journey.actionLabel;
        }
      } catch (error) {}
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', prepareWhatsAppJourney);
  } else {
    prepareWhatsAppJourney();
  }
})();
