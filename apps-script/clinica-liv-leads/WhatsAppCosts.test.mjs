import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(
  new URL("./WhatsAppCosts.gs", import.meta.url),
  "utf8",
);

function load(extra = {}) {
  const sandbox = {
    Array,
    Date,
    JSON,
    Math,
    Number,
    Object,
    String,
    CONFIG: {
      spreadsheetId: "sheet-test",
      eventSheetName: "_WHATSAPP_EVENTOS",
      whatsappCostSheetName: "_WHATSAPP_CUSTOS",
      whatsappTemplateEventSheetName: "_WHATSAPP_TEMPLATE_EVENTOS",
    },
    ...extra,
  };
  vm.runInNewContext(
    `${source}\nglobalThis.__test = { ` +
      "WHATSAPP_COST_HEADERS, garantirPlanilhaTecnicaCustoWhatsApp_, normalizarStatusMensagemYCloud_, " +
      "mesclarStatusMensagemYCloud_, registrarStatusMensagemYCloud_, " +
      "resumirCustosWhatsAppLinhas_, normalizarEventoTemplateYCloud_ };",
    sandbox,
  );
  return sandbox.__test;
}

test("status normalization keeps only technical, privacy-safe fields", () => {
  const { normalizarStatusMensagemYCloud_ } = load();
  const normalized = normalizarStatusMensagemYCloud_({
    providerMessageKey: `sha256:${"a".repeat(64)}`,
    externalId: "liv-reply-event-1",
    status: "delivered",
    messageType: "template",
    templateName: "retomada_manual_bruna_v1",
    pricingCategory: "marketing",
    pricingModel: "pmp",
    pricingType: "regular",
    totalPrice: 0.32,
    currency: "brl",
    businessNumberKey: `sha256:${"b".repeat(64)}`,
    finalPrice: true,
    deliveredAt: "2026-10-01T10:00:00.000Z",
    purpose: "scheduled_followup",
    source: "ycloud_message_updated",
    phone: "+5511999999999",
    name: "Maria",
    text: "não pode persistir",
  });

  assert.equal(normalized.ok, true);
  assert.equal(normalized.currency, "BRL");
  assert.equal(normalized.pricingModel, "pmp");
  assert.equal(normalized.pricingType, "regular");
  assert.equal(normalized.finalPrice, true);
  assert.equal(Object.hasOwn(normalized, "phone"), false);
  assert.equal(Object.hasOwn(normalized, "name"), false);
  assert.equal(Object.hasOwn(normalized, "text"), false);
});

test("duplicate delivery upgrades one row and never loses its final price", () => {
  const { mesclarStatusMensagemYCloud_ } = load();
  const key = `sha256:${"c".repeat(64)}`;
  const delivered = mesclarStatusMensagemYCloud_(
    {},
    {
      providerMessageKey: key,
      externalId: "liv-appointment-consulta-42-48h",
      status: "delivered",
      messageType: "template",
      templateName: "lembrete_consulta_liv_v1",
      pricingCategory: "utility",
      pricingModel: "pmp",
      pricingType: "regular",
      totalPrice: 0,
      currency: "BRL",
      regionCode: "BR",
      businessNumberKey: `sha256:${"d".repeat(64)}`,
      conversationOrigin: "utility",
      finalPrice: true,
      sentAt: "",
      deliveredAt: "2026-10-01T10:00:00.000Z",
      readAt: "",
      updatedAt: "2026-10-01T10:00:01.000Z",
      purpose: "appointment_reminder",
      source: "ycloud_message_updated",
    },
    { opportunityId: "opp-42", professional: "Amanda", campaign: "" },
    new Date("2026-10-01T10:00:02.000Z"),
  );
  const read = mesclarStatusMensagemYCloud_(
    delivered,
    {
      providerMessageKey: key,
      externalId: "",
      status: "read",
      messageType: "",
      templateName: "",
      pricingCategory: "unknown",
      pricingModel: "unknown",
      pricingType: "unknown",
      totalPrice: "",
      currency: "",
      regionCode: "",
      businessNumberKey: "",
      conversationOrigin: "",
      finalPrice: false,
      sentAt: "",
      deliveredAt: "",
      readAt: "2026-10-01T10:01:00.000Z",
      updatedAt: "2026-10-01T10:01:00.000Z",
      purpose: "other_outbound",
      source: "ycloud_message_updated",
    },
    { opportunityId: "", professional: "", campaign: "" },
    new Date("2026-10-01T10:01:00.000Z"),
  );

  assert.equal(read.Status, "read");
  assert.equal(read["Preço"], 0);
  assert.equal(read["Preço final?"], true);
  assert.equal(read.Categoria, "utility");
  assert.equal(read["Modelo de cobrança"], "pmp");
  assert.equal(read["Tipo de cobrança"], "regular");
  assert.equal(read["Opportunity ID"], "opp-42");
});

