import type { AnalisisTematico } from './src/types.ts';
import { countryName } from './research.ts';
import { Request, Response } from "express";
import db from "./db.ts";

/**
 * 1. ENDPOINT DE AGRUPACIÓN TEMÁTICA
 * Devuelve todas las citas asociadas a un tema específico, agrupadas por Entrevistado.
 */
export const getQuotesByTheme = (req: Request, res: Response) => {
  const { tema } = req.params;
  const { pais, medio, cargo, sexo, linea_editorial } = req.query;
  try {
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    let sql = `
      SELECT q.cita, q.review_key, q.review_status, q.source_match, i.id, i.name as entrevistado_alias,
        i.cargo, i.medio, country_name(i.pais, i.country) AS pais, i.sexo
      FROM quotes q
      JOIN interviews i ON q.interview_id = i.id
      WHERE q.tema = ? AND i.project_id = ?
    `;
    const params: any[] = [tema, projectId];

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

    sql += ` ORDER BY i.name ASC`;

    const quotes = db.prepare(sql).all(...params) as any[];

    // Agrupar por entrevistado
    const grouped = quotes.reduce((acc: any, row: any) => {
      const alias = row.entrevistado_alias;
      if (!acc[row.id]) {
        acc[row.id] = {
          id: row.id,
          reviews: [],
          entrevistado: alias,
          cargo: row.cargo,
          medio: row.medio,
          pais: row.pais,
          sexo: row.sexo,
          citas: []
        };
      }
      acc[row.id].citas.push(row.cita);
      acc[row.id].reviews.push({ key: row.review_key, status: row.review_status, match: row.source_match });
      return acc;
    }, {});

    res.json(Object.values(grouped));
  } catch (error: any) {
    console.error("Error en getQuotesByTheme:", error);
    res.status(500).json({ error: "No se pudieron obtener las citas por tema" });
  }
};

/**
 * 2. MOTOR DE ANÁLISIS COMPARATIVO (FILTROS CRUZADOS)
 * Frecuencia de temas cruzando variables como país, medio, cargo, sexo etc.
 */
export const getComparativeAnalysis = (req: Request, res: Response) => {
  const { pais, medio, cargo, linea_editorial, sexo } = req.query;

  try {
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    let sql = `
      SELECT 
        q.tema, 
        COUNT(q.id) as frecuencia,
        COUNT(DISTINCT i.id) AS participantes,
        SUM(CASE WHEN country_name(i.pais, i.country) = 'España' THEN 1 ELSE 0 END) as frecuencia_espana,
        SUM(CASE WHEN country_name(i.pais, i.country) = 'Italia' THEN 1 ELSE 0 END) as frecuencia_italia
      FROM quotes q
      JOIN interviews i ON q.interview_id = i.id
      WHERE i.project_id = ?
    `;
    const params: any[] = [projectId];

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

    sql += ` GROUP BY q.tema ORDER BY frecuencia DESC`;

    const results = db.prepare(sql).all(...params);
    res.json(results);
  } catch (error: any) {
    console.error("Error en getComparativeAnalysis:", error);
    res.status(500).json({ error: "No se pudo generar el análisis comparativo" });
  }
};

/**
 * 3. ENDPOINT DE COINCIDENCIAS (RELACIÓN ENTRE ENTREVISTADOS)
 * Relación de entrevistados y los temas que comparten.
 */
export const getAllThemes = (req: Request, res: Response) => {
  const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
  try {
    const results = db.prepare(`
      SELECT DISTINCT q.tema 
      FROM quotes q
      JOIN interviews i ON q.interview_id = i.id
      WHERE i.project_id = ?
      ORDER BY q.tema ASC
    `).all(projectId) as any[];
    res.json(results.map(r => r.tema));
  } catch (error: any) {
    console.error("Error en getAllThemes:", error);
    res.status(500).json({ error: "No se pudieron obtener los temas" });
  }
};

