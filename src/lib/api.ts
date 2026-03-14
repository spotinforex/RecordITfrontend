import axios from 'axios';

// ─── Config ───────────────────────────────────────────────────────────────────

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
const TOKEN = import.meta.env.VITE_API_TOKEN || '';

// ─── Client ───────────────────────────────────────────────────────────────────

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 100000,
});

apiClient.interceptors.request.use((config) => {
  if (TOKEN) {
    config.headers.Authorization = `Bearer ${TOKEN}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.error ||
      error.response?.data?.detail ||
      error.message ||
      'An unexpected error occurred';
    return Promise.reject(new Error(message));
  }
);

// ─── API functions ────────────────────────────────────────────────────────────

/** Fetch all complaints, optionally filtered by period */
export const fetchComplaints = async (period?: string) => {
  const params = period ? { period } : {};
  const response = await apiClient.get('/complaints', { params });
  return response.data;
};

/** Fetch a single complaint by ID */
export const fetchComplaint = async (id: string) => {
  const response = await apiClient.get(`/complaints/${id}`);  // fixed: was /complaint/
  return response.data;
};

/** Export complaints as Excel file download */
export const exportComplaints = async (period?: string) => {
  const params = new URLSearchParams();
  if (period) params.append('period', period);

  const url = `${BASE_URL}/complaints/export${params.toString() ? `?${params}` : ''}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `Export failed (${response.status})`);
  }

  const blob = await response.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;

  // Extract filename from Content-Disposition header if present
  const disposition = response.headers.get('Content-Disposition');
  let filename = 'complaints.xlsx';
  if (disposition) {
    const match = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
    if (match?.[1]) {
      filename = match[1].replace(/['"]/g, '');
    }
  }

  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(downloadUrl);
};

/** Hand a conversation back to the AI agent */
export const handbackToAI = async (sender: string) => {
  const response = await apiClient.post(`/handback/${sender}`);
  return response.data;
};
