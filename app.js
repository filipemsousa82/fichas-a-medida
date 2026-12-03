/* Fichas à Medida — app estática (sem servidor). Lê dados/indice.json e dados/<ano>/<disciplina>.json.
   Nenhum dado de alunos sai do aparelho: as respostas ficam no localStorage e são entregues num ficheiro. */
"use strict";

// ---------- Perfis (ACS: níveis 1–3; ACNS: graus 1–3, o Grau 1 usa o Nível 3 + palavras-chave) ----------
const PERFIS = [
  { id: "n1", grupo: "ACS", curto: "Nível 1", nome: "Nível 1 - Elementar", nivel: 1, apoio: false },
  { id: "n2", grupo: "ACS", curto: "Nível 2", nome: "Nível 2 - Intermédio", nivel: 2, apoio: false },
  { id: "n3", grupo: "ACS", curto: "Nível 3", nome: "Nível 3 - Avançado", nivel: 3, apoio: false },
  { id: "g1", grupo: "ACNS", curto: "Grau 1", nome: "Grau 1 - Com apoio", nivel: 3, apoio: true },
  { id: "g2", grupo: "ACNS", curto: "Grau 2", nome: "Grau 2 - Regular", nivel: 4, apoio: true },
  { id: "g3", grupo: "ACNS", curto: "Grau 3", nome: "Grau 3 - Aprofundamento", nivel: 5, apoio: false },
  { id: "n4", grupo: "ACS", curto: "Nível 4", nome: "Nível 4 - Multideficiência", nivel: 6, apoio: false },
];
const P_MULTI = 6; // índice do Nível 4 (só na secção Multideficiência)
const eMulti = (ano) => !!ano && ano.id === "multi";
/** Ordem de apresentação dos anos (Multideficiência no fim); os índices (e os códigos) não mudam. */
const ORDEM_ANOS = () => INDICE.map((_, i) => i).sort((x, y) => (eMulti(INDICE[x]) - eMulti(INDICE[y])) || x - y);
const ANO_ROTULO = (id) => (id === "pre" ? "Pré" : id === "multi" ? "Multi" : id + ".º");
const DESC_PERFIL = {
  n1: "Adaptações curriculares significativas: vocabulário e frases curtas.",
  n2: "Adaptações curriculares significativas: textos simples e explicação por palavras próprias.",
  n3: "Adaptações curriculares significativas: texto completo, glossário e mapa de ideias.",
  g1: "Medidas não significativas: conteúdo do ano com apoio (palavras-chave à vista).",
  g2: "Medidas não significativas: conteúdo regular do ano, com palavras-chave.",
  g3: "Medidas não significativas: aprofundamento do conteúdo do ano.",
  n4: "Multideficiência (VAE): atividades funcionais e sensoriais, comunicação por escolhas e registo do apoio dado.",
};
const FS = { normal: { 1: 15, 2: 13, 3: 12, 4: 12, 5: 12, 6: 16 }, grande: { 1: 16, 2: 15, 3: 14, 4: 14, 5: 14, 6: 18 } };

