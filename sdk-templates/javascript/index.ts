export type MediqoraClientOptions = {
  apiKey: string;
  baseUrl?: string;
};

export class MediqoraClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(options: MediqoraClientOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl || 'https://api.mediqora.example.com/api';
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
        ...(init?.headers || {}),
      },
    });

    if (!response.ok) {
      throw new Error(`Mediqora API error: ${response.status}`);
    }

    return response.json();
  }

  patients = {
    create: (payload: Record<string, any>) =>
      this.request('/patients', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  };
}
