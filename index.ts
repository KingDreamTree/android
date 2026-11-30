// Must stay the first import: holds the native splash before anything else evaluates.
import './src/boot/splash';
import { registerRootComponent } from 'expo';
import App from './App';
registerRootComponent(App);