// ---------- Utilitários ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const ler = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const apagar = (k) => { try { localStorage.removeItem(k); } catch (e) {} };
function avisar(txt) {
  const a = $("#aviso"); a.textContent = txt; a.hidden = false;
  clearTimeout(avisar.t); avisar.t = setTimeout(() => (a.hidden = true), 2600);
}
function baralhar(lista, semente) {
  let h = 2166136261; for (const c of semente) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function descarregar(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement("a"); a.href = url; a.download = nome; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}
const nomeFicheiro = (s) => s.replace(/[\\/:*?"<>|]/g, "-").trim();

// ---------- Dados ----------
let INDICE = [];
const CACHE = {};
async function carregarDisc(anoId, discId) {
  const k = anoId + "/" + discId;
  if (!CACHE[k]) {
    const r = await fetch(`dados/${anoId}/${discId}.json`);
    if (!r.ok) throw new Error("Não foi possível abrir " + k);
    CACHE[k] = await r.json();
  }
  return CACHE[k];
}

// ---------- Códigos de tarefa: AA DD TT P (ano, disciplina, tema, perfil) ----------
function fazerCodigo(ai, di, ti, pi) { return `${ai < 10 ? ai : String(ai).padStart(2, "0")}${String(di).padStart(2, "0")}${String(ti).padStart(2, "0")}${pi + 1}`; }
/** 6 dígitos para os anos 0-9 (pré ao 9.º); 7 dígitos (ano com 2) para os seguintes (10.º-12.º, Multideficiência). */
function lerCodigo(c) {
  c = String(c).replace(/\D/g, "");
  if (c.length !== 6 && c.length !== 7) return null;
  const k = c.length - 6, ai = +c.slice(0, 1 + k), di = +c.slice(1 + k, 3 + k), ti = +c.slice(3 + k, 5 + k), pi = +c[5 + k] - 1;
  const ano = INDICE[ai]; if (!ano) return null;
  const disc = ano.disciplinas[di]; if (!disc || !disc.temas[ti] || !PERFIS[pi]) return null;
  return { ai, di, ti, pi, codigo: c };
}
const mostrarCodigo = (c) => (c.length >= 7 ? c.slice(0, 4) + " " + c.slice(4) : c.slice(0, 3) + " " + c.slice(3));
const temaDoCodigo = (c) => String(c).slice(0, -1);

// ---------- Construção das fichas (mesma lógica do gerador DOCX) ----------
const LINHA = `<div class="linha"></div>`;
const caixa = (h = 200) => `<div class="caixa" data-h="${h}" style="height:${h}px"></div>`;
function tabela(linhas, cab, cls = "") {
  let h = `<table${cls ? ` class="${cls}"` : ""}>`;
  if (cab) h += "<tr>" + cab.map((c) => `<td><b>${c}</b></td>`).join("") + "</tr>";
  for (const l of linhas) h += "<tr>" + l.map((c) => `<td>${c}</td>`).join("") + "</tr>";
  return h + "</table>";
}
const lista = (itens) => itens.map((x, i) => `<p>${i + 1}. ${x}</p>`).join("");

function item(i, x) {
  if (x.startsWith("<h2>")) return x;
  if (!x.startsWith("<")) {
    const k = x.indexOf("<table");
    x = k < 0 ? `<p>${x}</p>` + LINHA : `<p>${x.slice(0, k)}</p>` + x.slice(k);
  }
  if (x.startsWith("<table")) x = "<p>Completa a tabela.</p>" + x;
  return `<h2>${i}.</h2>${x}`;
}
function graficoHtml(g, nivel) {
  let out = `<p><b>${g.titulo}</b></p>` + tabela(g.dados.map(([r, v]) => [r, String(v)]), ["", "Valor"]);
  if (nivel === 1) {
    out += `<p>Pinta as barras. ${g.escala}</p><table>` +
      g.dados.map(([r]) => `<tr><td>${r}</td>` + `<td class="pinta"></td>`.repeat(10) + "</tr>").join("") + "</table>";
  } else out += `<p>Constrói um gráfico de barras com estes dados. ${g.escala}</p>` + caixa(230);
  return out + "<h2>Responde.</h2>" + g.perguntas.map((q) => `<p>${q}</p>${LINHA}`).join("");
}

function fichasDoTema(t, nivel) {
  const tit = { 1: "Descobrir", 2: "Compreender", 3: "Praticar", 4: "Aplicar", 5: "Projeto", ...(t.titulos || {}) };
  const voc = t.vocab, N = String(nivel), F = [];
  let b;
  if (nivel === 1) {
    const sig = baralhar(voc.map((v) => v[1]), t.tema);
    b = ["<h2>1. Liga cada palavra ao seu significado.</h2>", tabela(voc.map(([p], i) => [p, "", sig[i]]), ["Palavra", "", "Significado"]),
      "<h2>2. Escolhe uma palavra e usa-a numa frase sobre o teu dia a dia.</h2>", LINHA, LINHA];
  } else if (nivel === 2) {
    b = ["<h2>1. Lê com atenção.</h2>", `<p class="leitura">${t.texto["2"]}</p>`,
      "<h2>2. Explica por palavras tuas.</h2>", tabela(voc.map(([p]) => [p, ""]), ["Palavra-chave", "O que significa"]),
      "<h2>3. Escreve uma frase com duas destas palavras.</h2>", LINHA, LINHA];
  } else {
    b = ["<h2>1. Lê com atenção e sublinha as palavras-chave.</h2>", `<p class="leitura">${t.texto[N]}</p>`,
      "<h2>2. Completa o glossário (podes pesquisar).</h2>", tabela(voc.map(([p]) => [p, "", ""]), ["Conceito", "Definição", "Exemplo"]),
      "<h2>3. Faz um mapa de ideias com os conceitos e as ligações entre eles.</h2>", caixa(170)];
  }
  F.push([tit[1], `Conhecer as palavras-chave do tema «${t.tema}».`, b]);
  const vf = `<table class="vf">` + t.vf[N].map(([f, v]) => `<tr data-certo="${v ? "V" : "F"}"><td>${f}</td><td class="vfc">V &nbsp; F</td></tr>`).join("") + "</table>";
  b = ["<h2>1. Lê o texto.</h2>", `<p class="leitura">${t.texto[N]}</p>`, "<h2>2. Verdadeiro (V) ou Falso (F)?</h2>", vf,
    "<h2>3. Responde.</h2>", ...t.perguntas[N].map((q) => `<p>${q}</p>${LINHA}`)];
  F.push([tit[2], "Compreender as ideias principais do tema.", b]);
  F.push([tit[3], "Treinar o que aprendi com exercícios.", t.pratica[N].map((x, i) => item(i + 1, x))]);
  b = t.grafico && t.grafico[N] ? [graficoHtml(t.grafico[N], nivel)] : t.aplicar[N].map((x, i) => item(i + 1, x));
  F.push([tit[4], "Usar o que aprendi numa situação real.", b]);
  b = ["<h2>🗂️ Plano do projeto</h2>", lista(t.projeto[N]),
    "<h2>Distribuição de tarefas (se trabalhares em grupo)</h2>", tabela([["", ""], ["", ""], ["", ""]], ["Quem", "Faz o quê"]),
    "<h2>Apresentação à turma</h2><p>☐ Preparei o que vou dizer &nbsp; ☐ Apresentei &nbsp; ☐ Respondi a uma pergunta de um colega</p>"];
  F.push([tit[5], "Fazer um trabalho de projeto e apresentá-lo à turma.", b]);
  return F;
}

// ---------- Multideficiência (Nível 4): 5 atividades por tema ----------
const APOIO = "☐ Fez com ajuda total &nbsp; ☐ Fez com alguma ajuda &nbsp; ☐ Fez sozinho(a)";
const MULTI_REGISTO = "<h2>📒 Registo do adulto</h2><p>Participação: ☐ 😀 Gostou &nbsp; ☐ 😐 Indiferente &nbsp; ☐ 🙁 Recusou</p>" +
  "<p>Comunicou por: ☐ olhar &nbsp; ☐ gesto/apontar &nbsp; ☐ som/voz &nbsp; ☐ imagem/símbolo &nbsp; ☐ palavra</p><p>Notas:</p>" + LINHA;
const cartoes = (xs) => `<table class="cartoes"><tr>${xs.map(([e, n]) => `<td><span class="emo">${e}</span><br>${n}</td>`).join("")}</tr></table>`;
function fichasMulti(t) {
  const F = [];
  F.push(["Explorar com os sentidos", `Explorar os materiais de «${t.tema}» com os sentidos e mostrar o que sente.`, [
    "<h2>1. Vamos ver, tocar, cheirar e ouvir.</h2><p>O adulto mostra cada material, um de cada vez, e espera pela reação.</p>",
    tabela(t.materiais.map(([e, n]) => [`<span class="emo">${e}</span> ${n}`, "☐ 👀 &nbsp; ☐ ✋ &nbsp; ☐ 👃 &nbsp; ☐ 👂", "☐ 😀 &nbsp; ☐ 😐 &nbsp; ☐ 🙁"]), ["Material", "Explorei com", "Como me senti"]),
    `<h2>2. Experiência sensorial</h2><p>${t.sensorial}</p>`, `<p>${APOIO}</p>`]]);
  F.push(["Escolher e comunicar", "Fazer escolhas e comunicar o que quero (olhar, apontar, tocar, dizer).", [
    "<h2>1. O que queres? Olha, aponta ou toca no cartão.</h2>", cartoes(t.escolhas),
    "<h2>2. Sim ou não?</h2>", cartoes([["👍", "Sim"], ["👎", "Não"]]),
    `<p>Pergunta do adulto: ${t.pergunta}</p>`, "<p>Resposta: ☐ Sim &nbsp; ☐ Não &nbsp; ☐ Não respondeu</p>", `<p>${APOIO}</p>`]]);
  F.push(["Fazer passo a passo", "Seguir os passos da atividade, um de cada vez.", [
    "<h2>Os passos</h2><p>O adulto mostra o cartão de cada passo, diz o passo e ajuda só o necessário.</p>",
    tabela(t.passos.map(([e, p], i) => [`<b>${i + 1}</b>`, `<span class="emo">${e}</span>`, p, "☐ Ajuda total<br>☐ Alguma ajuda<br>☐ Sozinho(a)"]), ["", "", "Passo", "Como fez"])]]);
  F.push(["Mostrar e partilhar", "Mostrar o trabalho feito e partilhá-lo com os outros.", [
    `<h2>1. Mostrar</h2><p>${t.partilha}</p>`,
    "<h2>2. A fotografia do meu trabalho</h2><p>Cola aqui uma fotografia ou faz um desenho.</p>" + caixa(260),
    "<h2>3. Mostrei a…</h2><p>☐ 👩‍🏫 professor(a) &nbsp; ☐ 🧒 colegas &nbsp; ☐ 👪 família &nbsp; ☐ 🏫 outra turma</p>", `<p>${APOIO}</p>`]]);
  F.push(["Avaliar e continuar", "Rever a atividade, dizer se gostei e o que posso fazer a seguir.", [
    "<h2>1. Gostei?</h2>", cartoes([["😀", "Gostei muito"], ["😐", "Mais ou menos"], ["🙁", "Não gostei"]]),
    "<h2>2. Objetivos trabalhados (o adulto assinala)</h2>", tabela(t.objetivos.map((o) => [o, "☐ Ainda não &nbsp; ☐ Em progresso &nbsp; ☐ Conseguiu"]), ["Objetivo", "Como está"]),
    `<h2>3. Para continuar</h2><p>${t.continuar}</p>`,
    `<h2>4. Adaptações possíveis</h2><p>${t.adaptar}</p>`]]);
  return F;
}

const RESP = "<p><b>Podes responder como preferires:</b> ✏️ escrever · 🎨 desenhar ou esquematizar · 🗣️ explicar oralmente · 💻 no computador</p>";
const DIARIO = "<h2>📒 Registo pessoal</h2><p>O que aprendi hoje:</p>" + LINHA +
  "<p>Como correu: ☐ Bem ☐ Mais ou menos ☐ Foi difícil &nbsp;&nbsp; Precisei de ajuda: ☐ Não ☐ Um pouco ☐ Sim</p>";
const DIARIO_EF = "<h2>📒 Registo pessoal</h2><p>O exercício de que mais gostei:</p>" + LINHA +
  "<p>Esforço: ☐ Leve ☐ Médio ☐ Intenso &nbsp;&nbsp; Respeitei as regras e os colegas: ☐ Sim ☐ Às vezes</p>";
const DIARIO_PRE = "<h2>📒 Como me senti</h2><p>☐ 😀 &nbsp;&nbsp; ☐ 😐 &nbsp;&nbsp; ☐ 🙁 &nbsp;&nbsp; (pinta a carinha)</p><p>Fiz sozinho(a): ☐ Sim ☐ Com ajuda</p>";
const TROCAS_PRE = [["Verdadeiro (V) ou Falso (F)?", "Sim ou Não? (o adulto lê cada frase)"],
  ["1. Lê o texto.", "1. Ouve (o adulto lê)."], ["1. Lê com atenção e sublinha as palavras-chave.", "1. Ouve com atenção (o adulto lê)."],
  ["1. Lê com atenção.", "1. Ouve com atenção (o adulto lê)."], ["3. Responde.", "3. Responde (a falar ou a desenhar)."],
  ["1. Liga cada palavra ao seu significado.", "1. Liga com o dedo ou com um traço (o adulto lê)."],
  ["2. Escolhe uma palavra e usa-a numa frase sobre o teu dia a dia.", "2. Diz uma frase com uma destas palavras (o adulto escreve)."],
  ["2. Explica por palavras tuas.", "2. Explica a falar (o adulto escreve)."], ["3. Escreve uma frase com duas destas palavras.", "3. Faz um desenho com duas destas coisas."]];

/** Devolve as 5 fichas de um tema/perfil: [{titulo, html, fs}] */
function montarFichas(d, ti, perfil) {
  const t = d.temas[ti], nivel = perfil.nivel, atividade = d.tipo === "atividade";
  const palavra = atividade ? "Atividade" : "Ficha";
  const fs = (d.letra_grande ? FS.grande : FS.normal)[nivel];
  if (d.tipo === "multi") return fichasMulti(t).map(([titulo, objetivo, blocos], i) => {
    const h = `<p class="cab-escola"><b>${esc(cabEscola())}</b> | VAE · Multideficiência | ${d.disciplina} | <b>${PERFIS[P_MULTI].nome}</b></p>` +
      `<p>Nome: <span class="campo"></span> &nbsp; Data: <span class="campo curto"></span></p>` +
      `<h1>${t.emoji || ""} ${t.tema}</h1><h2>Atividade ${i + 1} de 5 — ${titulo}</h2><p>🎯 <b>Objetivo:</b> ${objetivo}</p>` +
      blocos.join("") + MULTI_REGISTO + `<p class="ref">Referência: ${t.ae}</p>`;
    return { titulo, html: h.replace(/☐\s?/g, '<span class="chk"></span> '), fs: (d.letra_grande ? FS.grande : FS.normal)[6] };
  });
  return fichasDoTema(t, nivel).map(([titulo, objetivo, blocos], i) => {
    let h = `<p class="cab-escola"><b>${esc(cabEscola())}</b> | ${d.ano} | ${d.disciplina} | <b>${perfil.nome}</b></p>` +
      `<p>Nome: <span class="campo"></span> &nbsp; Data: <span class="campo curto"></span></p>` +
      `<h1>${t.tema}</h1><h2>${palavra} ${i + 1} de 5 — ${titulo}</h2>` +
      `<p>🎯 <b>Objetivo:</b> ${objetivo}</p>` +
      (perfil.apoio ? `<p>📌 <b>Palavras-chave:</b> ${t.vocab.map((v) => v[0]).join(" · ")}</p>` : "") +
      (atividade || d.pre ? "" : RESP) + blocos.join("") + (d.pre ? DIARIO_PRE : atividade ? DIARIO_EF : DIARIO) +
      `<p class="ref">Referência: ${t.ae}</p>`;
    if (d.pre) for (const [a, b] of TROCAS_PRE) h = h.split(a).join(b);
    // linhas de resposta vindas dos conteúdos, espaços ____ e caixas em tabela → elementos próprios
    h = h.replace(/<p>_{10,}<\/p>/g, LINHA)
      .replace(/_{3,}/g, '<span class="campo"></span>')
      .replace(/☐\s?/g, '<span class="chk"></span> ')
      .replace(/<table[^>]*width='100%'[^>]*><tr><td height='(\d+)'>(?:&nbsp;|\s)*<\/td><\/tr><\/table>/g, (_, n) => caixa(+n))
      .replace(/<br\s*\/?>/g, "</p><p>");
    return { titulo, html: h, fs };
  });
}
/** Escola no cabeçalho das fichas: a do professor com sessão iniciada (escolhida, se tiver várias); sem sessão, a de origem. */
function cabEscola() { return window.CAB_ESCOLA || "Agrupamento de Escolas de Alapraia"; }
/** Troca o cabeçalho de fichas guardadas (adaptações) pela escola atual. */
function comCab(html) { return window.CAB_ESCOLA ? html.replace(/(<p class="cab-escola"><b>)[^<]*(<\/b>)/, `$1${esc(window.CAB_ESCOLA)}$2`) : html; }
function folhaHtml(f, extra = "") { return `<article class="folha${extra}" style="--fs:${f.fs}pt">${f.html}</article>`; }

// ---------- Interatividade (Modo Aluno) ----------
const VOZ = () => { const v = speechSynthesis.getVoices(); return v.find((x) => x.lang === "pt-PT") || v.find((x) => x.lang.startsWith("pt")); };
function falar(txt) {
  if (!("speechSynthesis" in window)) { avisar("Este aparelho não lê em voz alta."); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(txt); u.lang = "pt-PT"; u.rate = 0.9; const v = VOZ(); if (v) u.voice = v;
  speechSynthesis.speak(u);
}

/** Transforma a folha em ficha para resolver. respostas = array guardado; aoMudar() chamado em cada alteração. */
function tornarInterativa(folha, respostas, aoMudar, pre) {
  const campos = [];
  const reg = (el, get, set) => { const i = campos.length; campos.push({ el, get, set }); if (respostas && respostas[i] != null) set(respostas[i]); };
  // linhas → caixa de texto
  $$(".linha", folha).forEach((l) => {
    const ta = document.createElement("textarea"); ta.className = "resp"; ta.rows = 1; ta.setAttribute("aria-label", "Resposta");
    ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; aoMudar(); });
    l.replaceWith(ta); reg(ta, () => ta.value, (v) => (ta.value = v));
  });
  // espaços em branco no texto e no cabeçalho → campo
  $$("span.campo", folha).forEach((s) => {
    const inp = document.createElement("input"); inp.className = "campo"; inp.type = "text"; inp.setAttribute("aria-label", "Completar");
    inp.addEventListener("input", aoMudar); s.replaceWith(inp); reg(inp, () => inp.value, (v) => (inp.value = v));
  });
  // V/F
  $$("table.vf tr", folha).forEach((tr) => {
    const td = tr.querySelector(".vfc"); const op = pre ? [["V", "😀 Sim"], ["F", "🙁 Não"]] : [["V", "V"], ["F", "F"]];
    td.innerHTML = `<span class="vf-botoes">${op.map(([v, r]) => `<button type="button" data-v="${v}" aria-pressed="false">${r}</button>`).join("")}</span>`;
    let val = "";
    const pintar = () => $$("button", td).forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === val));
    td.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; val = val === b.dataset.v ? "" : b.dataset.v; pintar(); tr.classList.remove("certo", "errado"); aoMudar(); });
    reg(tr, () => val, (v) => { val = v; pintar(); });
  });
  // quadrículas para pintar
  $$("td.pinta", folha).forEach((td) => {
    td.tabIndex = 0; td.setAttribute("role", "checkbox");
    const set = (v) => { td.classList.toggle("on", !!v); td.setAttribute("aria-checked", !!v); };
    const tog = () => { set(!td.classList.contains("on")); aoMudar(); };
    td.addEventListener("click", tog); td.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); tog(); } });
    reg(td, () => td.classList.contains("on"), set);
  });
  // quadrados ☐
  $$("span.chk", folha).forEach((s) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chk"; b.setAttribute("aria-pressed", "false");
    const set = (v) => { b.classList.toggle("on", !!v); b.setAttribute("aria-pressed", !!v); };
    b.addEventListener("click", () => { set(!b.classList.contains("on")); aoMudar(); });
    s.replaceWith(b); reg(b, () => b.classList.contains("on"), set);
  });
  // caixas → desenhar ou escrever
  const caixas = $$(".caixa", folha);
  $$("td", folha).forEach((td) => { const h = +td.getAttribute("height"); if (h >= 100 && !td.textContent.trim()) caixas.push(td); });
  caixas.forEach((c) => {
    const h = +(c.dataset.h || c.getAttribute("height") || 200);
    const box = document.createElement("div"); box.className = "desenho modo-escrever";
    const cv = document.createElement("canvas"); cv.height = h * 2; cv.width = 1000; cv.style.height = h + "px";
    const ta = document.createElement("textarea"); ta.setAttribute("aria-label", "Escrever na caixa");
    box.append(cv, ta);
    const ferr = document.createElement("div"); ferr.className = "desenho-ferr";
    ferr.innerHTML = `<button type="button" data-m="escrever" aria-pressed="true">⌨️ Escrever</button><button type="button" data-m="desenhar" aria-pressed="false">✏️ Desenhar</button><button type="button" data-m="limpar">🧽 Limpar desenho</button>`;
    const alvo = c.closest("table") && c.tagName === "TD" ? c.closest("table") : c;
    alvo.replaceWith(box); box.after(ferr);
    const ctx = cv.getContext("2d"); ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#1b2433";
    let a = null, sujo = false;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener("pointerdown", (e) => { if (!box.classList.contains("modo-desenhar")) return; cv.setPointerCapture(e.pointerId); a = pos(e); });
    cv.addEventListener("pointermove", (e) => { if (!a) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...p); ctx.stroke(); a = p; sujo = true; });
    const fim = () => { if (a) { a = null; aoMudar(); } };
    cv.addEventListener("pointerup", fim); cv.addEventListener("pointercancel", fim);
    ta.addEventListener("input", aoMudar);
    ferr.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.m === "limpar") { ctx.clearRect(0, 0, cv.width, cv.height); sujo = false; aoMudar(); return; }
      box.classList.toggle("modo-desenhar", b.dataset.m === "desenhar"); box.classList.toggle("modo-escrever", b.dataset.m === "escrever");
      $$("[data-m=escrever],[data-m=desenhar]", ferr).forEach((x) => x.setAttribute("aria-pressed", x === b));
    });
    reg(box, () => ({ t: ta.value, img: sujo ? cv.toDataURL("image/png") : "" }), (v) => {
      ta.value = v.t || "";
      if (v.img) { const im = new Image(); im.onload = () => { ctx.drawImage(im, 0, 0); sujo = true; }; im.src = v.img; }
    });
  });
  // células em branco → escrever
  $$("td", folha).forEach((td) => {
    if (td.classList.contains("pinta") || td.classList.contains("vfc") || td.children.length || td.textContent.replace(/ /g, "").trim()) return;
    td.contentEditable = "true"; td.classList.add("cel"); td.setAttribute("aria-label", "Escrever aqui");
    td.addEventListener("input", aoMudar); reg(td, () => td.innerText, (v) => (td.innerText = v));
  });
  // ouvir: enunciados e textos de leitura
  $$("h2, p.leitura", folha).forEach((el) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "ouvir"; b.textContent = "🔊"; b.title = "Ouvir"; b.setAttribute("aria-label", "Ouvir");
    b.addEventListener("click", () => falar(el.innerText.replace("🔊", "")));
    el.prepend(b);
  });
  return () => campos.map((c) => c.get());
}

