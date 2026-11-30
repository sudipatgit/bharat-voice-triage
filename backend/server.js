import express from 'express';
import multer from 'multer';
import cors from 'cors';
import { OpenAI } from 'openai';
import fs from 'fs';
import 'dotenv/config';

const app = express();
app.use(cors());
app.use(express.json());

// 1. OpenAI Client (For Whisper Audio Translation + Fallback)
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const upload = multer({ dest: 'uploads/' });

const systemInstruction =
  "You are an advanced digital triage assistant running inside a rural primary health center in India. " +
  "Analyze the entire translated patient intake transcript. Extract EVERY detail mentioned: the patient's name, age, prior self-medication, primary symptoms, duration, and red flags. " +
  "categorize severity metrics accurately, and generate a precise summary for the incoming doctor.";

// JSON Template Examples (Enforces exact key names on Groq)
const medicalTriageSchema = {
  type: "object",
  properties: {
    patient_name: {
      type: ["string", "null"],
      description: "Extract the patient's name if mentioned anywhere in the text (e.g., 'My name is Sudeep' -> 'Sudeep'). Return null only if no name is spoken.",
    },
    patient_age: {
      type: ["number", "null"],
      description: "Extract the patient's age in years if mentioned. Return null if not spoken.",
    },
    self_medication_history: {
      type: "string",
      description: "Extract any medicine, tablet, syrup, or home remedy taken by the patient. Return 'None' if none mentioned.",
    },
    primary_symptom: {
      type: "string",
      description: "The main medical complaint or area of pain (e.g., Chest Pain, Abdominal Cramps, Migraine).",
    },
    duration: {
      type: ["string", "null"],
      description: "How long the symptoms have persisted (e.g., 3 days, 2 weeks). Null if unknown.",
    },
    severity: {
      type: "string",
      enum: ["CRITICAL", "MODERATE", "MILD"],
      description: "The estimated severity level based on user expressions. Must be: 'CRITICAL', 'MODERATE', or 'MILD'.",
    },
    red_flags: {
      type: "array",
      items: { type: "string" },
      description: "Any dangerous symptoms indicating urgent emergency care (e.g., breathing trouble, numbness, vomiting blood).",
    },
    recommended_followup_questions: {
      type: "array",
      items: { type: "string" },
      description: "2 short, practical follow-up questions the rural health worker should ask the patient next.",
    },
    clinical_summary: {
      type: "string",
      description: "A concise 2-sentence formal medical summary for the doctor. CRITICAL RULE: Do NOT assume gender (never write 'male' or 'female' unless explicitly stated by the speaker). Refer to them as 'A [age]-year-old patient presents with...' or 'Patient presents with...'.",
    }
  },
  required: [
    "patient_name",
    "patient_age",
    "self_medication_history",
    "primary_symptom",
    "duration",
    "severity",
    "red_flags",
    "recommended_followup_questions",
    "clinical_summary"
  ],
  additionalProperties: false
};

const prescriptionSchema = {
  type: "object",
  properties: {
    diagnosis_impression: {
      type: ["string", "null"],
      description: "Doctor's provisional clinical impression or diagnosis mentioned.",
    },
    medications: {
      type: "array",
      items: {
        type: "object",
        properties: {
          medicine_name: { 
            type: "string", 
            description: "Name and strength of medicine (e.g., Paracetamol 500mg, ORS)." 
          },
          dosage_timing: { 
            type: "string", 
            description: "Frequency and timing (e.g., 1 tablet twice daily after food)." 
          },
          duration: { 
            type: "string", 
            description: "Number of days (e.g., 3 days)." 
          },
        },
        required: ["medicine_name", "dosage_timing", "duration"],
      },
      description: "List of prescribed medications extracted from the doctor's voice.",
    },
    care_advice: {
      type: "array",
      items: { 
        type: "string" 
      },
      description: "Diet, hydration, rest, or warning instructions for the patient.",
    },
    followup_instruction: {
      type: "string",
      description: "When the patient should return for review (e.g., 'Return in 2 days if fever persists').",
    },
  },
  required: ["diagnosis_impression", "medications", "care_advice", "followup_instruction"],
};

