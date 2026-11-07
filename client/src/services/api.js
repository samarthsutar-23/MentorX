import axios from 'axios';
import { beginRequest, endRequest } from './loadingStore';
import { resolveApiBaseUrl } from './apiConfig';

export const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_URL, window.location);
const api = axios.create({ baseURL: API_BASE_URL, withCredentials: true, headers: { 'Content-Type': 'application/json' } });

api.interceptors.request.use((config) => {
  if (!config.skipGlobalLoading) {
    beginRequest();
    config.__tracksGlobalLoading = true;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

api.interceptors.response.use((response) => {
  if (response.config.__tracksGlobalLoading) endRequest();
  return response;
}, (error) => {
  if (error.config?.__tracksGlobalLoading) endRequest();
  return Promise.reject(error);
});

export default api;