/** Cópia estática da folha resolvida (para entregar ao professor). */
function folhaResolvida(folha) {
  const c = folha.cloneNode(true);
  const orig = $$("textarea, input", folha), copia = $$("textarea, input", c);
  copia.forEach((el, i) => {
    const s = document.createElement(el.tagName === "INPUT" ? "span" : "div");
    s.className = el.tagName === "INPUT" ? "campo resp-in" : (el.closest(".desenho") ? "resp-caixa" : "resp-linha");
    s.textContent = orig[i].value; el.replaceWith(s);
  });
  $$(".desenho canvas", folha).forEach((cv, i) => {
    const alvo = $$(".desenho canvas", c)[i]; const im = document.createElement("img"); im.src = cv.toDataURL("image/png"); im.style.width = "100%"; alvo.replaceWith(im);
  });
  $$(".desenho-ferr, .ouvir", c).forEach((x) => x.remove());
  $$("[contenteditable]", c).forEach((x) => x.removeAttribute("contenteditable"));
  $$("button.chk", c).forEach((b) => { const s = document.createElement("span"); s.className = "chk" + (b.classList.contains("on") ? " on" : ""); b.replaceWith(s); });
  $$(".vf-botoes", c).forEach((v) => {
    const sel = $("button[aria-pressed=true]", v), certo = v.closest("tr").dataset.certo;
    v.replaceWith(document.createTextNode(sel ? `Resposta: ${sel.textContent} ${sel.dataset.v === certo ? "✔" : "✘"}` : "Sem resposta"));
  });
  return c.outerHTML;
}

