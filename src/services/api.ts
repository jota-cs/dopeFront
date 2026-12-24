const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:3000';

function getAuthHeaders(includeJsonContentType: boolean): Record<string, string> {
  const token = localStorage.getItem('@GeraEntretenimento:token');
  const headers: Record<string, string> = {};

  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

async function extractErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (typeof data === 'object' && data !== null) {
      const record = data as Record<string, unknown>;
      if (typeof record.message === 'string' && record.message.trim().length > 0) {
        return record.message;
      }
      if (typeof record.error === 'string' && record.error.trim().length > 0) {
        return record.error;
      }
    }
  } catch {
    // Corpo não é JSON válido; mantém fallback abaixo.
  }

  return `${fallback} (HTTP ${response.status})`;
}

export const api = {
  async get<T>(endpoint: string): Promise<T> {
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: 'GET',
      headers: getAuthHeaders(false),
    });

    if (!response.ok) {
      const message = await extractErrorMessage(response, 'Erro ao buscar dados.');
      throw new Error(message);
    }

    return (await response.json()) as T;
  },

  async post<T>(endpoint: string, body: unknown): Promise<T> {
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const message = await extractErrorMessage(response, 'Erro ao processar requisição.');
      throw new Error(message);
    }

    return (await response.json()) as T;
  },

  async delete<T>(endpoint: string): Promise<T> {
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: 'DELETE',
      headers: getAuthHeaders(false),
    });

    if (!response.ok) {
      const message = await extractErrorMessage(response, 'Erro ao excluir recurso.');
      throw new Error(message);
    }

    return (await response.json()) as T;
  },

  async postBlob(endpoint: string, body: unknown): Promise<Blob> {
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const message = await extractErrorMessage(response, 'Erro ao gerar mídia binária.');
      throw new Error(message);
    }

    return response.blob();
  },
};