test("a failure after sent remains final but never erases proven delivery", () => {
  const { mesclarStatusMensagemYCloud_ } = load();
  const key = `sha256:${"9".repeat(64)}`;
  const common = {
    providerMessageKey: key,
    externalId: "liv-reply-event-9",
    messageType: "text",
    templateName: "",
    pricingCategory: "service",
    pricingModel: "pmp",
    pricingType: "free_customer_service",
    totalPrice: "",
    currency: "BRL",
    regionCode: "BR",
    businessNumberKey: `sha256:${"8".repeat(64)}`,
    conversationOrigin: "service",
    finalPrice: false,
    sentAt: "",
    deliveredAt: "",
    readAt: "",
    updatedAt: "2026-10-01T10:00:00.000Z",
    purpose: "patient_reply",
    source: "ycloud_message_updated",
  };
  const sent = mesclarStatusMensagemYCloud_(
    {},
    { ...common, status: "sent" },
    { opportunityId: "", professional: "", campaign: "" },
    new Date("2026-10-01T10:00:00.000Z"),
  );
  const failed = mesclarStatusMensagemYCloud_(
    sent,
    { ...common, status: "failed" },
    { opportunityId: "", professional: "", campaign: "" },
    new Date("2026-10-01T10:01:00.000Z"),
  );
  const delivered = mesclarStatusMensagemYCloud_(
    failed,
    {
      ...common,
      status: "delivered",
      totalPrice: 0,
      finalPrice: true,
      deliveredAt: "2026-10-01T10:02:00.000Z",
    },
    { opportunityId: "", professional: "", campaign: "" },
    new Date("2026-10-01T10:02:00.000Z"),
  );
  const lateFailed = mesclarStatusMensagemYCloud_(
    delivered,
    { ...common, status: "failed" },
    { opportunityId: "", professional: "", campaign: "" },
    new Date("2026-10-01T10:03:00.000Z"),
  );

  assert.equal(failed.Status, "failed");
  assert.equal(delivered.Status, "delivered");
  assert.equal(lateFailed.Status, "delivered");
  assert.equal(lateFailed["Preço final?"], true);
});

