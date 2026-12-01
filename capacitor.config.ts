import type { CapacitorConfig } from '@capacitor/cli';

// The Android app wraps the same web build (dist/). The appId is the Play Store
// package name and cannot change once the app is published.
const config: CapacitorConfig = {
  appId: 'com.peakbali.peakmagic',
  appName: 'Peak Magic',
  webDir: 'dist',
  android: { backgroundColor: '#0b0806' },
};

export default config;
