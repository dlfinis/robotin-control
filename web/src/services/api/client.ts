import axios from 'axios';

// Get API URL from localStorage or use default
function getApiBaseUrl(): string {
  try {
    const settings = localStorage.getItem('roborag_settings');
    if (settings) {
      const parsed = JSON.parse(settings);
      if (parsed.apiUrl) {
        // Remove trailing /api if present to avoid double /api/api
        return parsed.apiUrl.replace(/\/api$/, '');
      }
    }
  } catch (e) {
    console.error('Failed to read settings from localStorage:', e);
  }
  const url = import.meta.env.VITE_API_URL || 'http://localhost:3456/api';
  // Remove trailing /api if present to avoid double /api/api
  return url.replace(/\/api$/, '');
}

// Create axios instance with dynamic baseURL
function createApiClient() {
  const client = axios.create({
    baseURL: getApiBaseUrl(),
    headers: {
      'Content-Type': 'application/json',
    },
  });

  // Request interceptor
  client.interceptors.request.use(
    (config) => {
      const token = localStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      // Update baseURL in case settings changed
      config.baseURL = getApiBaseUrl();
      return config;
    },
    (error) => Promise.reject(error)
  );

  // Response interceptor
  client.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response?.status === 401) {
        localStorage.removeItem('token');
        window.location.href = '/login';
      }
      return Promise.reject(error);
    }
  );

  return client;
}

export const api = createApiClient();

// Function to update API client baseURL (call when settings change)
export function updateApiBaseUrl(): void {
  api.defaults.baseURL = getApiBaseUrl();
}
