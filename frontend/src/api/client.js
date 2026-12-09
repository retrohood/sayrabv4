import axios from 'axios';

const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const baseURL = rawApiUrl || '/api';

const api = axios.create({
  baseURL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sayrab_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const contentType = response.headers['content-type'] || '';
    if (
      contentType.includes('text/html') &&
      typeof response.data === 'string' &&
      response.data.trim().startsWith('<!')
    ) {
      return Promise.reject(
        new Error(
          'Unable to connect to the server. Please try again later.'
        )
      );
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 && localStorage.getItem('sayrab_token')) {
      const msg = error.response?.data?.message || '';
      if (msg.toLowerCase().includes('token')) {
        error.userMessage = 'Your session has expired. Please log in again.';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
