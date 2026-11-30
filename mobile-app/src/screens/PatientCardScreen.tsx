import React, { useContext, useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
} from 'react-native';
import { TriageContext } from '../context/TriageContext';
import {
  startPatientAudioRecording,
  stopPatientAudioRecording,
} from '../services/AudioService';

export default function PatientCardScreen(): React.JSX.Element {
  const {
    activeTriageCard,
    resetIntakeDesk,
    isPrescribing,
    submitDoctorVoicePrescription,
	updateActiveTriageCard,
  } = useContext(TriageContext);

  const [isRecordingRx, setIsRecordingRx] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  
  // Editable form states
  const [editName, setEditName] = useState<string>('');
  const [editAge, setEditAge] = useState<string>('');
  const [editSymptom, setEditSymptom] = useState<string>('');
  const [editDuration, setEditDuration] = useState<string>('');
  const [editSelfMed, setEditSelfMed] = useState<string>('');
  const [editSummary, setEditSummary] = useState<string>('');

  // Sync local edit fields whenever activeTriageCard changes
  useEffect(() => {
    if (activeTriageCard) {
      setEditName(
        activeTriageCard.patient_name &&
          activeTriageCard.patient_name.toLowerCase() !== 'null'
          ? activeTriageCard.patient_name
          : ''
      );
      setEditAge(
        activeTriageCard.patient_age ? String(activeTriageCard.patient_age) : ''
      );
      setEditSymptom(activeTriageCard.primary_symptom || '');
      setEditDuration(activeTriageCard.duration || '');
      setEditSelfMed(activeTriageCard.self_medication_history || '');
      setEditSummary(activeTriageCard.clinical_summary || '');
    }
  }, [activeTriageCard]);

  if (!activeTriageCard) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No patient triage data available.</Text>
        <TouchableOpacity style={styles.nextButton} onPress={resetIntakeDesk}>
          <Text style={styles.nextButtonText}>🎙️ Back to Intake Desk</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const {
    patient_name,
    patient_age,
    self_medication_history,
    primary_symptom,
    duration,
    severity,
    red_flags = [],
    recommended_followup_questions = [],
    clinical_summary,
    translatedTranscript,
    prescription,
  } = activeTriageCard;

  const isCritical = severity === 'CRITICAL';
  const isModerate = severity === 'MODERATE';

  const priorityColor = isCritical
    ? '#D93025'
    : isModerate
    ? '#F29900'
    : '#188038';

  const priorityBg = isCritical
    ? '#FCE8E6'
    : isModerate
    ? '#FEF7E0'
    : '#E6F4EA';

  // Toggle Doctor's Voice Prescription Recording
  const handleSaveEdits = (): void => {
    const parsedAge = parseInt(editAge, 10);
    updateActiveTriageCard({
      ...activeTriageCard,
      patient_name: editName.trim() || null,
      patient_age: !isNaN(parsedAge) ? parsedAge : null,
      primary_symptom: editSymptom.trim() || primary_symptom,
      duration: editDuration.trim() || null,
      self_medication_history: editSelfMed.trim() || 'None',
	  clinical_summary: editSummary.trim() || clinical_summary,
    });
    setIsEditing(false);
  };
  
  const handleTogglePrescriptionVoice = async (): Promise<void> => {
    if (!isRecordingRx) {
      try {
        await startPatientAudioRecording();
        setIsRecordingRx(true);
      } catch (err) {
        console.error('Failed to start prescription recording:', err);
        Alert.alert('Mic Error', 'Could not start prescription recording.');
      }
    } else {
      try {
        setIsRecordingRx(false);
        const savedRxAudioUri = await stopPatientAudioRecording();
        await submitDoctorVoicePrescription(savedRxAudioUri);
      } catch (err) {
        console.error('Failed to stop/upload prescription:', err);
        Alert.alert('Error', 'Failed to process voice prescription.');
      }
    }
  };

  return (
    <ScrollView 
		contentContainerStyle={styles.container} 
		keyboardShouldPersistTaps="handled"
	>
      {/* Top Priority Banner */}
	  <View style={styles.topRow}>
      <View
        style={[
          styles.priorityBadge,
          { backgroundColor: priorityBg, borderColor: priorityColor },
        ]}
      >
        <Text style={[styles.priorityText, { color: priorityColor }]}>
          {isCritical ? '🚨 URGENT: ' : '📋 PRIORITY: '}
          {severity || 'MILD'}
        </Text>
      </View>
	  
	  <TouchableOpacity
          style={[
            styles.editToggleBtn,
            isEditing ? styles.saveBtnColor : styles.editBtnColor,
          ]}
          onPress={isEditing ? handleSaveEdits : () => setIsEditing(true)}
        >
          <Text 
			style={[
				styles.editToggleText,
				isEditing && { color: '#FFFFFF' },
			]}
		  >									 
            {isEditing ? '✅ Save' : '✏️ Edit'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Clinical Card */}
      <View style={[styles.card, { borderLeftColor: priorityColor }]}>
        <View style={styles.demographicsRow}>
          <View style={[styles.demoBox, { marginRight: 8 }]}>
            <Text style={styles.label}>PATIENT NAME</Text>
			{isEditing ? (
              <TextInput
                style={styles.input}
                value={editName}
                onChangeText={setEditName}
                placeholder="Enter patient name"
              />
            ) : (
            <Text style={styles.demoValue}>
              {patient_name && patient_name.toLowerCase() !== 'null'
                ? patient_name
                : 'Not specified'}
            </Text>
			)}
          </View>
          <View style={styles.demoBox}>
            <Text style={styles.label}>AGE</Text>
			{isEditing ? (
              <TextInput
                style={styles.input}
                value={editAge}
                onChangeText={setEditAge}
                keyboardType="numeric"
                placeholder="Age"
              />
            ) : (
            <Text style={styles.demoValue}>
              {patient_age ? `${patient_age} yrs` : 'Not specified'}
            </Text>
			)}
          </View>
        </View>

        <View style={styles.divider} />

        <Text style={styles.label}>PRIMARY SYMPTOM / CHIEF COMPLAINT</Text>
		{isEditing ? (
          <TextInput
            style={[styles.input, { minHeight: 60 }]}
            value={editSymptom}
            onChangeText={setEditSymptom}
            placeholder="Correct primary symptom"
			multiline
          />
        ) : (
        <Text style={styles.symptomTitle}>
          {primary_symptom || 'General Unspecified Pain'}
        </Text>
		)}

        <Text style={styles.label}>DURATION</Text>
		{isEditing ? (
          <TextInput
            style={styles.input}
            value={editDuration}
            onChangeText={setEditDuration}
            placeholder="e.g., 2 days"
          />
        ) : (
        <Text style={styles.valueText}>{duration || 'Not mentioned'}</Text>
		)}

        {red_flags && red_flags.length > 0 && (
          <View style={styles.redFlagBox}>
            <Text style={styles.redFlagHeader}>⚠️ RED FLAGS DETECTED</Text>
            {red_flags.map((flag: string, index: number) => (
              <Text key={index} style={styles.redFlagItem}>
                • {flag}
              </Text>
            ))}
          </View>
        )}

        <Text style={styles.label}>PRIOR SELF-MEDICATION / HOME REMEDIES</Text>
		{isEditing ? (
          <TextInput
            style={styles.input}
            value={editSelfMed}
            onChangeText={setEditSelfMed}
            placeholder="e.g., Dolo 650"
          />
        ) : (
        <View style={styles.medBox}>
          <Text style={styles.medText}>
            {self_medication_history && self_medication_history !== 'None'
              ? self_medication_history
              : 'No prior self-medication reported'}
          </Text>
        </View>
		)}

        {translatedTranscript ? (
          <>
            <Text style={styles.label}>SPOKEN INPUT (AI TRANSLATED)</Text>
            <View style={styles.medBox}>
              <Text style={[styles.medText, { fontStyle: 'italic' }]}>
                "{translatedTranscript}"
              </Text>
            </View>
          </>
        ) : null}

        <Text style={styles.label}>CLINICAL NOTE FOR DOCTOR</Text>
		{isEditing ? (
          <TextInput
            style={[styles.input, { minHeight: 80 }]}
            value={editSummary}
            onChangeText={setEditSummary}
            placeholder="Edit clinical summary"
            multiline
          />
        ) : (
        <View style={styles.summaryBox}>
          <Text style={styles.summaryText}>{clinical_summary}</Text>
        </View>
		)}
		
        {/* Smart Follow-Up Questions for Health Worker */}
        {recommended_followup_questions &&
          recommended_followup_questions.length > 0 && (
            <View style={styles.followupBox}>
              <Text style={styles.followupHeader}>
                ❓ RECOMMENDED FOLLOW-UP QUESTIONS FOR HEALTH WORKER
              </Text>
              {recommended_followup_questions.map((q: string, idx: number) => (
                <Text key={idx} style={styles.followupItem}>
                  {idx + 1}. {q}
                </Text>
              ))}
            </View>
          )}
      </View>
      {/* Doctor Voice-to-Prescription Button */}
      <TouchableOpacity
        style={[
          styles.rxButton,
          isRecordingRx
            ? { backgroundColor: '#D93025' }
            : { backgroundColor: '#188038' },
        ]}
        onPress={handleTogglePrescriptionVoice}
        disabled={isPrescribing}
      >
        {isPrescribing ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.nextButtonText}>
            {isRecordingRx
              ? '🛑 Stop & Generate Prescription'
              : '🩺 Doctor: Dictate Prescription'}
          </Text>
        )}
      </TouchableOpacity>

      {/* Generated Digital Prescription Card */}
      {prescription && (
        <View style={styles.rxCard}>
          <Text style={styles.rxTitle}>💊 DIGITAL PRESCRIPTION (Rx)</Text>
          <Text style={styles.rxDiagnosis}>
            Impression: {prescription.diagnosis_impression}
          </Text>

          {prescription.medications.map((med, i) => (
            <View key={i} style={styles.medRow}>
              <Text style={styles.medName}>• {med.medicine_name}</Text>
              <Text style={styles.medDose}>
                {med.dosage_timing} — ({med.duration})
              </Text>
            </View>
          ))}

          <Text style={styles.rxAdviceTitle}>Advice & Follow-up:</Text>
          {prescription.care_advice.map((tip, i) => (
            <Text key={i} style={styles.rxTip}>
              • {tip}
            </Text>
          ))}
          <Text style={styles.rxFollowup}>
            📅 {prescription.followup_instruction}
          </Text>
        </View>
      )}

      {/* Action Button to Register Next Patient */}
      <TouchableOpacity style={styles.nextButton} onPress={resetIntakeDesk}>
        <Text style={styles.nextButtonText}>🎙️ Register Next Patient</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    backgroundColor: '#F5F7FA',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 16,
    color: '#5F6368',
    marginBottom: 20,
  },
  priorityBadge: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    marginBottom: 16,
    alignItems: 'center',
  },
  priorityText: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    borderLeftWidth: 8,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    marginBottom: 20,
  },
  demographicsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  demoBox: {
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: '#E8EAED',
    marginVertical: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5F6368',
    marginTop: 12,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  demoValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#202124',
  },
  symptomTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 4,
  },
  valueText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  redFlagBox: {
    backgroundColor: '#FCE8E6',
    borderRadius: 8,
    padding: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#F6AEA9',
  },
  redFlagHeader: {
    fontSize: 13,
    fontWeight: '800',
    color: '#C5221F',
    marginBottom: 6,
  },
  redFlagItem: {
    fontSize: 15,
    fontWeight: '600',
    color: '#A50E0E',
    marginBottom: 2,
  },
  medBox: {
    backgroundColor: '#F8F9FA',
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E8EAED',
  },
  medText: {
    fontSize: 15,
    color: '#202124',
    fontWeight: '500',
  },
  summaryBox: {
    backgroundColor: '#E8F0FE',
    padding: 12,
    borderRadius: 8,
    marginTop: 4,
  },
  summaryText: {
    fontSize: 15,
    color: '#174EA6',
    lineHeight: 22,
    fontWeight: '500',
  },
  followupBox: {
    backgroundColor: '#FEF7E0',
    borderRadius: 8,
    padding: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#FDE293',
  },
  followupHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B06000',
    marginBottom: 6,
  },
  followupItem: {
    fontSize: 14,
    fontWeight: '600',
    color: '#5F370E',
    marginBottom: 4,
  },
  rxButton: {
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 16,
    elevation: 2,
  },
  rxCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 18,
    borderWidth: 2,
    borderColor: '#188038',
    marginBottom: 20,
  },
  rxTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#188038',
    marginBottom: 8,
  },
  rxDiagnosis: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  medRow: {
    marginBottom: 8,
    paddingLeft: 6,
  },
  medName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
  },
  medDose: {
    fontSize: 14,
    color: '#4B5563',
  },
  rxAdviceTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    marginTop: 8,
  },
  rxTip: {
    fontSize: 14,
    color: '#374151',
    marginTop: 2,
  },
  rxFollowup: {
    fontSize: 14,
    fontWeight: '700',
    color: '#174EA6',
    marginTop: 10,
  },
  nextButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
    elevation: 2,
    marginBottom: 24,
  },
  nextButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  input: { borderWidth: 1, borderColor: '#007AFF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 16, color: '#111827', backgroundColor: '#F8FAFC' },
  editToggleBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  editBtnColor: { backgroundColor: '#E8EAED' },
  saveBtnColor: { backgroundColor: '#188038' },
  editToggleText: { fontSize: 14, fontWeight: '700', color: '#111827' },
});