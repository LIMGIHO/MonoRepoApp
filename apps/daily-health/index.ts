import './src/initFirebase'; // Must be the first import to ensure config is loaded
import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