// ---------- CSS para ficheiros exportados (Word / entrega) ----------
const CSS_EXPORT = `body{font-family:Arial,sans-serif;color:#141a24;max-width:800px;margin:24px auto;padding:0 16px}
.folha{font-size:var(--fs,12pt);line-height:1.5;text-align:justify;page-break-after:always;margin-bottom:40px}
.folha:last-child{page-break-after:auto} h1{font-size:1.32em;text-align:left} h2{font-size:1.08em;text-align:left;margin-top:1.1em}
table{border-collapse:collapse;margin:.3em 0 .8em} td{border:1px solid #141a24;padding:7px;vertical-align:top;text-align:left}
table.vf{width:100%} .ref{font-size:9pt;color:#555} .cab-escola{font-size:.85em}
.linha{border-bottom:1px solid #9aa6b5;height:1.9em} .caixa{border:1px solid #141a24}
.campo{display:inline-block;min-width:9em;border-bottom:1px solid #141a24} .campo.curto{min-width:6em}
.chk:before{content:"☐"} .chk.on:before{content:"☑"} td.pinta{width:36px} td.pinta.on{background:#6aa0e0}
.resp-linha,.resp-caixa{border-bottom:1px solid #9aa6b5;min-height:1.6em;white-space:pre-wrap;color:#1f5fa8;font-family:"Comic Sans MS",Arial,sans-serif;margin-bottom:.4em}
.resp-in{color:#1f5fa8;font-family:"Comic Sans MS",Arial,sans-serif} .desenho{border:1px solid #141a24;position:relative}
td.cel,td[contenteditable]{color:#1f5fa8} @page{size:A4;margin:2cm}`;

// ---------- Estado e navegação ----------
const ESTADO = ler("nee:prof", { ai: 9, di: 0, ti: 0, pi: 0 });
let fichaAtual = 0;

function marcarModo(m) {
  if (Conta.ativo()) return;
  $$(".modos a").forEach((a) => a.removeAttribute("aria-current"));
  if (m && $("#tab-" + m)) $("#tab-" + m).setAttribute("aria-current", "page");
}
function rota() {
  const h = location.hash.slice(1);
  if (window.speechSynthesis) speechSynthesis.cancel();
  if (h === "bloco") return vistaBloco();
  if (h === "explorar") return (async () => { if (Conta.ativo()) { await Conta.iniciar(); if (typeof navNuvem === "function") navNuvem(); } vistaExplorar(); })();
  if (Conta.ativo()) return rotaNuvem(h);
  if (h === "professor") return vistaProfessor();
  if (h === "aluno") return vistaAlunoEntrada();
  if (/^t-\d{6,7}$/.test(h)) return vistaAlunoTarefa(h.slice(2));
  return vistaInicio();
}

// ---------- Início ----------
function vistaInicio() {
  marcarModo(null);
  const temas = INDICE.reduce((s, a) => s + a.disciplinas.reduce((x, d) => x + d.temas.length, 0), 0);
  const nFichas = INDICE.reduce((s, a) => s + a.disciplinas.reduce((x, d) => x + d.temas.length * (eMulti(a) ? 5 : 30), 0), 0);
  const discs = INDICE.reduce((s, a) => s + a.disciplinas.length, 0);
  $("#vista").innerHTML = `<section class="inicio">
    <div class="inicio-cab"><h1>Fichas adaptadas para alunos com medidas ACS e ACNS</h1>
    <p>Do pré-escolar ao 12.º ano, com base nas Aprendizagens Essenciais, e atividades para alunos com multideficiência (VAE). Cada tema tem 5 fichas (Descobrir, Compreender, Praticar, Aplicar e Projeto) em 6 perfis de dificuldade.</p></div>
    <div class="numeros"><span><b>${INDICE.length}</b> anos</span><span><b>${discs}</b> disciplinas</span><span><b>${temas}</b> temas</span><span><b>${nFichas.toLocaleString("pt-PT")}</b> fichas</span></div>
    <div class="portas">
      <a class="porta" href="#professor"><h2>Sou professor</h2><p>Escolhe o ano, a disciplina, o tema e o perfil do aluno. Vê as fichas, adapta o texto, imprime, descarrega em Word ou cria um código para o aluno resolver no ecrã.</p><span class="seta">Escolher fichas →</span></a>
      <a class="porta" href="#explorar"><h2>Explorar todas as fichas</h2><p>Vê a árvore de todos os anos, disciplinas e temas. Escolhe várias fichas, de vários anos e perfis, e imprime-as de uma vez.</p><span class="seta">Abrir a árvore →</span></a>
      <a class="porta" href="#aluno"><h2>Sou aluno</h2><p>Escreve o código que o professor te deu. Podes escrever, desenhar, ouvir as perguntas e entregar a ficha no fim.</p><span class="seta">Tenho um código →</span></a>
    </div>
    <p class="nota">Os alunos não precisam de conta: o que escrevem fica só no aparelho deles e é entregue ao professor num ficheiro.${Conta.ativo() ? " Os professores podem entrar com uma conta para guardar as suas versões adaptadas (os originais nunca mudam)." : ""}</p>
  </section>`;
}

