let csrf = "";
export function setCsrf(value: string) {
  csrf = value;
}
export async function api<T>(
  url: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api/${url}`, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ message: "No se puede conectar con el servidor" }));
    if (response.status === 401 && !url.startsWith("auth/"))
      window.dispatchEvent(new Event("session-expired"));
    throw new Error(error.message ?? "No se ha podido completar la operación");
  }
  return response.json() as Promise<T>;
}
export async function download(params: Record<string, string>) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v),
  );
  const response = await fetch(`/api/reports/export?${query}`, {
    credentials: "same-origin",
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `FlowRisk-riesgos.${params.format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
