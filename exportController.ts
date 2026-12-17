import { Request, Response } from "express";
import db from "./db.ts";
import { Document, Paragraph, TextRun, Packer, HeadingLevel, Table, TableRow, TableCell, WidthType } from "docx";
import ExcelJS from "exceljs";

import type { Analysis, AudioRange } from './src/types.ts';
import { clockTime, matchLabels, reviewLabels, timingLabels } from './src/reviewLabels.ts';

function reportFilter(req: Request) {
  const { pais, medio, cargo, sexo, linea_editorial } = req.query;
  const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
  let sql = "i.project_id = ? AND i.status = 'analyzed'";
  const params: unknown[] = [projectId];
  if (pais) {
    sql += ` AND country_name(i.pais, i.country) = country_name(?, NULL)`;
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

  return { sql, params, projectId };
}

function reportQuotes(sql: string, params: unknown[]) {
  return db.prepare(`
    SELECT q.tema, q.cita, q.audio_range, json_extract(q.review_log, '$[#-1].occurrence') AS occurrence,
           q.review_status, q.reviewed_at, q.source_match, i.is_audio, i.name as entrevistado_alias, i.medio, i.cargo, i.sexo,
           country_name(i.pais, i.country) AS pais
    FROM quotes q JOIN interviews i ON q.interview_id = i.id
    WHERE ${sql} ORDER BY q.tema ASC, i.name ASC
  `).all(...params) as any[];
}

export const exportToWord = async (req: Request, res: Response) => {
  try {
    const { sql, params, projectId } = reportFilter(req);
    const quotes = reportQuotes(sql, params);

    // Agrupamos por tema
    const groupedByTheme = quotes.reduce((acc: any, row: any) => {
      if (!acc[row.tema]) {
        acc[row.tema] = [];
      }
      acc[row.tema].push(row);
      return acc;
    }, Object.create(null));

    // Obtenemos información del proyecto para la portada
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
    const projectName = project ? project.name : "Proyecto de Investigación Principal";

    // Obtenemos todas las entrevistas analizadas para incluirlas redactadas en el documento
    const interviews = db.prepare(`
      SELECT name, source, country, date, cargo, medio, linea_editorial, idioma_original, country_name(pais, country) AS pais, sexo, analysis
      FROM interviews i
      WHERE ${sql}
    `).all(...params) as any[];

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
                text: analysisObj.provenance ? [
                  analysisObj.provenance.provider,
                  analysisObj.provenance.transcriber && 'Transcripción · ' + analysisObj.provenance.transcriber,
                  analysisObj.provenance.model || 'Importación manual',
                  analysisObj.provenance.promptVersion && 'Instrucciones ' + analysisObj.provenance.promptVersion,
                  analysisObj.provenance.savedAt
                ].filter(Boolean).join(' · ') : 'Sin registro de procedencia',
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
        const timing: AudioRange | null = citaItem.audio_range && JSON.parse(citaItem.audio_range);
        const excerpt = timing ? ' · ' + timingLabels[timing.origin] + ' ' + clockTime(timing.start) + ' – ' + clockTime(timing.end) : '';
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
                text: ` — ${citaItem.entrevistado_alias} (${citaItem.cargo || 'Sin cargo'}, ${citaItem.medio || 'Sin medio'}) · ${reviewLabels[citaItem.review_status]} · ${matchLabels[citaItem.source_match]}${citaItem.occurrence ? ' · Aparición ' + citaItem.occurrence : ''}${excerpt}`,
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
    const { sql, params } = reportFilter(req);
    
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
      { header: 'Fuente', key: 'source', width: 20 },
      { header: 'Coincidencia', key: 'match', width: 22 },
      { header: 'Revisión', key: 'review', width: 22 },
      { header: 'Revisada (UTC)', key: 'reviewedAt', width: 28 },
      { header: 'Inicio (s)', key: 'start', width: 14 },
      { header: 'Fin (s)', key: 'end', width: 14 },
      { header: 'Marca de audio', key: 'origin', width: 22 },
      { header: 'Aparición', key: 'occurrence', width: 15 },
    ];
    
    const quotes = reportQuotes(sql, params);

    citasSheet.addRows(quotes.map(q => {
      const timing: AudioRange | null = q.audio_range && JSON.parse(q.audio_range);
      return {
        tema: q.tema,
        cita: q.cita,
        entrevistado: q.entrevistado_alias,
        medio: q.medio,
        cargo: q.cargo,
        sexo: q.sexo,
        source: q.is_audio ? "Transcripción" : "Documento",
        match: matchLabels[q.source_match],
        review: reviewLabels[q.review_status],
        reviewedAt: q.reviewed_at,
        pais: q.pais,
        start: timing?.start,
        end: timing?.end,
        occurrence: q.occurrence,
        origin: timing && timingLabels[timing.origin]
      };
    }));

    citasSheet.getRow(1).font = { bold: true };

    // Hoja 2: Frecuencia de Temas
    const temasSheet = workbook.addWorksheet("Frecuencia Temas");
    temasSheet.columns = [
      { header: "Tema", key: "tema", width: 30 },
      { header: "Citas", key: "frecuencia", width: 15 },
      { header: "Participantes", key: "participantes", width: 20 }
    ];

    const frequencies = db.prepare(`
      SELECT q.tema, COUNT(q.id) AS frecuencia, COUNT(DISTINCT i.id) AS participantes
      FROM quotes q JOIN interviews i ON q.interview_id = i.id
      WHERE ${sql} GROUP BY q.tema ORDER BY frecuencia DESC
    `).all(...params);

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
      { header: 'Modelo u origen', key: 'model', width: 30 },
      { header: 'Instrucciones', key: 'promptVersion', width: 18 },
      { header: 'Análisis (UTC)', key: 'savedAt', width: 28 },
      { header: 'Proveedor', key: 'provider', width: 30 },
      { header: 'Transcripción', key: 'transcriber', width: 36 }
    ];
    const interviewees = db.prepare(`
      SELECT name as alias, medio, cargo, linea_editorial, sexo, analysis, country_name(pais, country) as pais
      FROM interviews i WHERE ${sql}
    `).all(...params) as { analysis: string; alias: string }[];
    for (const { analysis, ...participant } of interviewees) {
      let provenance: Analysis['provenance'];
      try { provenance = JSON.parse(analysis)?.provenance; } catch { /* Registro antiguo sin datos válidos. */ }
      entrevistadosSheet.addRow({
        ...participant, model: provenance ? provenance.model || 'Importación manual' : 'Sin registro',
        promptVersion: provenance?.promptVersion, savedAt: provenance?.savedAt,
        provider: provenance?.provider, transcriber: provenance?.transcriber
      });
    }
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
