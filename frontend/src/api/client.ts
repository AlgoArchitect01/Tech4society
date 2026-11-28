import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

apiClient.interceptors.request.use(
  (config) => {
    try {
      const token = localStorage.getItem('flowcare_auth_token');
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // In private browsing or restricted environments, gracefully skip localStorage token injection
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Standardized error extraction without leaking backend stack
    const apiError = {
      message: error.response?.data?.error?.message || error.message || 'An unexpected network error occurred.',
      code: error.response?.data?.error?.code || 'UNKNOWN_ERROR',
      fieldErrors: error.response?.data?.error?.field_errors,
      status: error.response?.status,
    };
    return Promise.reject(apiError);
  }
);
