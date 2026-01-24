// Reexport the native module. On web, it will be resolved to PipAndroidModule.web.ts
// and on native platforms to PipAndroidModule.ts
export { default } from './src/PipAndroidModule';
export { default as PipAndroidView } from './src/PipAndroidView';
export * from  './src/PipAndroid.types';
