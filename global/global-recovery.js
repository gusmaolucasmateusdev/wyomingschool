(() => {
  "use strict";
  const A=window.WyomingAccount,$=id=>document.getElementById(id);
  const request=$("request-form"),passwordForm=$("password-form");
  let recoveryAuthorized=false,recoveryUserId=null,busy=false;
  const initial=new URL(window.wyomingRecoveryInitialURL||window.location.href);
  const hash=new URLSearchParams(initial.hash.slice(1));
  // Não usa parâmetros da URL como autorização para alteração de senha.
  // A autorização da tela depende do evento PASSWORD_RECOVERY do SDK.
  delete window.wyomingRecoveryInitialURL;
  function notice(text,error=false){const n=$("message");n.textContent=text;n.className="auth-message"+(error?" error":"");n.hidden=!text;}
  function switchRecovery(value,userId=null){recoveryAuthorized=value;recoveryUserId=value?userId:null;$("request-section").hidden=value;$("password-section").hidden=!value;}
  try {
    A.db().auth.onAuthStateChange((event,session)=>{
      if(event==="PASSWORD_RECOVERY"&&A.validId(session?.user?.id)){switchRecovery(true,session.user.id);notice("");}
      else if(event==="SIGNED_OUT"||(recoveryAuthorized&&session?.user?.id&&session.user.id!==recoveryUserId))switchRecovery(false);
    });
  } catch(error){notice(A.errorText(error),true);}
  if(hash.has("error")||hash.has("error_code")||initial.searchParams.has("error")||initial.searchParams.has("error_code")){
    notice("Link inválido ou expirado. Solicite um novo link de recuperação.",true);
    window.history.replaceState({},document.title,A.url("recuperar.html"));
  }
  async function action(form,label,work){
    if(busy)return;
    busy=true;const button=form.querySelector('button[type="submit"]'),previous=button.textContent;
    button.disabled=true;button.textContent=label;notice("");
    try{await work();}catch(error){notice(A.errorText(error),true);}
    finally{busy=false;button.disabled=false;button.textContent=previous;}
  }
  request.addEventListener("submit",event=>{
    event.preventDefault();
    action(request,"Enviando…",async()=>{
      await A.read(A.db().auth.resetPasswordForEmail($("email").value.trim(),{redirectTo:A.url("recuperar.html")}));
      notice("Se o e-mail estiver cadastrado, você receberá um link de recuperação. Confira sua caixa de entrada.");
    });
  });
  passwordForm.addEventListener("submit",event=>{
    event.preventDefault();if(busy)return;
    if(!recoveryAuthorized){notice("Solicite um novo link de recuperação.",true);return;}
    const password=$("new-password").value;
    if(password.length<8||password!==$("confirm-password").value){notice("Use pelo menos oito caracteres e confirme a mesma senha.",true);return;}
    action(passwordForm,"Salvando…",async()=>{
      const current=await A.user();
      if(!current||!recoveryAuthorized||current.id!==recoveryUserId)throw new Error("invalid_recovery_session");
      await A.read(A.db().auth.updateUser({password}));
      passwordForm.reset();switchRecovery(false);
      try{await A.read(A.db().auth.signOut());notice("Senha alterada com sucesso. Volte ao login para entrar.");}
      catch{notice("Senha alterada, mas não foi possível encerrar a sessão. Volte à sua conta e saia antes de entrar novamente.");}
    });
  });
})();