// ---------- Professor ----------
let geracaoProf = 0;
async function vistaProfessor() {
  marcarModo("professor");
  const minha = ++geracaoProf;
  const v = $("#vista");
  if (!INDICE[ESTADO.ai]) ESTADO.ai = 0;
  const ano = INDICE[ESTADO.ai];
  if (!ano.disciplinas[ESTADO.di]) ESTADO.di = 0;
  const dI = ano.disciplinas[ESTADO.di];
  if (!dI.temas[ESTADO.ti]) ESTADO.ti = 0;
  if (eMulti(ano)) ESTADO.pi = P_MULTI; else if (ESTADO.pi === P_MULTI) ESTADO.pi = 0;
  guardar("nee:prof", ESTADO);
  const perfil = PERFIS[ESTADO.pi];
  const codigo = fazerCodigo(ESTADO.ai, ESTADO.di, ESTADO.ti, ESTADO.pi);
  const tema = dI.temas[ESTADO.ti], sub = `${ano.ano} · ${dI.disciplina} · ${perfil.grupo} ${perfil.nome}`;

  v.innerHTML = `<div class="prof">
    <aside class="escolha" aria-label="Escolher fichas">
      <div class="grupo"><h3>Ano</h3><div class="chips">${ORDEM_ANOS().map((i) => INDICE[i]).map((a, k, l) => [a, INDICE.indexOf(a)]).map(([a, i]) =>
        `<button class="chip" data-ano="${i}" aria-pressed="${i === ESTADO.ai}">${ANO_ROTULO(a.id)}</button>`).join("")}</div></div>
      <div class="grupo"><h3>Disciplina</h3><ul class="lista">${ano.disciplinas.map((d, i) =>
        `<li><button data-disc="${i}" aria-pressed="${i === ESTADO.di}">${esc(d.disciplina)}</button></li>`).join("")}</ul></div>
      <div class="grupo"><h3>Tema</h3><ul class="lista">${dI.temas.map((t, i) =>
        `<li><button data-tema="${i}" aria-pressed="${i === ESTADO.ti}"><span class="n">${i + 1}.</span><span>${esc(t)}</span></button></li>`).join("")}</ul></div>
      <div class="grupo perfis"><h3>Perfil do aluno</h3>
        ${eMulti(ano) ? `<small>ACS: Nível 4 (VAE · Multideficiência)</small><div class="linha-perfis"><button class="perfil" data-perfil="${P_MULTI}" aria-pressed="true"><b>Nível 4</b>Multideficiência</button></div>` : `
        <small>ACS: adaptações curriculares significativas</small>
        <div class="linha-perfis">${PERFIS.slice(0, 3).map((p, i) => `<button class="perfil" data-perfil="${i}" aria-pressed="${i === ESTADO.pi}"><b>${p.curto}</b>${p.nome.split(" - ")[1]}</button>`).join("")}</div>
        <small>ACNS: medidas não significativas</small>
        <div class="linha-perfis">${PERFIS.slice(3, 6).map((p, i) => `<button class="perfil" data-perfil="${i + 3}" aria-pressed="${i + 3 === ESTADO.pi}"><b>${p.curto}</b>${p.nome.split(" - ")[1]}</button>`).join("")}</div>`}
      </div>
    </aside>
    <section class="area" aria-live="polite">
      <div class="area-cab"><div><h1>${esc(tema)}</h1>
        <p class="sub">${esc(sub)}</p>
        <p class="sub">${DESC_PERFIL[perfil.id]}</p></div></div>
      <div class="barra">
        <a class="btn" href="#explorar">🗂️ Explorar todas as fichas</a>
        <button class="btn" id="b-adaptar" aria-pressed="false">✏️ Adaptar texto</button>
        <button class="btn" id="b-repor" hidden>↺ Repor original</button>
        <button class="btn" id="b-imp1">🖨️ Imprimir esta</button>
        <button class="btn" id="b-imprimir">🖨️ Imprimir as 5</button>
        <button class="btn" id="b-word">⬇️ Word (as 5)</button>
        <button class="btn" id="b-bloco1">➕ Esta ao bloco</button>
        <button class="btn" id="b-bloco5">➕ As 5 ao bloco</button>
        <button class="btn principal" id="b-tarefa">${Conta.ativo() ? "📌 Dar à turma" : "🔢 Dar ao aluno"}</button>
      </div>
      ${typeof seletorCabHtml === "function" ? seletorCabHtml() : ""}
      <p class="estado-edicao" id="estado-edicao"></p>
      <div class="painel-tarefa" id="painel-tarefa" hidden>
        <h2 id="tarefa-tit">Código para o aluno</h2>
        <div class="codigo" id="tarefa-cod"></div>
        <p class="ligacao">O aluno abre esta app, escolhe <b>Aluno</b> e escreve o código. Ou envia-lhe a ligação:<br><span id="lig"></span></p>
        <div class="barra"><button class="btn" id="b-copiar">📋 Copiar ligação</button></div>
        <p class="ligacao" id="tarefa-nota"></p>
      </div>
      <div class="separadores" role="tablist" id="seps"></div>
      <div class="folha-moldura" id="moldura"><p class="a-carregar">A abrir as fichas…</p></div>
    </section></div>`;

  v.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.ano) { ESTADO.ai = +b.dataset.ano; ESTADO.di = 0; ESTADO.ti = 0; fichaAtual = 0; return vistaProfessor(); }
    if (b.dataset.disc) { ESTADO.di = +b.dataset.disc; ESTADO.ti = 0; fichaAtual = 0; return vistaProfessor(); }
    if (b.dataset.tema) { ESTADO.ti = +b.dataset.tema; fichaAtual = 0; return vistaProfessor(); }
    if (b.dataset.perfil) { ESTADO.pi = +b.dataset.perfil; return vistaProfessor(); }
  };

  let d, ed;
  try { [d, ed] = await Promise.all([carregarDisc(ano.id, dI.id), Conta.iniciar().then(() => Conta.lerEdicoes(codigo))]); }
  catch (e) { $("#moldura").innerHTML = `<p class="erro">${esc(e.message)}. Verifica a ligação à internet e tenta outra vez.</p>`; return; }
  if (minha !== geracaoProf) return;
  const fichas = montarFichas(d, ESTADO.ti, perfil);
  const html = (n) => comCab(ed[n] ? limparHtml(ed[n]) : fichas[n].html);
  const naConta = () => !!Conta.utilizador;
  const estado = () => {
    const n = Object.keys(ed).length;
    $("#estado-edicao").textContent = !n ? "" : `✏️ ${n} de 5 fichas adaptadas · ` +
      (naConta() ? "guardadas na tua conta (os originais não mudam)." : Conta.ativo() ? "guardadas só neste computador. Entra na tua conta para as teres em qualquer lado." : "guardadas neste computador (os originais não mudam).");
  };

  const seps = $("#seps");
  seps.innerHTML = fichas.map((f, i) => `<button class="separador" role="tab" data-f="${i}" aria-selected="${i === fichaAtual}"><span class="num">${i + 1}</span>${esc(f.titulo)}</button>`).join("");
  const marcarSeps = () => $$(".separador", seps).forEach((s, i) => { s.setAttribute("aria-selected", i === fichaAtual); s.classList.toggle("adaptada", !!ed[i]); });
  const mostrar = () => {
    marcarSeps();
    $("#moldura").innerHTML = `<article class="folha" style="--fs:${fichas[fichaAtual].fs}pt">${html(fichaAtual)}</article>`;
    $("#b-repor").hidden = !ed[fichaAtual]; estado();
    if ($("#b-adaptar").getAttribute("aria-pressed") === "true") ligarEdicao(true);
  };
  let tGuardar;
  const ligarEdicao = (on) => {
    const f = $("#moldura .folha"); f.contentEditable = on; f.classList.toggle("editavel", on);
    $("#b-adaptar").setAttribute("aria-pressed", on); $("#b-adaptar").classList.toggle("ativo", on);
    $("#b-adaptar").textContent = on ? "✅ Terminar adaptação" : "✏️ Adaptar texto";
    if (on) {
      f.oninput = () => {
        const n = fichaAtual; ed[n] = f.innerHTML; $("#b-repor").hidden = false; marcarSeps(); estado();
        clearTimeout(tGuardar); tGuardar = setTimeout(() => Conta.guardarEdicao(codigo, n, ed[n], { titulo: tema, sub }).catch(() => avisar("Não foi possível guardar. Verifica a internet.")), 700);
      };
      f.focus();
    } else f.oninput = null;
  };
  seps.onclick = (e) => { const b = e.target.closest(".separador"); if (b) { fichaAtual = +b.dataset.f; mostrar(); } };
  if ($("#cab-esc")) $("#cab-esc").onchange = (e) => { escolherCab(e.target.value); fichas.splice(0, 5, ...montarFichas(d, ESTADO.ti, perfil)); mostrar(); avisar("As fichas passam a mostrar esta escola."); };
  $("#b-adaptar").onclick = () => {
    const on = $("#b-adaptar").getAttribute("aria-pressed") !== "true"; ligarEdicao(on);
    if (!on) avisar(naConta() ? "Adaptação guardada na tua conta." : "Adaptação guardada neste computador.");
  };
  $("#b-repor").onclick = async () => {
    const n = fichaAtual; delete ed[n]; clearTimeout(tGuardar);
    try { await Conta.guardarEdicao(codigo, n, null, { titulo: tema, sub }); } catch (e) {}
    mostrar(); avisar("Ficha reposta como o original.");
  };
  const todas = () => fichas.map((f, i) => `<article class="folha" style="--fs:${f.fs}pt">${html(i)}</article>`).join("");
  $("#b-imprimir").onclick = () => { $("#imprimir").innerHTML = todas(); window.print(); };
  $("#b-imp1").onclick = () => { $("#imprimir").innerHTML = `<article class="folha" style="--fs:${fichas[fichaAtual].fs}pt">${html(fichaAtual)}</article>`; window.print(); };
  $("#b-bloco1").onclick = () => blocoJuntar([{ c: codigo, n: fichaAtual }]);
  $("#b-bloco5").onclick = () => blocoJuntar([0, 1, 2, 3, 4].map((n) => ({ c: codigo, n })));
  $("#b-word").onclick = () => {
    const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(tema)}</title><style>${CSS_EXPORT}</style></head><body>${todas()}</body></html>`;
    descarregar(nomeFicheiro(`${ano.ano} - ${dI.disciplina} - ${tema} - ${perfil.nome}.doc`), "﻿" + doc, "application/msword");
  };
  let link = "";
  $("#b-tarefa").onclick = async () => {
    if (Conta.ativo()) {
      return dlgAtribuir({ titulo: tema, sub, base: codigo, tema: temaDoCodigo(codigo), perfil: `${perfil.grupo} ${perfil.nome}`, disciplina: dI.disciplina, ano: ano.id,
        fichas: fichas.map((f, i) => html(i)), fs: fichas.map((f) => f.fs), titulos: fichas.map((f) => f.titulo), pre: !!d.pre });
    }
    const p = $("#painel-tarefa");
    if (!p.hidden) { p.hidden = true; return; }
    const nota = Object.keys(ed).length ? "Atenção: este código dá as fichas originais, sem as tuas adaptações." : "O aluno recebe as fichas originais. No fim, carrega em «Entregar» e envia-te o ficheiro.";
    link = location.href.split("#")[0] + "#t-" + codigo;
    $("#tarefa-tit").textContent = "Código para o aluno";
    $("#tarefa-cod").textContent = mostrarCodigo(codigo); $("#lig").textContent = link; $("#tarefa-nota").textContent = nota; p.hidden = false;
  };
  $("#b-copiar").onclick = async () => {
    try { await navigator.clipboard.writeText(link); avisar("Ligação copiada."); }
    catch (e) { const r = document.createRange(); r.selectNodeContents($("#lig")); getSelection().removeAllRanges(); getSelection().addRange(r); avisar("Seleciona e copia a ligação."); }
  };
  mostrar();
}

// ---------- Conta (professor) ----------
function abrirLogin() {
  let dlg = $("#dlg-login");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "dlg-login"; dlg.className = "dlg"; document.body.appendChild(dlg); }
  let modo = "entrar";
  const desenhar = (erro = "", ok = "") => {
    dlg.innerHTML = `<form method="dialog" class="dlg-in" id="f-login" novalidate>
      <div class="dlg-cab"><h2>${modo === "entrar" ? "Entrar" : "Criar conta"}</h2><button type="button" class="fechar" id="dlg-fechar" aria-label="Fechar">✕</button></div>
      <p class="dlg-sub">Entra com a tua conta Google ou com email. Da primeira vez escolhes se és professor ou aluno.</p>
      <button type="button" class="btn fornecedor" id="l-google"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continuar com Google</button>
      ${window.LOGIN_APPLE ? `<button type="button" class="btn fornecedor" id="l-apple"><svg width="16" height="18" viewBox="0 0 17 20" aria-hidden="true"><path fill="currentColor" d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9C3.6 4.8 2 5.8 1.1 7.4c-1.9 3.2-.5 8 1.3 10.6.9 1.3 1.9 2.7 3.3 2.6 1.3-.1 1.8-.9 3.4-.9s2 .9 3.4.8c1.4 0 2.3-1.3 3.2-2.6 1-1.5 1.4-2.9 1.4-3-.1 0-2.9-1.1-3-4.3zM11.5 3c.7-.9 1.2-2.1 1.1-3.3-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.2 1.1.1 2.3-.6 3-1.5z"/></svg>Continuar com Apple</button>` : ""}
      <div class="ou"><span>ou com email</span></div>
      <label for="l-email">Email</label><input id="l-email" type="email" autocomplete="email" required>
      <label for="l-pw">Palavra-passe</label><input id="l-pw" type="password" autocomplete="${modo === "criar" ? "new-password" : "current-password"}" minlength="6" required>
      ${modo === "criar" ? `<small class="dlg-sub">Pelo menos 6 caracteres.</small>` : ""}
      <p class="erro" id="l-erro" ${erro ? "" : "hidden"}>${esc(erro)}</p>
      <p class="ok" id="l-ok" ${ok ? "" : "hidden"}>${esc(ok)}</p>
      <button type="submit" class="btn principal">${modo === "entrar" ? "Entrar" : "Criar conta"}</button>
      <div class="dlg-rodape">
        ${modo === "entrar" ? `<button type="button" class="ligar" id="l-esqueci">Esqueci-me da palavra-passe</button><span>Não tens conta? <button type="button" class="ligar" id="l-trocar">Criar conta</button></span>`
          : `<span>Já tens conta? <button type="button" class="ligar" id="l-trocar">Entrar</button></span>`}
      </div>
      <p class="dlg-sub pequeno">Guardamos o mínimo. <a href="#privacidade">Política de privacidade</a></p>
    </form>`;
    const correr = async (f) => { try { await f(); dlg.close(); avisar("Sessão iniciada."); if (!Conta.ativo()) rota(); } catch (e) { desenhar(Conta.msg(e)); } };
    $("#dlg-fechar", dlg).onclick = () => dlg.close();
    $("#l-google", dlg).onclick = () => correr(Conta.google);
    if ($("#l-apple", dlg)) $("#l-apple", dlg).onclick = () => correr(Conta.apple);
    $("#l-trocar", dlg).onclick = () => { modo = modo === "entrar" ? "criar" : "entrar"; desenhar(); };
    if ($("#l-esqueci", dlg)) $("#l-esqueci", dlg).onclick = async () => {
      const em = $("#l-email", dlg).value.trim(); if (!em) return desenhar("Escreve o teu email e carrega outra vez em «Esqueci-me da palavra-passe».");
      try { await Conta.recuperar(em); desenhar("", "Enviámos um email para mudares a palavra-passe."); } catch (e) { desenhar(Conta.msg(e)); }
    };
    $("#f-login", dlg).onsubmit = (e) => {
      e.preventDefault();
      const em = $("#l-email", dlg).value.trim(), pw = $("#l-pw", dlg).value;
      correr(() => (modo === "criar" ? Conta.criarConta(em, pw) : Conta.entrarEmail(em, pw)));
    };
  };
  desenhar(); dlg.showModal();
}

// ---------- Bloco de impressão: várias fichas num só documento, uma por página ----------
const blocoLer = () => ler("nee:bloco", []);
function blocoJuntar(itens) {
  const b = blocoLer(); let novos = 0;
  itens.forEach((x) => { if (!b.some((y) => y.c === x.c && y.n === x.n)) { b.push(x); novos++; } });
  guardar("nee:bloco", b); blocoBarra();
  avisar(novos ? `${novos} ficha${novos > 1 ? "s" : ""} no bloco (${b.length} no total).` : "Essas fichas já estão no bloco.");
}
function blocoBarra() {
  let el = $("#bloco-barra"); const b = blocoLer();
  if (!el) { el = document.createElement("a"); el.id = "bloco-barra"; el.className = "bloco-barra"; el.href = "#bloco"; document.body.appendChild(el); }
  el.hidden = !b.length || location.hash === "#bloco";
  el.innerHTML = `🗂️ Bloco de impressão: <b>${b.length}</b> ficha${b.length === 1 ? "" : "s"} · Ver e imprimir →`;
}
/** Monta fichas a partir de [{c: código, n: ficha}] (com as adaptações do professor; os originais nunca mudam). */
async function fichasDe(lista, progresso) {
  const out = [], eds = {};
  for (let i = 0; i < lista.length; i++) {
    const it = lista[i], k = lerCodigo(it.c); if (!k) continue;
    const ano = INDICE[k.ai], dI = ano.disciplinas[k.di], perfil = PERFIS[k.pi];
    const d = await carregarDisc(ano.id, dI.id), fs = montarFichas(d, k.ti, perfil), f = fs[it.n];
    if (!(it.c in eds)) { eds[it.c] = {}; try { eds[it.c] = await Conta.lerEdicoes(it.c); } catch (e) {} }
    const ed = eds[it.c];
    out.push({ ...it, titulo: `${dI.temas[k.ti]} — ${f.titulo}`, sub: `${ano.ano} · ${dI.disciplina} · ${perfil.grupo} ${perfil.nome}`, fs: f.fs, html: comCab(ed[it.n] ? limparHtml(ed[it.n]) : f.html) });
    if (progresso) progresso(i + 1, lista.length);
  }
  return out;
}
const blocoFichas = () => fichasDe(blocoLer());
const docWord = (titulo, fs) => `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>${CSS_EXPORT}</style></head><body>${fs.map((f) => `<article class="folha" style="--fs:${f.fs}pt">${f.html}</article>`).join("")}</body></html>`;

// ---------- Explorar: árvore de todas as fichas, com seleção em vários níveis ----------
const MAX_SEL = 400;
const EXP = { sel: new Set(ler("nee:exp-sel", [])), perfis: new Set(ler("nee:exp-perfis", [0])), filtro: "" };
const expGuardar = () => { guardar("nee:exp-sel", [...EXP.sel]); guardar("nee:exp-perfis", [...EXP.perfis]); };
/** Lista [{c, n}] da seleção: cada tema escolhido × perfis escolhidos (Multideficiência só com o Nível 4). */
function expItens() {
  const out = [];
  for (const s of EXP.sel) {
    const [ai, di, ti, n] = s.split("|").map(Number), ano = INDICE[ai]; if (!ano) continue;
    const ps = eMulti(ano) ? [P_MULTI] : [...EXP.perfis].filter((p) => p !== P_MULTI).sort();
    for (const p of ps) out.push({ c: fazerCodigo(ai, di, ti, p), n });
  }
  return out;
}
function vistaExplorar() {
  marcarModo("professor"); if (typeof marcarNav === "function") marcarNav("explorar");
  const v = $("#vista");
  const chave = (ai, di, ti, n) => `${ai}|${di}|${ti}|${n}`;
  const fichasTema = (ai, di, ti) => [0, 1, 2, 3, 4].map((n) => chave(ai, di, ti, n));
  const fichasDisc = (ai, di) => INDICE[ai].disciplinas[di].temas.flatMap((_, ti) => fichasTema(ai, di, ti));
  const fichasAno = (ai) => INDICE[ai].disciplinas.flatMap((_, di) => fichasDisc(ai, di));
  const estadoDe = (ks) => { const c = ks.filter((k) => EXP.sel.has(k)).length; return c === 0 ? "" : c === ks.length ? "todo" : "parte"; };
  const filtro = EXP.filtro.toLowerCase();
  const visivel = (t) => !filtro || t.toLowerCase().includes(filtro);
  const caixaSel = (tipo, id, ks, rot) => { const e = estadoDe(ks); return `<input type="checkbox" class="exp-cb" data-${tipo}="${id}" ${e === "todo" ? "checked" : ""} ${e === "parte" ? 'data-parte="1"' : ""} aria-label="${esc(rot)}">`; };
  const arvore = ORDEM_ANOS().map((ai) => [INDICE[ai], ai]).map(([ano, ai]) => {
    const discs = ano.disciplinas.map((d, di) => {
      const temas = d.temas.map((t, ti) => !visivel(t) && !visivel(d.disciplina) ? "" : `<li class="exp-tema">${caixaSel("t", `${ai}|${di}|${ti}`, fichasTema(ai, di, ti), t)}
        <button class="ligar exp-abrir" data-abrir="${ai}|${di}|${ti}">${ti + 1}. ${esc(t)}</button>
        <span class="exp-fichas">${[0, 1, 2, 3, 4].map((n) => `<label class="exp-f" title="${eMulti(ano) ? "Atividade" : "Ficha"} ${n + 1}"><input type="checkbox" data-f="${chave(ai, di, ti, n)}" ${EXP.sel.has(chave(ai, di, ti, n)) ? "checked" : ""}><span>${n + 1}</span></label>`).join("")}</span></li>`).join("");
      if (!temas.trim()) return "";
      const ks = fichasDisc(ai, di), e = estadoDe(ks);
      return `<li><details ${filtro || e ? "open" : ""}><summary>${caixaSel("d", `${ai}|${di}`, ks, d.disciplina)} ${discVisual ? (typeof discVisual === "function" ? discVisual(d.disciplina).ic : "") : ""} ${esc(d.disciplina)} <small>(${d.temas.length} temas)</small></summary><ul class="exp-temas">${temas}</ul></details></li>`;
    }).join("");
    if (!discs.trim()) return "";
    const e = estadoDe(fichasAno(ai));
    return `<details class="exp-ano" ${filtro || e ? "open" : ""}><summary>${caixaSel("a", ai, fichasAno(ai), ano.ano)} <b>${esc(eMulti(ano) ? "VAE · Multideficiência" : ano.ano)}</b> <small>${ano.disciplinas.length} ${eMulti(ano) ? "áreas" : "disciplinas"}</small></summary><ul class="exp-discs">${discs}</ul></details>`;
  }).join("");
  const itens = expItens(), nPerfis = [...EXP.perfis].filter((p) => p !== P_MULTI).length;
  v.innerHTML = `<section class="painel">
    <div class="painel-cab"><div><h1>Explorar todas as fichas</h1><p class="sub">Abre os anos e as disciplinas e marca o que queres: um ano inteiro, uma disciplina, um tema ou só algumas fichas. Carrega no nome de um tema para o veres e adaptares (as tuas adaptações ficam só para ti; os originais nunca mudam).</p></div></div>
    <div class="cartao exp-topo">
      <span class="rotulo">Perfis a imprimir <small>(cada tema marcado sai em cada perfil escolhido)</small></span>
      <div class="chips" id="exp-perfis">${PERFIS.slice(0, 6).map((p, i) => `<button type="button" class="chip" data-p="${i}" aria-pressed="${EXP.perfis.has(i)}">${p.grupo} ${p.curto}</button>`).join("")}<span class="sub">· Multideficiência usa sempre o Nível 4</span></div>
      <label for="exp-filtro" class="rotulo">Procurar tema ou disciplina</label><input id="exp-filtro" type="search" value="${esc(EXP.filtro)}" placeholder="ex.: frações, Revolução, verbos">
      <div class="barra exp-acoes"><b id="exp-cont">${itens.length} ficha${itens.length === 1 ? "" : "s"} escolhida${itens.length === 1 ? "" : "s"}</b>
        <button class="btn principal" id="exp-imp" ${itens.length ? "" : "disabled"}>🖨️ Imprimir / PDF</button>
        <button class="btn" id="exp-word" ${itens.length ? "" : "disabled"}>⬇️ Word</button>
        <button class="btn" id="exp-bloco" ${itens.length ? "" : "disabled"}>➕ Juntar ao bloco</button>
        <button class="btn" id="exp-limpar" ${EXP.sel.size ? "" : "disabled"}>Limpar seleção</button></div>
      <p class="sub" id="exp-prog" hidden></p>
      ${!nPerfis && [...EXP.sel].some((s) => !eMulti(INDICE[+s.split("|")[0]])) ? `<p class="erro">Escolhe pelo menos um perfil.</p>` : ""}
    </div>
    <div class="exp-arvore">${arvore || `<p class="sub">Nenhum tema encontrado.</p>`}</div>
  </section>`;
  $$(".exp-cb[data-parte]").forEach((c) => (c.indeterminate = true));
  const alternar = (ks, on) => { ks.forEach((k) => (on ? EXP.sel.add(k) : EXP.sel.delete(k))); expGuardar(); vistaExplorar(); };
  v.onchange = (e) => {
    const c = e.target; if (c.type !== "checkbox") return;
    if (c.dataset.f) return alternar([c.dataset.f], c.checked);
    if (c.dataset.t) { const [ai, di, ti] = c.dataset.t.split("|").map(Number); return alternar(fichasTema(ai, di, ti), c.checked); }
    if (c.dataset.d) { const [ai, di] = c.dataset.d.split("|").map(Number); return alternar(fichasDisc(ai, di), c.checked); }
    if (c.dataset.a) return alternar(fichasAno(+c.dataset.a), c.checked);
  };
  v.onclick = async (e) => {
    if (e.target.closest("summary") && e.target.classList.contains("exp-cb")) return; // a caixa não abre/fecha
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.p) { const p = +b.dataset.p; EXP.perfis.has(p) ? EXP.perfis.delete(p) : EXP.perfis.add(p); expGuardar(); return vistaExplorar(); }
    if (b.dataset.abrir) { const [ai, di, ti] = b.dataset.abrir.split("|").map(Number); Object.assign(ESTADO, { ai, di, ti, pi: eMulti(INDICE[ai]) ? P_MULTI : [...EXP.perfis].filter((p) => p !== P_MULTI)[0] || 0 }); fichaAtual = 0; location.hash = "professor"; return; }
    if (b.id === "exp-limpar") { EXP.sel.clear(); expGuardar(); return vistaExplorar(); }
    if (b.id === "exp-bloco") return blocoJuntar(expItens());
    if (b.id === "exp-imp" || b.id === "exp-word") {
      const lista = expItens();
      if (lista.length > MAX_SEL) { avisar(`São ${lista.length} fichas. O máximo de uma vez é ${MAX_SEL}: escolhe menos e imprime por partes.`); return; }
      const pr = $("#exp-prog"); pr.hidden = false; b.disabled = true;
      const fs = await fichasDe(lista, (i, n) => (pr.textContent = `A preparar ${i} de ${n}…`));
      pr.hidden = true; b.disabled = false;
      if (b.id === "exp-imp") { $("#imprimir").innerHTML = fs.map((f) => `<article class="folha" style="--fs:${f.fs}pt">${f.html}</article>`).join(""); window.print(); }
      else descarregar(`Fichas (${fs.length}) - ${new Date().toISOString().slice(0, 10)}.doc`, "\ufeff" + docWord("Fichas", fs), "application/msword");
    }
  };
  let tf; $("#exp-filtro").oninput = (e) => { clearTimeout(tf); tf = setTimeout(() => { EXP.filtro = e.target.value.trim(); vistaExplorar(); const f = $("#exp-filtro"); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }, 350); };
}
async function vistaBloco() {
  if (Conta.ativo()) { await Conta.iniciar(); if (typeof navNuvem === "function") navNuvem(); }
  marcarModo("professor");
  const v = $("#vista"); v.innerHTML = `<p class="a-carregar">A preparar o bloco…</p>`;
  const fs = await blocoFichas(); blocoBarra();
  v.innerHTML = `<section class="painel estreito">
    <a class="voltar" href="#professor">← Voltar às fichas</a>
    <div class="painel-cab"><div><h1>Bloco de impressão</h1><p class="sub">Um só documento, uma ficha por página. Para PDF: «Imprimir» → «Guardar como PDF».</p></div>
      <div class="barra"><button class="btn principal" id="bl-imp" ${fs.length ? "" : "disabled"}>🖨️ Imprimir / PDF</button><button class="btn" id="bl-word" ${fs.length ? "" : "disabled"}>⬇️ Word</button></div></div>
    ${fs.length ? `<ol class="bloco-lista">${fs.map((f, i) => `<li><span class="t-info"><b>${esc(f.titulo)}</b><small>${esc(f.sub)}</small></span>
      <span class="acoes"><button class="btn" data-sobe="${i}" ${i ? "" : "disabled"} aria-label="Subir">↑</button><button class="btn" data-desce="${i}" ${i < fs.length - 1 ? "" : "disabled"} aria-label="Descer">↓</button><button class="btn" data-tira="${i}">Tirar</button></span></li>`).join("")}</ol>
      <div class="barra"><button class="btn perigo" id="bl-limpar">Esvaziar bloco</button></div>`
      : `<div class="vazio pequeno"><span class="porta-ic" aria-hidden="true">🗂️</span><p>O bloco está vazio. Nas fichas, usa «➕ Esta ao bloco» ou «➕ As 5 ao bloco». Podes juntar fichas de vários temas, anos e perfis.</p></div>`}
  </section>`;
  const docHtml = () => fs.map((f) => `<article class="folha" style="--fs:${f.fs}pt">${f.html}</article>`).join("");
  if (fs.length) {
    $("#bl-imp").onclick = () => { $("#imprimir").innerHTML = docHtml(); window.print(); };
    $("#bl-word").onclick = () => {
      const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Bloco de fichas</title><style>${CSS_EXPORT}</style></head><body>${docHtml()}</body></html>`;
      descarregar(`Bloco de fichas (${fs.length}) - ${new Date().toISOString().slice(0, 10)}.doc`, "\ufeff" + doc, "application/msword");
    };
  }
  v.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return; const lista = blocoLer();
    if (b.dataset.tira) { lista.splice(+b.dataset.tira, 1); guardar("nee:bloco", lista); vistaBloco(); }
    if (b.dataset.sobe) { const i = +b.dataset.sobe; [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]]; guardar("nee:bloco", lista); vistaBloco(); }
    if (b.dataset.desce) { const i = +b.dataset.desce; [lista[i + 1], lista[i]] = [lista[i], lista[i + 1]]; guardar("nee:bloco", lista); vistaBloco(); }
    if (b.id === "bl-limpar") { if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "Confirmar: esvaziar"; return; } guardar("nee:bloco", []); vistaBloco(); }
  };
}

