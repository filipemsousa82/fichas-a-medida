/* Modo com contas (só quando há FIREBASE_CONFIG): login para todos, perfis Professor/Aluno, turmas, trabalhos e entregas. */
"use strict";

// ---------- Aspeto das disciplinas ----------
const DISC_VISUAL = [
  [/portugu|linguagem/i, "📖", 215], [/matem/i, "🔢", 260], [/ingl/i, "💬", 190], [/franc/i, "🥐", 330], [/espanh/i, "💃", 15],
  [/ciênc|ciencias|estudo do meio|conhecimento do mundo/i, "🔬", 140], [/hist|hgp/i, "🏛️", 30], [/geogr/i, "🌍", 170],
  [/físico|fisico/i, "⚗️", 280], [/física|fisica|motora/i, "⚽", 100], [/visual|artíst|artist/i, "🎨", 320], [/music/i, "🎵", 300],
  [/tecnol/i, "🛠️", 45], [/tic/i, "💻", 205], [/cidadania|pessoal/i, "🤝", 60],
  [/culin/i, "🍳", 25], [/oficina/i, "🧰", 35], [/dias especiais|celebra/i, "🎉", 345], [/projeto/i, "🗂️", 200], [/autonomia|vida di/i, "🧼", 185], [/educação especial/i, "🧩", 280],
];
function discVisual(nome) { for (const [re, ic, h] of DISC_VISUAL) if (re.test(nome || "")) return { ic, h }; return { ic: "📄", h: 220 }; }
const CORES_TURMA = [215, 140, 30, 330, 260, 175, 60, 0];
const ANOS_TXT = (id) => (id === "pre" ? "Pré-escolar" : id === "vae" ? "VAE (vários anos)" : id === "multi" ? "Multideficiência" : `${id}.º ano`);
const ANO_CURTO = (id) => (id === "pre" ? "Pré" : id === "vae" ? "VAE" : id === "multi" ? "Multi" : `${id}.º`);
/** Anos de escolaridade (sem a secção Multideficiência, que não é um ano). */
const ANOS_ESC = () => INDICE.filter((a) => a.id !== "multi");
/** Turmas VAE (Educação Especial): juntam alunos de vários anos; os alunos entram por convite ou pedem para entrar. */
const TURMAS_VAE = ["VAE - 2º e 3º Ciclos", "VAE - Multi - 2º e 3º Ciclos", "VAE-JI+1ºCiclo", "VAE - Secundário"];
/** Turmas VAE com alunos com multideficiência: «Dar um trabalho» abre as atividades do Nível 4. */
const VAE_MULTI = (nome) => /multi|JI\+1/i.test(nome || "");
const quando = (t) => (t && t.seconds ? new Date(t.seconds * 1000).toLocaleDateString("pt-PT", { day: "numeric", month: "short" }) : "");
const primeiro = (n) => (n || "").trim().split(/\s+/)[0];

/** Espera por um pedido, no máximo ms; se demorar, dá um erro que diz qual foi o passo. */
function passo(nome, prom, ms = 15000) {
  let t; const lim = new Promise((_, falha) => (t = setTimeout(() => { const e = new Error(`O passo «${nome}» não respondeu em ${ms / 1000} s. Verifica a internet, desliga bloqueadores de conteúdo para este site e tenta outra vez.`); e.code = "tempo"; falha(e); }, ms)));
  return Promise.race([prom, lim]).finally(() => clearTimeout(t));
}

