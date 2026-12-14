export async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-GEC': '1' },
          body: JSON.stringify(body),
        },
  )
  if (res.status === 401 && path !== 'login') window.dispatchEvent(new Event('expired'))
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw new Error('Não foi possível acessar o servidor.')
  const data = await res.json()
  if (!res.ok) throw new Error(data.message)
  return data
}
