import axios from 'axios';
import React from 'react';
import { useAuth } from '../state/AuthContext';

export const api = axios.create({
  baseURL: '/api'
});

let authInterceptorId: number | null = null;

export function attachAuthInterceptor(getToken: () => string | null) {
  // Ensure we don't stack interceptors on every render.
  if (authInterceptorId !== null) {
    api.interceptors.request.eject(authInterceptorId);
  }

  authInterceptorId = api.interceptors.request.use((config) => {
    const token = getToken();
    if (token) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });
}

// Hook wrapper for typed usage in components
export function useApi() {
  const { token } = useAuth();
  attachAuthInterceptor(() => token);
  // Return the stable singleton — never changes reference between renders
  return api;
}

/** Stable ref version — safe to put in useEffect dependency arrays */
export function useApiRef() {
  const { token } = useAuth();
  attachAuthInterceptor(() => token);
  const ref = React.useRef(api);
  return ref;
}
