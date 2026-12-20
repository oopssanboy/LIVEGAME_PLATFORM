import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:8000',
  withCredentials: true,
  withXSRFToken: true, // Axios 1.x: tự đọc XSRF-TOKEN và gửi X-XSRF-TOKEN
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

export default api