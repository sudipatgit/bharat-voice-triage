import AudioRecorderPlayer, {
  RecordBackType,
} from 'react-native-nitro-sound';
import RNFS from 'react-native-fs';
import { Platform } from 'react-native';
import { TriageApiResponse, PrescriptionApiResponse  } from '../types/triage';
import { API_BASE_URL } from '../constants';

const formatUploadUri = (uri: string): string =>
  uri.startsWith('file://') ? uri : `file://${uri}`;

/**
 * Initiates the audio recording hardware and caches the file privately inside app storage.
 */
export const startPatientAudioRecording = async (): Promise<string> => {
  AudioRecorderPlayer.removeRecordBackListener();
  
  const fileName = `intake_${Date.now()}.mp4`;
  const safeAppStoragePath = `${RNFS.CachesDirectoryPath}/${fileName}`;

  // const platformNormalizedPath =
  //   Platform.OS === 'android'
  //     ? `file://${safeAppStoragePath}`
  //     : safeAppStoragePath;

  // console.log('Targeting isolated internal app storage:', platformNormalizedPath);

  // Calling directly on the AudioRecorderPlayer singleton instance
  const recordUri: string = await AudioRecorderPlayer.startRecorder(
    safeAppStoragePath
  );

  AudioRecorderPlayer.addRecordBackListener((_e: RecordBackType) => {
    return;
  });

  return recordUri;
};

/**
 * Stops the recording session and cleans up native event listeners.
 */
export const stopPatientAudioRecording = async (): Promise<string> => {
  const finalLocalUri: string = await AudioRecorderPlayer.stopRecorder();
  AudioRecorderPlayer.removeRecordBackListener();

  console.log('Recording finalized in secure storage:', finalLocalUri);
  return finalLocalUri;
};

/**
 * Packages the local cached voice file and uploads it to the Node.js backend.
 */
export const uploadTriageVoicePayload = async (
  localFileUri: string
): Promise<TriageApiResponse> => {
  const uploadFormData = new FormData();
  uploadFormData.append('audio', {
    uri: formatUploadUri(localFileUri),
    name: `patient_intake_${Date.now()}.mp4`,
    type: 'audio/mp4',
  } as unknown as Blob);

  const response = await fetch(`${API_BASE_URL}/api/triage-voice`, {
    method: 'POST',
    body: uploadFormData,
    headers: { Accept: 'application/json', 'Content-Type': 'multipart/form-data' },
  });

  if (!response.ok) throw new Error(`Server error: ${response.status}`);
  return response.json();
};

export const uploadPrescriptionVoicePayload = async (
  localFileUri: string
): Promise<PrescriptionApiResponse> => {
  const uploadFormData = new FormData();
  uploadFormData.append('audio', {
    uri: formatUploadUri(localFileUri),
    name: `doctor_rx_${Date.now()}.mp4`,
    type: 'audio/mp4',
  } as unknown as Blob);

  const response = await fetch(`${API_BASE_URL}/api/prescribe-voice`, {
    method: 'POST',
    body: uploadFormData,
    headers: { Accept: 'application/json', 'Content-Type': 'multipart/form-data' },
  });

  if (!response.ok) throw new Error(`Server error: ${response.status}`);
  return response.json();
};
