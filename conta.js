/* Contas de professor (Firebase Auth + Firestore). Os originais (dados/*.json) nunca mudam:
   cada conta guarda as suas adaptações em users/{uid}/fichas/{codigo}; as fichas adaptadas dadas a alunos vão para tarefas/{codigo8}.
   Sem FIREBASE_CONFIG, tudo funciona como antes e as adaptações ficam no localStorage. */
"use strict";
const Conta = (() => {
  const V = "10.12.2";
  let auth = null, db = null, utilizador = null, pronto = null;
  const ouvintes = [];
  const ativo = () => !!window.FIREBASE_CONFIG;

  function script(src) {
    return new Promise((ok, falha) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => falha(new Error("Sem ligação ao serviço de contas.")); document.head.appendChild(s); });
  }
  function iniciar() {
    if (!ativo()) return Promise.resolve(false);
    if (pronto) return pronto;
    pronto = (async () => {
      const b = `https://www.gstatic.com/firebasejs/${V}/`;
      await script(b + "firebase-app-compat.js");
      await Promise.all([script(b + "firebase-auth-compat.js"), script(b + "firebase-firestore-compat.js")]);
      firebase.initializeApp(window.FIREBASE_CONFIG);
      auth = firebase.auth(); auth.languageCode = "pt"; db = firebase.firestore();
      await new Promise((ok) => { const des = auth.onAuthStateChanged((u) => { utilizador = u; des(); ok(); }); });
      auth.onAuthStateChanged((u) => { const mudou = (u && u.uid) !== (utilizador && utilizador.uid); utilizador = u; if (mudou) ouvintes.forEach((f) => f(u)); });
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
  };
  const msg = (e) => ERROS[e && e.code] || "Não foi possível entrar. Tenta outra vez.";

  async function comFornecedor(p) {
    await iniciar();
    try { await auth.signInWithPopup(p); }
    catch (e) { if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return auth.signInWithRedirect(p); throw e; }
  }
  const google = () => comFornecedor(new firebase.auth.GoogleAuthProvider());
  const apple = () => { const p = new firebase.auth.OAuthProvider("apple.com"); p.addScope("email"); p.addScope("name"); p.setCustomParameters({ locale: "pt_PT" }); return comFornecedor(p); };
  async function criarConta(nome, email, pw) {
    await iniciar(); const r = await auth.createUserWithEmailAndPassword(email, pw);
    if (nome) { await r.user.updateProfile({ displayName: nome }); ouvintes.forEach((f) => f(auth.currentUser)); }
  }
  async function entrarEmail(email, pw) { await iniciar(); await auth.signInWithEmailAndPassword(email, pw); }
  async function recuperar(email) { await iniciar(); await auth.sendPasswordResetEmail(email); }
  async function sair() { if (auth) await auth.signOut(); }

  // ---- Adaptações do professor ----
  const docFichas = (c) => db.collection("users").doc(utilizador.uid).collection("fichas").doc(c);
  async function lerEdicoes(codigo) {
    if (utilizador && db) {
      try { const s = await docFichas(codigo).get(); return s.exists ? (s.data().f || {}) : {}; } catch (e) { console.warn(e); return {}; }
    }
    const r = {}; for (let n = 0; n < 5; n++) { const v = ler(`nee:edit:${codigo}:${n}`, null); if (v) r[n] = v; } return r;
  }
  async function guardarEdicao(codigo, n, html, info) {
    if (utilizador && db) {
      const upd = { atualizado: firebase.firestore.FieldValue.serverTimestamp(), ...info };
      upd["f." + n] = html == null ? firebase.firestore.FieldValue.delete() : html;
      await docFichas(codigo).set({}, { merge: true }); return docFichas(codigo).update(upd);
    }
    if (html == null) apagar(`nee:edit:${codigo}:${n}`); else guardar(`nee:edit:${codigo}:${n}`, html);
  }
  async function minhasFichas() {
    if (!(utilizador && db)) return [];
    const s = await db.collection("users").doc(utilizador.uid).collection("fichas").orderBy("atualizado", "desc").limit(50).get();
    return s.docs.map((d) => ({ codigo: d.id, ...d.data() })).filter((d) => d.f && Object.keys(d.f).length);
  }

  // ---- Tarefas adaptadas para alunos (código de 8 números) ----
  async function criarTarefa(base, fichas, info) {
    for (let i = 0; i < 5; i++) {
      const c = String(10000000 + Math.floor(Math.random() * 90000000));
      const ref = db.collection("tarefas").doc(c);
      const ex = await ref.get().catch(() => null);
      if (ex && ex.exists) continue;
      await ref.set({ dono: utilizador.uid, base, fichas, ...info, criado: firebase.firestore.FieldValue.serverTimestamp() });
      return c;
    }
    throw new Error("Não foi possível criar o código. Tenta outra vez.");
  }
  async function lerTarefa(c) {
    if (!(await iniciar())) return null;
    const s = await db.collection("tarefas").doc(c).get(); return s.exists ? s.data() : null;
  }
  async function minhasTarefas() {
    if (!(utilizador && db)) return [];
    const s = await db.collection("tarefas").where("dono", "==", utilizador.uid).get();
    return s.docs.map((d) => ({ codigo: d.id, ...d.data() })).sort((a, b) => ((b.criado && b.criado.seconds) || 0) - ((a.criado && a.criado.seconds) || 0));
  }
  async function apagarTarefa(c) { return db.collection("tarefas").doc(c).delete(); }

  return {
    ativo, iniciar, google, apple, criarConta, entrarEmail, recuperar, sair, msg,
    get utilizador() { return utilizador; }, aoMudar: (f) => ouvintes.push(f),
    lerEdicoes, guardarEdicao, minhasFichas, criarTarefa, lerTarefa, minhasTarefas, apagarTarefa,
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
