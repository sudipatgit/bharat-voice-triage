import React, { useState, useContext } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  PermissionsAndroid,
  Platform,
  Alert,
} from 'react-native';
import { TriageContext } from '../context/TriageContext';
import {
  startPatientAudioRecording,
  stopPatientAudioRecording,
} from '../services/AudioService';

export default function TriageScreen(): React.JSX.Element {
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Tap Microphone to begin registration'
  );

  // Pull global processing state and submission handler from TriageContext
  const { isProcessing, globalStatus, submitPatientVoiceIntake,patientQueue, selectPatientFromQueue } =
    useContext(TriageContext);

  // Request runtime Android microphone permissions cleanly
  const requestMicrophonePermission = async (): Promise<boolean> => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Microphone Permission',
            message:
              'This app needs access to your microphone to record patient symptoms.',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn('Permission check error:', err);
        return false;
      }
    }
    return true;
  };

  // Start Native Audio Recording via RNFS Sandbox
  const handleStartRecording = async (): Promise<void> => {
    const hasPermission = await requestMicrophonePermission();
    if (!hasPermission) {
      Alert.alert(
        'Permission Denied',
        'Microphone access is mandatory for voice triage.'
      );
      return;
    }

    try {
      await startPatientAudioRecording();
      setIsRecording(true);
      setStatusMessage('Listening to patient... Speak naturally.');
    } catch (error) {
      console.error('Failed to start native recording:', error);
      Alert.alert('Recording Error', 'Could not initialize audio hardware.');
    }
  };

  // Stop Recording and Hand Off to Context (Online Upload or Offline Queue)
  const handleStopRecording = async (): Promise<void> => {
    if (!isRecording) return;

    try {
      setIsRecording(false);
      setStatusMessage('Analyzing symptoms via AI...');

      const savedLocalUri: string = await stopPatientAudioRecording();

      // Context handles online API dispatch OR offline RNFS queuing automatically
      await submitPatientVoiceIntake(savedLocalUri);
    } catch (error) {
      console.error('Failed to stop or process recording:', error);
      setStatusMessage('Error capturing audio. Please try again.');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.header}>Intake Triage Desk</Text>
      <Text style={styles.subHeader}>
        {isProcessing ? globalStatus : statusMessage}
      </Text>

      {/* Primary Central Circular Microphone Button */}
      <TouchableOpacity
        style={[
          styles.micButton,
          isRecording ? styles.recordingActive : styles.recordingIdle,
        ]}
        onPress={isRecording ? handleStopRecording : handleStartRecording}
        disabled={isProcessing}
        activeOpacity={0.8}
      >
        {isProcessing ? (
          <ActivityIndicator size="large" color="#FFFFFF" />
        ) : (
          <Text style={styles.micText}>
            {isRecording ? '🛑 STOP' : '🎙️ START'}
          </Text>
        )}
      </TouchableOpacity>

      {/* Pull `patientQueue` and `selectPatientFromQueue` from useContext(TriageContext) */}

      {patientQueue.length > 0 && (
        <View style={styles.queueSection}>
          <Text style={styles.queueHeader}>
            🏥 Clinic Priority Queue ({patientQueue.length})
          </Text>
          {patientQueue.map((item, idx) => {
            const badgeColor =
              item.severity === 'CRITICAL'
                ? '#D93025'
                : item.severity === 'MODERATE'
                ? '#F29900'
                : '#188038';
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.queueCard, { borderLeftColor: badgeColor }]}
                onPress={() => selectPatientFromQueue(item)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.queueName}>
                    #{idx + 1} {item.patient_name || 'Unnamed Patient'}{' '}
                    {item.patient_age ? `(${item.patient_age}y)` : ''}
                  </Text>
                  <Text style={styles.queueSymptom}>
                    {item.primary_symptom}
                  </Text>
                </View>
                <View
                  style={[styles.queueBadge, { backgroundColor: badgeColor }]}
                >
                  <Text style={styles.queueBadgeText}>{item.severity}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Helpful Visual Hint for Clinic Workers */}
      <View style={styles.hintBox}>
        <Text style={styles.hintTitle}>💡 Quick Prompt Guide</Text>
        <Text style={styles.hintText}>
          Speak patient name, age, main symptoms, duration, and any medicine
          already taken in Hindi, English, or any regional language.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 24,
    backgroundColor: '#FAFAFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    fontSize: 28,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
    textAlign: 'center',
  },
  subHeader: {
    fontSize: 16,
    color: '#4B5563',
    marginBottom: 48,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  micButton: {
    width: 160,
    height: 160,
    borderRadius: 80,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    marginBottom: 48,
  },
  recordingIdle: {
    backgroundColor: '#007AFF',
  },
  recordingActive: {
    backgroundColor: '#FF3B30',
    borderWidth: 6,
    borderColor: '#FFD6D4',
  },
  micText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 20,
    letterSpacing: 1,
  },
  hintBox: {
    backgroundColor: '#EFF6FF',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    width: '100%',
  },
  hintTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E40AF',
    marginBottom: 4,
  },
  hintText: {
    fontSize: 14,
    color: '#1E3A8A',
    lineHeight: 20,
  },
  queueSection: { width: '100%', marginTop: 28 },
  queueHeader: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 10,
  },
  queueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 10,
    borderLeftWidth: 6,
    marginBottom: 10,
    elevation: 2,
  },
  queueName: { fontSize: 16, fontWeight: '700', color: '#1F2937' },
  queueSymptom: { fontSize: 14, color: '#6B7280', marginTop: 2 },
  queueBadge: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 6 },
  queueBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
