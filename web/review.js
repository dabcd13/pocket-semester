import {makeBrief, reviewTopics, scenario} from './insights.js';
import {expenseCategories, money, paise, summarize} from './core.js';

const byId = id => document.getElementById(id);
export function reviewView(state, today) {
  const s = summarize(state, today);
  const over = expenseCategories.filter(c => state.plan.caps[c] !== undefined && s.spending[c] > state.plan.caps[c]);
  let observation = !s.days ? 'Set your next allowance date in Budget to see your daily estimate.' :
    s.available < 0 ? 'Your recorded bills exceed your balance by ' + money(-s.available) + '.' :
    'After reserving ' + money(s.reserved) + ' for bills, you have ' + money(s.available) + ' across ' + s.days + ' days.';
  if (over.length) observation += ' Above their monthly caps: ' + over.join(', ') + '.';
  return `<div class="heading"><div><h1>Personal AI review</h1><p>Explore a decision using your own assistant.</p></div></div>
    <div class="review-grid"><section class="card"><div class="section-heading"><h2>Prepare your review</h2></div>
    <label>Focus<select id="topic">${reviewTopics.map(t=>'<option>'+t+'</option>').join('')}</select></label>
    <div id="whatif" class="fields" hidden><label>Purchase (₹)<input id="purchase" value="250" inputmode="decimal"></label>
    <label>Allowance delay<select id="delay"><option value="0">On time</option><option value="3">3 days late</option><option value="7">7 days late</option></select></label></div>
    <label class="check"><input type="checkbox" id="include-cats"> Include category totals and caps</label>
    <p class="scenario" id="scenario" role="status"></p><label>Exact text to share<textarea id="brief" rows="10" readonly></textarea></label>
    <p class="hint">Only the displayed totals enter this review. You choose when to send it.</p></section>
    <section class="stack"><div class="card analysis-note"><h2>Budget check</h2><p>${observation}</p></div>
    <div class="card"><h2>Use your AI</h2>
    <label>Connection<select id="ai-route"><option value="chat">My AI chat · copy and paste</option><option value="model">Personal model · desktop server</option></select></label>
    <div id="chat-review"><p class="hint">Copy the brief to a chat you already use. You can paste its reply below to read alongside your figures.</p>
    <button id="copy-brief" class="primary">Copy brief</button><label>Assistant’s reply<textarea id="pasted-reply" maxlength="12000" rows="4" placeholder="Paste the reply here"></textarea></label>
    <button id="show-reply">View reply</button></div>
    <div id="model-review" hidden><p id="connection" class="hint"></p><button class="primary" id="ask-model" disabled>Send displayed brief</button></div>
    <p id="review-status" role="status" class="hint"></p></div></section></div>
    <section class="card reply" id="answer-panel" hidden><h2>Assistant’s review</h2><p id="answer"></p><small>Suggestions are for review. Your budget is edited separately.</small></section>`;
}

export function wireReview(state, today) {
  const topic = byId('topic'), brief = byId('brief'), route = byId('ai-route');
  const send = byId('ask-model'), status = byId('review-status');
  let modelReady = false, generation = 0, busy = false;
  function update() {
    generation++;
    const test = topic.value === 'Test a purchase';
    byId('whatif').hidden = !test;
    byId('answer-panel').hidden = true;
    byId('pasted-reply').value = '';
    byId('scenario').textContent = '';
    status.textContent = '';
    try {
      const cost = test ? paise(byId('purchase').value, true) : 0;
      const delay = Number(byId('delay').value);
      brief.value = makeBrief(state,today,topic.value,byId('include-cats').checked,cost,delay);
      if (test) {
        const result = scenario(state,today,cost,delay);
        byId('scenario').textContent = 'After this purchase: ' + money(result.daily) + ' per day.' +
          (result.left < 0 ? ' Shortfall: ' + money(-result.left) + '.' : '');
      }
    } catch(e) {brief.value = ''; status.textContent = e.message;}
    byId('copy-brief').disabled = !brief.value;
    byId('show-reply').disabled = !brief.value;
    send.disabled = !modelReady || !brief.value || busy;
  }
  for (const id of ['topic','purchase','delay','include-cats']) byId(id).oninput = update;
  byId('copy-brief').onclick = async () => {
    try {await navigator.clipboard.writeText(brief.value);status.textContent='Copied. Paste the brief into your preferred AI chat.';}
    catch {brief.focus();brief.select();status.textContent='Use your device’s Copy command on the selected text.';}
  };
  function display(text) {
    if (!text.trim()) {status.textContent='Paste a reply first.';return;}
    byId('answer').textContent=text;
    byId('answer-panel').hidden=false;
    byId('answer-panel').scrollIntoView({block:'nearest'});
  }
  byId('show-reply').onclick=()=>display(byId('pasted-reply').value);
  route.onchange = async () => {
    const direct=route.value==='model';
    update();byId('chat-review').hidden=direct;byId('model-review').hidden=!direct;
    if (!direct)return;
    const info=byId('connection');
    info.textContent='Checking local model settings…';
    try{
      if(!['localhost','127.0.0.1'].includes(location.hostname))throw Error('Open the desktop app with npm start for direct generation. My AI chat works in this version.');
      const res=await fetch('/api/model');const data=await res.json();
      if(!res.ok)throw Error(data.error);
      info.textContent=data.model+' on '+data.provider+'. Sending uses this connection.';
      modelReady=true;send.disabled=!brief.value||busy;
    }catch(e){info.textContent=e.message;modelReady=false;send.disabled=true;}
  };
  send.onclick=async()=>{
    const token=generation;busy=true;send.disabled=true;status.textContent='Generating review…';
    try{
      const res=await fetch('/api/model',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({brief:brief.value})});
      const data=await res.json();
      if(!send.isConnected||generation!==token)return;
      if(!res.ok)throw Error(data.error);
      display(data.content);status.textContent='';
    }catch(e){if(send.isConnected&&generation===token)status.textContent=e.message;}
    finally{busy=false;send.disabled=!modelReady||!brief.value;}
  };
  update();
}
