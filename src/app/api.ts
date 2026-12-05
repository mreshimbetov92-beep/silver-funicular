export type User = { id: string; email: string; name: string; role: 'student' | 'admin' };
export type AdminUser = User & {
  disabled: boolean;
  mastery: Record<string, number>;
  xp: number;
  sessionCount?: number;
  lastActive?: string | null;
};

export async function api<T>(path: string, method = 'GET', body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      ...(body
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
    });
  } catch {
    throw new Error('Serverga ulanib bo‘lmadi. Ulanishni tekshiring va qayta urinib ko‘ring.');
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Server javob bermayapti. Birozdan keyin qayta urinib ko‘ring.');
  }
  if (!response.ok) {
    throw new Error(data.error || 'So‘rov bajarilmadi. Qayta urinib ko‘ring.');
  }
  return data as T;
}