// Helper Function: Called right after Whisper translates speech to text
async function generateStructuredJsonWithGroq(
  systemInstruction,
  userPrompt,
  schemaName,
  jsonSchema,
) {
  const schemaPrompt = `${systemInstruction}

You MUST respond ONLY with a valid JSON object matching this exact JSON Schema:
${JSON.stringify(jsonSchema, null, 2)}`;

  try {
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: schemaPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.1,
        }),
      },
    );

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`HTTP ${response.status}: ${errBody}`);
    }

    const data = await response.json();
    return JSON.parse(data.choices[0].message.content);
  } catch (err) {
    console.warn(
      `Groq failed (${err.message}), falling back to OpenAI gpt-4o-mini...`,
    );
    const fallback = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      response_format: {
        type: "json_schema",
        json_schema: {
          name: schemaName,
          strict: true,
          schema: jsonSchema,
        },
      },
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.1,
    });

    return JSON.parse(fallback.choices[0].message.content);
  }
}

//this route receives regional Indian audio files, translates them using Wispr, and structures clinical trial data using Grok. 
app.post('/api/triage-voice', upload.single('audio'), async (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Audio payload missing.' });

  const renamedFilePath = `${file.path}.mp4`;
  fs.renameSync(file.path, renamedFilePath);

  try {
    // Step 1: Whisper translates regional speech to English text
    const translationResponse = await openai.audio.translations.create({
      file: fs.createReadStream(renamedFilePath),
      model: 'whisper-1',
    });

    const englishTranscript = translationResponse.text;
    console.log(`Patient Translated Text: "${englishTranscript}"`);

    // Step 2: Call generateStructuredJsonWithGroq to parse symptoms into JSON
    const structuredTriageData = await generateStructuredJsonWithGroq(
      systemInstruction,
      `Analyze this patient intake transcript: "${englishTranscript}"`,
      'medical_triage',
      medicalTriageSchema
    );

    return res.json({
      success: true,
      translatedTranscript: englishTranscript,
      triageCard: structuredTriageData,
    });
  } catch (error) {
    console.error('Triage Pipeline Failure:', error);
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    if (fs.existsSync(renamedFilePath)) fs.unlinkSync(renamedFilePath);
  }
});

// ROUTE 2: Doctor Voice-to-Prescription Generator
app.post('/api/prescribe-voice', upload.single('audio'), async (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Audio payload missing.' });

  const renamedFilePath = `${file.path}.mp4`;
  fs.renameSync(file.path, renamedFilePath);

  try {
    // Step 1: Whisper translates doctor's voice instructions to English text
    const translationResponse = await openai.audio.translations.create({
      file: fs.createReadStream(renamedFilePath),
      model: 'whisper-1',
    });

    const doctorTranscript = translationResponse.text;
    console.log(`Doctor Prescription Transcript: "${doctorTranscript}"`);

    const prescriptionSystemInstruction = "You are a clinical medical scribe in an Indian rural clinic. " +
      "Convert the doctor's spoken consultation instructions into a clean, accurate structured digital prescription."

    // Step 2: Call generateStructuredJsonWithGroq to generate structured Rx JSON
    const prescriptionData = await generateStructuredJsonWithGroq(
      prescriptionSystemInstruction,
      `Convert this doctor's spoken instructions into a structured prescription: "${doctorTranscript}"`,
      'doctor_prescription',
      prescriptionSchema
    );

    return res.json({
      success: true,
      doctorTranscript,
      prescription: prescriptionData,
    });
  } catch (error) {
    console.error('Prescription Pipeline Failure:', error);
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    if (fs.existsSync(renamedFilePath)) fs.unlinkSync(renamedFilePath);
  }
});

const PORT = process.env.PORT || 13051;
app.listen(PORT, () => console.log(`Medical Triage Server online on port ${PORT}`));
