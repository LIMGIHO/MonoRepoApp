import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';

import { firebase } from '@packages/lib';
import { firebaseConfig } from './src/config/firebaseConfig';
import App from './App';

// Initialize Firebase with the specific configuration for this app
firebase.initializeFirebase(firebaseConfig);

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