export const getInterviewees = (req: Request, res: Response) => {
  const { pais, medio, cargo, sexo, linea_editorial } = req.query;
  const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
  try {
    let sql = `SELECT id, name, cargo, medio, country, pais, sexo, analysis FROM interviews WHERE status = 'analyzed' AND project_id = ?`;
    const params: any[] = [projectId];

    if (pais) {
      sql += ` AND country_name(pais, country) = country_name(?, NULL)`;
      params.push(pais);
    }
    if (medio) {
      if (medio === 'Repubblica') {
        sql += ` AND (medio LIKE '%Repubblica%' OR medio = 'la Repubblica' OR medio = 'La Repubblica')`;
      } else if (medio === 'Corriere della Sera') {
        sql += ` AND (medio LIKE '%Corriere%' OR medio LIKE '%Sera%')`;
      } else if (medio === 'El País' || medio === 'El Pais') {
        sql += ` AND (medio LIKE '%País%' OR medio LIKE '%Pais%')`;
      } else if (medio === 'El Mundo') {
        sql += ` AND medio LIKE '%Mundo%'`;
      } else {
        sql += ` AND medio = ?`;
        params.push(medio);
      }
    }
    if (cargo) {
      if (cargo === 'Dirección') {
        sql += ` AND (cargo LIKE '%Dirección%' OR cargo LIKE '%Direccion%' OR cargo LIKE '%Director%' OR cargo LIKE '%Directora%')`;
      } else if (cargo === 'Jefe de sección' || cargo === 'Jefe de Sección' || cargo === 'Redactor/a jefe' || cargo === 'Redactor/a Jefe') {
        sql += ` AND (cargo LIKE '%Jefe%' OR cargo LIKE '%Sección%' OR cargo LIKE '%Seccion%' OR cargo LIKE '%Redactor%')`;
      } else if (cargo === 'Redacción' || cargo === 'Redactor' || cargo === 'Redactora') {
        sql += ` AND (cargo LIKE '%Redac%')`;
      } else if (cargo === 'Experto' || cargo === 'Experta') {
        sql += ` AND (cargo LIKE '%Expert%')`;
      } else {
        sql += ` AND cargo = ?`;
        params.push(cargo);
      }
    }
    if (sexo) {
      sql += ` AND sexo = ?`;
      params.push(sexo);
    }
    if (linea_editorial) {
      sql += ` AND linea_editorial = ?`;
      params.push(linea_editorial);
    }

    sql += ` ORDER BY name ASC`;

    const interviews = db.prepare(sql).all(...params) as any[];
    const result = interviews.map((i: any) => {
      let parsedAnalysis = null;
      if (i.analysis) {
        try {
          parsedAnalysis = JSON.parse(i.analysis);
          attachReviews(i.id, parsedAnalysis.analisis_tematico);
        } catch (e) {}
      }
      return {
        id: i.id,
        name: i.name,
        cargo: i.cargo,
        medio: i.medio,
        pais: countryName(i.pais, i.country),
        sexo: i.sexo,
        analysis: parsedAnalysis && {
          summary: parsedAnalysis.summary,
          sentiment: parsedAnalysis.sentiment ?? parsedAnalysis.sentimiento,
          analisis_tematico: parsedAnalysis.analisis_tematico
        }
      };
    });
    res.json(result);
  } catch (error: any) {
    console.error("Error en getInterviewees:", error);
    res.status(500).json({ error: "No se pudieron obtener los entrevistados" });
  }
};

export const getRelations = (req: Request, res: Response) => {
  const { pais, medio, cargo, sexo, linea_editorial } = req.query;
  try {
    const projectId = (req.query.project_id || req.headers['x-project-id'] || 'default') as string;
    let sql = `
      SELECT i.id, i.name as entrevistado_alias, i.medio, q.tema
      FROM quotes q
      JOIN interviews i ON q.interview_id = i.id
      WHERE i.project_id = ?
    `;
    const params: any[] = [projectId];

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

    sql += ` GROUP BY i.id, i.name, i.medio, q.tema`;

    const data = db.prepare(sql).all(...params) as any[];

    // Estructurar para construir un grafo en el frontend:
    // Nodos: Entrevistados y Temas
    // Enlaces: Entrevistado -> Tema
    const nodesMap = new Map();
    const links = [];

    data.forEach((row: any) => {
      // Nodo Entrevistado
      if (!nodesMap.has(row.id)) {
        nodesMap.set(row.id, { id: row.id, label: row.entrevistado_alias, type: 'entrevistado', medio: row.medio });
      }
      // Nodo Tema
      const temaId = `tema_${row.tema}`;
      if (!nodesMap.has(temaId)) {
        nodesMap.set(temaId, { id: temaId, label: row.tema, type: 'tema' });
      }

      // Enlace
      links.push({
        source: row.id,
        target: temaId
      });
    });

    const nodes = Array.from(nodesMap.values());

    res.json({ nodes, links });
  } catch (error: any) {
    console.error("Error en getRelations:", error);
    res.status(500).json({ error: "No se pudieron obtener las relaciones" });
  }
};

export function attachReviews(id: string, themes?: AnalisisTematico[]) {
  if (!Array.isArray(themes)) return;
  const quotes = db.prepare(`SELECT tema, cita, review_key AS key, review_status AS status,
    source_match AS match FROM quotes WHERE interview_id = ? ORDER BY id`).all(id) as any[];
  const groups = new Map<string, typeof quotes>();
  for (const q of quotes) {
    const bucket = groups.get(q.tema) || [];
    bucket.push(q);
    groups.set(q.tema, bucket);
  }
  for (const group of themes || []) {
    group.reviews = group.citas_textuales?.map((text: string) => {
      const q = groups.get(group.tema)?.shift();
      return q?.cita === text ? { key: q.key, status: q.status, match: q.match } : null;
    });
  }
}
