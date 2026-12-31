(() => {
  "use strict";
  const A=window.WyomingAccount;
  const $=id=>document.getElementById(id);
  const signup=$("signup-form"),login=$("login-form"),resend=$("resend-confirmation");
  const tabs=[...document.querySelectorAll(".auth-tab")];
  const initialURL=new URL(window.wyomingAccessInitialURL||window.location.href);
  delete window.wyomingAccessInitialURL;
  const requestedDestination=initialURL.searchParams.get("destino")==="matricula"?"matricula":null;
  let busy=false;
  function notice(text,error=false) {
    const message=$("auth-message");
    message.textContent=text; message.className="auth-message"+(error?" error":""); message.hidden=!text;
  }
  function mode(value) {
    const create=value==="cadastro";
    $("signup-panel").hidden=!create; $("login-panel").hidden=create;
    tabs.forEach(tab=>{const active=tab.dataset.mode===value;tab.classList.toggle("active",active);tab.setAttribute("aria-pressed",String(active));});
    notice("");
  }
  function confirmationURL() {return A.url("acesso.html",{modo:"login",...(requestedDestination?{destino:requestedDestination}:{})});}
  function lock(value) {
    busy=value;
    [...tabs,resend,signup.querySelector('button[type="submit"]'),login.querySelector('button[type="submit"]')].forEach(button=>button.disabled=value);
  }
  async function action(button,label,operation) {
    if(busy)return;
    const previous=button.textContent;
    lock(true);button.textContent=label;notice("");
    try {await operation();}
    catch(error){notice(A.errorText(error),true);}
    finally{button.textContent=previous;lock(false);}
  }
  tabs.forEach(tab=>tab.addEventListener("click",()=>{if(!busy)mode(tab.dataset.mode);}));
  $("year").textContent=String(new Date().getFullYear());
  mode(initialURL.searchParams.get("modo")==="cadastro"?"cadastro":"login");

  signup.addEventListener("submit",event=>{
    event.preventDefault(); if(busy)return;
    const fullName=$("signup-name").value.trim(),phone=$("signup-phone").value.trim(),email=$("signup-email").value.trim();
    const password=$("signup-password").value;
    if(!fullName||phone.replace(/\D/g,"").length<10){notice("Informe seu nome completo e um WhatsApp válido.",true);return;}
    if(password.length<8||password!==$("signup-confirm").value){notice("Use pelo menos oito caracteres e confirme a mesma senha.",true);return;}
    action(signup.querySelector('button[type="submit"]'),"Criando conta…",async()=>{
      const data=await A.read(A.db().auth.signUp({email,password,options:{data:{full_name:fullName,phone},emailRedirectTo:confirmationURL()}}));
      signup.reset();mode("login");$("login-email").value=email;
      if(data?.session&&data?.user){await A.redirectAuthenticated(data.user,requestedDestination);return;}
      notice("Se o cadastro estiver disponível, você receberá um link de confirmação. Confirme o e-mail antes de entrar.");
    });
  });
  login.addEventListener("submit",event=>{
    event.preventDefault(); if(busy)return;
    const email=$("login-email").value.trim(),password=$("login-password").value;
    action(login.querySelector('button[type="submit"]'),"Entrando…",async()=>{
      const data=await A.read(A.db().auth.signInWithPassword({email,password}));
      if(!data?.user)throw new Error("invalid_user");
      $("login-password").value="";
      await A.redirectAuthenticated(data.user,requestedDestination);
    });
  });
  resend.addEventListener("click",()=>{
    if(busy)return;
    const field=$("login-email"),email=field.value.trim();
    if(!email||!field.checkValidity()){notice("Informe um e-mail válido no campo acima.",true);field.focus();return;}
    action(resend,"Enviando…",async()=>{
      await A.read(A.db().auth.resend({type:"signup",email,options:{emailRedirectTo:confirmationURL()}}));
      notice("Se sua conta estiver aguardando confirmação, você receberá um novo link. Utilize o mais recente.");
    });
  });

  async function initialize() {
    const hash=new URLSearchParams(initialURL.hash.slice(1));
    if(hash.has("error")||hash.has("error_code")||initialURL.searchParams.has("error")||initialURL.searchParams.has("error_code")){
      mode("login");notice("Não foi possível validar o link. Solicite um novo e-mail de confirmação.",true);
      const clean=new URL(confirmationURL());
      window.history.replaceState({},document.title,clean.href);return;
    }
    // O SDK processa a confirmação por e-mail e, quando existe uma sessão
    // autenticada, getUser valida a conta no servidor antes do redirecionamento.
    lock(true);
    try{
      const current=await A.user();
      if(current)await A.redirectAuthenticated(current,requestedDestination);
    }catch(error){notice(A.errorText(error),true);}
    finally{lock(false);}
  }
  initialize();
})();
