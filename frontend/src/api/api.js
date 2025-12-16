import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
});

export const checkHealth = () => api.get("/health");
export const getStates = () => api.get("/states");
export const getDashboardData = (state) =>
  api.get(`/dashboard?state=${state}`);

export default api;
