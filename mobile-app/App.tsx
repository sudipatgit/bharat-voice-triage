import React, { useContext, useEffect } from 'react';
import {
  StyleSheet,
  StatusBar,
  View,
  Text,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import RNBootSplash from 'react-native-bootsplash';
import { TriageProvider, TriageContext } from './src/context/TriageContext';
import TriageScreen from './src/screens/TriageScreen';
import PatientCardScreen from './src/screens/PatientCardScreen';

function MainAppNavigator(): React.JSX.Element {
  const { currentScreen, isOnline, pendingQueueCount } =
    useContext(TriageContext);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />

      <View
        style={[
          styles.networkBanner,
          isOnline ? styles.onlineColor : styles.offlineColor,
        ]}
      >
        <Text style={styles.bannerText}>
          Clinic Node Status:{' '}
          {isOnline
            ? '🟢 Connected (Cloud AI Live)'
            : '🔴 Offline (Local Queue Enabled)'}
          {pendingQueueCount > 0 ? ` | [${pendingQueueCount} Pending Records]` : ''}
        </Text>
      </View>

      {currentScreen === 'Screen1' ? <TriageScreen /> : <PatientCardScreen />}
    </SafeAreaView>
  );
}

export default function App(): React.JSX.Element {

  useEffect(() => {
    RNBootSplash.hide({ fade: true });
  }, []);

  return (
    <SafeAreaProvider>
      <TriageProvider>
        <MainAppNavigator />
      </TriageProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFAFA',
  },
  networkBanner: {
    width: '100%',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineColor: {
    backgroundColor: '#E4F8EA',
  },
  offlineColor: {
    backgroundColor: '#FFEBEB',
  },
  bannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333333',
  },
});
