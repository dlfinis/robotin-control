#!/usr/bin/env bun
/**
 * RoboRAG Startup Script
 * 
 * Usage:
 *   bun start.ts           # Start both API and Web
 *   bun start.ts api       # Start only API
 *   bun start.ts web       # Start only Web
 *   bun start.ts --port=3001  # Custom API port
 */

import { spawn } from 'child_process';
import { argv, exit } from 'process';

const args = argv.slice(2);
const portArg = args.find(arg => arg.startsWith('--port='));
const API_PORT = portArg ? parseInt(portArg.split('=')[1]) : 3456;
const WEB_PORT = 5173;

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
};

function log(message: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function startAPI(): ReturnType<typeof spawn> {
  log('🚀 Starting API Server...', 'green');
  log(`   Port: ${API_PORT}`, 'cyan');
  
  const proc = spawn('bun', ['run', 'src/api/simple-server.ts'], {
    stdio: 'pipe',
    env: { ...process.env, FORCE_COLOR: '1' },
  });
  
  proc.stdout.on('data', (data) => {
    process.stdout.write(`${colors.green}[API]${colors.reset} ${data}`);
  });
  
  proc.stderr.on('data', (data) => {
    process.stderr.write(`${colors.yellow}[API]${colors.reset} ${data}`);
  });
  
  return proc;
}

function startWeb(): ReturnType<typeof spawn> {
  log('⚡ Starting Web Dev Server...', 'magenta');
  log(`   URL: http://localhost:${WEB_PORT}`, 'cyan');
  
  const proc = spawn('bun', ['run', 'dev'], {
    cwd: './web',
    stdio: 'pipe',
    env: { ...process.env, FORCE_COLOR: '1', VITE_API_URL: `http://localhost:${API_PORT}` },
  });
  
  proc.stdout.on('data', (data) => {
    process.stdout.write(`${colors.magenta}[WEB]${colors.reset} ${data}`);
  });
  
  proc.stderr.on('data', (data) => {
    process.stderr.write(`${colors.yellow}[WEB]${colors.reset} ${data}`);
  });
  
  return proc;
}

function showHelp() {
  console.log(`
${colors.bright}RoboRAG Startup Script${colors.reset}

Usage:
  bun start.ts [command] [options]

Commands:
  (none)      Start both API and Web
  api         Start only API server
  web         Start only Web dev server

Options:
  --port=N    Set API port (default: 3000)

Examples:
  bun start.ts              # Start everything
  bun start.ts api          # API only
  bun start.ts web          # Web only
  bun start.ts --port=3001  # Custom API port
`);
}

// Main
const command = args[0];

if (command === '--help' || command === '-h') {
  showHelp();
  exit(0);
}

log(`
${colors.bright}╔══════════════════════════════════════╗
║         🤖 RoboRAG System            ║
╚══════════════════════════════════════╝${colors.reset}
`, 'cyan');

const processes: ReturnType<typeof spawn>[] = [];

function shutdown() {
  log('\n👋 Shutting down...', 'yellow');
  processes.forEach(p => p.kill());
  exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (command === 'api') {
  const api = startAPI();
  processes.push(api);
} else if (command === 'web') {
  const web = startWeb();
  processes.push(web);
} else {
  // Start both
  const api = startAPI();
  processes.push(api);
  
  // Wait a bit for API to start
  setTimeout(() => {
    const web = startWeb();
    processes.push(web);
    
    setTimeout(() => {
      log('\n📱 System Ready!', 'bright');
      log(`   API: http://localhost:${API_PORT}/api`, 'cyan');
      log(`   Web: http://localhost:${WEB_PORT}`, 'cyan');
      log(`   Health: http://localhost:${API_PORT}/health`, 'cyan');
      log('\nPress Ctrl+C to stop\n', 'yellow');
    }, 2000);
  }, 1000);
}