test("idempotent storage updates the existing provider-key row", () => {
  const rows = [];
  let headers = [];
  const range = (row, column, rowCount, columnCount) => ({
    getDisplayValues() {
      if (row === 1) return [headers.slice(column - 1, column - 1 + columnCount)];
      return rows
        .slice(row - 2, row - 2 + rowCount)
        .map((item) => item.slice(column - 1, column - 1 + columnCount));
    },
    getValues() {
      return this.getDisplayValues();
    },
    setValues(values) {
      if (row === 1) headers = values[0].slice();
      else rows[row - 2] = values[0].slice();
      return this;
    },
  });
  const sheet = {
    getMaxColumns: () => 30,
    getLastColumn: () => headers.length,
    getLastRow: () => headers.length ? rows.length + 1 : 0,
    getRange: range,
    appendRow: (values) => rows.push(values.slice()),
  };
  const spreadsheet = {
    getSheetByName(name) {
      return name === "_WHATSAPP_CUSTOS" ? sheet : null;
    },
  };
  const { registrarStatusMensagemYCloud_, WHATSAPP_COST_HEADERS } = load({
    garantirCabecalhosAditivos_(target, expected) {
      target.getRange(1, 1, 1, expected.length).setValues([expected]);
    },
  });
  const key = `sha256:${"e".repeat(64)}`;
  const base = {
    providerMessageKey: key,
    status: "sent",
    pricingCategory: "utility",
    pricingModel: "pmp",
    pricingType: "regular",
    businessNumberKey: `sha256:${"f".repeat(64)}`,
    purpose: "appointment_reminder",
    source: "ycloud_message_updated",
  };

  const inserted = registrarStatusMensagemYCloud_(base, spreadsheet);
  const updated = registrarStatusMensagemYCloud_({
    ...base,
    status: "delivered",
    totalPrice: 0.04,
    currency: "BRL",
    finalPrice: true,
    deliveredAt: "2026-10-01T10:00:00.000Z",
  }, spreadsheet);

  assert.equal(inserted.inserted, true);
  assert.equal(updated.updated, true);
  assert.equal(updated.duplicate, true);
  assert.equal(rows.length, 1);
  assert.equal(rows[0][WHATSAPP_COST_HEADERS.indexOf("Status")], "delivered");
  assert.equal(rows[0][WHATSAPP_COST_HEADERS.indexOf("Preço")], 0.04);
});

test("monthly diagnosis deduplicates keys and separates category and currency", () => {
  const { resumirCustosWhatsAppLinhas_, WHATSAPP_COST_HEADERS } = load();
  function row(values) {
    return WHATSAPP_COST_HEADERS.map((header) => values[header] ?? "");
  }
  const key = `sha256:${"1".repeat(64)}`;
  const rows = [
    row({
      "Chave da mensagem": key,
      Status: "delivered",
      Categoria: "service",
      "Modelo de cobrança": "pmp",
      "Tipo de cobrança": "free_customer_service",
      Preço: 0,
      Moeda: "BRL",
      "Número comercial (hash)": `sha256:${"2".repeat(64)}`,
      "Preço final?": true,
      "Entregue em": "2026-10-01T10:00:00.000Z",
    }),
    row({
      "Chave da mensagem": key,
      Status: "read",
      Categoria: "service",
      "Modelo de cobrança": "pmp",
      "Tipo de cobrança": "free_customer_service",
      Preço: 0,
      Moeda: "BRL",
      "Número comercial (hash)": `sha256:${"2".repeat(64)}`,
      "Preço final?": true,
      "Entregue em": "2026-10-01T10:00:00.000Z",
    }),
  ];
  const result = resumirCustosWhatsAppLinhas_(
    WHATSAPP_COST_HEADERS,
    rows,
    { month: "2026-10" },
  );

  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].deliveredMessages, 1);
  assert.equal(result.groups[0].finalCost, 0);
  assert.equal(result.groups[0].pricingModel, "pmp");
  assert.equal(result.groups[0].pricingType, "free_customer_service");
  assert.equal(result.groups[0].serviceFreeTierReference, 1000);
});

test('positional cost writer rejects displaced headers without changing data', () => {
  let writes=0;
  const sheet={getMaxColumns:()=>50,getLastRow:()=>2,getRange:()=>({getDisplayValues:()=>[['','A']],setValues:()=>writes++})};
  const {garantirPlanilhaTecnicaCustoWhatsApp_}=load();
  assert.throws(()=>garantirPlanilhaTecnicaCustoWhatsApp_({getSheetByName:()=>sheet},'synthetic',['A','B']),/whatsapp_cost_schema_mismatch/);
  assert.equal(writes,0);
});

