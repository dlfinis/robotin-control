import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'path';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3456',
        changeOrigin: true,
      },
    },
    // Enable HMR with overlay for errors
    hmr: {
      overlay: true,
    },
    // Auto-open browser
    open: false,
    // Optimize deps on startup
    preTransformRequests: true,
  },
  build: {
    // Modern ES target for better performance
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
    
    // Use Oxc minifier for faster builds (Vite 6+)
    minify: 'oxc',
    
    // CSS optimizations
    cssCodeSplit: true,
    cssMinify: true,
    
    // Asset handling
    assetsInlineLimit: 4096,
    
    // Chunk size warning
    chunkSizeWarningLimit: 500,
    
    // Rollup options for optimized code splitting
    rollupOptions: {
      output: {
        manualChunks: {
          // Core Vue ecosystem
          'vue-vendor': ['vue', 'vue-router', 'pinia'],
          // UI components
          'ui-core': ['primevue'],
          'ui-themes': ['@primeuix/themes'],
          // Utilities
          'utils': ['marked', 'dompurify', 'axios'],
          // Data fetching
          'query': ['@tanstack/vue-query'],
        },
        // Naming conventions for cache busting
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          const info = assetInfo.name || '';
          if (/\.css$/.test(info)) {
            return 'assets/css/[name]-[hash][extname]';
          }
          if (/\.png$|\.jpg$|\.jpeg$|\.gif$|\.svg$|\.webp$/.test(info)) {
            return 'assets/images/[name]-[hash][extname]';
          }
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
  // Optimize dependencies for faster dev startup
  optimizeDeps: {
    include: [
      'vue',
      'vue-router',
      'pinia',
      'primevue',
      'primeicons',
      'marked',
      'dompurify',
      'axios',
      '@tanstack/vue-query',
    ],
    // Exclude heavy native dependencies
    exclude: ['cytoscape'],
  },
  // Preview server config
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: 'http://localhost:3456',
        changeOrigin: true,
      },
    },
  },
  // ESBuild options for JSX and TS
  esbuild: {
    target: 'es2022',
    jsx: 'transform',
  },
});
