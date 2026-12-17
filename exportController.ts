import { Request, Response } from "express";
import db from "./db.ts";
import { Document, Paragraph, TextRun, Packer, HeadingLevel, Table, TableRow, TableCell, WidthType } from "docx";
import ExcelJS from "exceljs";

export const exportToWord = async (req: Request, res: Response) => {
  try {
    const { pais, medio, cargo, sexo, linea_editorial } = req.query;

    // Obtenemos todas las citas con sus metadatos aplicando filtros
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    let sql = `
      SELECT q.tema, q.cita, i.name as entrevistado_alias, i.medio, i.cargo
      FROM quotes q
      JOIN interviews i ON q.interview_id = i.id
      WHERE i.project_id = ?
    `;
    const params: any[] = [projectId];

    if (pais) {
      sql += ` AND i.pais = ?`;
      params.push(pais);
    }
    if (medio) {
      if (medio === 'Repubblica') {
        sql += ` AND (i.medio LIKE '%Repubblica%' OR i.medio = 'la Repubblica' OR i.medio = 'La Repubblica')`;
      } else if (medio === 'Corriere della Sera') {
        sql += ` AND (i.medio LIKE '%Corriere%' OR i.medio LIKE '%Sera%')`;
      } else if (medio === 'El País' || medio === 'El Pais') {
        sql += ` AND (i.medio LIKE '%País%' OR i.medio LIKE '%Pais%')`;
      } else if (medio === 'El Mundo') {
        sql += ` AND i.medio LIKE '%Mundo%'`;
      } else {
        sql += ` AND i.medio = ?`;
        params.push(medio);
      }
    }
    if (cargo) {
      if (cargo === 'Dirección') {
        sql += ` AND (i.cargo LIKE '%Dirección%' OR i.cargo LIKE '%Direccion%' OR i.cargo LIKE '%Director%' OR i.cargo LIKE '%Directora%')`;
      } else if (cargo === 'Jefe de sección' || cargo === 'Jefe de Sección' || cargo === 'Redactor/a jefe' || cargo === 'Redactor/a Jefe') {
        sql += ` AND (i.cargo LIKE '%Jefe%' OR i.cargo LIKE '%Sección%' OR i.cargo LIKE '%Seccion%' OR i.cargo LIKE '%Redactor%')`;
      } else if (cargo === 'Redacción' || cargo === 'Redactor' || cargo === 'Redactora') {
        sql += ` AND (i.cargo LIKE '%Redac%')`;
      } else if (cargo === 'Experto' || cargo === 'Experta') {
        sql += ` AND (i.cargo LIKE '%Expert%')`;
      } else {
        sql += ` AND i.cargo = ?`;
        params.push(cargo);
      }
    }
    if (sexo) {
      sql += ` AND i.sexo = ?`;
      params.push(sexo);
    }
    if (linea_editorial) {
      sql += ` AND i.linea_editorial = ?`;
      params.push(linea_editorial);
    }

    sql += ` ORDER BY q.tema ASC, i.name ASC`;

    const quotes = db.prepare(sql).all(...params) as any[];

    // Agrupamos por tema
    const groupedByTheme = quotes.reduce((acc: any, row: any) => {
      if (!acc[row.tema]) {
        acc[row.tema] = [];
      }
      acc[row.tema].push(row);
      return acc;
    }, {});

    // Obtenemos información del proyecto para la portada
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
    const projectName = project ? project.name : "Proyecto de Investigación Principal";

    // Obtenemos todas las entrevistas analizadas para incluirlas redactadas en el documento
    const interviews = db.prepare(`
      SELECT name, source, country, date, cargo, medio, linea_editorial, idioma_original, pais, sexo, analysis 
      FROM interviews 
      WHERE project_id = ? AND status = 'analyzed'
    `).all(projectId) as any[];

    const children: any[] = [
      new Paragraph({
        text: "TESIS DE INVESTIGACIÓN: ANÁLISIS CUALITATIVO",
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 800, after: 200 },
      }),
      new Paragraph({
        text: `Proyecto: ${projectName}`,
        heading: HeadingLevel.HEADING_2,
        spacing: { after: 100 },
      }),
      new Paragraph({
        text: `Fecha de Generación: ${new Date().toLocaleDateString('es-ES')}`,
        spacing: { after: 600 },
      }),
      new Paragraph({
        text: "1. INTRODUCCIÓN Y CORPUS METODOLÓGICO",
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        text: "Este informe recoge la síntesis consolidada de los resultados y el análisis cualitativo estructurado derivado de la investigación llevada a cabo. A continuación, se detalla el corpus de análisis de las entrevistas analizadas para el proyecto, incluyendo metadatos de clasificación tales como país, medio de comunicación, cargo profesional y género.",
        spacing: { after: 200 },
      }),
    ];

    if (interviews.length > 0) {
      const tableRows = [
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Entrevistado (Alias)", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Medio", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Cargo", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Género", bold: true })] })] }),
            new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "País", bold: true })] })] }),
          ],
        }),
      ];

      interviews.forEach(inv => {
        tableRows.push(
          new TableRow({
            children: [
              new TableCell({ children: [new Paragraph({ text: inv.name || 'Sin alias' })] }),
              new TableCell({ children: [new Paragraph({ text: inv.medio || inv.source || 'Sin medio' })] }),
              new TableCell({ children: [new Paragraph({ text: inv.cargo || 'Sin cargo' })] }),
              new TableCell({ children: [new Paragraph({ text: inv.sexo || 'No especificado' })] }),
              new TableCell({ children: [new Paragraph({ text: inv.pais || inv.country || 'No especificado' })] }),
            ],
          })
        );
      });

      children.push(
        new Table({
          rows: tableRows,
          width: { size: 100, type: WidthType.PERCENTAGE },
        }),
        new Paragraph({ text: "", spacing: { after: 300 } })
      );
    }

    children.push(
      new Paragraph({
        text: "2. SÍNTESIS REDACTADA DE LOS RESULTADOS",
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 200 },
      })
    );

    let summaryFound = false;
    interviews.forEach(inv => {
      if (inv.analysis) {
        try {
          const analysisObj = JSON.parse(inv.analysis);
          if (analysisObj && analysisObj.summary) {
            summaryFound = true;
            children.push(
              new Paragraph({
                text: `Síntesis de la entrevista a ${inv.name} (${inv.cargo || 'Sin cargo'}, ${inv.medio || inv.source || 'Sin medio'}):`,
                heading: HeadingLevel.HEADING_3,
                spacing: { before: 200, after: 100 },
              }),
              new Paragraph({
                text: analysisObj.summary,
                spacing: { after: 200 },
              })
            );
          }
        } catch (err) {
          console.error("Error parsing analysis JSON for summary:", err);
        }
      }
    });

    if (!summaryFound) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: "No se dispone de síntesis individuales redactadas para las entrevistas. Por favor, procese y analice las entrevistas primero en el sistema.",
              italics: true,
            })
          ],
          spacing: { after: 200 },
        })
      );
    }

    children.push(
      new Paragraph({
        text: "3. ANÁLISIS TEMÁTICO Y CORPUS DE CITAS TEXTUALES",
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 200 },
      }),
      new Paragraph({
        text: "La codificación sistemática ha revelado temas recurrentes en el discurso de los participantes. A continuación se presentan las citas textuales estructuradas por dimensiones temáticas, esenciales para la validación cualitativa de la tesis:",
        spacing: { after: 200 },
      })
    );

    for (const [tema, citas] of Object.entries(groupedByTheme)) {
      children.push(
        new Paragraph({
          text: `Dimensión Temática: ${tema}`,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 300, after: 150 },
        })
      );

      (citas as any[]).forEach((citaItem, idx) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${idx + 1}. `,
                bold: true,
              }),
              new TextRun({
                text: `"${citaItem.cita}"`,
                italics: true,
              }),
              new TextRun({
                text: ` — ${citaItem.entrevistado_alias} (${citaItem.cargo || 'Sin cargo'}, ${citaItem.medio || 'Sin medio'}).`,
                bold: true,
              }),
            ],
            spacing: { after: 120 },
          })
        );
      });
    }

    const doc = new Document({
      sections: [{
        children: children,
      }],
    });

    const buffer = await Packer.toBuffer(doc);
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', 'attachment; filename="analisis_cualitativo.docx"');
    res.send(buffer);
  } catch (error) {
    console.error("Error exporting to Word:", error);
    res.status(500).json({ error: "Error interno al generar el documento Word" });
  }
};

export const exportToExcel = async (req: Request, res: Response) => {
  try {
    const workbook = new ExcelJS.Workbook();
    const { pais, medio, cargo, sexo, linea_editorial } = req.query;
    
    // Hoja 1: Citas
    const citasSheet = workbook.addWorksheet("Citas Extraidas");
    citasSheet.columns = [
      { header: "Tema", key: "tema", width: 30 },
      { header: "Cita", key: "cita", width: 80 },
      { header: "Entrevistado", key: "entrevistado", width: 20 },
      { header: "Medio", key: "medio", width: 20 },
      { header: "Cargo", key: "cargo", width: 20 },
      { header: "Género", key: "sexo", width: 15 },
      { header: "País", key: "pais", width: 15 },
    ];
    
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    let quotesSql = `
      SELECT q.tema, q.cita, i.name as entrevistado_alias, i.medio, i.cargo, i.sexo, i.pais
      FROM quotes q
      JOIN interviews i ON q.interview_id = i.id
      WHERE i.project_id = ?
    `;
    const quotesParams: any[] = [projectId];

    if (pais) {
      quotesSql += ` AND i.pais = ?`;
      quotesParams.push(pais);
    }
    if (medio) {
      if (medio === 'Repubblica') {
        quotesSql += ` AND (i.medio LIKE '%Repubblica%' OR i.medio = 'la Repubblica' OR i.medio = 'La Repubblica')`;
      } else if (medio === 'Corriere della Sera') {
        quotesSql += ` AND (i.medio LIKE '%Corriere%' OR i.medio LIKE '%Sera%')`;
      } else if (medio === 'El País' || medio === 'El Pais') {
        quotesSql += ` AND (i.medio LIKE '%País%' OR i.medio LIKE '%Pais%')`;
      } else if (medio === 'El Mundo') {
        quotesSql += ` AND i.medio LIKE '%Mundo%'`;
      } else {
        quotesSql += ` AND i.medio = ?`;
        quotesParams.push(medio);
      }
    }
    if (cargo) {
      if (cargo === 'Dirección') {
        quotesSql += ` AND (i.cargo LIKE '%Dirección%' OR i.cargo LIKE '%Direccion%' OR i.cargo LIKE '%Director%' OR i.cargo LIKE '%Directora%')`;
      } else if (cargo === 'Jefe de sección' || cargo === 'Jefe de Sección' || cargo === 'Redactor/a jefe' || cargo === 'Redactor/a Jefe') {
        quotesSql += ` AND (i.cargo LIKE '%Jefe%' OR i.cargo LIKE '%Sección%' OR i.cargo LIKE '%Seccion%' OR i.cargo LIKE '%Redactor%')`;
      } else if (cargo === 'Redacción' || cargo === 'Redactor' || cargo === 'Redactora') {
        quotesSql += ` AND (i.cargo LIKE '%Redac%')`;
      } else if (cargo === 'Experto' || cargo === 'Experta') {
        quotesSql += ` AND (i.cargo LIKE '%Expert%')`;
      } else {
        quotesSql += ` AND i.cargo = ?`;
        quotesParams.push(cargo);
      }
    }
    if (sexo) {
      quotesSql += ` AND i.sexo = ?`;
      quotesParams.push(sexo);
    }
    if (linea_editorial) {
      quotesSql += ` AND i.linea_editorial = ?`;
      quotesParams.push(linea_editorial);
    }

    const quotes = db.prepare(quotesSql).all(...quotesParams) as any[];

    citasSheet.addRows(quotes.map(q => ({
      tema: q.tema,
      cita: q.cita,
      entrevistado: q.entrevistado_alias,
      medio: q.medio,
      cargo: q.cargo,
      sexo: q.sexo,
      pais: q.pais
    })));

    citasSheet.getRow(1).font = { bold: true };

    // Hoja 2: Frecuencia de Temas
    const temasSheet = workbook.addWorksheet("Frecuencia Temas");
    temasSheet.columns = [
      { header: "Tema", key: "tema", width: 30 },
      { header: "Frecuencia", key: "frecuencia", width: 15 }
    ];

    let freqSql = `
      SELECT q.tema, COUNT(q.id) as frecuencia
      FROM quotes q
      JOIN interviews i ON q.interview_id = i.id
      WHERE i.project_id = ?
    `;
    const freqParams: any[] = [projectId];

    if (pais) {
      freqSql += ` AND i.pais = ?`;
      freqParams.push(pais);
    }
    if (medio) {
      if (medio === 'Repubblica') {
        freqSql += ` AND (i.medio LIKE '%Repubblica%' OR i.medio = 'la Repubblica' OR i.medio = 'La Repubblica')`;
      } else if (medio === 'Corriere della Sera') {
        freqSql += ` AND (i.medio LIKE '%Corriere%' OR i.medio LIKE '%Sera%')`;
      } else if (medio === 'El País' || medio === 'El Pais') {
        freqSql += ` AND (i.medio LIKE '%País%' OR i.medio LIKE '%Pais%')`;
      } else if (medio === 'El Mundo') {
        freqSql += ` AND i.medio LIKE '%Mundo%'`;
      } else {
        freqSql += ` AND i.medio = ?`;
        freqParams.push(medio);
      }
    }
    if (cargo) {
      if (cargo === 'Dirección') {
        freqSql += ` AND (i.cargo LIKE '%Dirección%' OR i.cargo LIKE '%Direccion%' OR i.cargo LIKE '%Director%' OR i.cargo LIKE '%Directora%')`;
      } else if (cargo === 'Jefe de sección' || cargo === 'Jefe de Sección' || cargo === 'Redactor/a jefe' || cargo === 'Redactor/a Jefe') {
        freqSql += ` AND (i.cargo LIKE '%Jefe%' OR i.cargo LIKE '%Sección%' OR i.cargo LIKE '%Seccion%' OR i.cargo LIKE '%Redactor%')`;
      } else if (cargo === 'Redacción' || cargo === 'Redactor' || cargo === 'Redactora') {
        freqSql += ` AND (i.cargo LIKE '%Redac%')`;
      } else if (cargo === 'Experto' || cargo === 'Experta') {
        freqSql += ` AND (i.cargo LIKE '%Expert%')`;
      } else {
        freqSql += ` AND i.cargo = ?`;
        freqParams.push(cargo);
      }
    }
    if (sexo) {
      freqSql += ` AND i.sexo = ?`;
      freqParams.push(sexo);
    }
    if (linea_editorial) {
      freqSql += ` AND i.linea_editorial = ?`;
      freqParams.push(linea_editorial);
    }

    freqSql += ` GROUP BY q.tema ORDER BY frecuencia DESC`;

    const frequencies = db.prepare(freqSql).all(...freqParams) as any[];

    temasSheet.addRows(frequencies);
    temasSheet.getRow(1).font = { bold: true };

    // Hoja 3: Entrevistados
    const entrevistadosSheet = workbook.addWorksheet("Entrevistados");
    entrevistadosSheet.columns = [
      { header: "Alias", key: "alias", width: 20 },
      { header: "Medio", key: "medio", width: 20 },
      { header: "Cargo", key: "cargo", width: 20 },
      { header: "Línea Editorial", key: "linea_editorial", width: 20 },
      { header: "Género", key: "sexo", width: 15 },
      { header: "País", key: "pais", width: 15 },
    ];

    let intSql = `
      SELECT name as alias, medio, cargo, linea_editorial, sexo, COALESCE(pais, country) as pais
      FROM interviews
      WHERE status = 'analyzed' AND project_id = ?
    `;
    const intParams: any[] = [projectId];

    if (pais) {
      intSql += ` AND (pais = ? OR country = ?)`;
      intParams.push(pais, pais);
    }
    if (medio) {
      if (medio === 'Repubblica') {
        intSql += ` AND (medio LIKE '%Repubblica%' OR medio = 'la Repubblica' OR medio = 'La Repubblica')`;
      } else if (medio === 'Corriere della Sera') {
        intSql += ` AND (medio LIKE '%Corriere%' OR medio LIKE '%Sera%')`;
      } else if (medio === 'El País' || medio === 'El Pais') {
        intSql += ` AND (medio LIKE '%País%' OR medio LIKE '%Pais%')`;
      } else if (medio === 'El Mundo') {
        intSql += ` AND medio LIKE '%Mundo%'`;
      } else {
        intSql += ` AND medio = ?`;
        intParams.push(medio);
      }
    }
    if (cargo) {
      if (cargo === 'Dirección') {
        intSql += ` AND (cargo LIKE '%Dirección%' OR cargo LIKE '%Direccion%' OR cargo LIKE '%Director%' OR cargo LIKE '%Directora%')`;
      } else if (cargo === 'Jefe de sección' || cargo === 'Jefe de Sección' || cargo === 'Redactor/a jefe' || cargo === 'Redactor/a Jefe') {
        intSql += ` AND (cargo LIKE '%Jefe%' OR cargo LIKE '%Sección%' OR cargo LIKE '%Seccion%' OR cargo LIKE '%Redactor%')`;
      } else if (cargo === 'Redacción' || cargo === 'Redactor' || cargo === 'Redactora') {
        intSql += ` AND (cargo LIKE '%Redac%')`;
      } else if (cargo === 'Experto' || cargo === 'Experta') {
        intSql += ` AND (cargo LIKE '%Expert%')`;
      } else {
        intSql += ` AND cargo = ?`;
        intParams.push(cargo);
      }
    }
    if (sexo) {
      intSql += ` AND sexo = ?`;
      intParams.push(sexo);
    }
    if (linea_editorial) {
      intSql += ` AND linea_editorial = ?`;
      intParams.push(linea_editorial);
    }

    const interviewees = db.prepare(intSql).all(...intParams) as any[];
    entrevistadosSheet.addRows(interviewees);
    entrevistadosSheet.getRow(1).font = { bold: true };

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="bases_datos_analisis.xlsx"');
    
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("Error exporting to Excel:", error);
    res.status(500).json({ error: "Error interno al generar el documento Excel" });
  }
};
