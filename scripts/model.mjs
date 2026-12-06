// Only the server owner can configure the destination and credentials.
export function connection(env = process.env) {
  const model = env.POCKET_AI_MODEL?.trim();
  if (!model) throw Error('Set POCKET_AI_MODEL on your desktop server, or select My AI chat.');
  const endpoint = env.POCKET_AI_URL ? new URL(env.POCKET_AI_URL) : null;
  if (endpoint && (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password))
    throw Error('Set a trusted HTTPS chat-completions endpoint.');
  return {model, provider: endpoint?.hostname || 'local Ollama', endpoint};
}
export async function ask(brief, env = process.env, request = fetch) {
  const {model, endpoint} = connection(env);
  if (typeof brief !== 'string' || !brief.trim() || brief.length > 12000) throw Error('Choose a valid review brief.');
  const headers = {'Content-Type':'application/json'};
  if (endpoint && env.POCKET_AI_KEY) headers.Authorization = 'Bearer ' + env.POCKET_AI_KEY;
  const response = await request(endpoint || 'http://127.0.0.1:11434/api/chat',{
    method:'POST',headers,redirect:'error',signal:AbortSignal.timeout(120000),
    body:JSON.stringify({model,stream:false,messages:[{role:'user',content:brief}]})
  });
  if(!response.ok)throw Error('Model returned HTTP '+response.status+'. Check the model, key and quota.');
  const data=await response.json();
  const content=endpoint?data.choices?.[0]?.message?.content:data.message?.content;
  if(typeof content!=='string'||!content.trim())throw Error('The model returned no review.');
  return content.slice(0,12000);
}
