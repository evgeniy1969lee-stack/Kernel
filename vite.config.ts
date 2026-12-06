import { defineConfig } from 'vite';

export default defineConfig({
  // Pages: '/Kernel/'. Для APK (Capacitor) сборка с VITE_BASE=./
  base: process.env.VITE_BASE ?? '/Kernel/',
});
