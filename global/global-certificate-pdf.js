/* Wyoming School Global — certificado de conclusão, etapa 20.
 * Gera PDF a partir do registro emitido; nunca calcula requisitos ou emite certificados.
 * O QR dos documentos reais aponta para a rota oficial planejada da V2. */
(() => {
"use strict";
const A=window.WyomingAccount;
const VERIFY="https://wyomingschool.com.br/global/validar.html";
const green=[24,61,50],sage=[165,181,154],cream=[243,240,230],orange=[184,92,23];
let logo=null;
function image(){
 if(logo?.complete&&logo.naturalWidth)return Promise.resolve(logo);
 return new Promise((resolve,reject)=>{
   const i=new Image();i.onload=()=>{logo=i;resolve(i);};i.onerror=()=>reject(Error("Não foi possível carregar a logo oficial."));
   i.src=new URL("assets/logo-wyoming.png",window.location.href).href;
 });
}
function positive(v){return Number.isSafeInteger(Number(v))&&Number(v)>0;}
function validRecord(r){
 return A.validId(r?.id)&&A.validId(r.verification_code)&&r.is_revoked===false&&
  typeof r.student_name==="string"&&r.student_name.trim()&&typeof r.language_name==="string"&&r.language_name.trim()&&
  typeof r.certificate_title==="string"&&r.certificate_title.trim()&&positive(r.completed_lessons)&&positive(r.workload_minutes)&&
  typeof r.issued_at==="string"&&Number.isFinite(Date.parse(r.issued_at));
}
function clean(s){return String(s).normalize("NFC").replace(/[—–]/g,"-").replace(/[\r\n\t]+/g," ").trim();}
async function download(record={},demo=false,active=()=>true){
 const PDF=window.jspdf?.jsPDF;
 if(!PDF)throw Error("Biblioteca de PDF indisponível. Confira a conexão.");
 if(!demo&&!validRecord(record))throw Error("Certificado indisponível ou com dados incompletos.");
 if(!demo&&typeof window.qrcode!=="function")throw Error("Biblioteca de QR Code indisponível.");
 const img=await image();if(!active())return false;
 const r=demo?{student_name:"Nome do estudante",language_name:"Espanhol",certificate_title:"Espanhol - modelo de conclusão",completed_lessons:30,workload_minutes:450}:record;
 const doc=new PDF({orientation:"landscape",unit:"mm",format:"a4"});
 const cx=148.5;
 // Mantém os textos dentro de alturas reservadas. Nomes excepcionalmente longos
 // são rejeitados, em vez de cortados ou alterados no documento.
 function centered(text,y,size,maxWidth=244,minSize=10,font="helvetica",style="normal",maxLines=1){
   const value=clean(text);doc.setFont(font,style);doc.setTextColor(...green);
   let lines;
   while(size>=minSize){doc.setFontSize(size);lines=doc.splitTextToSize(value,maxWidth);
     if(lines.length<=maxLines&&lines.every(l=>doc.getTextWidth(l)<=maxWidth+.1))break;size--;}
   if(size<minSize||!lines?.length)throw Error("Texto muito longo para o modelo de certificado. Contate a escola.");
   doc.text(lines,cx,y,{align:"center",lineHeightFactor:1.15});
 }
 doc.setFillColor(...cream);doc.rect(0,0,297,210,"F");
 doc.setDrawColor(...green);doc.setLineWidth(.8);doc.rect(6,6,285,198);
 doc.setDrawColor(...sage);doc.setLineWidth(.3);doc.rect(9,9,279,192);
 doc.setDrawColor(...orange);doc.setLineWidth(.7);
 for(const [x,y,h,v] of [[12,12,15,15],[285,12,-15,15],[12,198,15,-15],[285,198,-15,-15]]){doc.line(x,y,x+h,y);doc.line(x,y,x,y+v);}
 const ratio=img.naturalWidth/img.naturalHeight,w=Math.min(75,39*ratio),h=w/ratio;
 doc.addImage(img,"PNG",(297-w)/2,12+(39-h)/2,w,h);
 centered("CERTIFICADO DE CONCLUSÃO",66,20,245,15,"helvetica","bold");
 doc.setDrawColor(...orange);doc.setLineWidth(.6);doc.line(132,72,165,72);
 centered("Conferido a",82,13);
 centered(r.student_name,98,32,238,12,"times","italic",2);
 doc.setDrawColor(...sage);doc.setLineWidth(.4);doc.line(30,113,267,113);
 centered("Pela conclusão da formação de "+r.language_name+" na Wyoming School Global",122,12,245,9,"helvetica","normal",2);
 centered(r.certificate_title,136,22,241,11,"helvetica","bold",2);
 const minutes=Number(r.workload_minutes),hours=Math.floor(minutes/60),remaining=minutes%60;
 centered(Number(r.completed_lessons)+" aulas | Carga horária curricular: "+hours+"h"+(remaining?" "+remaining+"min":""),153,11,245,10);
 doc.setDrawColor(...orange);doc.setLineWidth(.6);doc.circle(cx,174,12.6,"S");doc.setFillColor(...green);doc.circle(cx,174,11,"F");
 doc.setDrawColor(...cream);doc.setLineWidth(1);doc.line(142.5,174,147,179);doc.line(147,179,155,169);
 doc.setDrawColor(...green);doc.setLineWidth(.3);doc.line(23,177,105,177);doc.line(192,177,274,177);
 doc.setFont("helvetica","bold");doc.setFontSize(10);doc.setTextColor(...green);doc.text("WYOMING SCHOOL GLOBAL",64,173,{align:"center"});
 doc.setFont("helvetica","normal");doc.setFontSize(8);doc.text("LANGUAGES FOR REAL LIFE",64,183,{align:"center"});
 const date=demo?"DEMONSTRAÇÃO":new Date(r.issued_at).toLocaleDateString("pt-BR",{timeZone:"America/Belem"});
 doc.setFontSize(10);doc.text(date,233,173,{align:"center"});
 doc.setFontSize(8);doc.text("DATA DE EMISSÃO",233,183,{align:"center"});
 centered(demo?"MODELO ILUSTRATIVO - SEM VALIDADE":"Código de verificação: "+r.verification_code,194,9,252,8,"helvetica","bold");
 if(demo){
   doc.setTextColor(151,49,49);doc.setFont("helvetica","bold");doc.setFontSize(10);
   doc.text("MODELO SEM VALIDADE",cx,56,{align:"center"});
 }else{
   const url=new URL(VERIFY);url.searchParams.set("code",r.verification_code);
   const qr=window.qrcode(0,"M");qr.addData(url.href);qr.make();const count=qr.getModuleCount();
   const x=259,y=15,size=22,unit=size/(count+8);
   doc.setFillColor(255,255,255);doc.rect(x,y,size,size,"F");
   doc.setFillColor(0,0,0);
   for(let row=0;row<count;row++)for(let col=0;col<count;col++)if(qr.isDark(row,col))doc.rect(x+(col+4)*unit,y+(row+4)*unit,unit,unit,"F");
   doc.setFont("helvetica","normal");doc.setFontSize(7);doc.setTextColor(...green);doc.text("VALIDAR CERTIFICADO",270,40,{align:"center"});
 }
 if(!active())return false;
 doc.save(demo?"wyoming-global-certificado-modelo.pdf":"wyoming-global-certificado-"+r.verification_code+".pdf");return true;
}
window.WyomingGlobalCertificatePDF=Object.freeze({download,validRecord,verificationUrl:VERIFY});
})();
