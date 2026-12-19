export const runtime = 'nodejs';
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { model?: string; messages?: { role: string; content: string }[] };
  const messages = (body.messages || []).filter((item) => item.content).slice(-20);
  if (!messages.length) return Response.json({ error: 'Введите сообщение.' }, { status: 400 });
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    const last = messages[messages.length - 1].content;
    return Response.json({ text: 'Чат готов к работе. Для ответов нейросети задайте OPENAI_API_KEY в окружении сервера и перезапустите приложение.\n\nВаш запрос получен. ' + last });
  }
  const model = process.env.OPENAI_CHAT_MODEL || body.model || 'gpt-4o-mini';
  const response = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages }), signal: AbortSignal.timeout(120000) });
  if (!response.ok) return Response.json({ error: 'Сервис нейросети отклонил запрос. Проверьте ключ и модель.' }, { status: 502 });
  const data = await response.json() as { choices?: { message?: { content?: string } }[] };
  return Response.json({ text: data.choices?.[0]?.message?.content || 'Пустой ответ.' });
}
