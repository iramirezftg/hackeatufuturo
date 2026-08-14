import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY;
const genAI = API_KEY ? new GoogleGenerativeAI(API_KEY) : null;

// Helper to fallback if no API key is provided
const checkAIStatus = () => {
  if (!genAI) {
    console.warn("GEMINI_API_KEY no configurada. Usando respuestas mockeadas locales.");
    return false;
  }
  return true;
};

export const chatHandler = async (req, res) => {
  const { prompt, history } = req.body;
  if (!prompt) return res.status(400).json({ error: 'Prompt requerido' });

  if (!checkAIStatus()) {
    // Fallback Mock
    return res.json({ response: `(Modo Offline) Recibí tu mensaje: "${prompt}". Configura tu GEMINI_API_KEY en el archivo .env para habilitar el AI Coach real.` });
  }

  try {
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const chat = model.startChat({
      history: history || [],
      systemInstruction: "Eres un AI Career Coach experto. Tu trabajo es ayudar a los usuarios de la plataforma 'Hackea Tu Futuro' a conseguir empleo en Tech, preparar sus CVs, negociar salarios y practicar para entrevistas. Sé directo, útil, profesional pero motivador. Mantén tus respuestas en formato Markdown legible."
    });

    const result = await chat.sendMessage(prompt);
    const response = await result.response;
    return res.json({ response: response.text() });
  } catch (error) {
    console.error('AI Error:', error);
    return res.status(500).json({ error: 'Error comunicándose con la IA.' });
  }
};

export const followupHandler = async (req, res) => {
  const { company, role, interviewer, summary, feedback } = req.body;
  
  if (!checkAIStatus()) {
    return res.json({ 
      email: `(Modo Offline)\nAsunto: Agradecimiento por la entrevista - ${role} en ${company}\n\nEstimado/a ${interviewer || 'Equipo'},\nGracias por el tiempo...` 
    });
  }

  try {
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const prompt = `Genera un correo de seguimiento (follow-up) profesional en español para una entrevista de trabajo.
Empresa: ${company}
Puesto: ${role}
Entrevistador: ${interviewer || 'No especificado'}
Resumen de la entrevista: ${summary || 'Hablamos sobre mi experiencia y el puesto'}
Feedback recibido: ${feedback || 'Ninguno'}.
Escribe solo el asunto y el cuerpo del correo de forma clara y lista para copiar y pegar.`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    return res.json({ email: response.text() });
  } catch (error) {
    console.error('AI Error:', error);
    return res.status(500).json({ error: 'Error comunicándose con la IA.' });
  }
};

export const roadmapHandler = async (req, res) => {
  const { currentRole, expectedSalary } = req.body;
  
  if (!checkAIStatus()) {
    return res.json({ 
      roadmap: {
        targetTitle: "(Modo Offline) Senior Developer",
        timeframe: "12 meses",
        estimatedSalary: expectedSalary || "N/A",
        milestones: [
          { phase: "Fase 1", action: "Aprender Backend", skills: ["Node"] },
          { phase: "Fase 2", action: "Aprender System Design", skills: ["Architecture"] }
        ]
      }
    });
  }

  try {
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const prompt = `Actúa como un Career Coach. Devuelve una estructura JSON (SIN NADA MÁS, SÓLO EL JSON) que represente un Roadmap de carrera.
Rol actual/objetivo: ${currentRole}
Salario esperado: ${expectedSalary}
Estructura del JSON esperada:
{
  "targetTitle": "string",
  "timeframe": "string (ej. 6 meses)",
  "estimatedSalary": "string",
  "milestones": [
    { "phase": "string", "action": "string", "skills": ["string"] }
  ]
}`;
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text().replace(/```json/g, '').replace(/```/g, '').trim();
    return res.json({ roadmap: JSON.parse(text) });
  } catch (error) {
    console.error('AI Error:', error);
    return res.status(500).json({ error: 'Error comunicándose con la IA.' });
  }
};
