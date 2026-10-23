import axios from 'axios';
import { beginRequest, endRequest } from './loadingStore';
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api', withCredentials: true, headers: { 'Content-Type': 'application/json' } });

api.interceptors.request.use((config) => {
  beginRequest();
  return config;
}, (error) => {
  endRequest();
  return Promise.reject(error);
});

api.interceptors.response.use((response) => {
  endRequest();
  return response;
}, (error) => {
  endRequest();
  return Promise.reject(error);
});

export default api;
