
(() => {
  "use strict";

  const db = window.wyomingSupabase;
  const $ = id => document.getElementById(id);
  const message = $("message");

  let busy = false;

  // ==========================================
  // CONSULTAR MATRÍCULA
  // ==========================================

  async function check() {

    if (busy) return;

    busy = true;

    $("refresh").disabled = true;
    $("payment").hidden = true;

    message.textContent = "Consultando sua matrícula...";

    try {

      if (!db) {
        throw new Error("Conexão indisponível");
      }

      const {
        data: { user },
        error
      } = await db.auth.getUser();

      // VERIFICAR AUTENTICAÇÃO

      if (!user) {

        if (
          error &&
          error.name !== "AuthSessionMissingError" &&
          error.status !== 401
        ) {
          throw error;
        }

        location.replace("acesso.html?modo=login");
        return;

      }

      if (error) throw error;

      // CONSULTAR PERFIL

      const {
        data: profile,
        error: pe
      } = await db
        .from("profiles")
        .select("full_name,role")
        .eq("id", user.id)
        .maybeSingle();

      if (pe) throw pe;

      // ADMINISTRADOR

      if (profile?.role === "admin") {

        location.replace("admin.html");
        return;

      }

      // VALIDAR ALUNO

      if (profile?.role !== "student") {

        message.textContent =
          "Perfil inválido. Entre em contato com a escola.";

        return;

      }

      // CONSULTAR MATRÍCULA

      const {
        data: e,
        error: ee
      } = await db
        .from("enrollments")
        .select("id,status,amount_cents")
        .eq("user_id", user.id)
        .maybeSingle();

      if (ee) throw ee;

      // MATRÍCULA APROVADA

      if (e?.status === "active") {

        location.replace("aluno.html");
        return;

      }

      // MATRÍCULA BLOQUEADA OU INDISPONÍVEL

      if (e?.status !== "pending") {

        message.textContent =
          "Matrícula indisponível ou bloqueada. Entre em contato com a escola.";

        return;

      }

      // VALIDAR VALOR

      if (
        !Number.isInteger(e.amount_cents) ||
        e.amount_cents <= 0
      ) {
        throw new Error("Valor inválido");
      }

      const amount = new Intl.NumberFormat(
        "pt-BR",
        {
          style: "currency",
          currency: "BRL"
        }
      ).format(e.amount_cents / 100);

      // PERSONALIZAR PÁGINA

      $("greeting").textContent =
        "Olá, " +
        (
          profile.full_name?.trim().split(/\s+/)[0] ||
          "aluno"
        ) +
        "!";

      $("amount").textContent = amount;

      // ==========================================
      // WHATSAPP — ENVIO DO COMPROVANTE
      // ==========================================

      const text =
        `Olá, Wyoming School! Gostaria de enviar o comprovante da minha matrícula.\n` +
        `Nome: ${profile.full_name || ""}\n` +
        `E-mail: ${user.email || ""}\n` +
        `Matrícula: ${e.id}\n` +
        `Valor: ${amount}`;

      $("whatsapp").href =
        "https://wa.me/5591920121088?text=" +
        encodeURIComponent(text);

      $("payment").hidden = false;

      message.textContent =
        "Sua conta está pronta. Finalize o pagamento abaixo.";

    } catch (error) {

      console.error(error);

      message.textContent =
        "Não foi possível consultar sua matrícula. Tente novamente.";

    } finally {

      busy = false;
      $("refresh").disabled = false;

    }

  }

  // ==========================================
  // ATUALIZAR STATUS DA MATRÍCULA
  // ==========================================

  $("refresh").addEventListener("click", check);

  // ==========================================
  // COPIAR CHAVE PIX
  // ==========================================

  $("copy").addEventListener("click", async () => {

    try {

      await navigator.clipboard.writeText(
        $("pix").value
      );

      message.textContent = "Chave Pix copiada!";

    } catch {

      $("pix").focus();
      $("pix").select();

      message.textContent =
        "Selecione e copie a chave Pix manualmente.";

    }

  });

  // ==========================================
  // SAIR DA CONTA
  // ==========================================

  $("logout").addEventListener("click", async () => {

    if (!db) return;

    $("logout").disabled = true;

    try {

      const { error } = await db.auth.signOut();

      if (error) throw error;

      location.replace("acesso.html?modo=login");

    } catch {

      message.textContent =
        "Não foi possível sair. Tente novamente.";

      $("logout").disabled = false;

    }

  });

  // ==========================================
  // INICIALIZAÇÃO
  // ==========================================

  check();

})();
