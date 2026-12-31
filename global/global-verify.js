/* Página pública do projeto V2: consulta exclusivamente a RPC verify_certificate. */
(() => {
"use strict";
const form=document.getElementById("verify"),input=document.getElementById("code"),result=document.getElementById("result"),button=form.querySelector("button");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let busy=false;
function show(title,message,details=[]){
 result.hidden=false;const h=document.createElement("h2"),p=document.createElement("p");h.textContent=title;p.textContent=message;result.replaceChildren(h,p);
 if(details.length){const dl=document.createElement("dl");for(const [label,value] of details){if(value==null||value==="")continue;const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=label;dd.textContent=String(value);dl.append(dt,dd);}result.append(dl);}
}
async function verify(){
 if(busy)return;
 const code=input.value.trim();if(!uuid.test(code)){show("Código inválido","Informe o UUID completo que aparece no documento.");return;}
 busy=true;button.disabled=true;input.readOnly=true;show("Consultando…","Aguarde a resposta do registro da Wyoming School Global.");
 try{
   const response=await window.wyomingSupabase.rpc("verify_certificate",{p_code:code});
   if(response.error)throw response.error;
   const data=response.data;
   if(!data||typeof data!=="object")throw Error("invalid_response");
   if(data.status==="valid"&&data.is_valid===true&&data.found!==false){
     const mins=Number(data.workload_minutes),work=data.workload_minutes!=null&&Number.isSafeInteger(mins)&&mins>0?Math.floor(mins/60)+"h "+mins%60+"min":null;
     if(data.verification_code&&String(data.verification_code).toLowerCase()!==code.toLowerCase())throw Error("code_mismatch");
     const issued=data.issued_at&&Number.isFinite(Date.parse(data.issued_at))?new Date(data.issued_at).toLocaleDateString("pt-BR",{timeZone:"America/Belem"}):null;
     show("Certificado autêntico","Registro oficial válido encontrado. Compare os dados com o documento recebido.",[
       ["Estudante",data.student_name],["Idioma",data.language_name],["Certificação",data.certificate_title],["Aulas concluídas",data.completed_lessons],["Carga horária curricular",work],["Emissão",issued],["Código",code]
     ]);
   }else if(data.status==="revoked"&&data.is_valid!==true)show("Certificado revogado","Este certificado não possui mais validade.");
   else if(["not_found","missing"].includes(data.status)&&data.is_valid!==true)show("Certificado não encontrado","Confira o código que aparece no documento.");
   else if(data.status==="invalid_code"&&data.is_valid!==true)show("Código inválido","Confira o código informado.");
   else throw Error("invalid_response");
 }catch{show("Consulta indisponível","Não foi possível confirmar o registro. Tente novamente mais tarde.");}
 finally{busy=false;button.disabled=false;input.readOnly=false;}
}
form.addEventListener("submit",e=>{e.preventDefault();verify();});
const code=new URLSearchParams(location.search).get("code");if(code!==null){input.value=code;verify();}
})();
