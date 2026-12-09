/** Download original image bytes; remote hosts must permit browser CORS access. */
export async function downloadImageApi(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return response.blob();
}
