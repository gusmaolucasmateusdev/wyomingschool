/* Wyoming School Global — matrículas independentes por plano.
   Não insere nem atualiza enrollments diretamente: usa as RPCs V2. */
(() => {
  "use strict";
  const A=window.WyomingAccount,$=id=>document.getElementById(id);
  const paymentConfig=window.WyomingPayment||{enabled:false};
  let state=null,busy=false,selectedPlan=null,selectedAmount=null,selectedPayment=null;
  let offerTimer=null,offerRefreshBusy=false;

  function notice(text,error=false){
    const el=$("message");el.textContent=text;el.className="account-notice"+(error?" error":"");el.hidden=!text;
  }
  function profileComplete(p){return Boolean(p?.full_name?.trim()&&String(p.phone||"").replace(/\D/g,"").length>=10);}
  function lock(value){
    busy=value;
    $("refresh").disabled=value;$("logout").disabled=value;
    $("account-content").setAttribute("aria-busy",String(value));
    $("confirm-create").disabled=value;
    $("profile-form").querySelector('button[type="submit"]').disabled=value;
    document.querySelectorAll("#offers button[data-plan-id]").forEach(button=>button.disabled=value||button.dataset.unavailable==="true");
  }
  function clearSelection(){
    selectedPlan=null;selectedAmount=null;$("confirm-panel").hidden=true;
  }
  function clearPayment(){
    selectedPayment=null;$("payment-panel").hidden=true;$("payment-details").hidden=true;$("payment-disabled").hidden=true;
    $("pix").value="";$("whatsapp").removeAttribute("href");
  }
  function makeButton(text,cls,callback){
    const button=A.node("button",cls,text);button.type="button";button.addEventListener("click",callback);return button;
  }
  function rowName(row){return String(row.plan_name||"Matrícula");}
  function statusNode(status){
    const label=A.STATUS[status]||"Status em análise";
    const safe=["pending","active","blocked","cancelled","refunded"].includes(status)?status:"unknown";
    return A.node("span","enrollment-status status-"+safe,label);
  }
  function safeMoney(row){
    try{return A.money(row.amount_cents,row.currency);}catch{return "Valor indisponível";}
  }
  function showProfile(edit){
    if(!state)return;
    $("profile-panel").hidden=!edit;
    if(edit){$("profile-full-name").value=state.profile.full_name||"";$("profile-phone").value=state.profile.phone||"";}
  }
  function renderLanguages(){
    const host=$("enrollment-language-list");host.replaceChildren();
    state.catalog.languages.forEach(language=>{
      const entitlement=state.languages.find(l=>l.language_id===language.id);
      const card=A.node("div","enrollment-language");
      const flag=A.node("span","enrollment-flag",language.flag_emoji||"🌐");flag.setAttribute("aria-hidden","true");
      const text=A.node("div");text.append(A.node("b","",language.name),
        A.node("small","",language.status==="coming_soon"?"Em breve":entitlement?.can_access===true?"Seu idioma":"Disponível"));
      card.append(flag,text);host.append(card);
    });
  }
  function offerBlockReason(plan){
    const own=state.enrollments.filter(row=>row.plan_id===plan.id);
    if(own.some(row=>row.status==="active"))return "Já contratado";
    if(own.some(row=>row.status==="pending"))return "Matrícula pendente";
    if(own.some(row=>row.status==="blocked"))return "Matrícula bloqueada";
    if(plan.plan_type==="single"&&plan.languages.some(l=>state.languages.some(x=>x.language_id===l.id&&x.has_access===true)))return "Já incluído no seu acesso";
    if(state.catalogStale)return "Atualize a situação";
    if(A.offerPriceState(plan).syncing)return "Aguarde a atualização do valor";
    if(!A.paymentReady(paymentConfig))return "Matrículas em breve";
    if(!profileComplete(state.profile))return "Complete seus dados";
    return null;
  }
  function renderOffers(){
    const host=$("offers");host.replaceChildren();
    $("offers-empty").hidden=state.catalog.offers.length>0;
    const ordered=[...state.catalog.offers].sort((a,b)=>{
      const featured=p=>p.code==="combo"&&Boolean(A.offerPriceState(p).promotion)?1:0;
      return featured(b)-featured(a);
    });
    ordered.forEach(plan=>{
      const card=A.node("article","offer-card"+(plan.plan_type==="all_access"?" combo-offer":""));
      const info=A.node("div","offer-info");
      info.append(A.node("p","offer-kind",plan.plan_type==="single"?"Curso individual":plan.plan_type==="all_access"?"Combo completo":"Pacote de idiomas"));
      info.append(A.node("h3","",plan.name));
      if(plan.description)info.append(A.node("p","offer-description",plan.description));
      const scope=plan.languages.map(l=>l.name+(l.status==="coming_soon"?" (em breve)":"")).join(", ");
      if(scope)info.append(A.node("p","offer-scope",scope));
      if(plan.includes_future_languages)info.append(A.node("p","offer-benefit","Inclui futuros idiomas."));
      const price=A.offerPriceState(plan);
      const aside=A.node("div","offer-price");
      if(price.promotion&&!state.catalogStale&&A.paymentReady(paymentConfig)){
        const promo=price.promotion;
        info.append(A.node("p","offer-promotion-tag",promo.discountPercent+"% OFF"));
        info.append(A.node("p","offer-promotion-terms","Até "+A.promotionDeadline(promo.endsAt)+". Depois, "+A.money(promo.regularAmountCents)+"."));
        aside.append(A.node("s","offer-regular-price",A.money(promo.regularAmountCents)));
      }else if(price.syncing){
        info.append(A.node("p","offer-promotion-terms","Oferta encerrada. Aguarde a confirmação do preço atualizado."));
      }
      aside.append(A.node("strong","",A.money(price.amountCents,plan.currency)),A.node("small","","Pagamento único"));
      const reason=offerBlockReason(plan);
      const button=makeButton(reason||"Selecionar plano","account-primary",()=>selectOffer(plan.id));
      button.dataset.planId=plan.id;
      button.dataset.unavailable=String(Boolean(reason));button.disabled=Boolean(reason)||busy;
      aside.append(button);card.append(info,aside);host.append(card);
    });
  }
  function renderEnrollments(){
    const host=$("my-enrollment-list");host.replaceChildren();
    $("enrollments-empty").hidden=state.enrollments.length>0;
    state.enrollments.forEach(row=>{
      const card=A.node("article","enrollment-row");
      const top=A.node("div","enrollment-row-top");
      const info=A.node("div");info.append(A.node("h3","",rowName(row)),A.node("strong","enrollment-row-price",safeMoney(row)));
      top.append(info,statusNode(row.status));card.append(top);
      if(row.includes_future_languages)card.append(A.node("p","account-muted","Inclui futuros idiomas"));
      if(row.status==="pending"&&A.validId(row.enrollment_id)){
        card.append(makeButton("Ver pagamento","account-outline enrollment-action",()=>showPayment(row.enrollment_id)));
      }else if(row.status==="active"){
        const link=A.node("a","account-link enrollment-action","Acessar área do aluno ↗");link.href="aluno.html";card.append(link);
      }else if(row.status==="blocked"){
        card.append(A.node("p","account-muted","Entre em contato com a escola para verificar o bloqueio."));
      }
      host.append(card);
    });
  }
  function render(){
    $("greeting").textContent="Olá"+(state.profile.full_name?.trim()?(", "+state.profile.full_name.trim().split(/\s+/)[0]):"")+"! Escolha seu próximo curso ou acompanhe suas matrículas.";
    $("profile-name").textContent=state.profile.full_name||"Minha conta";
    $("profile-email").textContent=state.user.email||"";
    $("dashboard-link").hidden=false; // A área de idiomas é acessível a todos os alunos autenticados; o conteúdo continua protegido.
    $("account-content").hidden=false;
    showProfile(!profileComplete(state.profile));
    renderLanguages();renderOffers();renderEnrollments();scheduleOfferRefresh();
  }
  // Atualiza apenas o catálogo (sem apagar um pagamento pendente ou formulário).
  // A seleção antiga é descartada se o valor mudar, jamais confirmada automaticamente.
  function invalidateQuoteIfChanged(){
    if(!selectedPlan||!state)return;
    const plan=state.catalog.offers.find(p=>p.id===selectedPlan);
    const current=plan?A.offerPriceState(plan):null;
    if(!current||current.syncing||current.amountCents!==selectedAmount){
      clearSelection();
      notice("O valor do plano mudou. Confira o preço atualizado e selecione novamente.",true);
    }
  }
  function scheduleOfferRefresh(){
    window.clearTimeout(offerTimer);
    if(!state)return;
    const deadlines=state.catalog.offers.map(p=>Date.parse(p.promotion_ends_at||"")).filter(Number.isFinite);
    if(!deadlines.length)return;
    const future=deadlines.filter(end=>end>Date.now());
    const delay=future.length?Math.min(60000,Math.max(1,Math.min(...future)-Date.now())):30000;
    offerTimer=window.setTimeout(refreshOfferCatalog,delay);
  }
  async function refreshOfferCatalog(){
    window.clearTimeout(offerTimer);
    if(!state)return;
    if(busy||offerRefreshBusy){
      offerTimer=window.setTimeout(refreshOfferCatalog,5000);return;
    }
    const originalState=state;
    offerRefreshBusy=true;
    invalidateQuoteIfChanged();renderOffers();
    try{
      const catalog=await A.catalog();
      if(state===originalState&&!busy){
        state.catalog=catalog;state.catalogStale=false;invalidateQuoteIfChanged();renderLanguages();renderOffers();
      }
    }catch(error){
      // O servidor ainda valida o preço. Não reabre uma promoção localmente vencida.
      if(state===originalState&&!busy){
        state.catalogStale=true;clearSelection();renderOffers();
        notice("Não foi possível atualizar as ofertas. Use Atualizar situação antes de contratar.",true);
      }
    }finally{
      offerRefreshBusy=false;scheduleOfferRefresh();
    }
  }
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden&&state&&state.catalog.offers.some(p=>p.promotion_ends_at))refreshOfferCatalog();
  });
  function selectOffer(planId){
    if(busy||!state)return;
    const plan=state.catalog.offers.find(p=>p.id===planId);
    if(!plan||offerBlockReason(plan))return;
    const price=A.offerPriceState(plan);
    clearPayment();selectedPlan=plan.id;selectedAmount=price.amountCents;
    $("confirm-title").textContent=plan.name;
    $("confirm-description").textContent=(plan.includes_future_languages?"Acesso aos idiomas atuais do combo e aos futuros idiomas quando lançados.":"Acesso ao plano selecionado.")+(price.promotion?" Oferta até "+A.promotionDeadline(price.promotion.endsAt)+".":"");
    $("confirm-price").textContent=A.money(selectedAmount,plan.currency);
    $("confirm-panel").hidden=false;
    $("confirm-panel").scrollIntoView({block:"nearest",behavior:"smooth"});
  }
  function showPayment(id){
    if(busy||!state)return;
    const row=state.enrollments.find(r=>r.enrollment_id===id&&r.status==="pending");
    if(!row||!A.validId(row.enrollment_id))return;
    clearSelection();clearPayment();
    let amount;
    try{
      if(row.currency!=="BRL")throw new Error("invalid_amount");
      amount=A.money(row.amount_cents,row.currency);
    }catch(error){notice(A.errorText(error),true);return;}
    selectedPayment=id;
    $("payment-title").textContent=rowName(row);
    $("payment-reference").textContent="Matrícula "+row.enrollment_id;
    $("payment-price").textContent=amount;
    $("payment-panel").hidden=false;
    const configValid=A.paymentReady(paymentConfig);
    if(!configValid){$("payment-disabled").hidden=false;return;}
    $("pix").value=paymentConfig.pixKey;
    $("pix-recipient").textContent=paymentConfig.recipient;$("pix-bank").textContent=paymentConfig.bank;
    const text=[
      "Olá, Wyoming School Global! Gostaria de enviar o comprovante da minha matrícula.",
      "Nome: "+(state.profile.full_name||""),"E-mail: "+(state.user.email||""),
      "Plano: "+rowName(row),"Matrícula: "+row.enrollment_id,"Valor: "+amount
    ].join("\n");
    $("whatsapp").href="https://wa.me/"+paymentConfig.whatsapp+"?text="+encodeURIComponent(text);
    $("payment-details").hidden=false;
  }

  async function fetchState(){
    const user=await A.user();
    if(!user){A.go("acesso.html",{modo:"login",destino:"matricula"});return null;}
    const profile=await A.profile(user);
    if(profile.role==="admin"){A.go("admin.html");return null;}
    const [enrollments,languages,catalog]=await Promise.all([A.enrollments(),A.myLanguages(),A.catalog()]);
    return {user,profile,enrollments,languages,catalog,catalogStale:false};
  }
  async function refresh({paymentId=null,message=null}={}){
    if(busy)return;
    const oldPayment=paymentId||selectedPayment;
    lock(true);notice("Consultando sua conta…");clearSelection();clearPayment();
    $("account-content").hidden=true;$("dashboard-link").hidden=true;
    try{
      state=await fetchState();
      if(!state)return;
      render();
      notice(message||(!state.catalog.offers.length||!A.paymentReady(paymentConfig)?"Sua conta está conectada. As matrículas ainda não estão abertas.":"Sua conta está atualizada."));
    }catch(error){
      state=null;$("account-content").hidden=true;notice(A.errorText(error),true);
    }finally{lock(false);}
    if(oldPayment&&state)showPayment(oldPayment);
  }
  $("refresh").addEventListener("click",()=>refresh());
  $("edit-profile").addEventListener("click",()=>{if(!busy)showProfile($("profile-panel").hidden);});
  $("cancel-profile").addEventListener("click",()=>{if(!busy)showProfile(false);});
  $("profile-form").addEventListener("submit",async event=>{
    event.preventDefault();if(busy||!state)return;
    const full_name=$("profile-full-name").value.trim(),phone=$("profile-phone").value.trim();
    if(!full_name||phone.replace(/\D/g,"").length<10){notice("Informe seu nome e um WhatsApp válido.",true);return;}
    lock(true);notice("Salvando dados…");
    let saved=false;
    try{
      const result=await A.read(A.db().from("profiles").update({full_name,phone}).eq("id",state.user.id).select("id").single());
      if(result?.id!==state.user.id)throw new Error("invalid_profile");
      saved=true;
    }catch(error){notice(A.errorText(error),true);}
    finally{lock(false);}
    if(saved)await refresh({message:"Dados atualizados com sucesso."});
  });
  $("cancel-selection").addEventListener("click",()=>{if(!busy)clearSelection();});
  $("confirm-create").addEventListener("click",async()=>{
    if(busy||!state||!selectedPlan)return;
    const plan=state.catalog.offers.find(p=>p.id===selectedPlan);
    const quote=selectedAmount,price=plan?A.offerPriceState(plan):null;
    if(!plan||!price||price.syncing||price.amountCents!==quote||offerBlockReason(plan)){
      clearSelection();
      await refresh({message:"Confira as ofertas atualizadas e confirme novamente."});return;
    }
    lock(true);notice("Criando sua matrícula…");
    let created=null,changed=false;
    try{created=await A.createEnrollment(plan.id,quote);}
    catch(error){changed=A.isPriceChanged(error);notice(A.errorText(error),true);clearSelection();}
    finally{lock(false);}
    if(created)await refresh({paymentId:created,message:"Matrícula criada. Acompanhe o status e as instruções de pagamento."});
    else if(changed)await refresh({message:"O valor mudou. Confira o novo preço e confirme novamente. Nenhuma nova matrícula foi criada."});
  });
  $("close-payment").addEventListener("click",()=>{if(!busy)clearPayment();});
  $("copy-pix").addEventListener("click",async()=>{
    if(busy||!selectedPayment||paymentConfig.enabled!==true||$("payment-details").hidden)return;
    try{await navigator.clipboard.writeText($("pix").value);notice("Chave Pix copiada. Confira o beneficiário e o valor antes de pagar.");}
    catch{$("pix").focus();$("pix").select();notice("Selecione e copie a chave manualmente.");}
  });
  $("logout").addEventListener("click",async()=>{
    if(busy)return;
    lock(true);
    try{await A.read(A.db().auth.signOut());A.go("acesso.html",{modo:"login"});}
    catch(error){notice(A.errorText(error),true);lock(false);}
  });
  refresh();
})();
