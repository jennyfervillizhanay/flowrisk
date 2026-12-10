import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({ plugins:[react(),tailwindcss()],build:{rollupOptions:{output:{manualChunks:{graphs:['@xyflow/react'],charts:['recharts']}}}},server:{port:5193,strictPort:true,proxy:{'/api':process.env.API_TARGET??'http://127.0.0.1:8093'}} });