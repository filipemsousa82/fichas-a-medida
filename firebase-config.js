/* Configuração do Firebase (projeto "fichas-a-medida"). Estes valores são públicos: a segurança está nas regras do Firestore.
   Enquanto for null, a app funciona sem contas (as adaptações ficam só neste computador). */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDR2-cajKO-PO-YHWNhIn-kF_25SrN20gI",
  authDomain: "fichas-a-medida.firebaseapp.com",
  projectId: "fichas-a-medida",
  storageBucket: "fichas-a-medida.firebasestorage.app",
  messagingSenderId: "764981473828",
  appId: "1:764981473828:web:322bd67c31f42422a85eb1",
}; /* sem Analytics (há contas de menores) */
/* Login com Apple: só funciona depois de configurar uma conta Apple Developer no Firebase. */
window.LOGIN_APPLE = false;
/* Contas de professor com email deste domínio (login Google da escola) ficam logo aprovadas; as outras esperam pela aprovação de um admin. */
window.DOMINIO_ESCOLA = "alapraia.edu.pt";
/* Agrupamento cujos professores com email da escola ficam aprovados logo (AE da Alapraia). */
window.AGRUPAMENTO_ESCOLA = "170690";
window.VERSAO_APP = "2026-12-03c";