// ---------- Aluno ----------
function vistaAlunoEntrada(erro) {
  marcarModo("aluno");
  const rec = ler("nee:recentes", []);
  $("#vista").innerHTML = `<section class="aluno-entrada">
    <div><h1>Olá! Qual é o teu código?</h1><p>O professor deu-te um código com 6 números.</p></div>
    <form class="cartao" id="f-codigo" autocomplete="off">
      <label for="codigo">Código</label>
      <input class="codigo-in" id="codigo" inputmode="numeric" maxlength="10" placeholder="000 000" aria-describedby="cod-erro">
      <p class="erro" id="cod-erro" ${erro ? "" : "hidden"}>${erro ? esc(erro) : ""}</p>
      <button class="btn principal" type="submit">Abrir as fichas</button>
    </form>
    ${rec.length ? `<div class="cartao"><h2 style="margin:0;font-size:1.1rem">Continuar</h2><ul class="recentes">${rec.map((r) =>
      `<li><button data-c="${r.c}"><span>${esc(r.tema)}</span><small>${esc(r.sub)} · código ${mostrarCodigo(r.c)}</small></button></li>`).join("")}</ul></div>` : ""}
    <p class="nota">O que escreves fica guardado só neste aparelho. Ninguém o vê até carregares em «Entregar».</p>
  </section>`;
  $("#f-codigo").onsubmit = (e) => {
    e.preventDefault(); const c = $("#codigo").value.replace(/\D/g, "");
    if (!lerCodigo(c)) { const p = $("#cod-erro"); p.hidden = false; p.textContent = "Esse código não existe. Confirma os números com o professor."; return; }
    location.hash = "t-" + c;
  };
  $$(".recentes button").forEach((b) => (b.onclick = () => (location.hash = "t-" + b.dataset.c)));
  $("#codigo").focus();
}

