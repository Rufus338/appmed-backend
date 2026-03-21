class AppMedClient {
  constructor({ apiKey, baseUrl = 'https://api.appmed.example.com/api' }) {
    if (!apiKey) throw new Error('apiKey is required');
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async request(method, path, body) {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const error = new Error('AppMed API error');
      error.status = response.status;
      error.payload = payload;
      throw error;
    }

    return payload;
  }

  patients = {
    create: (payload) => this.request('POST', '/patients', payload),
    list: () => this.request('GET', '/patients'),
    get: (id) => this.request('GET', `/patients/${id}`),
  };

  consultations = {
    create: (payload) => this.request('POST', '/consultations', payload),
    get: (id) => this.request('GET', `/consultations/${id}`),
  };
}

module.exports = { AppMedClient };
