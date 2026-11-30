export type TriageSeverity = 'CRITICAL' | 'MODERATE' | 'MILD';

export interface MedicationItem {
  medicine_name: string;
  dosage_timing: string;
  duration: string;
}

export interface PrescriptionData {
  diagnosis_impression: string;
  medications: MedicationItem[];
  care_advice: string[];
  followup_instruction: string;
}

export interface TriageCardData {
  id: string;
  timestamp: string;
  translatedTranscript: string;
  patient_name: string | null;
  patient_age: number | null;
  self_medication_history: string;
  primary_symptom: string;
  duration: string | null;
  severity: TriageSeverity;
  red_flags: string[];
  recommended_followup_questions: string[];
  clinical_summary: string;
  prescription?: PrescriptionData;
}

export interface TriageApiResponse {
  success: boolean;
  translatedTranscript: string;
  triageCard: Omit<TriageCardData, 'id' | 'timestamp' | 'translatedTranscript'>;
}

export interface PrescriptionApiResponse {
  success: boolean;
  doctorTranscript: string;
  prescription: PrescriptionData;
}

export type ActiveScreen = 'Screen1' | 'Screen2';