// ---------- Navegação ----------
function navNuvem() {
  const nav = $(".modos"), p = Conta.perfil;
  if (!nav) return;
  let links = [];
  if (p && p.papel === "prof") links = [["turmas", "As minhas turmas"], ["professor", "Fichas"], ["explorar", "Explorar fichas"]];
  else if (p && p.papel === "aluno") links = [["trabalhos", "Os meus trabalhos"]];
  if (Conta.admin) links.push(["admin", "Aprovar"]);
  nav.innerHTML = links.map(([h, t]) => `<a href="#${h}" id="tab-${h}">${t}</a>`).join("");
  nav.hidden = !links.length;
  const b = $("#b-conta"); b.hidden = false;
  b.textContent = Conta.utilizador ? (primeiro(p && p.nome) || "A minha conta") : "Entrar";
}
function marcarNav(h) { $$(".modos a").forEach((a) => (a.getAttribute("href") === "#" + h ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"))); }

async function rotaNuvem(h) {
  try { return await rotaNuvemInt(h); }
  catch (e) {
    console.error(e);
    if (e && e.code === "sem-perfil") { location.hash = ""; return rotaNuvemInt(""); }
    $("#vista").innerHTML = `<section class="cartao formulario"><span class="porta-ic" aria-hidden="true">⚠️</span><h1>Não foi possível abrir esta página</h1>
      <p>${esc(Conta.msg(e))}</p><p class="sub">Detalhe técnico: ${esc((e && (e.code || e.message)) || String(e))}</p>
      <div class="barra"><button class="btn principal" onclick="location.reload()">Tentar outra vez</button><a class="btn" href="#conta">A minha conta</a></div></section>`;
  }
}
async function rotaNuvemInt(h) {
  await passo("ligação ao serviço de contas", Conta.iniciar());
  await passo("o teu perfil", Conta.recarregarPerfil()); // o perfil pode ter sido apagado ou mudado noutro lado
  navNuvem();
  const u = Conta.utilizador, p = Conta.perfil;
  if (h === "privacidade") return vPrivacidade();
  if (!u) return vEntrada(h === "convite");
  if (!p) {
    const cs = await passo("convites", Conta.convitesParaMim()).catch(() => []);
    return vBoasVindas(cs[0] || null);
  }
  if (p.papel === "prof") await passo("lista de escolas", definirCab());
  else window.CAB_ESCOLA = "";
  if (!rotaNuvem.aplicados) {
    rotaNuvem.aplicados = true;
    const fs = await passo("convites", Conta.aplicarConvites()).catch(() => []);
    if (fs.length) avisar(fs.join(" "));
  }
  if (!p.agrupamento) return vCompletarEscola();
  marcarNav(h.split("-")[0]);
  if (h === "conta") return vConta();
  if (h === "perfil") return vEditarPerfil();
  if (h === "admin" && Conta.admin) return vAdmin();
  if (p.papel === "prof") {
    if (!p.profOk && h !== "conta") return vProfPendente();
    if (h === "professor") return vistaProfessor();
    if (h.startsWith("turma-")) return vTurma(h.slice(6));
    if (h.startsWith("trabalho-")) return vTrabalhoProf(h.slice(9));
    if (h.startsWith("entrega-")) { const [w, a] = h.slice(8).split("."); return vEntregaProf(w, a); }
    return vTurmas();
  }
  if (h.startsWith("fazer-")) return vFazer(h.slice(6));
  if (h === "turmas") return vEscolherTurma();
  return vTrabalhos();
}

// ---------- Entrada (sem sessão) ----------
function vEntrada(convite) {
  $("#vista").innerHTML = `<section class="entrada">
    ${convite ? `<div class="cartao destaque"><b>✉️ Recebeste um convite?</b><p class="sub">Escolhe «Sou professor» ou «Sou aluno» e entra com o MESMO email onde recebeste o convite.</p></div>` : ""}
    <div class="entrada-cab"><h1>Fichas adaptadas, turmas e trabalhos, num só sítio</h1>
      <p>Fichas ACS e ACNS do pré-escolar ao 12.º ano. O professor atribui, o aluno resolve no ecrã e o professor vê quem já fez.</p></div>
    <div class="portas grandes">
      <button class="porta" data-papel="prof"><span class="porta-ic" aria-hidden="true">🧑‍🏫</span><h2>Sou professor</h2><p>Crio turmas, adapto fichas e atribuo trabalhos.</p><span class="seta">Entrar →</span></button>
      <button class="porta" data-papel="aluno"><span class="porta-ic" aria-hidden="true">🎒</span><h2>Sou aluno</h2><p>Faço os trabalhos que o professor me deu.</p><span class="seta">Entrar →</span></button>
    </div>
    <p class="nota">Guardamos o mínimo: o nome, o ano e as respostas aos trabalhos, e só o professor da turma os vê. <a href="#privacidade">Política de privacidade</a></p>
  </section>`;
  $$(".porta[data-papel]").forEach((b) => (b.onclick = () => { try { sessionStorage.setItem("nee:papel", b.dataset.papel); } catch (e) {} abrirLogin(); }));
}

// ---------- Escolas (rede escolar pública: dados/escolas.json) ----------
let ESCOLAS = null; const ESC_POR_COD = {};
async function carregarEscolas() {
  if (!ESCOLAS) {
    const r = await fetch("dados/escolas.json"); ESCOLAS = (await r.json()).unidades;
    ESCOLAS.forEach((u) => { u._q = semAcentos(u.n + " " + u.m + " " + u.e.map((e) => e[1]).join(" ")); u.e.forEach((e) => (ESC_POR_COD[e[0]] = { n: e[1], u })); });
  }
  return ESCOLAS;
}
const semAcentos = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const nomeEscola = (c) => (c ? (ESC_POR_COD[c] || {}).n || String(c) : "Escola por indicar");
const nomeAgr = (c) => { const u = ESCOLAS && ESCOLAS.find((x) => x.c === c); return u ? u.n : c || "Agrupamento por indicar"; };
const curtoEscola = (c) => nomeEscola(c).replace(/^Escola Básica e Secundária /, "EBS ").replace(/^Escola Básica /, "EB ").replace(/^Escola Secundária /, "ES ").replace(/^Jardim de Infância /, "JI ").replace(/, [^,]+$/, "");

/** Escolha do agrupamento e da(s) escola(s). Devolve {valor(): {agrupamento, escolas}} */
function seletorEscola(el, { multi, inicial }) {
  let unidade = null, escolhidas = new Set(inicial && inicial.escolas ? inicial.escolas : []);
  if (inicial && inicial.agrupamento) unidade = ESCOLAS.find((u) => u.c === inicial.agrupamento) || null;
  const desenhar = () => {
    if (!unidade) {
      el.innerHTML = `<label for="e-busca">Agrupamento de Escolas ou escola</label>
        <input id="e-busca" type="search" placeholder="Escreve o nome, a localidade ou o concelho" autocomplete="off">
        <ul class="resultados" id="e-res"><li class="sub">Ex.: «Alapraia», «Cascais», «Escola Básica de Manique».</li></ul>`;
      const inp = $("#e-busca", el), res = $("#e-res", el);
      inp.oninput = () => {
        const q = semAcentos(inp.value.trim()); if (q.length < 3) { res.innerHTML = `<li class="sub">Escreve pelo menos 3 letras.</li>`; return; }
        const pal = q.split(/\s+/), r = ESCOLAS.filter((u) => pal.every((p) => u._q.includes(p))).slice(0, 25);
        res.innerHTML = r.length ? r.map((u) => `<li><button type="button" data-u="${u.c}"><b>${esc(u.n)}</b><small>${esc(u.m)} · ${esc(u.d)} · ${u.na ? "escola não agrupada" : u.e.length + " escolas"}</small></button></li>`).join("")
          : `<li class="sub">Não encontrei. Experimenta outra palavra ou o concelho.</li>`;
      };
      res.onclick = (e) => { const b = e.target.closest("[data-u]"); if (!b) return; unidade = ESCOLAS.find((u) => u.c === b.dataset.u); escolhidas = new Set(unidade.e.length === 1 ? [unidade.e[0][0]] : []); desenhar(); };
      inp.focus(); return;
    }
    el.innerHTML = `<div class="agr-escolhido"><span><b>${esc(unidade.n)}</b><small>${esc(unidade.m)} · ${esc(unidade.d)}</small></span><button type="button" class="btn" id="e-mudar">Mudar</button></div>
      <span class="rotulo">${multi ? "Em que escolas dás aulas? (podes escolher várias)" : "Qual é a tua escola?"}</span>
      <div class="lista-escolas" id="e-esc">${unidade.e.map((e) => `<button type="button" class="escola-opc" data-e="${e[0]}" aria-pressed="${escolhidas.has(e[0])}"><span>${esc(e[1])}</span>${e[2] ? `<small>sede</small>` : ""}</button>`).join("")}</div>`;
    $("#e-mudar", el).onclick = () => { unidade = null; escolhidas.clear(); desenhar(); };
    $("#e-esc", el).onclick = (e) => {
      const b = e.target.closest("[data-e]"); if (!b) return; const c = b.dataset.e;
      if (multi) { escolhidas.has(c) ? escolhidas.delete(c) : escolhidas.add(c); } else escolhidas = new Set([c]);
      $$("#e-esc [data-e]", el).forEach((x) => x.setAttribute("aria-pressed", escolhidas.has(x.dataset.e)));
    };
  };
  desenhar();
  return { valor: () => ({ agrupamento: unidade ? unidade.c : null, escolas: [...escolhidas] }) };
}

// ---------- Primeiro login: perfil ----------
async function vBoasVindas(convite) {
  let papel = null; try { papel = sessionStorage.getItem("nee:papel"); } catch (e) {}
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A preparar…</p>`;
  await carregarEscolas();
  let escola = null;
  if (convite) {
    papel = convite.papel;
    if (convite.agrupamento) escola = { agrupamento: convite.agrupamento, escolas: convite.papel === "aluno" ? (convite.escola ? [convite.escola] : []) : convite.escolas || [] };
  }
  const faixaConvite = convite ? `<div class="cartao destaque"><b>✉️ Convite de ${esc(convite.porNome || "")}</b><p class="sub">${convite.papel === "prof" ? "A tua conta de professor fica aprovada ao guardar o perfil." : "Ao guardar o perfil entras logo na turma «" + esc(convite.turmaNome || "") + "»."}</p></div>` : "";
  const passo1 = () => {
    v.innerHTML = `<section class="entrada">${caixaVerificacao()}<div class="entrada-cab"><h1>Bem-vindo! Quem és?</h1><p>Escolhe uma vez. Depois não muda.</p></div>
      <div class="portas grandes">
        <button class="porta" data-papel="prof"><span class="porta-ic" aria-hidden="true">🧑‍🏫</span><h2>Professor</h2></button>
        <button class="porta" data-papel="aluno"><span class="porta-ic" aria-hidden="true">🎒</span><h2>Aluno</h2></button>
      </div></section>`;
    $$(".porta[data-papel]").forEach((b) => (b.onclick = () => { papel = b.dataset.papel; passo2(); }));
    ligarVerificacao();
  };
  const passo2 = () => {
    v.innerHTML = `<form class="cartao formulario largo" id="f-esc" novalidate>${faixaConvite}
      <span class="porta-ic" aria-hidden="true">🏫</span><h1>${papel === "aluno" ? "Qual é a tua escola?" : "Onde dás aulas?"}</h1>
      <div id="seletor"></div><p class="erro" id="e-erro" hidden></p>
      <div class="barra"><button type="button" class="btn" id="p-voltar">← Voltar</button><button class="btn principal grande" type="submit">Continuar</button></div></form>`;
    const s = seletorEscola($("#seletor"), { multi: papel === "prof", inicial: escola });
    $("#p-voltar").onclick = passo1;
    $("#f-esc").onsubmit = (e) => {
      e.preventDefault(); const x = s.valor(), er = $("#e-erro");
      if (!x.agrupamento) { er.hidden = false; er.textContent = "Procura e escolhe o teu agrupamento ou escola."; return; }
      if (!x.escolas.length) { er.hidden = false; er.textContent = papel === "prof" ? "Escolhe pelo menos uma escola." : "Escolhe a tua escola."; return; }
      escola = x; passo3();
    };
  };
  const passo3 = () => (papel === "aluno" ? fAluno() : fProf());

  const fAluno = () => {
    let ano = convite && convite.ano ? convite.ano : null;
    v.innerHTML = `<form class="cartao formulario" id="f-perfil" novalidate>
      <span class="porta-ic" aria-hidden="true">🎒</span><h1>Olá! Vamos começar.</h1>
      <p class="sub">🏫 ${esc(nomeEscola(escola.escolas[0]))}</p>
      <label for="p-nome">Como te chamas? <small>(primeiro e último nome; só os teus professores o veem)</small></label>
      <input id="p-nome" maxlength="40" autocomplete="name" value="${esc(Conta.utilizador.displayName || "")}" placeholder="Ex.: Rui Costa">
      <span class="rotulo">Em que ano andas?</span>
      <div class="chips grandes" id="p-ano">${ANOS_ESC().map((a) => `<button type="button" class="chip" data-ano="${a.id}" aria-pressed="${a.id === ano}">${ANO_CURTO(a.id)}</button>`).join("")}</div>
      <label class="consent"><input type="checkbox" id="p-consent"> <span>O meu encarregado de educação sabe e autoriza que eu use esta app. <a href="#privacidade" target="_blank">O que é guardado?</a></span></label>
      <p class="erro" id="p-erro" hidden></p>
      <div class="barra"><button type="button" class="btn" id="p-voltar">← Voltar</button><button class="btn principal grande" type="submit">Começar</button></div>
    </form>`;
    $("#p-ano").onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; ano = b.dataset.ano; $$("#p-ano .chip").forEach((c) => c.setAttribute("aria-pressed", c === b)); };
    $("#p-voltar").onclick = passo2;
    $("#f-perfil").onsubmit = async (e) => {
      e.preventDefault();
      const nome = $("#p-nome").value.trim().replace(/\s+/g, " "), erro = (t) => { const p = $("#p-erro"); p.hidden = false; p.textContent = t; };
      if (nome.split(" ").length < 2) return erro("Escreve o teu primeiro e o teu último nome.");
      if (!ano) return erro("Escolhe o teu ano.");
      if (!$("#p-consent").checked) return erro("Pede ao teu encarregado de educação para autorizar e marca o quadrado.");
      try {
        await Conta.criarPerfil({ papel: "aluno", nome, agrupamento: escola.agrupamento, escola: escola.escolas[0], ano, consentimento: true });
        const fs = await Conta.aplicarConvites().catch(() => []); rotaNuvem.aplicados = true; if (fs.length) avisar(fs.join(" "));
        location.hash = fs.length ? "trabalhos" : "turmas"; rota();
      } catch (x) { erro(Conta.msg(x)); }
    };
  };

  const fProf = () => {
    const anos = new Set(), discs = new Set(), apoio = new Set(); let ee = false;
    const todas = [...new Set(INDICE.flatMap((a) => a.disciplinas.map((d) => d.disciplina)))].sort((a, b) => a.localeCompare(b, "pt"));
    v.innerHTML = `<form class="cartao formulario largo" id="f-perfil" novalidate>
      <span class="porta-ic" aria-hidden="true">🧑‍🏫</span><h1>O teu perfil de professor</h1>
      <p class="sub">🏫 ${escola.escolas.map((c) => esc(curtoEscola(c))).join(" · ")}</p>
      <label for="p-nome">Nome</label><input id="p-nome" maxlength="40" autocomplete="name" value="${esc(Conta.utilizador.displayName || "")}">
      <label class="interruptor"><input type="checkbox" id="p-ee"> <span><b>Sou professor de Educação Especial</b><small>Tens acesso às turmas que apoias, mesmo que tenham sido criadas por outros professores.</small></span></label>
      <div id="p-ee-anos" hidden><span class="rotulo">Que anos apoias? <small>(todas as turmas desses anos nas tuas escolas; turmas soltas escolhes depois)</small></span>
        <div class="chips grandes" id="p-apoio">${[...ANOS_ESC(), { id: "vae" }].map((a) => `<button type="button" class="chip" data-v="${a.id}" aria-pressed="false">${ANO_CURTO(a.id)}</button>`).join("")}</div></div>
      <span class="rotulo">Que anos lecionas?</span>
      <div class="chips grandes" id="p-anos">${ANOS_ESC().map((a) => `<button type="button" class="chip" data-v="${a.id}" aria-pressed="false">${ANO_CURTO(a.id)}</button>`).join("")}</div>
      <span class="rotulo">Que disciplinas?</span>
      <div class="chips" id="p-discs">${todas.map((d) => `<button type="button" class="chip disc" data-v="${esc(d)}" aria-pressed="false">${discVisual(d).ic} ${esc(d)}</button>`).join("")}</div>
      ${(Conta.emailEscola() && escola.agrupamento === window.AGRUPAMENTO_ESCOLA) || (convite && convite.papel === "prof") ? "" : `<p class="nota">A tua conta de professor fica à espera de aprovação pelo administrador. Ele vê o pedido no painel da app.</p>`}
      <p class="erro" id="p-erro" hidden></p>
      <div class="barra"><button type="button" class="btn" id="p-voltar">← Voltar</button><button class="btn principal grande" type="submit">Guardar</button></div>
    </form>`;
    const multi = (id, set) => ($(id).onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; const x = b.dataset.v; set.has(x) ? set.delete(x) : set.add(x); b.setAttribute("aria-pressed", set.has(x)); });
    multi("#p-anos", anos); multi("#p-discs", discs); multi("#p-apoio", apoio);
    $("#p-ee").onchange = (e) => { ee = e.target.checked; $("#p-ee-anos").hidden = !ee; };
    $("#p-voltar").onclick = passo2;
    $("#f-perfil").onsubmit = async (e) => {
      e.preventDefault();
      const nome = $("#p-nome").value.trim(), erro = (t) => { const p = $("#p-erro"); p.hidden = false; p.textContent = t; };
      if (!nome) return erro("Escreve o teu nome.");
      if (!ee && !anos.size) return erro("Escolhe pelo menos um ano.");
      if (!ee && !discs.size) return erro("Escolhe pelo menos uma disciplina.");
      try {
        await Conta.criarPerfil({ papel: "prof", nome, agrupamento: escola.agrupamento, escolas: escola.escolas, anos: [...anos], disciplinas: [...discs], ee, apoioAnos: ee ? [...apoio] : [], convite: convite && convite.papel === "prof" ? convite.id : null });
        if (convite) { await Conta.cancelarConvite(convite.id).catch(() => {}); rotaNuvem.aplicados = true; }
        location.hash = "turmas"; rota();
      } catch (x) { erro(Conta.msg(x)); }
    };
  };
  papel ? passo2() : passo1();
}

/** Contas criadas antes da escolha de escola: pede só o agrupamento e a escola. */
async function vCompletarEscola() {
  const v = $("#vista"), p = Conta.perfil; v.innerHTML = `<p class="a-carregar">A preparar…</p>`;
  await carregarEscolas();
  v.innerHTML = `<form class="cartao formulario largo" id="f-esc" novalidate>
    <span class="porta-ic" aria-hidden="true">🏫</span><h1>Falta escolher a tua escola</h1>
    <div id="seletor"></div><p class="erro" id="e-erro" hidden></p>
    <button class="btn principal grande" type="submit">Guardar</button></form>`;
  const s = seletorEscola($("#seletor"), { multi: p.papel === "prof" });
  $("#f-esc").onsubmit = async (e) => {
    e.preventDefault(); const x = s.valor(), er = $("#e-erro");
    if (!x.agrupamento || !x.escolas.length) { er.hidden = false; er.textContent = "Escolhe o agrupamento e a escola."; return; }
    try { await Conta.editarPerfil(p.papel === "prof" ? { agrupamento: x.agrupamento, escolas: x.escolas } : { agrupamento: x.agrupamento, escola: x.escolas[0] }); rota(); }
    catch (y) { if (y.code === "sem-perfil") return rota(); er.hidden = false; er.textContent = Conta.msg(y); }
  };
}

function vProfPendente() {
  setTimeout(ligarVerificacao, 0);
  $("#vista").innerHTML = `<section class="cartao formulario"><span class="porta-ic" aria-hidden="true">⏳</span><h1>Conta à espera de aprovação</h1>
    <p>A tua conta de professor foi criada. O administrador vai vê-la no painel da app e aprová-la. Volta mais tarde.</p>${caixaVerificacao()}
    <div class="barra"><a class="btn" href="#conta">A minha conta</a></div></section>`;
}

// ---------- Professor: turmas ----------
function cartaoTurma(t, membros, apoio) {
  const ac = membros.filter((x) => x.estado === "aceite").length, pe = membros.filter((x) => x.estado === "pedido").length, dv = discVisual(t.disciplina);
  return `<a class="cartao-turma" href="#turma-${t.id}" style="--h:${t.cor}">
    <span class="ct-ic" aria-hidden="true">${dv.ic}</span>
    <span class="ct-nome">${esc(t.nome)}</span>
    <span class="ct-sub">${esc(curtoEscola(t.escola))}${apoio ? " · Prof. " + esc(t.profNome || "") : ""}</span>
    <span class="ct-rodape"><span>👥 ${ac} aluno${ac === 1 ? "" : "s"}</span>${pe && !apoio ? `<span class="pill aviso-pill">${pe} pedido${pe === 1 ? "" : "s"}</span>` : ""}${apoio ? `<span class="pill neutro">Apoio EE</span>` : ""}</span>
  </a>`;
}

async function vTurmas() {
  const v = $("#vista"), p = Conta.perfil;
  const estado = (t) => (v.innerHTML = `<p class="a-carregar">A carregar as tuas turmas… <small>(${t})</small></p>`);
  estado("lista de escolas"); await passo("lista de escolas", carregarEscolas());
  estado("as tuas turmas"); const ts = await passo("as tuas turmas", Conta.minhasTurmas());
  estado("turmas que apoias"); const ap = await passo("turmas que apoias", Conta.turmasApoiadas());
  estado("alunos das turmas");
  const [m1, m2] = await passo("alunos das turmas", Promise.all([Promise.all(ts.map((t) => Conta.listarMembros(t.id).catch(() => []))), Promise.all(ap.map((t) => Conta.listarMembros(t.id).catch(() => [])))]));
  v.innerHTML = `<section class="painel">
    <div class="painel-cab"><h1>As minhas turmas</h1><button class="btn principal grande" id="b-nova">＋ Nova turma</button></div>
    ${p.ee ? "" : `<p class="nota">És professor de Educação Especial? Ativa em <a href="#perfil">Editar perfil</a> para veres as turmas que apoias.</p>`}
    ${ts.length ? `<div class="grelha">${ts.map((t, i) => cartaoTurma(t, m1[i], false)).join("")}</div>`
      : `<div class="vazio"><span class="porta-ic" aria-hidden="true">🏫</span><h2>Ainda não criaste turmas</h2><p>Cria uma turma. Os alunos da mesma escola e do mesmo ano veem-na e pedem para entrar.</p></div>`}
    ${p.ee ? `<div class="painel-cab"><div><h2 class="titulo-sec">Turmas que apoio (Educação Especial)</h2><p class="sub">${(p.apoioAnos || []).length ? "Todas as turmas do " + p.apoioAnos.map(ANO_CURTO).join(", ") + " das tuas escolas, mais as que escolheres." : "Escolhe os anos ou as turmas que apoias."}</p></div>
        <button class="btn" id="b-apoio">Escolher turmas que apoio</button></div>
      ${ap.length ? `<div class="grelha">${ap.map((t, i) => cartaoTurma(t, m2[i], true)).join("")}</div>` : `<p class="sub">Ainda não há turmas criadas nos anos ou turmas que apoias.</p>`}` : ""}
  </section>`;
  $("#b-nova").onclick = dlgNovaTurma;
  if ($("#b-apoio")) $("#b-apoio").onclick = dlgApoio;
}

async function dlgApoio() {
  await Conta.recarregarPerfil(); if (!Conta.perfil) return rota();
  const p = Conta.perfil, anos = new Set(p.apoioAnos || []), turmas = new Set(p.apoioTurmas || []);
  const todas = await Conta.turmasDasMinhasEscolas();
  const porAno = {}; todas.forEach((t) => (porAno[t.ano] = porAno[t.ano] || []).push(t));
  const d = dialogo(`<form class="dlg-in" id="f-apoio" novalidate>
    <div class="dlg-cab"><h2>Turmas que apoio</h2><button type="button" class="fechar" aria-label="Fechar">✕</button></div>
    <span class="rotulo">Anos inteiros <small>(todas as turmas, também as que forem criadas depois)</small></span>
    <div class="chips" id="ap-anos">${[...ANOS_ESC(), { id: "vae" }].map((a) => `<button type="button" class="chip" data-v="${a.id}" aria-pressed="${anos.has(a.id)}">${ANO_CURTO(a.id)}</button>`).join("")}</div>
    <span class="rotulo">Ou turmas soltas</span>
    <div id="ap-turmas">${Object.keys(porAno).length ? [...ANOS_ESC(), { id: "vae" }].filter((a) => porAno[a.id]).map((a) => `<p class="sub">${esc(ANOS_TXT(a.id))}</p><div class="chips">${porAno[a.id].map((t) =>
      `<button type="button" class="chip" data-t="${t.id}" aria-pressed="${turmas.has(t.id)}">${esc(t.nome)} <small>· ${esc(curtoEscola(t.escola))}</small></button>`).join("")}</div>`).join("")
      : `<p class="sub">Ainda não há turmas criadas por outros professores nas tuas escolas.</p>`}</div>
    <p class="erro" id="ap-erro" hidden></p>
    <button class="btn principal" type="submit">Guardar</button></form>`);
  $("#ap-anos", d).onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; const x = b.dataset.v; anos.has(x) ? anos.delete(x) : anos.add(x); b.setAttribute("aria-pressed", anos.has(x)); };
  $("#ap-turmas", d).onclick = (e) => { const b = e.target.closest("[data-t]"); if (!b) return; const x = b.dataset.t; turmas.has(x) ? turmas.delete(x) : turmas.add(x); b.setAttribute("aria-pressed", turmas.has(x)); };
  $("#f-apoio", d).onsubmit = async (e) => {
    e.preventDefault();
    try { await Conta.editarPerfil({ apoioAnos: [...anos], apoioTurmas: [...turmas] }); d.close(); avisar("Guardado."); vTurmas(); }
    catch (x) { if (x.code === "sem-perfil") { d.close(); return rota(); } const er = $("#ap-erro", d); er.hidden = false; er.textContent = Conta.msg(x); }
  };
}

function dialogo(html) {
  let d = $("#dlg-geral"); if (!d) { d = document.createElement("dialog"); d.id = "dlg-geral"; d.className = "dlg"; document.body.appendChild(d); }
  d.innerHTML = html; d.showModal(); const f = $(".fechar", d); if (f) f.onclick = () => d.close(); return d;
}

function dlgNovaTurma() {
  const p = Conta.perfil, anosP = p.anos && p.anos.length ? p.anos : INDICE.map((a) => a.id);
  let escola = p.escolas.length === 1 ? p.escolas[0] : null, ano = anosP.length === 1 ? anosP[0] : null, disc = null, cor = CORES_TURMA[0], letra = "";
  const d = dialogo(`<form class="dlg-in" id="f-turma" novalidate>
    <div class="dlg-cab"><h2>Nova turma</h2><button type="button" class="fechar" aria-label="Fechar">✕</button></div>
    ${p.escolas.length > 1 ? `<span class="rotulo">Escola</span><div class="chips" id="t-esc">${p.escolas.map((c) => `<button type="button" class="chip" data-v="${c}" aria-pressed="${c === escola}">${esc(curtoEscola(c))}</button>`).join("")}</div>` : `<p class="sub">🏫 ${esc(nomeEscola(escola))}</p>`}
    ${p.ee ? `<span class="rotulo">Turmas VAE <small>(Educação Especial, vários anos)</small></span><div class="chips" id="t-vae">${TURMAS_VAE.map((x) => `<button type="button" class="chip" data-v="${esc(x)}" aria-pressed="false">🧩 ${esc(x)}</button>`).join("")}</div>
    <button type="button" class="btn" id="t-vae-todas">🧩 Criar as ${TURMAS_VAE.length} turmas VAE de uma vez</button>
    <p class="sub">Ou uma turma normal:</p>` : ""}
    <span class="rotulo">Ano</span><div class="chips" id="t-ano">${INDICE.filter((a) => anosP.includes(a.id)).map((a) => `<button type="button" class="chip" data-v="${a.id}" aria-pressed="${a.id === ano}">${ANO_CURTO(a.id)}</button>`).join("")}</div>
    <span class="rotulo">Disciplina</span><div class="chips" id="t-disc"></div>
    ${p.ee ? `<p class="nota">Para alunos que acompanhas fora de uma turma, cria uma turma de apoio: disciplina «Apoio Educação Especial» e convida-os por email.</p>` : ""}
    <label for="t-letra">Turma <small>(ex.: A, B)</small></label><input id="t-letra" maxlength="12" placeholder="A">
    <span class="rotulo">Cor</span><div class="cores" id="t-cor">${CORES_TURMA.map((h, i) => `<button type="button" class="cor" style="--h:${h}" data-v="${h}" aria-pressed="${i === 0}" aria-label="Cor ${i + 1}"></button>`).join("")}</div>
    <p class="sub" id="t-prev"></p><p class="erro" id="t-erro" hidden></p>
    <button class="btn principal" type="submit">Criar turma</button></form>`);
  let vae = null;
  const nome = () => vae || `${ano ? ANO_CURTO(ano) : ""}${letra ? " " + letra : ""} · ${disc || ""}`.trim();
  const discs = () => {
    const doAno = ano ? INDICE.find((a) => a.id === ano).disciplinas.map((x) => x.disciplina) : [];
    const minhas = p.disciplinas || [], lista = doAno.filter((x) => minhas.includes(x)), outras = doAno.filter((x) => !minhas.includes(x));
    if (p.ee && ano) lista.unshift("Apoio Educação Especial");
    $("#t-disc", d).innerHTML = !ano ? `<span class="sub">Escolhe primeiro o ano.</span>` : [...lista, ...outras].map((x) => `<button type="button" class="chip${lista.includes(x) || !minhas.length ? "" : " fraco"}" data-v="${esc(x)}" aria-pressed="${x === disc}">${discVisual(x).ic} ${esc(x)}</button>`).join("");
    $("#t-prev", d).textContent = disc ? "Vai aparecer como: " + nome() : "";
  };
  discs();
  if ($("#t-esc", d)) $("#t-esc", d).onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; escola = b.dataset.v; $$("#t-esc .chip", d).forEach((c) => c.setAttribute("aria-pressed", c === b)); };
  if ($("#t-vae", d)) $("#t-vae", d).onclick = (e) => {
    const b = e.target.closest(".chip"); if (!b) return; vae = b.dataset.v; ano = "vae"; disc = "Apoio Educação Especial";
    $$("#t-vae .chip", d).forEach((c) => c.setAttribute("aria-pressed", c === b)); $$("#t-ano .chip", d).forEach((c) => c.setAttribute("aria-pressed", false));
    $("#t-disc", d).innerHTML = `<span class="sub">Turma VAE: junta alunos de vários anos.</span>`; $("#t-prev", d).textContent = "Vai aparecer como: " + vae;
  };
  if ($("#t-vae-todas", d)) $("#t-vae-todas", d).onclick = async (e) => {
    const er = $("#t-erro", d); if (!escola) { er.hidden = false; er.textContent = "Escolhe primeiro a escola."; return; }
    const b = e.target; b.disabled = true; b.textContent = "A criar…";
    try {
      const ja = (await Conta.minhasTurmas()).filter((t) => t.escola === escola).map((t) => t.nome);
      const faltam = TURMAS_VAE.filter((x) => !ja.includes(x));
      for (const [i, x] of faltam.entries()) await Conta.criarTurma({ escola, ano: "vae", disciplina: "Apoio Educação Especial", nome: x, cor: CORES_TURMA[(i + 1) % CORES_TURMA.length] });
      d.close(); avisar(faltam.length ? `Criadas ${faltam.length} turmas VAE.` : "As turmas VAE já existiam nesta escola."); vTurmas();
    } catch (x) { er.hidden = false; er.textContent = Conta.msg(x); b.disabled = false; }
  };
  $("#t-ano", d).onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; ano = b.dataset.v; disc = null; vae = null; if ($("#t-vae", d)) $$("#t-vae .chip", d).forEach((c) => c.setAttribute("aria-pressed", false)); $$("#t-ano .chip", d).forEach((c) => c.setAttribute("aria-pressed", c === b)); discs(); };
  $("#t-disc", d).onclick = (e) => { const b = e.target.closest(".chip"); if (!b || vae) return; disc = b.dataset.v; discs(); };
  $("#t-letra", d).oninput = (e) => { letra = e.target.value.trim(); if (!vae) discs(); };
  $("#t-cor", d).onclick = (e) => { const b = e.target.closest(".cor"); if (!b) return; cor = +b.dataset.v; $$("#t-cor .cor", d).forEach((c) => c.setAttribute("aria-pressed", c === b)); };
  $("#f-turma", d).onsubmit = async (e) => {
    e.preventDefault(); const er = $("#t-erro", d);
    if (!escola || !ano || !disc) { er.hidden = false; er.textContent = "Escolhe a escola, o ano e a disciplina."; return; }
    try { const id = await Conta.criarTurma({ escola, ano, disciplina: disc, nome: nome(), cor }); d.close(); avisar("Turma criada."); location.hash = "turma-" + id; }
    catch (x) { er.hidden = false; er.textContent = Conta.msg(x); }
  };
}

async function vTurma(tid) {
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A abrir a turma…</p>`;
  await carregarEscolas();
  const t = await Conta.turma(tid);
  if (!Conta.podeVerTurma(t)) { v.innerHTML = `<p class="erro">Esta turma não existe ou não tens acesso a ela.</p><a class="btn" href="#turmas">Voltar</a>`; return; }
  const dono = t.prof === Conta.utilizador.uid;
  const [ms, ws] = await Promise.all([Conta.listarMembros(tid), Conta.trabalhosDaTurma(tid)]);
  const pedidos = ms.filter((m) => m.estado === "pedido"), alunos = ms.filter((m) => m.estado === "aceite");
  const entregas = await Promise.all(ws.map((w) => Conta.entregasDoTrabalho(w.id, tid).catch(() => [])));
  const dv = discVisual(t.disciplina);
  v.innerHTML = `<section class="painel">
    <a class="voltar" href="#turmas">← As minhas turmas</a>
    <div class="faixa" style="--h:${t.cor}"><span class="ct-ic" aria-hidden="true">${dv.ic}</span><div><h1>${esc(t.nome)}</h1><p>${esc(nomeEscola(t.escola))} · ${esc(ANOS_TXT(t.ano))}${dono ? "" : " · Prof. " + esc(t.profNome || "") + " · estás como apoio (EE)"}</p></div>
      <span class="barra"><button class="btn grande" id="b-convidar">✉️ Convidar alunos</button><button class="btn principal grande" id="b-atribuir">📌 Dar um trabalho</button></span></div>
    <div id="convites-turma"></div>
    ${dono && pedidos.length ? `<div class="cartao destaque"><h2>Pedidos para entrar (${pedidos.length})</h2><ul class="pessoas">${pedidos.map((m) =>
      `<li><span class="avatar" aria-hidden="true">${esc(m.nome[0] || "?")}</span><b>${esc(m.nome)}</b><span class="acoes"><button class="btn principal" data-aceitar="${m.id}">✓ Aceitar</button><button class="btn" data-recusar="${m.id}">Recusar</button></span></li>`).join("")}</ul></div>` : ""}
    <div class="cartao"><h2>Trabalhos (${ws.length})</h2>
      ${ws.length ? `<div class="grelha">${ws.map((w, i) => {
        const para = w.para && w.para.length ? w.para.length : alunos.length, ent = entregas[i].filter((e) => e.estado === "entregue").length;
        const pct = para ? Math.round((ent / para) * 100) : 0;
        return `<a class="cartao-trab" href="#trabalho-${w.id}"><span class="ct-nome">${esc(w.titulo)}</span><span class="ct-sub">${esc(w.perfil)}${w.prof !== t.prof ? " · dado por " + esc(w.profNome || "") : ""}${w.prazo ? " · até " + esc(new Date(w.prazo).toLocaleDateString("pt-PT", { day: "numeric", month: "short" })) : ""}</span>
          <span class="barra-prog" role="img" aria-label="${ent} de ${para} entregaram"><span style="width:${pct}%"></span></span><span class="ct-rodape">✅ ${ent} de ${para} entregaram</span></a>`; }).join("")}</div>`
        : `<p class="sub">Ainda não há trabalhos. Carrega em «Dar um trabalho», escolhe o tema e o perfil e atribui.</p>`}
    </div>
    <div class="cartao"><h2>Alunos (${alunos.length})</h2>
      ${alunos.length ? `<ul class="pessoas">${alunos.map((m) => `<li><span class="avatar" aria-hidden="true">${esc(m.nome[0] || "?")}</span><b>${esc(m.nome)}</b>${dono ? `<span class="acoes"><button class="btn" data-recusar="${m.id}">Tirar da turma</button></span>` : ""}</li>`).join("")}</ul>`
        : `<p class="sub">Ainda não há alunos. ${t.ano === "vae" ? "Convida-os por email (✉️ Convidar alunos) ou eles pedem para entrar: as turmas VAE aparecem a todos os alunos desta escola" : `Os alunos do ${esc(ANOS_TXT(t.ano))} desta escola veem a turma quando entram e pedem para entrar`}${dono ? "; aparecem aqui para aceitares" : ""}.</p>`}
    </div>
    ${dono ? `<div class="barra"><button class="btn perigo" id="b-apagar-t">Apagar turma</button></div>` : ""}
  </section>`;
  v.onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.aceitar) { await Conta.aceitar(tid, b.dataset.aceitar); avisar("Aluno aceite."); vTurma(tid); }
    if (b.dataset.recusar) { if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Confirmar"; b.classList.add("perigo"); return; } await Conta.remover(tid, b.dataset.recusar); vTurma(tid); }
  };
  $("#b-atribuir").onclick = () => {
    const anoT = t.ano === "vae" && VAE_MULTI(t.nome) ? "multi" : t.ano;
    const ai = INDICE.findIndex((a) => a.id === anoT), di = ai >= 0 ? INDICE[ai].disciplinas.findIndex((d) => d.disciplina === t.disciplina) : -1;
    if (ai >= 0) Object.assign(ESTADO, { ai, di: Math.max(0, di), ti: 0 });
    try { sessionStorage.setItem("nee:turma-alvo", tid); } catch (x) {}
    location.hash = "professor"; avisar("Escolhe o tema e o perfil e carrega em «Dar à turma».");
  };
  $("#b-convidar").onclick = () => dlgConvidar({ papel: "aluno", turma: t, depois: () => listaConvites($("#convites-turma"), { turma: tid }, "aluno", t) });
  listaConvites($("#convites-turma"), { turma: tid }, "aluno", t);
  if ($("#b-apagar-t")) $("#b-apagar-t").onclick = async (e) => {
    const b = e.target; if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Confirmar: apagar turma"; return; }
    await Conta.apagarTurma(tid); avisar("Turma apagada."); location.hash = "turmas";
  };
}

/** Diálogo «Dar à turma» (chamado no ecrã das fichas). */
async function dlgAtribuir(info) {
  await carregarEscolas();
  const ts = [...(await Conta.minhasTurmas()), ...(await Conta.turmasApoiadas())];
  let alvo = null; try { alvo = sessionStorage.getItem("nee:turma-alvo"); } catch (e) {}
  if (!ts.length) { dialogo(`<div class="dlg-in"><div class="dlg-cab"><h2>Ainda não tens turmas</h2><button type="button" class="fechar" aria-label="Fechar">✕</button></div><p class="dlg-sub">Cria primeiro uma turma em «As minhas turmas».</p><a class="btn principal" href="#turmas">Ir para as turmas</a></div>`); return; }
  let tid = ts.some((t) => t.id === alvo) ? alvo : ts[0].id, para = new Set(), todos = true;
  const d = dialogo(`<form class="dlg-in" id="f-atr" novalidate>
    <div class="dlg-cab"><h2>Dar à turma</h2><button type="button" class="fechar" aria-label="Fechar">✕</button></div>
    <p class="dlg-sub"><b>${esc(info.titulo)}</b><br>${esc(info.sub)}</p>
    <span class="rotulo">Que turma?</span><div class="lista-turmas" id="a-turma">${ts.map((t) => `<button type="button" class="turma-opc" style="--h:${t.cor}" data-v="${t.id}" aria-pressed="${t.id === tid}">${discVisual(t.disciplina).ic} ${esc(t.nome)} <small>· ${esc(curtoEscola(t.escola))}${t.prof !== Conta.utilizador.uid ? " · apoio EE" : ""}</small></button>`).join("")}</div>
    <span class="rotulo">Para quem?</span><div class="chips" id="a-quem"><button type="button" class="chip" data-todos="1" aria-pressed="true">Toda a turma</button></div>
    <label for="a-prazo">Prazo <small>(opcional)</small></label><input type="date" id="a-prazo">
    <p class="erro" id="a-erro" hidden></p>
    <button class="btn principal" type="submit">📌 Dar o trabalho</button></form>`);
  const quem = async () => {
    const ms = (await Conta.listarMembros(tid)).filter((m) => m.estado === "aceite");
    para = new Set(); todos = true;
    $("#a-quem", d).innerHTML = `<button type="button" class="chip" data-todos="1" aria-pressed="true">Toda a turma (${ms.length})</button>` + ms.map((m) => `<button type="button" class="chip" data-v="${m.id}" aria-pressed="false">${esc(m.nome)}</button>`).join("");
  };
  quem();
  $("#a-turma", d).onclick = (e) => { const b = e.target.closest(".turma-opc"); if (!b) return; tid = b.dataset.v; $$("#a-turma .turma-opc", d).forEach((c) => c.setAttribute("aria-pressed", c === b)); quem(); };
  $("#a-quem", d).onclick = (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    if (b.dataset.todos) { todos = true; para.clear(); } else { todos = false; para.has(b.dataset.v) ? para.delete(b.dataset.v) : para.add(b.dataset.v); if (!para.size) todos = true; }
    $$("#a-quem .chip", d).forEach((c) => c.setAttribute("aria-pressed", c.dataset.todos ? todos : para.has(c.dataset.v)));
  };
  $("#f-atr", d).onsubmit = async (e) => {
    e.preventDefault(); const er = $("#a-erro", d);
    try {
      await Conta.atribuir({ turma: tid, ...info, para: todos ? [] : [...para], prazo: $("#a-prazo", d).value || null });
      d.close(); try { sessionStorage.removeItem("nee:turma-alvo"); } catch (x) {}
      avisar("Trabalho dado. Os alunos já o veem."); location.hash = "turma-" + tid;
    } catch (x) { er.hidden = false; er.textContent = Conta.msg(x); }
  };
}

// ---------- Professor: um trabalho e as entregas ----------
const ESTADOS = { nada: ["Por começar", "neutro"], curso: ["Em curso", "aviso-pill"], entregue: ["Entregue", "bom-pill"], visto: ["Visto ✓", "bom-pill"] };
function estadoDe(e) { if (!e) return "nada"; if (e.estado === "entregue") return e.visto ? "visto" : "entregue"; return "curso"; }

async function vTrabalhoProf(wid) {
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A abrir…</p>`;
  const w = await Conta.trabalho(wid).catch(() => null);
  if (!w) { v.innerHTML = `<p class="erro">Este trabalho já não existe ou não tens acesso.</p>`; return; }
  const [ms, es] = await Promise.all([Conta.listarMembros(w.turma), Conta.entregasDoTrabalho(wid, w.turma)]);
  const alunos = ms.filter((m) => m.estado === "aceite" && (!w.para || !w.para.length || w.para.includes(m.id)));
  const porAluno = Object.fromEntries(es.map((e) => [e.aluno, e]));
  v.innerHTML = `<section class="painel">
    <a class="voltar" href="#turma-${w.turma}">← Voltar à turma</a>
    <div class="painel-cab"><div><h1>${esc(w.titulo)}</h1><p class="sub">${esc(w.sub)} · dado por ${esc(w.profNome || "")}${w.prazo ? " · prazo " + esc(new Date(w.prazo).toLocaleDateString("pt-PT")) : ""}</p></div></div>
    <div class="grelha alunos">${alunos.map((m) => {
      const e = porAluno[m.id], st = estadoDe(e), [txt, cls] = ESTADOS[st], n = e && e.feitas ? e.feitas.length : 0;
      return `<a class="cartao-aluno" href="#entrega-${wid}.${m.id}"><span class="avatar grande" aria-hidden="true">${esc(m.nome[0] || "?")}</span><b>${esc(m.nome)}</b>
        <span class="pill ${cls}">${txt}</span><span class="sub">${n} de 5 fichas${e && e.entregueEm ? " · " + quando(e.entregueEm) : ""}</span></a>`; }).join("") || `<p class="sub">Ainda não há alunos aceites nesta turma.</p>`}</div>
    ${w.prof === Conta.utilizador.uid ? `<div class="barra"><button class="btn perigo" id="b-apagar-w">Apagar trabalho</button></div>` : ""}
  </section>`;
  if ($("#b-apagar-w")) $("#b-apagar-w").onclick = async (e) => {
    const b = e.target; if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Confirmar: apagar trabalho"; return; }
    await Conta.apagarTrabalho(wid); avisar("Trabalho apagado."); location.hash = "turma-" + w.turma;
  };
}

function fichasDoTrabalho(w) {
  return w.fichas.map((h, i) => ({ titulo: (w.titulos && w.titulos[i]) || `Ficha ${i + 1}`, html: limparHtml(h), fs: (w.fs && w.fs[i]) || 12 }));
}

async function vEntregaProf(wid, aluno) {
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A abrir…</p>`;
  const [w, e] = await Promise.all([Conta.trabalho(wid), Conta.entrega(wid, aluno)]);
  if (!w) { v.innerHTML = `<p class="erro">Este trabalho já não existe.</p>`; return; }
  const ms = await Conta.listarMembros(w.turma); const m = ms.find((x) => x.id === aluno) || { nome: e ? e.nome : "Aluno" };
  const resp = e ? await Conta.respostas(e.id) : {};
  const fichas = fichasDoTrabalho(w); let atual = 0;
  const st = estadoDe(e), [txt, cls] = ESTADOS[st];
  v.innerHTML = `<section class="painel">
    <a class="voltar" href="#trabalho-${wid}">← ${esc(w.titulo)}</a>
    <div class="painel-cab"><div class="pessoa-cab"><span class="avatar grande" aria-hidden="true">${esc(m.nome[0] || "?")}</span><div><h1>${esc(m.nome)}</h1><span class="pill ${cls}">${txt}</span></div></div></div>
    ${e ? `<div class="cartao"><label for="c-coment"><b>Comentário para o aluno</b></label><textarea id="c-coment" rows="2" placeholder="Ex.: Muito bem! Revê a pergunta 3.">${esc(e.comentario || "")}</textarea>
      <div class="barra"><button class="btn principal" id="b-visto">✓ Guardar e marcar como visto</button>${e.estado === "entregue" ? `<button class="btn" id="b-reabrir">↺ Devolver para corrigir</button>` : ""}</div></div>`
      : `<p class="sub">Este aluno ainda não começou.</p>`}
    <div class="separadores" role="tablist" id="seps"></div>
    <div class="folha-moldura" id="moldura"></div>
  </section>`;
  const mostrar = () => {
    $("#seps").innerHTML = fichas.map((f, i) => `<button class="separador" role="tab" data-f="${i}" aria-selected="${i === atual}"><span class="num">${i + 1}</span>${esc(f.titulo)}${resp[i] ? ' <span class="feito">●</span>' : ""}</button>`).join("");
    $("#moldura").innerHTML = folhaHtml(fichas[atual]);
    const fo = $("#moldura .folha"); tornarInterativa(fo, resp[atual] ? JSON.parse(resp[atual]) : null, () => {}, w.pre);
    soLeitura(fo);
  };
  $("#seps").onclick = (x) => { const b = x.target.closest(".separador"); if (b) { atual = +b.dataset.f; mostrar(); } };
  if (e) {
    $("#b-visto").onclick = async () => { await Conta.comentar(e.id, $("#c-coment").value.trim()); avisar("Guardado. O aluno vê o teu comentário."); };
    if ($("#b-reabrir")) $("#b-reabrir").onclick = async () => { await Conta.reabrir(e.id, w, aluno); avisar("Devolvido. O aluno pode corrigir e voltar a entregar."); vEntregaProf(wid, aluno); };
  }
  mostrar();
}
function soLeitura(fo) {
  fo.classList.add("so-ler");
  $$("textarea, input, button", fo).forEach((x) => { if (!x.classList.contains("ouvir")) x.disabled = true; });
  $$("[contenteditable]", fo).forEach((x) => x.setAttribute("contenteditable", "false"));
  $$(".desenho-ferr", fo).forEach((x) => x.remove());
}

// ---------- Aluno ----------
async function vEscolherTurma() {
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A procurar turmas…</p>`;
  await carregarEscolas();
  const ts = await Conta.minhasInscricoes();
  v.innerHTML = `<section class="painel">
    <a class="voltar" href="#trabalhos">← Os meus trabalhos</a>
    <div class="painel-cab"><div><h1>As turmas do ${esc(ANOS_TXT(Conta.perfil.ano))}</h1><p class="sub">${esc(nomeEscola(Conta.perfil.escola))}. Carrega na turma do teu professor. Ele tem de te aceitar.</p></div></div>
    ${ts.length ? `<div class="grelha">${ts.map((t) => {
      const dv = discVisual(t.disciplina);
      const est = t.estado === "aceite" ? `<span class="pill bom-pill">Estás nesta turma ✓</span>` : t.estado === "pedido" ? `<span class="pill aviso-pill">À espera do professor</span>` : `<span class="pill neutro">Pedir para entrar</span>`;
      return `<button class="cartao-turma" style="--h:${t.cor}" data-t="${t.id}" ${t.estado ? "disabled" : ""}><span class="ct-ic" aria-hidden="true">${dv.ic}</span><span class="ct-nome">${esc(t.nome)}</span><span class="ct-sub">Professor(a) ${esc(t.profNome || "")}</span><span class="ct-rodape">${est}</span></button>`; }).join("")}</div>`
      : `<div class="vazio"><span class="porta-ic" aria-hidden="true">🔎</span><h2>Ainda não há turmas do teu ano</h2><p>Pede ao teu professor para criar a turma nesta app. Depois volta aqui.</p></div>`}
  </section>`;
  $$("[data-t]").forEach((b) => (b.onclick = async () => { b.disabled = true; await Conta.pedirEntrada(b.dataset.t); avisar("Pedido enviado. Espera que o professor te aceite."); vEscolherTurma(); }));
}

async function vTrabalhos() {
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A carregar os teus trabalhos…</p>`;
  const [ws, insc] = await Promise.all([Conta.meusTrabalhos(), Conta.minhasInscricoes()]);
  const aceites = insc.filter((t) => t.estado === "aceite"), pedidos = insc.filter((t) => t.estado === "pedido");
  if (!aceites.length && !pedidos.length) return vEscolherTurma();
  const porFazer = ws.filter((w) => !w.entrega || w.entrega.estado !== "entregue"), feitos = ws.filter((w) => w.entrega && w.entrega.estado === "entregue");
  const cartao = (w) => {
    const dv = discVisual(w.disciplina || w.sub), st = estadoDe(w.entrega), [txt, cls] = ESTADOS[st], n = w.entrega && w.entrega.feitas ? w.entrega.feitas.length : 0;
    return `<a class="cartao-trab aluno-trab" href="#fazer-${w.id}" style="--h:${w.cor != null ? w.cor : dv.h}">
      <span class="ct-ic grande" aria-hidden="true">${dv.ic}</span><span class="ct-nome">${esc(w.titulo)}</span><span class="ct-sub">${esc(w.turmaNome || "")}</span>
      <span class="barra-prog"><span style="width:${(n / 5) * 100}%"></span></span>
      <span class="ct-rodape"><span class="pill ${cls}">${txt}</span>${w.prazo ? `<span>📅 ${esc(new Date(w.prazo).toLocaleDateString("pt-PT", { day: "numeric", month: "short" }))}</span>` : ""}${w.entrega && w.entrega.comentario ? `<span title="O professor deixou um comentário">💬</span>` : ""}</span></a>`;
  };
  v.innerHTML = `<section class="painel">
    <div class="painel-cab"><h1>Olá, ${esc(primeiro(Conta.perfil.nome))}! 👋</h1><a class="btn" href="#turmas">As minhas turmas</a></div>
    ${pedidos.length ? `<p class="nota">À espera do professor: ${pedidos.map((t) => esc(t.nome)).join(", ")}.</p>` : ""}
    <h2 class="titulo-sec">Para fazer (${porFazer.length})</h2>
    ${porFazer.length ? `<div class="grelha">${porFazer.map(cartao).join("")}</div>` : `<div class="vazio pequeno"><span class="porta-ic" aria-hidden="true">🎉</span><p>Não tens trabalhos por fazer.</p></div>`}
    ${feitos.length ? `<h2 class="titulo-sec">Entregues (${feitos.length})</h2><div class="grelha">${feitos.map(cartao).join("")}</div>` : ""}
  </section>`;
}

async function vFazer(wid) {
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A abrir o trabalho…</p>`;
  const w = await Conta.trabalho(wid).catch(() => null);
  if (!w) { v.innerHTML = `<p class="erro">Este trabalho já não existe.</p><a class="btn" href="#trabalhos">Voltar</a>`; return; }
  let e = await Conta.entrega(wid, Conta.utilizador.uid).catch(() => null);
  const resp = e ? await Conta.respostas(e.id) : {};
  const fichas = fichasDoTrabalho(w); let atual = 0;
  const entregue = () => e && e.estado === "entregue";
  const feitas = () => Object.keys(resp).filter((k) => { try { return JSON.parse(resp[k]).some((x) => x && (typeof x !== "object" || x.t || x.img)); } catch (x) { return false; } }).map(Number);
  v.innerHTML = `<section class="aluno-tarefa">
    <a class="voltar" href="#trabalhos">← Os meus trabalhos</a>
    <div class="aluno-barra"><div><h1>${esc(w.titulo)}</h1><p class="sub">${esc(w.profNome || "")}${w.prazo ? " · até " + esc(new Date(w.prazo).toLocaleDateString("pt-PT")) : ""}</p></div>
      <div class="barra">
        <button class="btn" id="b-menos" aria-label="Letra mais pequena">A−</button><button class="btn" id="b-mais" aria-label="Letra maior">A+</button>
        <button class="btn" id="b-verificar">✔️ Ver V/F</button>
        <button class="btn principal" id="b-entregar">📤 Entregar ao professor</button>
      </div></div>
    <div id="coment"></div>
    <div class="separadores" role="tablist" id="seps"></div>
    <div id="res" class="resultado" hidden></div>
    <div class="folha-moldura" id="moldura"></div>
    <p class="guardado" id="guardado"></p>
  </section>`;
  let escala = ler("nee:escala", 1); document.documentElement.style.setProperty("--escala", escala);
  const mudar = (x) => { escala = Math.min(1.6, Math.max(0.85, +(escala + x).toFixed(2))); guardar("nee:escala", escala); document.documentElement.style.setProperty("--escala", escala); };
  $("#b-mais").onclick = () => mudar(0.1); $("#b-menos").onclick = () => mudar(-0.1);
  const topo = () => {
    $("#coment").innerHTML = (e && e.comentario ? `<div class="comentario"><b>💬 O professor diz:</b> ${esc(e.comentario)}</div>` : "") +
      (entregue() ? `<div class="resultado">✅ Já entregaste este trabalho. ${e.visto ? "O professor já o viu." : "O professor ainda não o viu."}</div>` : "") +
      (entregue() && fichas.length === 5 ? `<div class="galeria-aviso"><span aria-hidden="true">🖼️</span><span>Já podes ver os projetos dos teus colegas sobre este tema.</span><button class="btn principal" id="b-galeria">Ver projetos dos colegas</button></div>` : "");
    $("#b-entregar").hidden = entregue(); $("#b-verificar").hidden = false;
    if ($("#b-galeria")) $("#b-galeria").onclick = () => vGaleria(w);
  };
  let recolher = null, t;
  const gravar = async (n) => {
    if (!recolher || entregue()) return;
    resp[n] = JSON.stringify(recolher());
    try { await Conta.guardarResposta(w, n, recolher(), feitas()); if (!e) e = await Conta.entrega(wid, Conta.utilizador.uid); $("#guardado").textContent = "✓ Guardado"; }
    catch (x) { $("#guardado").textContent = "⚠️ Não foi possível guardar. Verifica a internet."; }
  };
  const mostrar = () => {
    $("#seps").innerHTML = fichas.map((f, i) => `<button class="separador" role="tab" data-f="${i}" aria-selected="${i === atual}"><span class="num">${i + 1}</span>${esc(f.titulo)}${feitas().includes(i) ? ' <span class="feito">●</span>' : ""}</button>`).join("");
    $("#res").hidden = true; $("#moldura").innerHTML = folhaHtml(fichas[atual]);
    const fo = $("#moldura .folha"), n = atual;
    recolher = tornarInterativa(fo, resp[n] ? JSON.parse(resp[n]) : null, () => { clearTimeout(t); $("#guardado").textContent = "A guardar…"; t = setTimeout(() => gravar(n), 900); }, w.pre);
    if (entregue()) soLeitura(fo);
    topo();
  };
  $("#seps").onclick = async (x) => { const b = x.target.closest(".separador"); if (!b) return; clearTimeout(t); await gravar(atual); atual = +b.dataset.f; mostrar(); };
  $("#b-verificar").onclick = () => {
    const linhas = $$("#moldura table.vf tr"), r = $("#res"); r.hidden = false;
    if (!linhas.length) { r.textContent = "Esta ficha não tem perguntas de Verdadeiro ou Falso. Experimenta a ficha 2."; return; }
    let certas = 0, res = 0;
    linhas.forEach((tr) => { const s = $("button[aria-pressed=true]", tr); tr.classList.remove("certo", "errado"); if (!s) return; res++; const ok = s.dataset.v === tr.dataset.certo; if (ok) certas++; tr.classList.add(ok ? "certo" : "errado"); });
    r.textContent = res ? `Acertaste ${certas} de ${linhas.length}.${certas < res ? " Lê outra vez as frases a vermelho." : " Muito bem!"}` : "Primeiro escolhe V ou F em cada frase.";
  };
  $("#b-entregar").onclick = async () => {
    const b = $("#b-entregar");
    if (b.dataset.ok !== "1") { const f = feitas().length; b.dataset.ok = "1"; b.textContent = f < 5 ? `Fizeste ${f} de 5. Entregar mesmo assim?` : "Confirmar: entregar"; return; }
    clearTimeout(t); await gravar(atual);
    try {
      if (!e) { await Conta.guardarResposta(w, atual, recolher(), feitas()); }
      await Conta.entregar(w); e = await Conta.entrega(wid, Conta.utilizador.uid);
      if (fichas.length === 5 && feitas().includes(4)) await Conta.publicarProjeto(w, w.fichas[4], JSON.parse(resp[4])).catch((x) => console.warn(x));
      avisar("Entregue! 🎉 O professor já pode ver."); mostrar();
    }
    catch (x) { avisar(Conta.msg(x)); }
  };
  mostrar();
}

// ---------- Conta, admin e privacidade ----------
async function vConta() {
  await carregarEscolas();
  const u = Conta.utilizador, p = Conta.perfil, v = $("#vista");
  v.innerHTML = `<section class="painel estreito">
    <div class="painel-cab"><div class="pessoa-cab"><span class="avatar grande" aria-hidden="true">${esc((p.nome || "?")[0])}</span><div><h1>${esc(p.nome)}</h1><p class="sub">${p.papel === "prof" ? (p.ee ? "Professor(a) de Educação Especial" : "Professor(a)") : "Aluno(a) · " + esc(ANOS_TXT(p.ano))} · ${esc(u.email || "")}</p>
      <p class="sub">🏫 ${esc(nomeAgr(p.agrupamento))}: ${(p.papel === "prof" ? p.escolas : [p.escola]).map((c) => esc(curtoEscola(c))).join(", ")}</p></div></div>
      <span class="barra"><a class="btn" href="#perfil">✏️ Editar perfil</a><button class="btn" id="b-sair">Sair</button></span></div>
    ${p.papel === "prof" ? `<div class="cartao"><h2>As minhas fichas adaptadas</h2><div id="l-fichas"><p class="a-carregar">A carregar…</p></div></div>` : ""}
    <p class="sub pequeno">Versão da app: ${esc(window.VERSAO_APP || "")}</p>
    <div class="cartao"><h2>Privacidade</h2><p class="sub">Guardamos ${p.papel === "prof" ? "o teu nome, email, anos, disciplinas, turmas, fichas adaptadas e trabalhos" : "o teu nome, ano, turmas e respostas aos trabalhos (só o teu professor os vê)"}. <a href="#privacidade">Ler a política de privacidade</a>.</p>
      <div class="barra"><button class="btn perigo" id="b-apagar">Apagar a minha conta</button></div><p class="erro" id="c-erro" hidden></p></div>
  </section>`;
  $("#b-sair").onclick = async () => { await Conta.sair(); location.hash = ""; avisar("Sessão terminada."); };
  $("#b-apagar").onclick = async (e) => {
    const b = e.target; if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Confirmar: apagar tudo para sempre"; return; }
    try { await Conta.apagarConta(); location.hash = ""; avisar("Conta apagada."); } catch (x) { const er = $("#c-erro"); er.hidden = false; er.textContent = Conta.msg(x); }
  };
  if (p.papel === "prof") {
    try {
      const fs = await Conta.minhasFichas();
      $("#l-fichas").innerHTML = fs.length ? `<ul class="recentes">${fs.map((f) => `<li><button data-abrir="${f.codigo}"><span>${esc(f.titulo || "Ficha")}</span><small>${esc(f.sub || "")} · ${Object.keys(f.f).length} de 5 adaptadas</small></button></li>`).join("")}</ul>`
        : `<p class="sub">Ainda não adaptaste fichas. Em «Fichas», abre um tema e carrega em «Adaptar texto». Os originais nunca mudam.</p>`;
      $$("[data-abrir]").forEach((b) => (b.onclick = () => { const k = lerCodigo(b.dataset.abrir); if (!k) return; Object.assign(ESTADO, { ai: k.ai, di: k.di, ti: k.ti, pi: k.pi }); location.hash = "professor"; }));
    } catch (x) { $("#l-fichas").innerHTML = `<p class="erro">Não foi possível carregar.</p>`; }
  }
}

async function vAdmin() {
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A carregar…</p>`;
  await carregarEscolas();
  const ps = await Conta.profsPorAprovar();
  const linha = (p) => `<li><span class="avatar" aria-hidden="true">${esc((p.nome || "?")[0])}</span>
    <span class="t-info"><b>${esc(p.nome)}</b>${p.ee ? ` <span class="pill neutro">Educação Especial</span>` : ""}
      <small class="sub">${esc(p.email || "")}</small>
      <small class="sub">🏫 ${esc(nomeAgr(p.agrupamento))}: ${(p.escolas || []).map((c) => esc(curtoEscola(c))).join(", ")}</small>
      <small class="sub">${esc((p.disciplinas || []).join(", "))}${(p.anos || []).length ? " · " + esc(p.anos.map(ANO_CURTO).join(", ")) : ""}${p.ee && (p.apoioAnos || []).length ? " · apoio: " + esc(p.apoioAnos.map(ANO_CURTO).join(", ")) : ""}</small></span>
    <span class="acoes"><button class="btn principal" data-ok="${p.id}">Aprovar</button><button class="btn" data-nao="${p.id}">Recusar</button></span></li>`;
  v.innerHTML = `<section class="painel estreito">
    <div class="painel-cab"><div><h1>Convidar professores</h1><p class="sub">Quem entrar com o email convidado fica logo aprovado.</p></div><button class="btn principal" id="b-conv-prof">✉️ Convidar professores</button></div>
    <div id="convites-prof"></div>
    <div class="painel-cab"><div><h1>Contas por aprovar</h1><p class="sub">Professores que entraram com um email fora de @${esc(window.DOMINIO_ESCOLA || "")} ou de outro agrupamento. Não são enviados emails: os pedidos aparecem só aqui.</p></div></div>
    ${ps.length ? `<ul class="pessoas">${ps.map(linha).join("")}</ul>` : `<div class="vazio pequeno"><span class="porta-ic" aria-hidden="true">✅</span><p>Não há contas à espera.</p></div>`}</section>`;
  $("#b-conv-prof").onclick = () => dlgConvidar({ papel: "prof", agrupamento: Conta.perfil.agrupamento, escolas: [], depois: () => listaConvites($("#convites-prof"), { papel: "prof" }, "prof") });
  listaConvites($("#convites-prof"), { papel: "prof" }, "prof");
  v.onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.ok) { await Conta.aprovarProf(b.dataset.ok); avisar("Conta aprovada."); vAdmin(); }
    if (b.dataset.nao) { if (b.dataset.c !== "1") { b.dataset.c = "1"; b.textContent = "Confirmar"; b.classList.add("perigo"); return; } await Conta.recusarProf(b.dataset.nao); avisar("Pedido recusado."); vAdmin(); }
  };
}