async function vistaAlunoTarefa(c) {
  marcarModo("aluno");
  const k = lerCodigo(c);
  if (!k) return vistaAlunoEntrada("Esse código não existe. Confirma os números com o professor.");
  const ano = INDICE[k.ai], dI = ano.disciplinas[k.di], perfil = PERFIS[k.pi];
  const v = $("#vista");
  v.innerHTML = `<section class="aluno-tarefa">
    <div class="aluno-barra"><div><h1>${esc(dI.temas[k.ti])}</h1><p class="sub">${esc(ano.ano)} · ${esc(dI.disciplina)}</p></div>
      <div class="barra">
        <button class="btn" id="b-menos" aria-label="Letra mais pequena">A−</button>
        <button class="btn" id="b-mais" aria-label="Letra maior">A+</button>
        <button class="btn" id="b-verificar">✔️ Ver V/F</button>
        <button class="btn principal" id="b-entregar">📤 Entregar</button>
      </div></div>
    <div class="separadores" role="tablist" id="seps"></div>
    <div id="res" class="resultado" hidden></div>
    <div class="folha-moldura" id="moldura"><p class="a-carregar">A abrir…</p></div>
    <p class="guardado" id="guardado"></p>
  </section>`;
  let d;
  try { d = await carregarDisc(ano.id, dI.id); } catch (e) { $("#moldura").innerHTML = `<p class="erro">Não consegui abrir as fichas. Verifica a internet e tenta outra vez.</p>`; return; }
  const fichas = montarFichas(d, k.ti, perfil);
  const rec = ler("nee:recentes", []).filter((r) => r.c !== c);
  rec.unshift({ c, tema: dI.temas[k.ti], sub: `${ano.ano} · ${dI.disciplina}` }); guardar("nee:recentes", rec.slice(0, 6));

  let escala = ler("nee:escala", 1);
  document.documentElement.style.setProperty("--escala", escala);
  const mudarEscala = (x) => { escala = Math.min(1.6, Math.max(0.85, +(escala + x).toFixed(2))); guardar("nee:escala", escala); document.documentElement.style.setProperty("--escala", escala); };
  $("#b-mais").onclick = () => mudarEscala(0.1); $("#b-menos").onclick = () => mudarEscala(-0.1);

  const chave = (n) => `nee:resp:${c}:${n}`;
  const seps = $("#seps");
  const desenharSeps = () => {
    seps.innerHTML = fichas.map((f, i) => {
      const r = ler(chave(i), null); const feito = r && r.some((x) => x && (typeof x !== "object" || x.t || x.img));
      return `<button class="separador" role="tab" data-f="${i}" aria-selected="${i === fichaAtual}"><span class="num">${i + 1}</span>${esc(f.titulo)}${feito ? ' <span class="feito" aria-label="com respostas">●</span>' : ""}</button>`;
    }).join("");
  };
  let recolher = null;
  const mostrar = () => {
    desenharSeps(); $("#res").hidden = true;
    $("#moldura").innerHTML = folhaHtml(fichas[fichaAtual]);
    const folha = $("#moldura .folha");
    let t;
    recolher = tornarInterativa(folha, ler(chave(fichaAtual), null), () => {
      clearTimeout(t); t = setTimeout(() => { guardar(chave(fichaAtual), recolher()); $("#guardado").textContent = "✓ Guardado neste aparelho"; }, 400);
    }, d.pre);
    $("#guardado").textContent = "";
  };
  seps.onclick = (e) => { const b = e.target.closest(".separador"); if (b) { if (recolher) guardar(chave(fichaAtual), recolher()); fichaAtual = +b.dataset.f; mostrar(); } };
  $("#b-verificar").onclick = () => {
    const linhas = $$("#moldura table.vf tr");
    if (!linhas.length) { const r = $("#res"); r.hidden = false; r.textContent = "Esta ficha não tem perguntas de Verdadeiro ou Falso. Experimenta a ficha 2."; return; }
    let certas = 0, resp = 0;
    linhas.forEach((tr) => { const s = $("button[aria-pressed=true]", tr); tr.classList.remove("certo", "errado"); if (!s) return; resp++; const ok = s.dataset.v === tr.dataset.certo; if (ok) certas++; tr.classList.add(ok ? "certo" : "errado"); });
    const r = $("#res"); r.hidden = false;
    r.textContent = resp ? `Acertaste ${certas} de ${linhas.length}.${certas < resp ? " Lê outra vez as frases a vermelho e tenta de novo." : " Muito bem!"}` : "Primeiro escolhe V ou F em cada frase.";
  };
  $("#b-entregar").onclick = () => {
    if (recolher) guardar(chave(fichaAtual), recolher());
    // monta as 5 fichas resolvidas numa área escondida
    const tmp = document.createElement("div"); tmp.style.cssText = "position:absolute;left:-9999px;top:0;width:800px"; document.body.appendChild(tmp);
    // as imagens dos desenhos carregam de forma assíncrona: processa uma de cada vez
    (async () => {
      const out = [];
      for (let i = 0; i < fichas.length; i++) {
        tmp.innerHTML = folhaHtml(fichas[i]); const fo = $(".folha", tmp);
        tornarInterativa(fo, ler(chave(i), null), () => {}, d.pre);
        await new Promise((ok) => setTimeout(ok, 80));
        out.push(folhaResolvida(fo));
      }
      tmp.remove();
      const quando = new Date().toLocaleString("pt-PT");
      const doc = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Entrega - ${esc(dI.temas[k.ti])}</title><style>${CSS_EXPORT}</style></head><body>` +
        `<p style="font-size:10pt;color:#555">Entrega feita em ${quando} · código ${mostrarCodigo(c)} · ${esc(perfil.grupo)} ${esc(perfil.nome)}. As respostas do aluno estão a azul.</p>${out.join("")}</body></html>`;
      descarregar(nomeFicheiro(`Entrega - ${dI.temas[k.ti]} - ${perfil.curto}.html`), doc, "text/html");
      avisar("Ficheiro criado. Envia-o ao professor (email, Teams ou Classroom).");
    })();
  };
  mostrar();
}

// ---------- Arranque ----------
(async () => {
  try {
    const r = await fetch("dados/indice.json"); INDICE = await r.json();
  } catch (e) {
    $("#vista").innerHTML = `<p class="erro">Não foi possível carregar as fichas. Verifica a ligação à internet e recarrega a página.</p>`; return;
  }
  if ("speechSynthesis" in window) speechSynthesis.getVoices();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  addEventListener("hashchange", () => { fichaAtual = 0; rota(); window.scrollTo(0, 0); blocoBarra(); });
  blocoBarra();
  const bc = $("#b-conta");
  if (bc) bc.onclick = () => (Conta.utilizador ? (location.hash = "conta") : abrirLogin());
  if (Conta.ativo()) { $("#vista").innerHTML = `<p class="a-carregar">A entrar…</p>`; await Conta.iniciar(); Conta.aoMudar(() => rota()); }
  rota();
})();
