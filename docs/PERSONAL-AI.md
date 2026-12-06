# Use your own AI

## Try the free chat workflow

1. Open **dist/index.html**, select **Try sample data**, then **AI review**.
2. Choose **Test a purchase**. Enter ₹250 and choose **3 days late**. Read the new daily amount. This is a simulation.
3. Read **Exact text to share**. Check **Include category totals and caps** if you want more detail.
4. Click **Copy brief** and paste it in an AI chat of your choice. A free chat account works without an API key. Paste the answer back and click **View reply**. Navigating away or changing your figures clears the temporary review.

The same copy-and-paste workflow works in the standalone file, GitHub Pages demo and Android app. The brief contains recorded totals and your chosen scenario. Transaction descriptions, raw alerts, account references, individual bill names and dates, and backup credentials are excluded. The figures in the brief are still personal financial information. You control where you send them.

## Generate inside the desktop app

Start the local Node server from the project folder. Specify the model in the same terminal before running npm start.

**Ollama on Windows.** Install Ollama and download a local chat model. This example uses qwen2.5:3b. If you already have a local model, substitute its installed name.

```powershell
ollama pull qwen2.5:3b
$env:POCKET_AI_MODEL = "qwen2.5:3b"
npm start
```

Open http://127.0.0.1:4173, go to **AI review**, choose **Personal model · desktop server**, check the displayed model, then click **Send displayed brief**. Local inference uses your computer. The relay calls Ollama at 127.0.0.1:11434/api/chat.

**Your hosted provider.** Set POCKET_AI_URL to your provider’s full HTTPS OpenAI-compatible chat-completions endpoint, POCKET_AI_MODEL to its model ID, and POCKET_AI_KEY to your own API key if the provider requires it. Start the server from that terminal. The URL and credential are configured by the server owner. Provider pricing, data retention and free quotas depend on the service and account. The API credential stays in the Node process. Keep it out of commits and screenshots.

Model replies appear as plain text and are advisory. Spending limits, balances, reserves and simulations are always computed locally in integer paise. The app makes no ledger changes from a reply.
