import React, {
  createContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from 'react';
import { Alert } from 'react-native';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import RNFS from 'react-native-fs';
import {
  uploadTriageVoicePayload,
  uploadPrescriptionVoicePayload,
} from '../services/AudioService';
import {
  ActiveScreen,
  TriageCardData,
  TriageSeverity,
} from '../types/triage';

interface TriageContextType {
  currentScreen: ActiveScreen;
  setCurrentScreen: React.Dispatch<React.SetStateAction<ActiveScreen>>;
  activeTriageCard: TriageCardData | null;
  patientQueue: TriageCardData[];
  globalStatus: string;
  isProcessing: boolean;
  isPrescribing: boolean;
  isOnline: boolean;
  pendingQueueCount: number;
  submitPatientVoiceIntake: (localAudioUri: string) => Promise<void>;
  selectPatientFromQueue: (card: TriageCardData) => void;
  submitDoctorVoicePrescription: (localAudioUri: string) => Promise<void>;
  resetIntakeDesk: () => void;
  updateActiveTriageCard: (updatedCard: TriageCardData) => void;
}

export const TriageContext = createContext<TriageContextType>(
  {} as TriageContextType
);

const QUEUE_DIR = `${RNFS.CachesDirectoryPath}/offline_triage_queue`;

const SEVERITY_WEIGHT: Record<TriageSeverity, number> = {
  CRITICAL: 1,
  MODERATE: 2,
  MILD: 3,
};

interface TriageProviderProps {
  children: ReactNode;
}

interface OfflineRecordMetadata {
  timestamp: number;
  audioPath: string;
}

export const TriageProvider: React.FC<TriageProviderProps> = ({ children }) => {
  const [currentScreen, setCurrentScreen] = useState<ActiveScreen>('Screen1');
  const [activeTriageCard, setActiveTriageCard] =
    useState<TriageCardData | null>(null);
  const [patientQueue, setPatientQueue] = useState<TriageCardData[]>([]);
  const [globalStatus, setGlobalStatus] = useState<string>(
    'Ready for patient intake'
  );
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isPrescribing, setIsPrescribing] = useState<boolean>(false);

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);
  const isSyncingRef = useRef<boolean>(false);

  // Add and sort patients automatically by severity (CRITICAL -> MODERATE -> MILD)
  const addPatientToSortedQueue = useCallback(
    (newRecord: TriageCardData): void => {
      setPatientQueue((prev) =>
        [newRecord, ...prev].sort(
          (a, b) =>
            (SEVERITY_WEIGHT[a.severity] || 99) -
            (SEVERITY_WEIGHT[b.severity] || 99)
        )
      );
    },
    []
  );

  const updateActiveTriageCard = (updatedCard: TriageCardData): void => {
    setActiveTriageCard(updatedCard);
    setPatientQueue(prev =>
      prev.map(item => (item.id === updatedCard.id ? updatedCard : item)),
    );
  };


  const updateQueueCount = useCallback(async (): Promise<void> => {
    try {
      const files = await RNFS.readDir(QUEUE_DIR);
      const metaFiles = files.filter((f) => f.name.endsWith('.json'));
      setPendingQueueCount(metaFiles.length);
    } catch {
      setPendingQueueCount(0);
    }
  }, []);

  useEffect(() => {
    const initQueueDir = async (): Promise<void> => {
      try {
        const exists = await RNFS.exists(QUEUE_DIR);
        if (!exists) {
          await RNFS.mkdir(QUEUE_DIR);
        }
        await updateQueueCount();
      } catch (err) {
        console.error('Failed to initialize queue directory:', err);
      }
    };
    initQueueDir();
  }, [updateQueueCount]);

  const processOfflineQueue = useCallback(async (): Promise<void> => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;

    try {
      const files = await RNFS.readDir(QUEUE_DIR);
      const metaFiles = files
        .filter((f) => f.name.endsWith('.json'))
        .sort((a, b) => a.name.localeCompare(b.name));

      if (metaFiles.length === 0) {
        isSyncingRef.current = false;
        return;
      }

      setGlobalStatus(`Syncing ${metaFiles.length} offline patient records...`);

      for (const metaFile of metaFiles) {
        const metaContent = await RNFS.readFile(metaFile.path, 'utf8');
        const { audioPath }: OfflineRecordMetadata = JSON.parse(metaContent);

        if (await RNFS.exists(audioPath)) {
          try {
            const serverPayload = await uploadTriageVoicePayload(audioPath);
            if (serverPayload && serverPayload.success) {
              const syncedCard: TriageCardData = {
                ...serverPayload.triageCard,
                id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
                timestamp: new Date().toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                translatedTranscript: serverPayload.translatedTranscript,
              };
              addPatientToSortedQueue(syncedCard);
            }

            await RNFS.unlink(audioPath);
            await RNFS.unlink(metaFile.path);
            console.log(`Successfully synced offline intake: ${metaFile.name}`);
          } catch (uploadError) {
            console.warn(
              `Sync retry failed for file: ${metaFile.name}. Postponing.`,
              uploadError
            );
            break;
          }
        } else {
          await RNFS.unlink(metaFile.path);
        }
      }
    } catch (err) {
      console.error('Error processing sync execution loop:', err);
    } finally {
      isSyncingRef.current = false;
      await updateQueueCount();
      setGlobalStatus('Ready for patient intake');
    }
  }, [addPatientToSortedQueue, updateQueueCount]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      const online =
        Boolean(state.isConnected) && state.isInternetReachable !== false;
      setIsOnline(online);

      if (online) {
        console.log('Clinic Network RESTORED. Flushing sync buffer...');
        processOfflineQueue();
      } else {
        console.log('Clinic Network OFFLINE. Local fallback active.');
      }
    });
    return () => unsubscribe();
  }, [processOfflineQueue]);

  const queueSessionLocally = async (audioPath: string): Promise<void> => {
    try {
      setGlobalStatus('Offline: Saving record locally...');
      const sessionTimestamp = Date.now();
      const metaPath = `${QUEUE_DIR}/record_${sessionTimestamp}.json`;

      const payloadMetaDescriptor: OfflineRecordMetadata = {
        timestamp: sessionTimestamp,
        audioPath,
      };

      await RNFS.writeFile(
        metaPath,
        JSON.stringify(payloadMetaDescriptor),
        'utf8'
      );
      await updateQueueCount();

      setGlobalStatus(
        'Patient intake queued locally. Will sync automatically.'
      );
      Alert.alert(
        'Offline Mode Active',
        'Network offline. Patient recording safely queued locally in clinic storage.'
      );
    } catch (err) {
      console.error('Fatal file system storage failure:', err);
      setGlobalStatus('Local storage error.');
    }
  };

  const submitPatientVoiceIntake = async (
    localAudioUri: string
  ): Promise<void> => {
    if (!localAudioUri) return;

    setIsProcessing(true);
    setGlobalStatus('Analyzing audio payload...');

    if (isOnline) {
      try {
        const serverPayload = await uploadTriageVoicePayload(localAudioUri);
        if (serverPayload && serverPayload.success) {
          const fullCard: TriageCardData = {
            ...serverPayload.triageCard,
            id: Date.now().toString(),
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            translatedTranscript: serverPayload.translatedTranscript,
          };

          setActiveTriageCard(fullCard);
          addPatientToSortedQueue(fullCard);
          setGlobalStatus('Triage mapping complete');
          setCurrentScreen('Screen2');
        } else {
          setGlobalStatus('Failed processing engine metadata.');
        }
      } catch (err) {
        console.error(
          'Online upload failed, falling back to offline queue storage:',
          err
        );
        await queueSessionLocally(localAudioUri);
      } finally {
        setIsProcessing(false);
      }
    } else {
      await queueSessionLocally(localAudioUri);
      setIsProcessing(false);
    }
  };

  const selectPatientFromQueue = (card: TriageCardData): void => {
    setActiveTriageCard(card);
    setCurrentScreen('Screen2');
  };

  const submitDoctorVoicePrescription = async (
    localAudioUri: string
  ): Promise<void> => {
    if (!activeTriageCard || !localAudioUri) return;
    setIsPrescribing(true);

    try {
      const rxResponse = await uploadPrescriptionVoicePayload(localAudioUri);
      if (rxResponse && rxResponse.success) {
        const updatedCard: TriageCardData = {
          ...activeTriageCard,
          prescription: rxResponse.prescription,
        };
        setActiveTriageCard(updatedCard);
        setPatientQueue((prev) =>
          prev.map((item) => (item.id === updatedCard.id ? updatedCard : item))
        );
      }
    } catch (err) {
      console.error('Prescription generation error:', err);
      Alert.alert(
        'Prescription Error',
        'Could not generate prescription. Please check your connection and try again.'
      );
    } finally {
      setIsPrescribing(false);
    }
  };

  const resetIntakeDesk = (): void => {
    setActiveTriageCard(null);
    setCurrentScreen('Screen1');
    setGlobalStatus('Ready for patient intake');
  };

  return (
    <TriageContext.Provider
      value={{
        currentScreen,
        setCurrentScreen,
        activeTriageCard,
        patientQueue,
        globalStatus,
        isProcessing,
        isPrescribing,
        isOnline,
        pendingQueueCount,
        submitPatientVoiceIntake,
        selectPatientFromQueue,
        submitDoctorVoicePrescription,
        resetIntakeDesk,
        updateActiveTriageCard
      }}
    >
      {children}
    </TriageContext.Provider>
  );
};
