(() => {
  'use strict';

  /* ==========================================
     WYOMING SCHOOL — OFFICIAL CERTIFICATE
  ========================================== */

  const green = [24, 61, 50];
  const sage = [165, 181, 154];
  const cream = [243, 240, 230];
  const orange = [184, 92, 23];

  const verificationURL =
    'https://wyomingschool.com.br/validar.html';

  /* ==========================================
     LOGO OFICIAL
  ========================================== */

  const logo = new Image();

  logo.src = new URL(
    'assets/logo-wyoming.png',
    window.location.href
  ).href;

  /* ==========================================
     GERAR CERTIFICADO
  ========================================== */

  function download(r, demo = false) {

    const PDF = window.jspdf?.jsPDF;

    if (!PDF) {
      throw new Error('Biblioteca PDF indisponível.');
    }

    if (!demo && (!r.verification_code || r.is_revoked)) {
      throw new Error('Certificado indisponível.');
    }

    if (!logo.complete || !logo.naturalWidth) {
      throw new Error(
        'Não foi possível carregar a logo oficial. Tente novamente.'
      );
    }

    const doc = new PDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    const name = demo
      ? 'Student Name'
      : String(r.student_name || '');

    const title = demo
      ? 'English A1 - Beginner'
      : String(r.certificate_title || '')
          .replace(/[—–]/g, '-');

    const minutes = demo
      ? 450
      : Number(r.issued_workload_minutes);

    const lessons = demo
      ? 30
      : Number(
          r.issued_completed_lessons ??
          r.required_lessons
        );

    if (
      !name.trim() ||
      !Number.isFinite(minutes) ||
      minutes <= 0 ||
      !Number.isInteger(lessons) ||
      lessons <= 0
    ) {
      throw new Error('Dados incompletos.');
    }

    /* ==========================================
       FUNÇÃO DE TEXTO CENTRALIZADO
    ========================================== */

    const center = (
      text,
      y,
      size,
      font = 'helvetica',
      style = 'normal',
      max = 250
    ) => {

      doc.setFont(font, style);
      doc.setFontSize(size);
      doc.setTextColor(...green);

      while (
        doc.getTextWidth(text) > max &&
        size > 10
      ) {
        doc.setFontSize(--size);
      }

      const lines = doc.splitTextToSize(text, max);

      doc.text(lines, 148.5, y, {
        align: 'center'
      });

    };

    /* ==========================================
       FUNDO E MOLDURAS
    ========================================== */

    doc.setFillColor(...cream);
    doc.rect(0, 0, 297, 210, 'F');

    doc.setDrawColor(...green);
    doc.setLineWidth(.8);
    doc.rect(6, 6, 285, 198);

    doc.setDrawColor(...sage);
    doc.setLineWidth(.3);
    doc.rect(9, 9, 279, 192);

    /* Detalhes nos quatro cantos */

    doc.setDrawColor(...orange);
    doc.setLineWidth(.7);

    doc.line(12, 12, 27, 12);
    doc.line(12, 12, 12, 27);

    doc.line(285, 12, 270, 12);
    doc.line(285, 12, 285, 27);

    doc.line(12, 198, 27, 198);
    doc.line(12, 198, 12, 183);

    doc.line(285, 198, 270, 198);
    doc.line(285, 198, 285, 183);

    /* ==========================================
       LOGO OFICIAL CENTRALIZADA
    ========================================== */

    const maxLogoWidth = 75;
    const maxLogoHeight = 43;

    const ratio =
      logo.naturalWidth / logo.naturalHeight;

    const logoWidth = Math.min(
      maxLogoWidth,
      maxLogoHeight * ratio
    );

    const logoHeight = logoWidth / ratio;

    const logoX = (297 - logoWidth) / 2;
    const logoY = 12 + (43 - logoHeight) / 2;

    doc.addImage(
      logo,
      'PNG',
      logoX,
      logoY,
      logoWidth,
      logoHeight
    );

    /* ==========================================
       TÍTULO DO CERTIFICADO
    ========================================== */

    center(
      'CERTIFICATE OF COMPLETION',
      68,
      19,
      'helvetica',
      'bold'
    );

    doc.setDrawColor(...orange);
    doc.setLineWidth(.6);
    doc.line(132, 73, 165, 73);

    center(
      'This certificate is proudly presented to',
      83,
      12
    );

    /* ==========================================
       NOME DO ALUNO
    ========================================== */

    center(
      name,
      103,
      36,
      'times',
      'italic',
      240
    );

    doc.setDrawColor(...sage);
    doc.setLineWidth(.4);
    doc.line(30, 114, 267, 114);

    /* ==========================================
       INFORMAÇÕES ACADÊMICAS
    ========================================== */

    center(
      'For successfully completing the Wyoming School English course',
      125,
      12
    );

    center(
      title,
      139,
      23,
      'helvetica',
      'bold'
    );

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;

    const workload = remainingMinutes
      ? `${hours} hours ${remainingMinutes} minutes`
      : `${hours} hours`;

    center(
      `${lessons} lessons | ${workload} (curricular workload)`,
      149,
      11
    );

    /* ==========================================
       SELO DE CONCLUSÃO
    ========================================== */

    doc.setDrawColor(...orange);
    doc.setLineWidth(.6);
    doc.circle(148.5, 173, 13.5, 'S');

    doc.setFillColor(...green);
    doc.circle(148.5, 173, 12, 'F');

    doc.setDrawColor(...cream);
    doc.setLineWidth(1);

    doc.line(142, 173, 147, 178);
    doc.line(147, 178, 155, 168);

    /* ==========================================
       IDENTIFICAÇÃO INSTITUCIONAL
    ========================================== */

    doc.setDrawColor(...green);
    doc.setLineWidth(.3);

    doc.line(23, 177, 105, 177);
    doc.line(192, 177, 274, 177);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...green);

    doc.text(
      'WYOMING SCHOOL',
      64,
      173,
      { align: 'center' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);

    doc.text(
      'ENGLISH FOR REAL LIFE',
      64,
      183,
      { align: 'center' }
    );

    /* ==========================================
       DATA DE EMISSÃO
    ========================================== */

    const issueDate = demo
      ? 'DEMONSTRATION'
      : new Date(r.issued_at).toLocaleDateString(
          'en-GB',
          { timeZone: 'America/Belem' }
        );

    doc.setFontSize(10);

    doc.text(
      issueDate,
      233,
      173,
      { align: 'center' }
    );

    doc.setFontSize(8);

    doc.text(
      'DATE OF ISSUE',
      233,
      183,
      { align: 'center' }
    );

    /* ==========================================
       CÓDIGO DE AUTENTICIDADE
    ========================================== */

    center(
      demo
        ? 'DEMONSTRATION ONLY - NOT VALID'
        : 'Certificate ID: ' + r.verification_code,
      194,
      9,
      'helvetica',
      'bold'
    );

    /* ==========================================
       IDENTIFICAÇÃO DE DEMONSTRAÇÃO
    ========================================== */

    if (demo) {

      doc.setTextColor(150, 45, 45);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);

      doc.text(
        'SAMPLE / NOT VALID',
        148.5,
        59,
        { align: 'center' }
      );

    }

    /* ==========================================
       ENDEREÇO OFICIAL DE VALIDAÇÃO
    ========================================== */

    const url = new URL(verificationURL);

    if (!demo && url.protocol !== 'https:') {
      throw new Error(
        'Configure o endereço definitivo de validação.'
      );
    }

    if (!demo) {
      url.searchParams.set(
        'code',
        r.verification_code
      );
    }

    /* ==========================================
       QR CODE DE AUTENTICIDADE
    ========================================== */

    if (typeof window.qrcode !== 'function') {
      throw new Error(
        'Biblioteca QR indisponível.'
      );
    }

    const qr = window.qrcode(0, 'M');

    qr.addData(url.href);
    qr.make();

    const count = qr.getModuleCount();
    const unit = 22 / (count + 8);

    const x = 259;
    const y = 15;

    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, 22, 22, 'F');

    doc.setFillColor(0, 0, 0);

    for (let row = 0; row < count; row++) {

      for (let col = 0; col < count; col++) {

        if (qr.isDark(row, col)) {

          doc.rect(
            x + (col + 4) * unit,
            y + (row + 4) * unit,
            unit,
            unit,
            'F'
          );

        }

      }

    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...green);

    doc.text(
      demo ? 'DEMO QR' : 'VERIFY CERTIFICATE',
      270,
      40,
      { align: 'center' }
    );

    /* ==========================================
       DOWNLOAD DO CERTIFICADO
    ========================================== */

    doc.save(
      demo
        ? 'wyoming-certificate-demo.pdf'
        : `wyoming-certificate-${r.code}.pdf`
    );

  }

  window.WyomingCertificatePDF = {
    download
  };

})();
