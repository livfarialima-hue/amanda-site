import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { mkdirSync, writeFileSync, readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { checkRelease } from "./check-bruna-release.mjs";
import { proofFile } from "../netlify/plugins/bruna-checks/proof.mjs";
import { onPreBuild, onPostBuild } from "../netlify/plugins/bruna-checks/index.js";

function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),"bruna-checks-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const write=(f,s)=>{mkdirSync(dirname(join(root,f)),{recursive:true});writeFileSync(join(root,f),s)};
  const git=(...args)=>execFileSync("git",["-c","core.autocrlf=false","-c","user.name=Fixture","-c","user.email=test@example.invalid","-c","commit.gpgsign=false",
    ...args],{cwd:root,windowsHide:true,encoding:"utf8"}).trim();
  git("init","--quiet");
  const env={CONTEXT:"production",NETLIFY:"true",BRANCH:"reestruturacao-site",OPENAI_API_KEY:"synthetic-api-credential",
    SITE_ID:"c33facb6-eafc-4635-99d6-068bf8707227"};
  const history=[];
  function commit(f,s) {
    write(f,s);git("add","--",f);git("commit","-qm","fixture");
    env.CACHED_COMMIT_REF=env.COMMIT_REF;
    env.COMMIT_REF=git("rev-parse","HEAD");history.push(env.COMMIT_REF);
  }
  const manifest="netlify/functions/lib/bruna-policy/manifest.json";
  write(manifest,readFileSync(new URL("../"+manifest,import.meta.url)));
  write("scripts/face/inicio.inc","<p>Conheça a clínica</p>");
  git("add","scripts/face/inicio.inc");
  write(".gitignore","tmp/\n");git("add",manifest,".gitignore");
  commit("index.html","<h1>Clínica</h1>");
  const file=join(root,proofFile);
  let calls=0;
  const run=(options={})=>checkRelease({root,env,now:1700000000000,validate:async()=>{calls++},...options});
  return {root,file,env,write,commit,history,run,calls:()=>calls};
}

test("a validated static edit can reuse evidence, without extending the 24-hour limit",async t=>{
  const f=fixture(t);
  assert.equal((await f.run()).mode,"full");
  assert.ok(!readFileSync(f.file,"utf8").includes(f.env.OPENAI_API_KEY));
  f.commit("index.html","<h1>Nossa clínica</h1>");
  const check=await f.run({now:1700003600000});
  assert.equal(check.mode,"reused_editorial_only");
  assert.equal(check.testedCommit,f.history[0]);
  assert.equal(f.calls(),1);
  f.commit("scripts/face/inicio.inc","<p>Conheça o espaço</p>");
  assert.equal((await f.run({now:1700007200000})).mode,"reused_editorial_only");
  f.commit("index.html","<h1>O espaço</h1>");
  assert.equal((await f.run({now:1700086400000})).mode,"full");
  assert.equal(f.calls(),2);
});

test("changed scripts, booking text, configuration, fixtures and mixed diffs require a new paid check",async t=>{
  const f=fixture(t);
  await f.run();
  for (const [path,text] of [
    ["scripts/face/inicio.inc","<p>Consulta presencial</p>"],
    ["scripts/face/render.mjs","function render(){}"],
    ["index.html","<a href='/contato'>\nFale conosco\n</a>"],["index.html","<a href='/contato'>\nQuero conversar\n</a>"],
    ["index.html","<h1>Agendar consulta</h1>"],["index.html","<h1>Clínica</h1><script>call()</script>"],
    ["index.html","<h1>Clínica</h1><script>other()</script>"],["netlify/functions/lib/bruna-model-config.mjs","model"],
    ["scripts/fixtures/example.wav","audio"],["package-lock.json","{}"],["netlify.toml","[build]"],
    ["apps-script/bot.gs","function call(){}"],["ops/CHANGE-CANDIDATE.json","{}"],
  ]) {
    f.commit(path,text);assert.equal((await f.run()).mode,"full",path);
  }
  f.commit("index.html","<h1>Clínica renovada</h1><script>other()</script>");
  f.write("netlify/functions/test-untracked.mjs","void 0");
  assert.equal((await f.run()).mode,"full");
  assert.equal(existsSync(f.file),false);
});

test("missing evidence, rotation, manifest risk, cache tampering and manual refresh cannot skip",async t=>{
  const f=fixture(t);
  await f.run();
  for(const action of ["rotation","mac","expired","unknown","absent","refresh","noDiff","settings"]) {
    f.commit("index.html","<h1>"+action+"</h1>");
    if(action==="rotation") f.env.OPENAI_API_KEY="synthetic-second";
    if(action==="mac") f.write(proofFile,JSON.stringify({...JSON.parse(readFileSync(f.file)),verifiedAt:1699999999999}));
    if(action==="unknown") f.env.CACHED_COMMIT_REF="e".repeat(40);
    if(action==="absent") rmSync(f.file);
    if(action==="refresh") f.env.BRUNA_FORCE_LIVE_CHECK="1";
    if(action==="noDiff") f.env.CACHED_COMMIT_REF=f.env.COMMIT_REF;
    if(action==="settings") f.env.WHATSAPP_AUTOMATION_MODE="off";
    assert.equal((await f.run(action==="expired"?{now:1700086400000}:{})).mode,"full",action);
    delete f.env.BRUNA_FORCE_LIVE_CHECK;
  }
  await assert.rejects(f.run({env:{...f.env,CONTEXT:"deploy-preview"}}),/contract_invalid/);
  await assert.rejects(f.run({env:{...f.env,OPENAI_API_KEY:""}}),/contract_invalid/);
  await assert.rejects(f.run({env:{...f.env,SITE_ID:"other"}}),/contract_invalid/);
  await assert.rejects(f.run({validate:async()=>{throw Error("validation_stop")}}),/validation_stop/);
  assert.equal(existsSync(f.file),false);
  const manifestPath="netlify/functions/lib/bruna-policy/manifest.json";
  const current=JSON.parse(readFileSync(join(f.root,manifestPath),"utf8"));
  f.write(manifestPath,JSON.stringify({...current,classifierModel:"wrong-profile"}));
  await assert.rejects(f.run(),/contract_invalid/);
  f.write(manifestPath,"{}");
  await assert.rejects(f.run(),/contract_invalid/);
});

test("production keeps static checks after validation. Only the small proof is eligible for cache",()=>{
  const config=readFileSync(new URL("../netlify.toml",import.meta.url),"utf8");
  assert.match(config,/\[context\.production\]\s+(?:#[^\n]*\n\s*)?command = "timeout -k 5s 330s sh -c 'node scripts\/check-bruna-release\.mjs && node scripts\/build-static-site\.mjs'"/);
  assert.match(config,/package = "\.\/netlify\/plugins\/bruna-checks"/);
  assert.equal(typeof onPreBuild,"function");assert.equal(typeof onPostBuild,"function");
  assert.match(proofFile,/^tmp\/bruna-checks\//);
});

test("Netlify recebe somente eventos suportados no módulo de entrada do plugin", async () => {
  const plugin = await import("../netlify/plugins/bruna-checks/index.js");
  assert.deepEqual(Object.keys(plugin).sort(), ["onPostBuild", "onPreBuild"]);
});