function vPrivacidade() {
  $("#vista").innerHTML = `<article class="painel estreito texto">
    <h1>Política de privacidade</h1>
    <p><b>Quem somos.</b> «Fichas à Medida» é uma app de fichas de trabalho para alunos com medidas de suporte (ACS e ACNS), feita por um professor do Agrupamento de Escolas de Alapraia.</p>
    <h2>O que guardamos</h2>
    <ul><li><b>Alunos:</b> primeiro e último nome, ano de escolaridade, as turmas em que pediste para entrar e as respostas aos trabalhos. Não pedimos apelido, data de nascimento, morada nem fotografia.</li>
    <li><b>Professores:</b> nome, email, anos e disciplinas que leciona, turmas, fichas adaptadas e trabalhos atribuídos.</li>
    <li>O email e a palavra-passe são geridos pelo Google Firebase Authentication. A palavra-passe nunca é vista por ninguém.</li></ul>
    <h2>Para que serve</h2><p>Só para o professor atribuir trabalhos e ver as respostas dos seus alunos. Não há publicidade nem partilha com terceiros.</p>
    <h2>Quem vê o quê</h2><ul><li>O aluno vê só os seus trabalhos e respostas.</li><li>O professor vê só as suas turmas e o nome e as respostas dos alunos que aceitou. Quando pedes para entrar numa turma, esse professor vê o teu nome para te poder aceitar.</li><li>Os outros alunos não veem o teu nome nem as tuas respostas. Ninguém vê o email dos alunos.</li></ul>
    <h2>Onde fica</h2><p>Nos servidores do Google Firebase na União Europeia (localização eur3).</p>
    <h2>Menores de 13 anos</h2><p>Os alunos com menos de 13 anos só podem usar a app com autorização do encarregado de educação, que é pedida no registo.</p>
    <h2>Os teus direitos</h2><p>Podes apagar a tua conta e todos os teus dados a qualquer momento em «A minha conta» → «Apagar a minha conta». Para outras questões, fala com o teu professor ou com o encarregado de proteção de dados do agrupamento.</p>
    <p class="sub">Não escrevas nas fichas informações sobre a tua saúde ou a tua família.</p>
    <a class="btn" href="#">← Voltar</a></article>`;
}

