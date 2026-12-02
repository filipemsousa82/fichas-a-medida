/* Contas, turmas, trabalhos e entregas (Firebase Auth + Firestore).
   Modelo (ver firestore.rules):
   users/{uid}                      perfil: papel prof|aluno, nome, ano (aluno), anos/disciplinas (prof), profOk, consentimento
   users/{uid}/fichas/{codigo}      adaptações do professor (os originais em dados/*.json nunca mudam)
   turmas/{tid}                     turma de um professor (ano, disciplina, nome, cor)
   turmas/{tid}/membros/{uid}       pedido/inscrição do aluno (nome, estado pedido|aceite)
   trabalhos/{wid}                  fichas atribuídas a uma turma (cópia das 5 fichas no momento)
   entregas/{wid_uid}               estado do aluno nesse trabalho; respostas em entregas/{id}/respostas/{n}
   admins/{uid}                     criado à mão na consola; aprova contas de professor fora do domínio da escola
   Sem FIREBASE_CONFIG, a app funciona no modo antigo (sem contas). */
"use strict";
const Conta = (() => {
  const V = "10.12.2";
  let auth = null, db = null, FV = null, utilizador = null, perfil = null, admin = false, pronto = null;
  const ouvintes = [];
  const ativo = () => !!window.FIREBASE_CONFIG;
  const primeiroNome = (n) => (n || "").trim().split(/\s+/)[0];

  function script(src) {
    return new Promise((ok, falha) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => falha(new Error("Sem ligação ao serviço de contas.")); document.head.appendChild(s); });
  }
  async function carregarPerfil() {
    perfil = null; admin = false;
    if (!utilizador) return;
    const [p, a] = await Promise.all([db.collection("users").doc(utilizador.uid).get(), db.collection("admins").doc(utilizador.uid).get().catch(() => null)]);
    perfil = p.exists ? p.data() : null; admin = !!(a && a.exists);
  }
  function iniciar() {
    if (!ativo()) return Promise.resolve(false);
    if (pronto) return pronto;
    pronto = (async () => {
      const b = `https://www.gstatic.com/firebasejs/${V}/`;
      await script(b + "firebase-app-compat.js");
      await Promise.all([script(b + "firebase-auth-compat.js"), script(b + "firebase-firestore-compat.js")]);
      firebase.initializeApp(window.FIREBASE_CONFIG);
      auth = firebase.auth(); auth.languageCode = "pt"; db = firebase.firestore(); FV = firebase.firestore.FieldValue;
      try { db.settings({ experimentalAutoDetectLongPolling: true, merge: true }); } catch (e) { console.warn(e); }
      await new Promise((ok) => { const des = auth.onAuthStateChanged(async (u) => { utilizador = u; try { await carregarPerfil(); } catch (e) { console.warn(e); } des(); ok(); }); });
      auth.onAuthStateChanged(async (u) => {
        if ((u && u.uid) === (utilizador && utilizador.uid)) return;
        utilizador = u; try { await carregarPerfil(); } catch (e) { console.warn(e); }
        ouvintes.forEach((f) => f(u));
      });
      return true;
    })().catch((e) => { console.warn(e); pronto = null; return false; });
    return pronto;
  }

  const ERROS = {
    "auth/invalid-email": "O email não é válido.",
    "auth/missing-password": "Escreve a palavra-passe.",
    "auth/weak-password": "A palavra-passe tem de ter pelo menos 6 caracteres.",
    "auth/email-already-in-use": "Já existe uma conta com este email. Usa «Entrar».",
    "auth/invalid-credential": "Email ou palavra-passe errados.",
    "auth/wrong-password": "Email ou palavra-passe errados.",
    "auth/user-not-found": "Não existe conta com este email. Usa «Criar conta».",
    "auth/too-many-requests": "Muitas tentativas. Espera uns minutos e tenta outra vez.",
    "auth/popup-closed-by-user": "A janela de login foi fechada antes de terminar.",
    "auth/network-request-failed": "Sem ligação à internet.",
    "auth/operation-not-allowed": "Este tipo de login ainda não está ativo.",
    "auth/requires-recent-login": "Por segurança, sai e volta a entrar antes de apagar a conta.",
    "permission-denied": "Não tens permissão para isto.",
    "not-found": "Este registo já não existe. Recarrega a página.",
    "sem-perfil": "O teu perfil já não existe. Vais criá-lo de novo.",
  };
  const msg = (e) => ERROS[e && e.code] || (e && e.message && !/^Firebase|internal/i.test(e.message) ? e.message : "Não foi possível. Tenta outra vez.");

  // ---- Login ----
  async function comFornecedor(p) {
    await iniciar();
    try { await auth.signInWithPopup(p); }
    catch (e) { if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return auth.signInWithRedirect(p); throw e; }
  }
  const google = () => comFornecedor(new firebase.auth.GoogleAuthProvider());
  const apple = () => { const p = new firebase.auth.OAuthProvider("apple.com"); p.addScope("email"); p.addScope("name"); p.setCustomParameters({ locale: "pt_PT" }); return comFornecedor(p); };
  async function criarConta(email, pw) { await iniciar(); await auth.createUserWithEmailAndPassword(email, pw); }
  async function entrarEmail(email, pw) { await iniciar(); await auth.signInWithEmailAndPassword(email, pw); }
  async function recuperar(email) { await iniciar(); await auth.sendPasswordResetEmail(email); }
  async function sair() { if (auth) await auth.signOut(); }

  // ---- Perfil ----
  const dominioEscola = () => (window.DOMINIO_ESCOLA || "").toLowerCase();
  const emailEscola = () => !!(utilizador && utilizador.email && utilizador.emailVerified && dominioEscola() && utilizador.email.toLowerCase().endsWith("@" + dominioEscola()));
  const autoAprovado = (agr) => emailEscola() && agr === window.AGRUPAMENTO_ESCOLA;
  async function criarPerfil(dados) {
    const base = { papel: dados.papel, nome: dados.nome, agrupamento: dados.agrupamento, criado: FV.serverTimestamp() };
    if (dados.papel === "aluno") Object.assign(base, { escola: dados.escola, ano: dados.ano, consentimento: dados.consentimento });
    else Object.assign(base, { escolas: dados.escolas, anos: dados.anos, disciplinas: dados.disciplinas, ee: !!dados.ee, apoioAnos: dados.apoioAnos || [], apoioTurmas: [],
      email: utilizador.email || "", profOk: autoAprovado(dados.agrupamento) });
    if (dados.papel === "prof" && dados.convite && !base.profOk) { base.profOk = true; base.convite = dados.convite; }
    await db.collection("users").doc(utilizador.uid).set(base);
    await carregarPerfil(); ouvintes.forEach((f) => f(utilizador));
  }
  async function editarPerfil(campos) {
    await carregarPerfil();
    if (!perfil) { const e = new Error("O teu perfil já não existe. Vais criá-lo de novo."); e.code = "sem-perfil"; throw e; }
    if (perfil.papel === "prof" && ["agrupamento", "escolas", "ee"].some((k) => k in campos)) { const ok = autoAprovado(campos.agrupamento || perfil.agrupamento); if (ok !== perfil.profOk) campos.profOk = ok; }
    await db.collection("users").doc(utilizador.uid).update(campos); await carregarPerfil(); ouvintes.forEach((f) => f(utilizador));
  }

  // ---- Adaptações do professor ----
  const docFichas = (c) => db.collection("users").doc(utilizador.uid).collection("fichas").doc(c);
  async function lerEdicoes(codigo) {
    if (utilizador && db) { try { const s = await docFichas(codigo).get(); return s.exists ? (s.data().f || {}) : {}; } catch (e) { console.warn(e); return {}; } }
    const r = {}; for (let n = 0; n < 5; n++) { const v = ler(`nee:edit:${codigo}:${n}`, null); if (v) r[n] = v; } return r;
  }
  async function guardarEdicao(codigo, n, html, info) {
    if (utilizador && db) {
      const upd = { atualizado: FV.serverTimestamp(), ...info };
      upd["f." + n] = html == null ? FV.delete() : html;
      await docFichas(codigo).set({}, { merge: true }); return docFichas(codigo).update(upd);
    }
    if (html == null) apagar(`nee:edit:${codigo}:${n}`); else guardar(`nee:edit:${codigo}:${n}`, html);
  }
  async function minhasFichas() {
    const s = await db.collection("users").doc(utilizador.uid).collection("fichas").orderBy("atualizado", "desc").limit(60).get();
    return s.docs.map((d) => ({ codigo: d.id, ...d.data() })).filter((d) => d.f && Object.keys(d.f).length);
  }

  // ---- Turmas ----
  const docs = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
  async function criarTurma(t) { const r = await db.collection("turmas").add({ ...t, agrupamento: perfil.agrupamento, prof: utilizador.uid, profNome: perfil.nome, criado: FV.serverTimestamp() }); return r.id; }
  async function turmasDaEscola(escola, ano) {
    let q = db.collection("turmas").where("escola", "==", escola); if (ano) q = q.where("ano", "==", ano);
    return docs(await q.get()).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
  }
  /** Turmas que um professor de Educação Especial apoia (das suas escolas, por ano ou escolhidas uma a uma). */
  async function turmasApoiadas() {
    if (!perfil || !perfil.ee) return [];
    const listas = await Promise.all((perfil.escolas || []).map((e) => turmasDaEscola(e)));
    return listas.flat().filter((t) => t.prof !== utilizador.uid && ((perfil.apoioAnos || []).includes(t.ano) || (perfil.apoioTurmas || []).includes(t.id)));
  }
  async function turmasDasMinhasEscolas() { return (await Promise.all((perfil.escolas || []).map((e) => turmasDaEscola(e)))).flat().filter((t) => t.prof !== utilizador.uid); }
  const podeVerTurma = (t) => !!t && (t.prof === utilizador.uid || (perfil.ee && perfil.profOk && (perfil.escolas || []).includes(t.escola) && ((perfil.apoioAnos || []).includes(t.ano) || (perfil.apoioTurmas || []).includes(t.id))));
  async function minhasTurmas() { return docs(await db.collection("turmas").where("prof", "==", utilizador.uid).get()).sort((a, b) => a.nome.localeCompare(b.nome, "pt")); }
  async function turma(tid) { const s = await db.collection("turmas").doc(tid).get(); return s.exists ? { id: s.id, ...s.data() } : null; }
  async function apagarTurma(tid) { return db.collection("turmas").doc(tid).delete(); }
  const membros = (tid) => db.collection("turmas").doc(tid).collection("membros");
  async function listarMembros(tid) { return docs(await membros(tid).get()).sort((a, b) => a.nome.localeCompare(b.nome, "pt")); }
  async function pedirEntrada(tid) { return membros(tid).doc(utilizador.uid).set({ nome: perfil.nome, estado: "pedido", criado: FV.serverTimestamp() }); }
  async function meuEstado(tid) { const s = await membros(tid).doc(utilizador.uid).get(); return s.exists ? s.data().estado : null; }
  async function aceitar(tid, uid) { return membros(tid).doc(uid).update({ estado: "aceite" }); }
  async function remover(tid, uid) { return membros(tid).doc(uid).delete(); }
  async function minhasInscricoes() {
    // turmas do meu ano em que tenho pedido ou estou aceite
    if (!perfil || perfil.papel !== "aluno") return [];
    const ts = [...await turmasDaEscola(perfil.escola, perfil.ano), ...await turmasDaEscola(perfil.escola, "vae").catch(() => [])];
    const est = await Promise.all(ts.map((t) => meuEstado(t.id).catch(() => null)));
    return ts.map((t, i) => ({ ...t, estado: est[i] }));
  }

  // ---- Trabalhos ----
  async function atribuir(t) { const r = await db.collection("trabalhos").add({ ...t, prof: utilizador.uid, profNome: perfil.nome, criado: FV.serverTimestamp() }); return r.id; }
  async function trabalhosDaTurma(tid) {
    return docs(await db.collection("trabalhos").where("turma", "==", tid).get()).sort((a, b) => ((b.criado && b.criado.seconds) || 0) - ((a.criado && a.criado.seconds) || 0));
  }
  async function trabalho(wid) { const s = await db.collection("trabalhos").doc(wid).get(); return s.exists ? { id: s.id, ...s.data() } : null; }
  async function apagarTrabalho(wid) { return db.collection("trabalhos").doc(wid).delete(); }
  async function meusTrabalhos() {
    const ts = (await minhasInscricoes()).filter((t) => t.estado === "aceite");
    const listas = await Promise.all(ts.map((t) => trabalhosDaTurma(t.id).then((ws) => ws.map((w) => ({ ...w, turmaNome: t.nome, cor: t.cor })))));
    const ws = listas.flat().filter((w) => !w.para || !w.para.length || w.para.includes(utilizador.uid));
    const es = await Promise.all(ws.map((w) => entrega(w.id, utilizador.uid).catch(() => null)));
    return ws.map((w, i) => ({ ...w, entrega: es[i] })).sort((a, b) => ((b.criado && b.criado.seconds) || 0) - ((a.criado && a.criado.seconds) || 0));
  }

  // ---- Entregas ----
  const idEntrega = (wid, uid) => `${wid}_${uid}`;
  async function entrega(wid, uid) { const s = await db.collection("entregas").doc(idEntrega(wid, uid)).get(); return s.exists ? { id: s.id, ...s.data() } : null; }
  async function entregasDoTrabalho(wid, tid) { return docs(await db.collection("entregas").where("trabalho", "==", wid).where("turma", "==", tid).get()); }
  async function respostas(eid) {
    const s = await db.collection("entregas").doc(eid).collection("respostas").get();
    const r = {}; s.docs.forEach((d) => (r[d.id] = d.data().r)); return r;
  }
  async function guardarResposta(w, n, r, feitas) {
    const id = idEntrega(w.id, utilizador.uid), ref = db.collection("entregas").doc(id);
    const ex = await ref.get();
    if (!ex.exists) await ref.set({ trabalho: w.id, turma: w.turma, prof: w.prof, aluno: utilizador.uid, nome: perfil.nome, estado: "em curso", feitas: feitas || [], atualizado: FV.serverTimestamp() });
    else if (ex.data().estado !== "entregue") await ref.update({ feitas: feitas || [], atualizado: FV.serverTimestamp() });
    await ref.collection("respostas").doc(String(n)).set({ r: JSON.stringify(r) });
  }
  async function entregar(w) { return db.collection("entregas").doc(idEntrega(w.id, utilizador.uid)).update({ estado: "entregue", entregueEm: FV.serverTimestamp() }); }
  async function reabrir(eid, w, aluno) {
    await db.collection("entregas").doc(eid).update({ estado: "em curso" });
    if (w) await db.collection("galeria").doc(idGaleria(w, aluno)).delete().catch(() => {});
  }

  // ---- Galeria de projetos: depois de entregar, o aluno vê os projetos entregues dos colegas da mesma turma sobre o mesmo tema ----
  const temaDe = (w) => w.tema || String(w.base || "").slice(0, -1);
  const idGaleria = (w, uid) => `${w.turma}_${temaDe(w)}_${uid}`;
  async function publicarProjeto(w, ficha, r) {
    return db.collection("galeria").doc(idGaleria(w, utilizador.uid)).set({
      turma: w.turma, tema: temaDe(w), trabalho: w.id, aluno: utilizador.uid, nome: primeiroNome(perfil.nome),
      titulo: w.titulo, ficha, r: JSON.stringify(r || []), fs: (w.fs && w.fs[4]) || 12, pre: !!w.pre, quando: FV.serverTimestamp(),
    });
  }
  async function projetosDosColegas(w) {
    const s = await db.collection("galeria").where("turma", "==", w.turma).where("tema", "==", temaDe(w)).get();
    return docs(s).filter((p) => p.aluno !== utilizador.uid);
  }
  async function temProjetoPublicado(w) { const s = await db.collection("galeria").doc(idGaleria(w, utilizador.uid)).get(); return s.exists; }
  async function comentar(eid, comentario) { return db.collection("entregas").doc(eid).update({ comentario, visto: true }); }

  // ---- Convites por email (sem servidor: o email sai do programa de email de quem convida) ----
  const DIA = 86400000;
  const meuEmail = () => ((utilizador && utilizador.email) || "").toLowerCase();
  const emailVerificado = () => !!(utilizador && utilizador.emailVerified);
  async function convidar(dados) {
    const emails = [...new Set(dados.emails.map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))];
    const base = { papel: dados.papel, por: utilizador.uid, porNome: perfil.nome, criado: FV.serverTimestamp(), expira: firebase.firestore.Timestamp.fromMillis(Date.now() + 30 * DIA) };
    if (dados.papel === "prof") Object.assign(base, { agrupamento: dados.agrupamento || null, escolas: dados.escolas || [] });
    else Object.assign(base, { turma: dados.turma.id, turmaNome: dados.turma.nome, escola: dados.turma.escola || null, agrupamento: dados.turma.agrupamento || null, ano: dados.turma.ano });
    for (const email of emails) await db.collection("convites").add({ ...base, email });
    return emails;
  }
  async function meusConvites(filtro) {
    const s = await db.collection("convites").where("por", "==", utilizador.uid).get();
    return docs(s).filter((c) => (!filtro || Object.entries(filtro).every(([k, v]) => c[k] === v)) && c.expira && c.expira.toMillis() > Date.now());
  }
  async function cancelarConvite(id) { return db.collection("convites").doc(id).delete(); }
  async function convitesParaMim() {
    if (!utilizador || !utilizador.email || !emailVerificado()) return [];
    const s = await db.collection("convites").where("email", "==", meuEmail()).get();
    return docs(s).filter((c) => c.expira && c.expira.toMillis() > Date.now());
  }
  /** Aplica os convites de quem já tem perfil. Devolve frases para mostrar. */
  async function aplicarConvites() {
    if (!perfil) return [];
    const cs = await convitesParaMim(), feitos = [];
    for (const c of cs) {
      try {
        if (c.papel === "aluno" && perfil.papel === "aluno") {
          const ref = membros(c.turma).doc(utilizador.uid), ex = await ref.get();
          if (!ex.exists || ex.data().estado !== "aceite") {
            if (ex.exists) await ref.delete();
            await ref.set({ nome: perfil.nome, estado: "aceite", convite: c.id, criado: FV.serverTimestamp() });
          }
          feitos.push(`Entraste na turma ${c.turmaNome}.`);
        } else if (c.papel === "prof" && perfil.papel === "prof" && !perfil.profOk) {
          await db.collection("users").doc(utilizador.uid).update({ profOk: true, convite: c.id });
          feitos.push("A tua conta de professor foi aprovada pelo convite.");
        }
        await db.collection("convites").doc(c.id).delete();
      } catch (e) { console.warn("convite", c.id, e); }
    }
    if (feitos.length) await carregarPerfil();
    return feitos;
  }
  async function enviarVerificacao() { await utilizador.sendEmailVerification(); }
  async function verificarDeNovo() { await utilizador.reload(); utilizador = auth.currentUser; await utilizador.getIdToken(true); return utilizador.emailVerified; }

  // ---- Admin ----
  async function profsPorAprovar() { return docs(await db.collection("users").where("papel", "==", "prof").where("profOk", "==", false).get()); }
  async function aprovarProf(uid) { return db.collection("users").doc(uid).update({ profOk: true }); }
  async function recusarProf(uid) { return db.collection("users").doc(uid).delete(); }
  async function todosProfs() { return docs(await db.collection("users").where("papel", "==", "prof").get()); }

  // ---- Apagar conta (RGPD) ----
  async function apagarConta() {
    const uid = utilizador.uid;
    if (perfil && perfil.papel === "aluno") {
      const gs = await db.collection("galeria").where("aluno", "==", uid).get(); for (const g of gs.docs) await g.ref.delete();
      const es = await db.collection("entregas").where("aluno", "==", uid).get();
      for (const e of es.docs) { const rs = await e.ref.collection("respostas").get(); for (const r of rs.docs) await r.ref.delete(); await e.ref.delete(); }
      const ts = [...await turmasDaEscola(perfil.escola, perfil.ano).catch(() => []), ...await turmasDaEscola(perfil.escola, "vae").catch(() => [])];
      for (const t of ts) await membros(t.id).doc(uid).delete().catch(() => {});
    } else {
      const fs = await db.collection("users").doc(uid).collection("fichas").get(); for (const f of fs.docs) await f.ref.delete();
    }
    await db.collection("users").doc(uid).delete();
    await utilizador.delete();
  }

  return {
    ativo, iniciar, google, apple, criarConta, entrarEmail, recuperar, sair, msg, emailEscola,
    get utilizador() { return utilizador; }, get perfil() { return perfil; }, get admin() { return admin; },
    aoMudar: (f) => ouvintes.push(f), criarPerfil, editarPerfil, recarregarPerfil: () => (utilizador ? carregarPerfil() : Promise.resolve()),
    lerEdicoes, guardarEdicao, minhasFichas,
    criarTurma, minhasTurmas, turmasDaEscola, turmasApoiadas, turmasDasMinhasEscolas, podeVerTurma, turma, apagarTurma, listarMembros, pedirEntrada, meuEstado, aceitar, remover, minhasInscricoes,
    atribuir, trabalhosDaTurma, trabalho, apagarTrabalho, meusTrabalhos,
    entrega, entregasDoTrabalho, respostas, guardarResposta, entregar, reabrir, comentar, publicarProjeto, projetosDosColegas, temProjetoPublicado,
    profsPorAprovar, aprovarProf, recusarProf, todosProfs, apagarConta,
    convidar, meusConvites, cancelarConvite, convitesParaMim, aplicarConvites, enviarVerificacao, verificarDeNovo, emailVerificado, meuEmail,
  };
})();

/** Limpa HTML vindo de contas (fichas adaptadas): tira scripts, eventos e ligações javascript:. */
function limparHtml(html) {
  const t = document.createElement("template"); t.innerHTML = html;
  t.content.querySelectorAll("script,iframe,object,embed,style,link,meta,base,form").forEach((e) => e.remove());
  t.content.querySelectorAll("*").forEach((e) => {
    [...e.attributes].forEach((a) => {
      if (/^on/i.test(a.name) || (/^(href|src|xlink:href|action)$/i.test(a.name) && /^\s*(javascript|data):/i.test(a.value))) e.removeAttribute(a.name);
    });
    e.removeAttribute("contenteditable");
  });
  return t.innerHTML;
}
