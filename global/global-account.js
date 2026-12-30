/* Wyoming School Global — utilitários de autenticação e matrícula, etapa 16.
   Autorização e valores são sempre verificados pelo Supabase V2. */
(() => {
  "use strict";
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const pages = new Set(["index.html", "acesso.html", "recuperar.html", "matricula.html", "aluno.html", "admin.html"]);
  function db() {
    if (!window.wyomingSupabase) throw new Error("connection_unavailable");
    return window.wyomingSupabase;
  }
  function url(page, params = {}) {
    if (!pages.has(page)) throw new Error("invalid_route");
    const target = new URL(page, window.location.href);
    target.hash = "";
    target.search = "";
    for (const [key, value] of Object.entries(params)) if (value != null) target.searchParams.set(key, String(value));
    return target.href;
  }
  function go(page, params) { window.location.replace(url(page, params)); }
  async function read(promise) {
    const result = await promise;
    if (result?.error) throw result.error;
    return result?.data;
  }
  function validId(value) { return typeof value === "string" && UUID.test(value); }
  function money(cents, currency = "BRL") {
    if (!Number.isSafeInteger(cents) || cents <= 0 || currency !== "BRL") throw new Error("invalid_amount");
    return new Intl.NumberFormat("pt-BR", { style:"currency", currency }).format(cents / 100);
  }
  // Preço e vigência vêm do plano no banco; o relógio local apenas melhora a interface.
  // A RPC e o trigger no Supabase são a autoridade, inclusive se o relógio local divergir.
  function offerPriceState(plan, now=Date.now()) {
    money(plan.amount_cents,plan.currency);
    const end=plan.promotion_ends_at,regular=plan.regular_amount_cents;
    if(end==null && regular==null)
      return {amountCents:plan.amount_cents,promotion:null,syncing:false};
    const endsAt=typeof end==="string"?Date.parse(end):NaN;
    if(!Number.isFinite(endsAt)||!Number.isSafeInteger(regular)||regular<=plan.amount_cents)
      throw new Error("invalid_amount");
    if(now>=endsAt)
      return {amountCents:regular,promotion:null,syncing:true,endsAt};
    return {amountCents:plan.amount_cents,promotion:{
      endsAt,regularAmountCents:regular,
      discountPercent:Math.floor((regular-plan.amount_cents)*100/regular)
    },syncing:false,endsAt};
  }
  function promotionDeadline(endsAt) {
    const last=new Date(endsAt-1);
    const options={timeZone:"America/Belem"};
    const day=new Intl.DateTimeFormat("pt-BR",{...options,day:"2-digit",month:"2-digit",year:"numeric"}).format(last);
    const hour=new Intl.DateTimeFormat("pt-BR",{...options,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(last);
    return day+" às "+hour+" (horário de Belém)";
  }
  function isPriceChanged(error) {
    return String(error?.message||"").toUpperCase().includes("WYOMING_PRICE_CHANGED");
  }
  function paymentReady(config=window.WyomingPayment) {
    return Boolean(config?.enabled===true &&
      typeof config.pixKey==="string"&&config.pixKey.trim() &&
      typeof config.recipient==="string"&&config.recipient.trim() &&
      typeof config.bank==="string"&&config.bank.trim() &&
      /^\d{10,15}$/.test(String(config.whatsapp||"")));
  }
  function isMissingSession(error) {
    return error?.name === "AuthSessionMissingError" || error?.status === 401 ||
      error?.code === "session_not_found" || error?.code === "refresh_token_not_found";
  }
  async function user() {
    const result = await db().auth.getUser();
    if (result.error) {
      if (isMissingSession(result.error)) return null;
      throw result.error;
    }
    return result.data?.user || null;
  }
  async function profile(authUser) {
    if (!validId(authUser?.id)) throw new Error("invalid_user");
    const result = await read(db().from("profiles").select("id,full_name,phone,role").eq("id",authUser.id).maybeSingle());
    if (!result || result.id !== authUser.id || !["student","admin"].includes(result.role)) throw new Error("invalid_profile");
    return result;
  }
  async function enrollments() {
    const result = await read(db().rpc("get_my_enrollments"));
    if (!Array.isArray(result)) throw new Error("invalid_enrollments_response");
    return result;
  }
  async function myLanguages() {
    const result = await read(db().rpc("get_my_languages"));
    if (!Array.isArray(result)) throw new Error("invalid_language_response");
    return result;
  }
  async function catalog() {
    const client = db();
    const [languages,plans,links] = await Promise.all([
      read(client.from("course_languages")
        .select("id,code,slug,name,native_name,flag_emoji,status,is_visible,position")
        .eq("is_visible",true).in("status",["available","coming_soon"]).order("position",{ascending:true})),
      read(client.from("access_plans")
        .select("id,code,name,description,plan_type,amount_cents,currency,includes_future_languages,is_active,is_visible,position,promotion_ends_at,regular_amount_cents")
        .eq("is_active",true).eq("is_visible",true).order("position",{ascending:true})),
      read(client.from("plan_languages").select("plan_id,language_id"))
    ]);
    if (![languages,plans,links].every(Array.isArray)) throw new Error("invalid_catalog");
    const publicLanguages = languages.filter(l=>validId(l.id)&&l.is_visible===true&&["available","coming_soon"].includes(l.status)).sort((a,b)=>Number(a.position)-Number(b.position));
    const byId = new Map(publicLanguages.map(l=>[l.id,l]));
    const offers = [];
    for (const plan of plans) {
      if (!validId(plan.id) || plan.is_active!==true || plan.is_visible!==true ||
          !["single","bundle","all_access"].includes(plan.plan_type)) continue;
      try { offerPriceState(plan); } catch { continue; }
      const included = [...new Set(links.filter(l=>l.plan_id===plan.id).map(l=>l.language_id))]
        .map(id=>byId.get(id)).filter(Boolean).sort((a,b)=>a.position-b.position);
      // Um curso individual só pode ser contratado quando o idioma está disponível.
      // O combo pode incluir idiomas em breve, mas exige pelo menos um curso disponível.
      if (plan.plan_type==="single" && (included.length!==1 || included[0].status!=="available")) continue;
      if (plan.plan_type!=="single" && !included.some(l=>l.status==="available")) continue;
      offers.push({...plan,languages:included});
    }
    return {languages:publicLanguages,offers};
  }
  async function createEnrollment(planId,expectedAmountCents) {
    if (!validId(planId)) throw new Error("invalid_plan");
    money(expectedAmountCents);
    // O banco confirma o valor exibido. Divergências revertem a tentativa inteira.
    const id=await read(db().rpc("create_enrollment_at_price",{p_plan_id:planId,p_expected_amount_cents:expectedAmountCents}));
    if (!validId(id)) throw new Error("invalid_enrollment_response");
    return id;
  }
  function routeAfterLogin(role, rows, requestedDestination) {
    if (role==="admin") return "admin.html";
    if (role!=="student") throw new Error("invalid_profile");
    // Aluno sem matrícula, pendente, cancelada ou bloqueada pode acessar
    // sua conta e consultar os planos, mas nunca receber acesso a aulas.
    if (requestedDestination==="matricula") return "matricula.html";
    return rows.some(row=>row.status==="active") ? "aluno.html" : "matricula.html";
  }
  async function redirectAuthenticated(authUser, requestedDestination) {
    const p=await profile(authUser);
    const rows=p.role==="student"?await enrollments():[];
    go(routeAfterLogin(p.role,rows,requestedDestination));
  }
  function errorText(error) {
    const code=String(error?.code||"").toLowerCase();
    const msg=String(error?.message||"").toLowerCase();
    if(code==="invalid_credentials"||msg.includes("invalid login credentials")) return "E-mail ou senha incorretos. Confira seus dados ou recupere sua senha.";
    if(code==="email_not_confirmed"||msg.includes("email not confirmed")) return "Seu e-mail ainda não foi confirmado. Confira sua caixa de entrada ou solicite um novo link.";
    if(code==="over_email_send_rate_limit"||msg.includes("rate limit")||msg.includes("for security purposes")) return "Muitas solicitações em pouco tempo. Aguarde e tente novamente.";
    if(code==="otp_expired"||msg.includes("expired")||msg.includes("invalid otp")) return "O link é inválido ou expirou. Solicite um novo.";
    if(code==="weak_password"||msg.includes("password should be")||msg.includes("weak password")) return "Escolha uma senha segura com pelo menos oito caracteres.";
    if(code==="user_already_exists"||msg.includes("already registered")) return "Se você já possui uma conta, utilize a opção Entrar.";
    if(msg.includes("invalid_profile")) return "Seu perfil ainda não está disponível. Entre em contato com a escola.";
    if(isPriceChanged(error)) return "O valor do plano mudou. Confira o preço atualizado e confirme novamente. Nenhuma nova matrícula foi criada.";
    if(msg.includes("invalid_amount")) return "Não foi possível validar o valor da matrícula. Não efetue pagamento.";
    if(msg.includes("connection_unavailable")||msg.includes("failed to fetch")||msg.includes("network")) return "Não foi possível conectar ao sistema. Verifique sua conexão e tente novamente.";
    return "Não foi possível concluir a operação. Tente novamente ou entre em contato com a Wyoming School.";
  }
  function node(tag,className,text) {
    const el=document.createElement(tag);
    if(className) el.className=className;
    if(text!=null) el.textContent=String(text);
    return el;
  }
  const STATUS = Object.freeze({
    pending:"Aguardando pagamento",active:"Aprovada",blocked:"Bloqueada",cancelled:"Cancelada",refunded:"Reembolsada"
  });
  window.WyomingAccount=Object.freeze({db,url,go,read,user,profile,enrollments,myLanguages,catalog,createEnrollment,money,offerPriceState,promotionDeadline,isPriceChanged,paymentReady,validId,routeAfterLogin,redirectAuthenticated,errorText,node,STATUS});
})();
