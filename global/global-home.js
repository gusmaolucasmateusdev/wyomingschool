/* Wyoming School Global — página institucional
   Consulta o catálogo e os planos públicos do V2.
   Só apresenta CTA de matrícula para ofertas contratáveis e pagamento configurado.
   Nenhuma escrita, compra ou alteração de matrícula ocorre pela homepage. */
(() => {
  "use strict";

  const menuToggle = document.querySelector(".menu-toggle");
  const mainNav = document.getElementById("main-navigation");

  function setMenu(open) {
    if (!menuToggle || !mainNav) return;
    mainNav.classList.toggle("open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  }

  menuToggle?.addEventListener("click", () => setMenu(menuToggle.getAttribute("aria-expanded") !== "true"));
  mainNav?.querySelectorAll("a").forEach(link => link.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menuToggle?.getAttribute("aria-expanded") === "true") {
      setMenu(false);
      menuToggle.focus();
    }
  });

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.body.classList.add("has-reveal");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    document.querySelectorAll(".reveal").forEach(el => observer.observe(el));
  }

  const languageGrid = document.getElementById("language-grid");
  const catalogNote = document.getElementById("catalog-note");
  const LANG_FLAGS = { en: "🇺🇸", es: "🇪🇸", it: "🇮🇹", fr: "🇫🇷", de: "🇩🇪", ko: "🇰🇷", ja: "🇯🇵", zh: "🇨🇳", ru: "🇷🇺", nl: "🇳🇱" };

  function makeNode(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = String(text);
    return element;
  }

  function makeLanguageCard(language) {
    const code = String(language.code || "").toLowerCase();
    const available = language.status === "available";
    const card = makeNode("article", "language-card");
    card.dataset.languageCode = code;
    const top = makeNode("div", "language-card-top");
    const flag = makeNode("span", "language-flag", language.flag_emoji || LANG_FLAGS[code] || "🌐");
    flag.setAttribute("aria-hidden", "true");
    top.append(flag, makeNode("span", "language-code", code.toUpperCase()));

    const main = makeNode("div", "language-card-main");
    main.append(
      makeNode("h3", "", language.name),
      makeNode("p", "", language.native_name || language.name)
    );

    const bottom = makeNode("div", "language-card-bottom");
    const status = makeNode("span", "language-status " + (available ? "available" : "coming-soon"));
    const dot = makeNode("i");
    dot.setAttribute("aria-hidden", "true");
    status.append(dot, document.createTextNode(available ? "Disponível" : "Em breve"));
    bottom.append(status);
    card.append(top, main, bottom);
    return card;
  }

  async function loadLanguageCatalog() {
    if (!languageGrid || !catalogNote) return;
    const db = window.wyomingSupabase;
    if (!db) {
      catalogNote.textContent = "Catálogo inicial. Não foi possível atualizar a disponibilidade agora.";
      return;
    }

    languageGrid.setAttribute("aria-busy", "true");
    catalogNote.textContent = "Atualizando disponibilidade…";

    try {
      // Os filtros são explícitos inclusive quando o visitante já tem sessão de admin.
      // RLS continua sendo a proteção efetiva contra leitura indevida no Supabase.
      const { data, error } = await db
        .from("course_languages")
        .select("code,name,native_name,flag_emoji,status,is_visible,position")
        .eq("is_visible", true)
        .in("status", ["available", "coming_soon"])
        .order("position", { ascending: true });

      if (error) throw error;
      if (!Array.isArray(data)) throw new Error("Catálogo inválido");

      const languages = data
        .filter(item => item && item.is_visible === true && ["available", "coming_soon"].includes(item.status))
        .sort((a, b) => Number(a.position) - Number(b.position));

      if (languages.length === 0) {
        languageGrid.replaceChildren();
        catalogNote.textContent = "O catálogo estará disponível em breve.";
        return;
      }

      const fragment = document.createDocumentFragment();
      languages.forEach(language => fragment.append(makeLanguageCard(language)));
      languageGrid.replaceChildren(fragment);
      const availableCount=languages.filter(language=>language.status==="available").length;
      const comingCount=languages.filter(language=>language.status==="coming_soon").length;
      catalogNote.textContent=availableCount+" disponíveis"+(comingCount?" · "+comingCount+" em preparação. Os próximos cursos serão liberados conforme os lançamentos.":".");
    } catch (error) {
      // Mantém os nomes iniciais, sem afirmar disponibilidade,
      // quando não for possível obter um resultado atualizado.
      catalogNote.textContent = "Catálogo inicial. Não foi possível atualizar a disponibilidade agora.";
      console.warn("[Wyoming Global] Catálogo indisponível:", error?.message || error);
    } finally {
      languageGrid.removeAttribute("aria-busy");
    }
  }

  // Confirma preços antes de anunciar qualquer oferta. Nunca cria uma matrícula na homepage.
  // havendo ofertas, exibe valores reais do Supabase, nunca calcula o pedido no cliente.
  const byId=id=>document.getElementById(id);
  let cachedCatalog=null,planLoading=false,planTimer=null;
  function setPlanPrice(id,cents) {
    const node=byId(id);if(!node)return;
    if(!Number.isSafeInteger(cents)||cents<=0){
      node.textContent="Consultar valor";node.classList.add("price-unconfirmed");return;
    }
    const amount=new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100);
    const [whole,fraction]=amount.split(",");
    node.classList.remove("price-unconfirmed");
    node.replaceChildren(makeNode("span","","R$"),document.createTextNode(" "+whole),makeNode("span","",","+fraction));
  }
  function setPlanLink(id,label,open) {
    const a=byId(id);if(!a)return;
    a.href=open?"acesso.html?modo=cadastro&destino=matricula":"#idiomas";
    const arrow=makeNode("span","","↗");arrow.setAttribute("aria-hidden","true");
    a.replaceChildren(document.createTextNode(label+" "),arrow);
  }
  function setVisibleText(id,text,visible) {
    const node=byId(id);if(node){node.textContent=text||"";node.hidden=!visible;}
  }
  function hidePromotion() {
    const banner=byId("global-offer-banner");if(banner)banner.hidden=true;
    ["combo-discount","combo-regular-price","combo-promotion-terms"].forEach(id=>setVisibleText(id,"",false));
  }
  function renderPlanCatalog(catalog) {
    const A=window.WyomingAccount,notice=byId("plans-notice"),faq=byId("faq-availability");
    if(!notice||!faq||!A)return;
    const {languages,offers}=catalog;
    const single=offers.filter(p=>p.plan_type==="single");
    const combo=offers.find(p=>p.code==="combo" && p.plan_type==="all_access" && p.includes_future_languages===true);
    const ready=A.paymentReady();
    hidePromotion();
    setPlanPrice("individual-plan-price",single.length?Math.min(...single.map(p=>A.offerPriceState(p).amountCents)):null);
    const perLanguage=byId("individual-payment-label");
    if(perLanguage)perLanguage.textContent=new Set(single.map(p=>A.offerPriceState(p).amountCents)).size>1?"A partir de · pagamento único por idioma":"Pagamento único por idioma";
    const price=combo?A.offerPriceState(combo):null;
    setPlanPrice("combo-plan-price",price?.amountCents);
    const scope=byId("combo-scope");
    if(combo){
      const live=combo.languages.filter(l=>l.status==="available").length;
      const upcoming=combo.languages.filter(l=>l.status==="coming_soon").length;
      if(scope)scope.textContent=live+" "+(live===1?"idioma disponível":"idiomas disponíveis")+" agora"+(upcoming?" e "+upcoming+" em preparação":"")+". Os próximos cursos serão incluídos quando lançados, sem novo pagamento.";
      if(ready&&price.promotion){
        const {endsAt,regularAmountCents,discountPercent}=price.promotion;
        const deadline=A.promotionDeadline(endsAt);
        setVisibleText("combo-discount",discountPercent+"% OFF",discountPercent>0);
        setVisibleText("combo-regular-price","De "+A.money(regularAmountCents),true);
        setVisibleText("combo-promotion-terms","Até "+deadline+". Depois, "+A.money(regularAmountCents)+".",true);
        const banner=byId("global-offer-banner");
        if(banner){
          byId("global-offer-kicker").textContent="OFERTA POR TEMPO LIMITADO"+(discountPercent>0?" · "+discountPercent+"% OFF":"");
          byId("global-offer-title").textContent=combo.languages.length+" idiomas por "+A.money(price.amountCents);
          byId("global-offer-detail").textContent=live+" disponíveis agora"+(upcoming?" + "+upcoming+" incluídos quando lançados":"")+". Pagamento único.";
          byId("global-offer-deadline").textContent="Até "+deadline;
          banner.hidden=false;
        }
      }else if(price.syncing){
        setVisibleText("combo-promotion-terms","Oferta encerrada. Aguarde a confirmação do valor atualizado para contratar.",true);
      }
    }else if(scope){
      scope.textContent="Acesso aos idiomas atuais e aos futuros cursos conforme os lançamentos.";
    }
    setPlanLink("individual-plan-link",ready&&single.length?
      (single.length===1?"Matricular-se em "+single[0].languages[0].name:"Escolher meu idioma"):"Ver idiomas",ready&&single.length>0);
    const comboOpen=Boolean(ready&&combo&&!price.syncing);
    setPlanLink("combo-plan-link",comboOpen?"Contratar combo":price?.syncing?"Aguarde a atualização do valor":"Conhecer o catálogo",comboOpen);
    const available=languages.filter(l=>l.status==="available").map(l=>l.name);
    const names=available.join(", ");
    if(ready&&(single.length||comboOpen)){
      notice.textContent="Matrículas abertas. Cursos disponíveis: "+names+". Os futuros idiomas serão liberados à medida que forem lançados.";
      faq.textContent="Disponíveis agora: "+names+". Consulte os planos abertos e a disponibilidade dos demais idiomas no catálogo.";
    }else if(available.length){
      notice.textContent="Consulte a disponibilidade das matrículas. Cursos disponíveis para alunos autorizados: "+names+".";
      faq.textContent="Os cursos marcados como disponíveis podem ser acessados por alunos autorizados.";
    }else{
      notice.textContent="Matrículas em breve. Consulte a disponibilidade dos cursos.";
      faq.textContent="Acompanhe a seção de idiomas para consultar a disponibilidade de cada curso.";
    }
  }
  function schedulePlanRefresh(){
    window.clearTimeout(planTimer);
    // Revalida periodicamente, e exatamente na virada para remover o destaque local.
    const ends=(cachedCatalog?.offers||[]).map(p=>Date.parse(p.promotion_ends_at||"")).filter(Number.isFinite);
    if(cachedCatalog&&!ends.length)return;
    const upcoming=ends.filter(end=>end>Date.now());
    const delay=upcoming.length?Math.min(60000,Math.max(1,Math.min(...upcoming)-Date.now())):30000;
    planTimer=window.setTimeout(()=>{
      if(cachedCatalog)renderPlanCatalog(cachedCatalog);
      loadPlanCatalog();
    },delay);
  }
  async function loadPlanCatalog(){
    const notice=byId("plans-notice"),faq=byId("faq-availability"),A=window.WyomingAccount;
    if(!notice||!faq||!A||planLoading)return;
    planLoading=true;
    try{
      cachedCatalog=await A.catalog();
      renderPlanCatalog(cachedCatalog);
    }catch(error){
      cachedCatalog=null;hidePromotion();
      setPlanPrice("individual-plan-price",null);setPlanPrice("combo-plan-price",null);
      setPlanLink("individual-plan-link","Ver idiomas",false);
      setPlanLink("combo-plan-link","Conhecer o catálogo",false);
      notice.textContent="Não foi possível confirmar as matrículas agora. Consulte a disponibilidade mais tarde.";
      faq.textContent="Consulte a seção de idiomas e aguarde a confirmação da disponibilidade dos planos.";
      console.warn("[Wyoming Global] Planos indisponíveis:",error?.message||error);
    }finally{
      planLoading=false;schedulePlanRefresh();
    }
  }
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden){
      if(cachedCatalog)renderPlanCatalog(cachedCatalog);
      loadPlanCatalog();
    }
  });

  loadLanguageCatalog();
  loadPlanCatalog();
})();
