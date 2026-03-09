/**
 * PM2 Configuration for Robotin-Control
 * 
 * Usage:
 *   pm2 start ecosystem.config.js              # Start production
 *   pm2 start ecosystem.config.js --env dev    # Start development
 *   pm2 reload ecosystem.config.js             # Zero-downtime reload
 *   pm2 stop ecosystem.config.js               # Stop all
 *   pm2 delete ecosystem.config.js             # Delete all
 *   pm2 logs robotin-control                   # View logs
 *   pm2 monit                                  # Monitor
 */
module.exports = {
  apps: [
    {
      name: 'robotin-control',
      script: './src/main.ts',
      interpreter: 'bun',
      
      // Instances & Mode
      instances: 1,           // Change to 'max' for cluster mode
      exec_mode: 'fork',      // 'fork' for Bun, 'cluster' for Node
      
      // Environment Variables
      env: {
        NODE_ENV: 'development',
        PORT: 3456,
        LOG_LEVEL: 'debug',
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3456,
        LOG_LEVEL: 'info',
      },
      
      // Logging
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      combine_logs: true,
      
      // Process Management
      max_memory_restart: '1G',
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: '10s',
      
      // Watch Mode (dev only)
      watch: false,           // Enable with --env dev
      ignore_watch: [
        'node_modules',
        'logs',
        'data',
        'dist',
        'web',
        '.git',
        '*.log',
      ],
      
      // Auto-restart
      autorestart: true,
      
      // Graceful shutdown
      kill_timeout: 5000,
      listen_timeout: 10000,
      
      // Health monitoring
      // pm2 will restart if health check fails 3 times
      // health_check_grace_period: 30000,
    },
    
    // Optional: Separate worker process for heavy tasks
    // {
    //   name: 'robotin-worker',
    //   script: './src/worker.ts',
    //   interpreter: 'bun',
    //   instances: 1,
    //   exec_mode: 'fork',
    //   env: {
    //     NODE_ENV: 'production',
    //   },
    // },
  ],
  
  // Deployment configuration (optional)
  deploy: {
    production: {
      user: 'deploy',
      host: ['your-server.com'],
      ref: 'origin/main',
      repo: 'git@github.com:your-repo/robotin-control.git',
      path: '/opt/robotin-control',
      'post-deploy': 'bun install && bun run build && pm2 reload ecosystem.config.js --env production',
    },
  },
};