test("pilot receipts bind acceptance to delivery across YCloud updates before cost consolidation",async t=>{
  const {createHmac}=await import("node:crypto");
  const {normalizeYCloudMessageUpdated,readYCloudAcceptance}=await import("../../netlify/functions/lib/ycloud-message-observability.mjs");
  const followups=readFileSync(new URL("./Retomadas.gs",import.meta.url),"utf8");
  const phone="+5511000000000", anchor="out-1", opportunity="test-opp";
  const secret="synthetic-only", key="RETOMADAS_RECIBOS_PILOTO_V1";
  const token=idx=>createHmac("sha256",secret).update(JSON.stringify(["pilot-v1",phone,anchor+idx,opportunity])).digest("base64url");
  const plan=idx=>"pilot-v1-"+token(idx);
  const externalId="liv-reply-scheduled-followup-"+plan(1);
  const id="raw-provider-id",wamid="raw-whatsapp-id";
  const accepted=await readYCloudAcceptance(new Response(JSON.stringify({id,status:"accepted"})),{externalId});
  function fixture(){
    const values=new Map([[key,JSON.stringify({origem:"ycloud",v:1,fase:1,pausa:"",casos:[]})],
      ["RETOMADAS_PILOTO_ATIVO","true"],["LEADS_INGEST_SECRET",secret],["RETOMADAS_COTA_SOMBRA_V1","untouched"]]);
    const props={getProperty:k=>values.get(k)??null,setProperty:(k,v)=>{assert.equal(k,key);values.set(k,v)}};
    const scope=vm.createContext({Date,PropertiesService:{getScriptProperties:()=>props},CONFIG:{},
      Utilities:{computeHmacSha256Signature:(v,k)=>createHmac("sha256",k).update(v).digest(),
        base64EncodeWebSafe:b=>b.toString("base64url"),formatDate:d=>d.toISOString().slice(0,10)}});
    vm.runInContext(source+"\n"+followups,scope);
    let row=null;
    const sheet={appendRow:v=>{row=v},getRange:()=>({getValues:()=>[row],setValues:v=>{row=v[0]}})};
    Object.assign(scope,{garantirPlanilhaTecnicaCustoWhatsApp_:()=>sheet,
      encontrarLinhaPorChaveCustoWhatsApp_:()=>row?2:0,resolverContextoCustoWhatsApp_:()=>({})});
    const reserve=(idx=1)=>scope.reservarPilotoRetomada_(props,plan(idx),phone,anchor+idx,opportunity,
      new Date("2026-01-0"+idx+"T12:00:00Z"));
    const ack=(result={ok:true,sent:true,pilotReceipt:accepted})=>scope.registrarResultadoPiloto_(props,{planId:plan(1)},result);
    function update(status,changes={}){
      const event=normalizeYCloudMessageUpdated({type:"whatsapp.message.updated",whatsappMessage:{
        id,wamid,externalId,status,type:"text",...changes}});
      assert.equal(event.ok,true);
      assert.equal(scope.registrarStatusMensagemYCloud_(event.messageStatus,{}).ok,true);
      return row[2];
    }
    const state=()=>JSON.parse(values.get(key));
    return {reserve,ack,update,state,values};
  }
  await t.test("inactive or absent ledger cannot open, even with a correctly signed plan",()=>{
    const a=fixture();
    a.values.delete("RETOMADAS_PILOTO_ATIVO");assert.equal(a.reserve(),false);
    a.values.set("RETOMADAS_PILOTO_ATIVO","true");a.values.delete(key);
    assert.equal(a.reserve(),false);a.update("delivered");assert.equal(a.values.has(key),false);
  });
  for(const order of [["ack","sent","delivered"],["delivered","ack"],["read","sent","ack"],["ack","read","delivered"]]){
    await t.test(order.join("-"),()=>{
      const x=fixture();
      assert.equal(x.reserve(),true);
      for(const step of order){
        if(step==="ack")x.ack();else x.update(step);
        const c=x.state().casos[0];
        if(c.status!=="ok")assert.equal(x.reserve(2),false);
      }
      assert.equal(x.state().casos[0].status,"ok");
      x.update("read");x.update("sent");x.update("read");x.ack();
      assert.equal(x.state().casos[0].entrega,"read");
      assert.equal(x.state().casos.length,1);
      assert.equal(x.reserve(2),true);
      assert.equal(x.update("failed"),"read");
      assert.equal(x.state().pausa,"failed");
      x.update("delivered");x.update("failed");
      assert.equal(x.reserve(3),false);
      assert.equal(x.values.get("RETOMADAS_COTA_SOMBRA_V1"),"untouched");
      for(const raw of [phone,opportunity,anchor,id,wamid,secret])assert.equal(x.values.get(key).includes(raw),false);
    });
  }
  await t.test("missing external reference only matches a known provider identity",()=>{
    const a=fixture();a.reserve();a.ack();
    a.update("read",{externalId:"",id:"other",wamid:"unknown"});
    assert.equal(a.state().casos[0].status,"pendente");
    a.update("delivered",{externalId:""});
    assert.equal(a.state().casos[0].status,"ok");
    a.update("failed",{externalId:"",id:undefined});
    assert.equal(a.state().pausa,"failed");
  });
  await t.test("anonymous early failure remains blocking across an id bridge and a late read",()=>{
    const a=fixture();a.reserve();
    a.update("failed",{externalId:"",id:undefined});
    a.update("failed",{externalId:"",id:undefined});
    assert.equal(a.state().antecipados.length,1);
    a.ack();
    assert.equal(a.state().casos[0].status,"pendente");
    a.update("read");
    assert.equal(a.state().pausa,"failed");
    assert.equal(a.reserve(2),false);
  });
  await t.test("unmatched wamid after acceptance is checked when both keys arrive",()=>{
    const a=fixture();a.reserve();a.ack();
    a.update("failed",{externalId:"",id:undefined});
    a.update("delivered");
    assert.equal(a.state().pausa,"failed");
  });
  await t.test("unrelated early failure is not attributed to a confirmed delivery",()=>{
    const a=fixture();a.reserve();
    a.update("failed",{externalId:"",id:"unrelated",wamid:"another"});
    a.update("delivered",{externalId:""});
    assert.equal(a.state().casos[0].status,"pendente");
    a.ack();
    assert.equal(a.state().casos[0].status,"ok");
    assert.equal(a.state().antecipados,undefined);
  });
  await t.test("unmatched early events stay bounded and overflow cannot release another slot",()=>{
    const a=fixture();a.reserve();
    for(let i=0;i<9;i++)a.update("sent",{externalId:"",id:"unknown-"+i,wamid:undefined});
    assert.equal(a.state().antecipados.length,8);
    assert.equal(a.state().pausa,"uncertain");
  });
  for(const scenario of ["lateIdMismatch","twoWamids","wrongPlan","earlyFailure","timeout","identityMissing","unrelated"]){
    await t.test(scenario,()=>{
      const a=fixture();a.reserve();
      if(scenario==="earlyFailure")a.update("failed");
      if(scenario==="timeout")a.ack({ok:false,uncertain:true});
      if(scenario==="identityMissing")a.ack({ok:true,sent:true});
      a.ack();
      if(scenario==="lateIdMismatch")a.update("delivered",{id:"another"});
      if(scenario==="twoWamids"){a.update("delivered");a.update("read",{wamid:"another"});}
      if(scenario==="wrongPlan")a.update("read",{externalId:"liv-reply-scheduled-followup-"+plan(2)});
      if(scenario==="unrelated"){
        a.update("failed",{externalId:"liv-appointment-test",id:"other",wamid:"another"});
        assert.equal(a.state().pausa,"");assert.equal(a.state().casos[0].status,"pendente");return;
      }
      a.update("read");assert.ok(a.state().pausa);
      assert.equal(a.reserve(2),false);
    });
  }
});
