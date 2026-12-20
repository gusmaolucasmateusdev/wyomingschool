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
  const LANG_FLAGS = { en: "🇺🇸", es: "🇪🇸", it: "🇮🇹", fr: "🇫🇷", de: "🇩🇪" };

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
      catalogNote.textContent = languages.some(language => language.status === "coming_soon")
        ? "Novos cursos serão liberados assim que o conteúdo de cada idioma estiver pronto."
        : "";
    } catch (error) {
      // Mantém o catálogo inicial, com todas as disponibilidades em "Em breve",
      // quando não for possível obter um resultado atualizado.
      catalogNote.textContent = "Catálogo inicial. Não foi possível atualizar a disponibilidade agora.";
      console.warn("[Wyoming Global] Catálogo indisponível:", error?.message || error);
    } finally {
      languageGrid.removeAttribute("aria-busy");
    }
  }

  // Mantém os preços anunciados como previstos quando as vendas estão fechadas;
  // havendo ofertas, exibe valores reais do Supabase, nunca calcula o pedido no cliente.
  function setPlanPrice(id, cents) {
    const node=document.getElementById(id);
    if(!node || !Number.isSafeInteger(cents) || cents<=0)return;
    const amount=new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100);
    const [whole,fraction]=amount.split(",");
    node.replaceChildren(makeNode("span","","R$"),document.createTextNode(" "+whole),makeNode("span","",","+fraction));
  }
  function setPlanLink(id,label,open) {
    const a=document.getElementById(id);if(!a)return;
    a.href=open?"acesso.html?modo=cadastro&destino=matricula":"#idiomas";
    const arrow=makeNode("span","","↗");arrow.setAttribute("aria-hidden","true");
    a.replaceChildren(document.createTextNode(label+" "),arrow);
  }
  async function loadPlanCatalog() {
    const notice=document.getElementById("plans-notice");
    const faq=document.getElementById("faq-availability");
    const A=window.WyomingAccount;
    if(!notice||!faq||!A)return;
    try {
      const {languages,offers}=await A.catalog();
      const single=offers.filter(p=>p.plan_type==="single");
      const combo=offers.find(p=>p.code==="combo" && p.plan_type==="all_access" && p.includes_future_languages===true);
      const ready=A.paymentReady();
      if(single.length) {
        setPlanPrice("individual-plan-price",Math.min(...single.map(p=>p.amount_cents)));
        const perLanguage=document.getElementById("individual-payment-label");
        if(perLanguage)perLanguage.textContent=new Set(single.map(p=>p.amount_cents)).size>1?"A partir de · pagamento único por idioma":"Pagamento único por idioma";
      }
      if(combo)setPlanPrice("combo-plan-price",combo.amount_cents);
      setPlanLink("individual-plan-link",ready&&single.length?
        (single.length===1?"Matricular-se em "+single[0].languages[0].name:"Escolher meu idioma"):"Ver idiomas",ready&&single.length>0);
      setPlanLink("combo-plan-link",ready&&combo?"Contratar combo":"Conhecer o catálogo",Boolean(ready&&combo));
      const available=languages.filter(l=>l.status==="available").map(l=>l.name);
      const names=available.join(", ");
      if(ready&&(single.length||combo)) {
        notice.textContent="Matrículas abertas. Cursos disponíveis: "+names+". Os futuros idiomas serão liberados à medida que forem lançados.";
        faq.textContent="Disponíveis agora: "+names+". Consulte os planos abertos e a disponibilidade dos demais idiomas no catálogo.";
      } else if(available.length) {
        notice.textContent="As matrículas ainda estão fechadas. Cursos disponíveis apenas para alunos já autorizados: "+names+".";
        faq.textContent="Os cursos marcados como disponíveis podem ser acessados por alunos autorizados. As matrículas ainda estão fechadas.";
      } else {
        notice.textContent="Matrículas em breve. Os valores são os previstos para a plataforma Global; a contratação será habilitada após a liberação dos cursos.";
        faq.textContent="Acompanhe a seção de idiomas para consultar a disponibilidade de cada curso. As matrículas serão habilitadas após a preparação e os testes.";
      }
    } catch (error) {
      // Falha fechada: mantém links de catálogo, sem CTA para nova matrícula.
      setPlanLink("individual-plan-link","Ver idiomas",false);
      setPlanLink("combo-plan-link","Conhecer o catálogo",false);
      notice.textContent="Não foi possível confirmar as matrículas agora. Consulte a disponibilidade mais tarde.";
      faq.textContent="Consulte a seção de idiomas e aguarde a confirmação da disponibilidade dos planos.";
      console.warn("[Wyoming Global] Planos indisponíveis:",error?.message||error);
    }
  }

  loadLanguageCatalog();
  loadPlanCatalog();
})();