// ---------- Galeria de projetos dos colegas ----------
async function vGaleria(w) {
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A carregar os projetos…</p>`;
  let ps = [], meu = false;
  try { [meu, ps] = await Promise.all([Conta.temProjetoPublicado(w), Conta.projetosDosColegas(w)]); }
  catch (x) { ps = null; }
  v.innerHTML = `<section class="painel">
    <a class="voltar" href="#fazer-${w.id}">← Voltar ao meu trabalho</a>
    <div class="painel-cab"><div><h1>Projetos dos colegas</h1><p class="sub">${esc(w.titulo)} · só aparecem os projetos já entregues</p></div></div>
    ${!meu ? `<div class="vazio pequeno"><span class="porta-ic" aria-hidden="true">🔒</span><p>Para veres os projetos dos colegas, faz a ficha 5 (Projeto) e entrega o trabalho.</p></div>`
      : ps === null ? `<p class="erro">Não foi possível carregar. Verifica a internet.</p>`
      : ps.length ? `<div class="grelha">${ps.map((p, i) => `<button class="cartao-aluno" data-i="${i}"><span class="avatar grande" aria-hidden="true">${esc((p.nome || "?")[0])}</span><b>${esc(p.nome)}</b><span class="sub">${p.quando ? quando(p.quando) : ""}</span></button>`).join("")}</div><div id="g-ver"></div>`
      : `<div class="vazio pequeno"><span class="porta-ic" aria-hidden="true">⏳</span><p>Ainda nenhum colega entregou o projeto deste tema. Volta mais tarde.</p></div>`}
  </section>`;
  $$("[data-i]").forEach((b) => (b.onclick = () => {
    const p = ps[+b.dataset.i];
    $("#g-ver").innerHTML = `<h2 class="titulo-sec">Projeto de ${esc(p.nome)}</h2><div class="folha-moldura">${folhaHtml({ html: limparHtml(p.ficha), fs: p.fs })}</div>`;
    const fo = $("#g-ver .folha"); let r = null; try { r = JSON.parse(p.r); } catch (x) {}
    tornarInterativa(fo, r, () => {}, p.pre); soLeitura(fo);
    $$(".cab-escola, .ref", fo).forEach((x) => x.remove());
    $("#g-ver").scrollIntoView({ behavior: "smooth" });
  }));
}

// ---------- Editar perfil ----------
async function vEditarPerfil() {
  const v = $("#vista"), p = Conta.perfil; v.innerHTML = `<p class="a-carregar">A preparar…</p>`;
  await carregarEscolas();
  const prof = p.papel === "prof";
  const anos = new Set(p.anos || []), discs = new Set(p.disciplinas || []), apoio = new Set(p.apoioAnos || []); let ee = !!p.ee, anoAluno = p.ano;
  const todas = [...new Set(INDICE.flatMap((a) => a.disciplinas.map((d) => d.disciplina)))].sort((a, b) => a.localeCompare(b, "pt"));
  const chipsAnos = (id, set, vae) => `<div class="chips grandes" id="${id}">${[...ANOS_ESC(), ...(vae ? [{ id: "vae" }] : [])].map((a) => `<button type="button" class="chip" data-v="${a.id}" aria-pressed="${set.has(a.id)}">${ANO_CURTO(a.id)}</button>`).join("")}</div>`;
  v.innerHTML = `<form class="cartao formulario largo" id="f-editar" novalidate>
    <a class="voltar" href="#conta">← A minha conta</a>
    <h1>Editar perfil</h1>
    <label for="p-nome">Nome</label><input id="p-nome" maxlength="40" value="${esc(p.nome)}">
    <span class="rotulo">Escola</span><div id="seletor"></div>
    ${prof ? `
      <label class="interruptor"><input type="checkbox" id="p-ee" ${ee ? "checked" : ""}> <span><b>Sou professor de Educação Especial</b><small>Tens acesso às turmas que apoias, mesmo que tenham sido criadas por outros professores.</small></span></label>
      <div id="p-ee-anos" ${ee ? "" : "hidden"}><span class="rotulo">Que anos apoias? <small>(todas as turmas desses anos nas tuas escolas)</small></span>${chipsAnos("p-apoio", apoio, true)}</div>
      <span class="rotulo">Que anos lecionas?</span>${chipsAnos("p-anos", anos)}
      <span class="rotulo">Que disciplinas?</span>
      <div class="chips" id="p-discs">${todas.map((d) => `<button type="button" class="chip disc" data-v="${esc(d)}" aria-pressed="${discs.has(d)}">${discVisual(d).ic} ${esc(d)}</button>`).join("")}</div>`
    : `<span class="rotulo">Ano</span><div class="chips grandes" id="p-ano">${ANOS_ESC().map((a) => `<button type="button" class="chip" data-v="${a.id}" aria-pressed="${a.id === anoAluno}">${ANO_CURTO(a.id)}</button>`).join("")}</div>`}
    <p class="nota" id="p-aviso" hidden>Mudar de escola ou ativar a Educação Especial pode precisar de nova aprovação do administrador (exceto contas da escola).</p>
    <p class="erro" id="p-erro" hidden></p>
    <button class="btn principal grande" type="submit">Guardar</button></form>`;
  const s = seletorEscola($("#seletor"), { multi: prof, inicial: { agrupamento: p.agrupamento, escolas: prof ? p.escolas || [] : p.escola ? [p.escola] : [] } });
  const multi = (id, set) => { const el = $(id); if (el) el.onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; const x = b.dataset.v; set.has(x) ? set.delete(x) : set.add(x); b.setAttribute("aria-pressed", set.has(x)); }; };
  multi("#p-anos", anos); multi("#p-discs", discs); multi("#p-apoio", apoio);
  if ($("#p-ano")) $("#p-ano").onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; anoAluno = b.dataset.v; $$("#p-ano .chip").forEach((c) => c.setAttribute("aria-pressed", c === b)); };
  if ($("#p-ee")) $("#p-ee").onchange = (e) => { ee = e.target.checked; $("#p-ee-anos").hidden = !ee; $("#p-aviso").hidden = false; };
  $("#f-editar").onsubmit = async (e) => {
    e.preventDefault();
    const x = s.valor(), erro = (t) => { const q = $("#p-erro"); q.hidden = false; q.textContent = t; }, nome = $("#p-nome").value.trim().replace(/\s+/g, " ");
    if (!nome || (!prof && nome.split(" ").length < 2)) return erro(prof ? "Escreve o teu nome." : "Escreve o primeiro e o último nome.");
    if (!x.agrupamento || !x.escolas.length) return erro("Escolhe o agrupamento e a escola.");
    const campos = { nome };
    if (prof) {
      if (x.agrupamento !== p.agrupamento) campos.agrupamento = x.agrupamento;
      if (JSON.stringify([...x.escolas].sort()) !== JSON.stringify([...(p.escolas || [])].sort())) campos.escolas = x.escolas;
      if (ee !== !!p.ee) campos.ee = ee;
      Object.assign(campos, { anos: [...anos], disciplinas: [...discs], apoioAnos: ee ? [...apoio] : [] });
    } else {
      if (x.agrupamento !== p.agrupamento) campos.agrupamento = x.agrupamento;
      if (x.escolas[0] !== p.escola) campos.escola = x.escolas[0];
      if (anoAluno) campos.ano = anoAluno;
    }
    try { await Conta.editarPerfil(campos); avisar("Perfil guardado."); location.hash = prof ? "turmas" : "trabalhos"; }
    catch (y) { if (y.code === "sem-perfil") return rota(); erro(Conta.msg(y)); }
  };
}

// ---------- Convites por email ----------
const LINK_APP = () => location.origin + location.pathname + "#convite";
function textoConvite(papel, de, turmaNome) {
  return papel === "prof"
    ? `Olá!\n\n${de} convidou-te para a app Fichas à Medida (fichas ACS e ACNS do pré-escolar ao 12.º ano, turmas e trabalhos).\n\n1. Abre: ${LINK_APP()}\n2. Carrega em «Sou professor» e entra com ESTE email (com o Google ou criando uma conta).\n3. A tua conta de professor fica logo aprovada.\n\nO convite é válido durante 30 dias.`
    : `Olá!\n\nO(A) professor(a) ${de} convidou-te para a turma «${turmaNome}» na app Fichas à Medida.\n\n1. Abre: ${LINK_APP()}\n2. Carrega em «Sou aluno» e entra com ESTE email (com o Google ou criando uma conta).\n3. Ficas logo na turma e vês os trabalhos.\n\nSe tiveres menos de 13 anos, pede ao teu encarregado de educação para te ajudar.\nO convite é válido durante 30 dias.`;
}
const assuntoConvite = (papel) => (papel === "prof" ? "Convite: Fichas à Medida (professor)" : "Convite para a tua turma na app Fichas à Medida");
const mailtoConvite = (emails, papel, texto) => `mailto:?bcc=${encodeURIComponent(emails.join(","))}&subject=${encodeURIComponent(assuntoConvite(papel))}&body=${encodeURIComponent(texto)}`;
async function copiar(txt) { try { await navigator.clipboard.writeText(txt); avisar("Copiado. Cola no WhatsApp, Teams ou email."); } catch (e) { avisar("Não consegui copiar. Seleciona o texto e copia à mão."); } }
const separarEmails = (s) => s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);

/** Diálogo para convidar: papel "aluno" (turma) ou "prof" (admin). */
function dlgConvidar({ papel, turma, agrupamento, escolas, depois }) {
  const texto = textoConvite(papel, Conta.perfil.nome, turma && turma.nome);
  const d = dialogo(`<form class="dlg-in" id="f-conv" novalidate>
    <div class="dlg-cab"><h2>${papel === "prof" ? "Convidar professores" : "Convidar alunos para " + esc(turma.nome)}</h2><button type="button" class="fechar" aria-label="Fechar">✕</button></div>
    <label for="c-emails">Emails <small>(um por linha ou separados por vírgulas)</small></label>
    <textarea id="c-emails" rows="4" placeholder="nome@exemplo.pt"></textarea>
    <p class="dlg-sub">${papel === "prof" ? "Quem entrar com um destes emails fica logo aprovado como professor." : "Quem entrar com um destes emails fica logo aceite nesta turma."} O email só fica guardado até o convite ser aceite (no máximo 30 dias).</p>
    <p class="erro" id="c-erro" hidden></p>
    <button class="btn principal" type="submit">Criar convites</button></form>`);
  $("#f-conv", d).onsubmit = async (e) => {
    e.preventDefault(); const er = $("#c-erro", d), lista = separarEmails($("#c-emails", d).value);
    if (!lista.length) { er.hidden = false; er.textContent = "Escreve pelo menos um email."; return; }
    try {
      const ok = await Conta.convidar({ papel, emails: lista, turma, agrupamento, escolas });
      if (!ok.length) { er.hidden = false; er.textContent = "Nenhum email válido."; return; }
      d.innerHTML = `<div class="dlg-in"><div class="dlg-cab"><h2>Convites criados (${ok.length})</h2><button type="button" class="fechar" aria-label="Fechar">✕</button></div>
        <p class="dlg-sub">Agora envia a mensagem. Abre o teu programa de email com os endereços em «Bcc», para ninguém ver os emails dos outros.</p>
        <a class="btn principal" href="${mailtoConvite(ok, papel, texto)}">✉️ Abrir o meu email</a>
        <button type="button" class="btn" id="c-copiar">📋 Copiar a mensagem</button>
        <pre class="msg-convite">${esc(texto)}</pre>
        <p class="sub pequeno">Enviado para: ${ok.map(esc).join(", ")}</p></div>`;
      $(".fechar", d).onclick = () => { d.close(); if (depois) depois(); };
      $("#c-copiar", d).onclick = () => copiar(texto);
    } catch (x) { er.hidden = false; er.textContent = Conta.msg(x); }
  };
}

/** Lista de convites pendentes de quem convidou (com reenviar e cancelar). */
async function listaConvites(el, filtro, papel, turma) {
  let cs = [];
  try { cs = await Conta.meusConvites(filtro); } catch (e) { el.innerHTML = ""; return; }
  if (!cs.length) { el.innerHTML = ""; return; }
  const texto = textoConvite(papel, Conta.perfil.nome, turma && turma.nome);
  el.innerHTML = `<div class="cartao"><h2>Convites por aceitar (${cs.length})</h2><ul class="pessoas">${cs.map((c) =>
    `<li><span class="avatar" aria-hidden="true">✉️</span><span class="t-info"><b>${esc(c.email)}</b><small class="sub">caduca a ${esc(c.expira.toDate().toLocaleDateString("pt-PT"))}</small></span>
      <span class="acoes"><a class="btn" href="${mailtoConvite([c.email], papel, texto)}">Reenviar</a><button class="btn" data-cancelar="${c.id}">Cancelar</button></span></li>`).join("")}</ul></div>`;
  el.onclick = async (e) => {
    const b = e.target.closest("[data-cancelar]"); if (!b) return;
    if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Confirmar"; b.classList.add("perigo"); return; }
    await Conta.cancelarConvite(b.dataset.cancelar); avisar("Convite cancelado."); listaConvites(el, filtro, papel, turma);
  };
}

/** Caixa para quem entrou com email e palavra-passe ainda não confirmados (sem isso os convites não se aplicam). */
function caixaVerificacao() {
  const u = Conta.utilizador;
  if (!u || Conta.emailVerificado() || !u.email) return "";
  return `<div class="cartao destaque" id="verif"><b>Recebeste um convite por email?</b>
    <p class="sub">Confirma primeiro o teu email (${esc(u.email)}). Assim o convite é aplicado sozinho.</p>
    <div class="barra"><button type="button" class="btn" id="v-enviar">Enviar email de confirmação</button><button type="button" class="btn principal" id="v-ja">Já confirmei</button></div></div>`;
}
function ligarVerificacao() {
  if ($("#v-enviar")) $("#v-enviar").onclick = async () => { try { await Conta.enviarVerificacao(); avisar("Enviado. Abre o teu email e carrega no link."); } catch (e) { avisar(Conta.msg(e)); } };
  if ($("#v-ja")) $("#v-ja").onclick = async () => { const ok = await Conta.verificarDeNovo().catch(() => false); if (ok) { avisar("Email confirmado."); rota(); } else avisar("Ainda não está confirmado. Abre o link que recebeste por email."); };
}

// ---------- Escola no cabeçalho das fichas (professor) ----------
function textoCab(cod, agr) {
  const e = ESC_POR_COD[cod]; if (!e) return "";
  return e.u.na ? e.n : `${e.u.n} · ${e.n}`;
}
async function definirCab() {
  const p = Conta.perfil; if (!p || p.papel !== "prof" || !(p.escolas || []).length) { window.CAB_ESCOLA = ""; return; }
  await carregarEscolas();
  let c = ler("nee:cab-escola", null); if (!p.escolas.includes(c)) c = p.escolas[0];
  window.CAB_ESCOLA = textoCab(c, p.agrupamento);
}
function escolherCab(c) { guardar("nee:cab-escola", c); window.CAB_ESCOLA = textoCab(c, Conta.perfil.agrupamento); }
function seletorCabHtml() {
  const p = Conta.perfil; if (!Conta.ativo() || !p || p.papel !== "prof" || (p.escolas || []).length < 2) return "";
  let c = ler("nee:cab-escola", null); if (!p.escolas.includes(c)) c = p.escolas[0];
  return `<label class="cab-sel">🏫 Escola no cabeçalho das fichas: <select id="cab-esc">${p.escolas.map((e) => `<option value="${e}" ${e === c ? "selected" : ""}>${esc(curtoEscola(e))}</option>`).join("")}</select></label>`;
}
